/**
 * Each sign-in app's preview credential under `--publish` (task-13.6 decision 8). For an app on the
 * agent kit's sign-in, a token straight from the agent through the kit's non-interactive entry —
 * register a client, the authorize address naming the roster entry's fake account in place of the
 * chooser's press, the code exchanged — for the scopes the first alternative of the card's
 * sign-in requirements asks, what the vault asks at a first sign-in; the client's transparency check signs in the same
 * way. For an app on an API key, the roster entry's demo key. For a sign-in app that is not a kit
 * agent, what the command its entry names prints, run in its agent's folder against the agent the
 * launcher started (task-22.3 decision 9). Each credential is used for its one preview and never
 * written, printed, or sent to the marketplace: Stellify's `preview` puts it in the header the card
 * names and sends it to the agent alone.
 *
 * The kit's entry is refused in live mode, so under `--mode live` each kit sign-in app is previewed
 * from a deterministic instance of the same checkout instead (task-13.7 decision 8): the credential
 * is obtained there, and the live agent and its sign-in store are untouched. An app that is not a
 * kit agent is previewed from the launched agent under every mode. Each sign-in leaves a registered
 * client and an issued token in the store of the agent it signed in at, unrevoked — under live mode
 * a kit agent's instance's, removed with it.
 *
 * Every card here is a card read (task-20.3 decision 19): the launcher fetches an agent's card
 * through the card package's fetch and reads it through its one reading.
 */
import {spawn} from 'node:child_process';
import {createHash, randomBytes} from 'node:crypto';
import {asksSignIn, signInAlternatives} from '@a2uiverse/card';

import {isKitAgent, previewCommandOf} from './launch-plan.mjs';

/** The non-interactive entry on the kit's sign-in page (task-12.9 decision 12). */
const FAKE_ACCOUNT_PARAM = 'fake_account';

/** The return a direct sign-in names: nothing listens, the code is read off the redirect. */
const DIRECT_REDIRECT = 'http://127.0.0.1:8765/callback';

const TIMEOUT_MS = 10_000;

/** How long a preview command has to print its credential: an agent's start, compile included. */
const COMMAND_TIMEOUT_MS = 90_000;

/**
 * Whether the preview of `entry`'s app with `card` is taken from a deterministic instance (task-13.7
 * decision 8): under `--mode live`, for a kit agent's card that requires sign-in, a key's among
 * them; never for an agent that is not a kit agent (task-22.3 decision 9).
 */
export function previewsFromInstance(mode, card, entry) {
  return mode === 'live' && asksSignIn(card) && isKitAgent(entry);
}

/**
 * The credential `entry`'s preview sends, for a card that requires sign-in: `{credential}`, or
 * `{reason}` the app is left out for. The first alternative of the card's sign-in requirements
 * names the scheme. `run` runs a preview command, `runPreviewCommand` unless a test scripts it.
 */
export async function previewCredential(
  card,
  entry,
  {fetchImpl = fetch, run = runPreviewCommand} = {},
) {
  if (entry.previewCommand) return commandCredential(entry, run);
  const [requirement] = signInAlternatives(card);
  const key = Object.keys(requirement)[0];
  const scheme = card.securitySchemes[key]?.scheme;
  if (scheme?.$case === 'apiKeySecurityScheme' && scheme.value.location === 'header') {
    return entry.previewKey
      ? {credential: entry.previewKey}
      : {reason: 'its card asks an API key, and its roster entry names no previewKey'};
  }
  if (!isKitAgent(entry)) {
    return {reason: 'its card asks sign-in, and its roster entry names no previewCommand'};
  }
  if (scheme?.$case === 'oauth2SecurityScheme' && scheme.value.oauth2MetadataUrl) {
    if (!entry.previewAs) {
      return {reason: 'its card asks sign-in, and its roster entry names no previewAs account'};
    }
    try {
      const token = await agentToken(
        scheme.value.oauth2MetadataUrl,
        requirement[key] ?? [],
        entry.previewAs,
        fetchImpl,
      );
      return {credential: token};
    } catch (err) {
      return {reason: `its preview could not sign in as ${entry.previewAs}: ${err.message}`};
    }
  }
  return {
    reason: `its card signs in with ${key}, a scheme the launcher cannot sign a preview in with`,
  };
}

/**
 * The credential a preview command prints: its standard output, one line, trimmed. A reason quotes
 * the command and the last line of its standard error, never what it printed.
 */
async function commandCredential(entry, run) {
  const argv = previewCommandOf(entry);
  const said = `its preview command \`${argv.join(' ')}\``;
  const answer = await run(argv, {cwd: entry.agentDir, timeoutMs: COMMAND_TIMEOUT_MS});
  if (answer.error) return {reason: `${said} could not start: ${answer.error}`};
  if (answer.timedOut) return {reason: `${said} did not finish in ${COMMAND_TIMEOUT_MS / 1000} s`};
  if (answer.code !== 0) {
    const last = answer.stderr.trim().split('\n').at(-1);
    return {reason: `${said} exited (${answer.code ?? 'signal'})${last ? `: ${last}` : ''}`};
  }
  const printed = answer.stdout.trim();
  if (!printed) return {reason: `${said} printed nothing`};
  if (printed.includes('\n')) return {reason: `${said} printed more than one line`};
  return {credential: printed};
}

/**
 * Runs a preview command in a process group of its own, its output held in memory and never shown:
 * `{code, stdout, stderr}`, `{timedOut, stdout, stderr}` once the group is stopped after
 * `timeoutMs`, or `{error}` when it could not start.
 */
export function runPreviewCommand([program, ...args], {cwd, timeoutMs}) {
  return new Promise(resolve => {
    const child = spawn(program, args, {cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    let settled = false;
    const settle = answer => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(answer);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        process.kill(-child.pid, 'SIGKILL');
      } catch {
        child.kill('SIGKILL');
      }
    }, timeoutMs);
    child.stdout.setEncoding('utf8').on('data', chunk => (stdout += chunk));
    child.stderr.setEncoding('utf8').on('data', chunk => (stderr += chunk));
    child.on('error', err => settle({error: err.message}));
    child.on('close', code =>
      settle(timedOut ? {timedOut, stdout, stderr} : {code, stdout, stderr}),
    );
  });
}

/** A token straight from the agent: register, the entry naming `as` for `scopes`, the exchange. */
async function agentToken(metadataUrl, scopes, as, fetchImpl) {
  const signal = () => AbortSignal.timeout(TIMEOUT_MS);
  const metadataAnswer = await fetchImpl(metadataUrl, {signal: signal()});
  if (!metadataAnswer.ok) throw new Error(`its sign-in metadata answered ${metadataAnswer.status}`);
  const metadata = await metadataAnswer.json();
  const registered = await fetchImpl(metadata.registration_endpoint, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify({
      redirect_uris: [DIRECT_REDIRECT],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      client_name: 'A2UIVerse launcher preview',
    }),
    signal: signal(),
  });
  if (registered.status !== 201) throw new Error(`registering answered ${registered.status}`);
  const {client_id: clientId} = await registered.json();
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const authorize = new URL(metadata.authorization_endpoint);
  for (const [k, v] of Object.entries({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: DIRECT_REDIRECT,
    scope: scopes.join(' '),
    state: randomBytes(24).toString('base64url'),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    [FAKE_ACCOUNT_PARAM]: as,
  })) {
    authorize.searchParams.set(k, v);
  }
  const chosen = await fetchImpl(authorize, {redirect: 'manual', signal: signal()});
  const location = chosen.headers.get('location');
  if (chosen.status < 300 || chosen.status >= 400 || !location) {
    throw new Error(`the sign-in page answered ${chosen.status} with no redirect`);
  }
  const code = new URL(location, authorize).searchParams.get('code');
  if (!code) throw new Error(`the agent did not sign in as '${as}'`);
  const token = await fetchImpl(metadata.token_endpoint, {
    method: 'POST',
    headers: {'content-type': 'application/x-www-form-urlencoded'},
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: DIRECT_REDIRECT,
      client_id: clientId,
      code_verifier: verifier,
    }),
    signal: signal(),
  });
  if (!token.ok) throw new Error(`the token exchange answered ${token.status}`);
  return (await token.json()).access_token;
}
