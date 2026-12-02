import assert from 'node:assert/strict';
import {test} from 'node:test';

import {asksSignIn, readCard} from '@a2uiverse/card';
import {ROSTER} from './dev-roster.mjs';
import {previewCredential, previewsFromInstance, runPreviewCommand} from './launch-preview.mjs';

/** A card as a kit agent serves it for A2A 0.3, carrying `signIn`, read as the launcher reads one. */
const cardWith = (signIn = {}) =>
  readCard({
    name: 'Fake Agent',
    description: 'an agent for tests',
    version: '0.1.0',
    protocolVersion: '0.3.0',
    url: 'http://localhost:11001',
    capabilities: {},
    defaultInputModes: ['text'],
    defaultOutputModes: ['text'],
    skills: [],
    ...signIn,
  });

const OAUTH_CARD = cardWith({
  securitySchemes: {
    signIn: {
      type: 'oauth2',
      oauth2MetadataUrl: 'http://localhost:11001/.well-known/oauth-authorization-server',
      flows: {
        authorizationCode: {
          authorizationUrl: 'http://localhost:11001/oauth/authorize',
          tokenUrl: 'http://localhost:11001/oauth/token',
          scopes: {'issues.read': 'Read your issues', 'repo.read': 'Read your repositories'},
        },
      },
    },
  },
  security: [{signIn: ['issues.read', 'repo.read']}],
});

const KEY_CARD = cardWith({
  securitySchemes: {key: {type: 'apiKey', in: 'header', name: 'X-Shop-Key'}},
  security: [{key: []}],
});

/**
 * A kit agent's sign-in front door as a scripted fetch: the metadata, the registration, the
 * authorize address answering with the code when it names a fake account the agent holds, the
 * exchange. Every request is recorded.
 */
function kitAgent({accounts = ['retz8']} = {}) {
  const seen = [];
  const json = (status, body) => new Response(JSON.stringify(body), {status});
  const fetchImpl = async (input, init = {}) => {
    const url = new URL(String(input));
    seen.push({url, init});
    switch (url.pathname) {
      case '/.well-known/oauth-authorization-server':
        return json(200, {
          authorization_endpoint: 'http://localhost:11001/oauth/authorize',
          token_endpoint: 'http://localhost:11001/oauth/token',
          registration_endpoint: 'http://localhost:11001/oauth/register',
        });
      case '/oauth/register':
        return json(201, {client_id: 'client-1'});
      case '/oauth/authorize': {
        if (!accounts.includes(url.searchParams.get('fake_account'))) {
          return json(400, {error: 'invalid_request'});
        }
        const back = new URL(url.searchParams.get('redirect_uri'));
        back.searchParams.set('code', 'code-1');
        return new Response(null, {status: 302, headers: {location: String(back)}});
      }
      case '/oauth/token':
        return json(200, {access_token: 'token-for-retz8'});
      default:
        return json(404, {});
    }
  };
  return {seen, fetchImpl};
}

test('a card requires sign-in when every alternative names a scheme; an empty one means none', () => {
  assert.equal(asksSignIn(OAUTH_CARD), true);
  assert.equal(asksSignIn(KEY_CARD), true);
  assert.equal(asksSignIn(cardWith()), false);
  assert.equal(asksSignIn(cardWith({security: []})), false);
  assert.equal(asksSignIn(cardWith({security: [{signIn: []}, {}]})), false);
});

test("a kit app's preview signs in through the non-interactive entry as its roster account, for the card's first alternative's scopes (task-13.6 decision 8)", async () => {
  const agent = kitAgent();
  const got = await previewCredential(
    OAUTH_CARD,
    {id: 'github', previewAs: 'retz8'},
    {
      fetchImpl: agent.fetchImpl,
    },
  );
  assert.deepEqual(got, {credential: 'token-for-retz8'});
  const authorize = agent.seen.find(r => r.url.pathname === '/oauth/authorize').url;
  assert.equal(authorize.searchParams.get('fake_account'), 'retz8');
  assert.equal(authorize.searchParams.get('scope'), 'issues.read repo.read');
  assert.equal(authorize.searchParams.get('code_challenge_method'), 'S256');
  const exchange = agent.seen.find(r => r.url.pathname === '/oauth/token');
  assert.equal(new URLSearchParams(exchange.init.body).get('code'), 'code-1');
});

test('a sign-in the agent refuses leaves the app out with the reason', async () => {
  const agent = kitAgent({accounts: ['someone-else']});
  const got = await previewCredential(
    OAUTH_CARD,
    {id: 'github', previewAs: 'retz8'},
    {
      fetchImpl: agent.fetchImpl,
    },
  );
  assert.match(got.reason, /could not sign in as retz8: the sign-in page answered 400/);
});

test("an app on an API key previews with its roster entry's demo key", async () => {
  assert.deepEqual(await previewCredential(KEY_CARD, {id: 'shop-b', previewKey: 'demo'}), {
    credential: 'demo',
  });
});

test('a roster entry naming no preview credential, or a scheme the launcher cannot drive, is a reason', async () => {
  assert.match((await previewCredential(OAUTH_CARD, {id: 'github'})).reason, /no previewAs/);
  assert.match((await previewCredential(KEY_CARD, {id: 'shop-b'})).reason, /no previewKey/);
  const basic = cardWith({
    securitySchemes: {basic: {type: 'http', scheme: 'basic'}},
    security: [{basic: []}],
  });
  assert.match((await previewCredential(basic, {id: 'x'})).reason, /cannot sign a preview in/);
});

test('under live mode every kit sign-in app previews from a deterministic instance, a key app among them; otherwise none does (task-13.7 decisions 8 and 9)', () => {
  const open = cardWith({securitySchemes: {}, security: []});
  const kit = {id: 'github', previewAs: 'retz8'};
  assert.equal(previewsFromInstance('live', OAUTH_CARD, kit), true);
  assert.equal(previewsFromInstance('live', KEY_CARD, kit), true);
  assert.equal(previewsFromInstance('live', open, kit), false);
  for (const mode of ['deterministic', 'stub']) {
    assert.equal(previewsFromInstance(mode, OAUTH_CARD, kit), false);
    assert.equal(previewsFromInstance(mode, KEY_CARD, kit), false);
  }
});

const SHOP_C = {
  ...ROSTER.find(entry => entry.id === 'shop-c'),
  agentDir: '/apps/mocks/shop-c/agent',
};

/** A preview command's run, scripted: what it answers, and each command it was handed. */
function scripted(answer) {
  const seen = [];
  const run = async (argv, options) => {
    seen.push({argv, options});
    return answer;
  };
  return {seen, run};
}

test('the preview of an app that is not a kit agent is taken from the launched agent under every mode (task-22.3 decision 9)', () => {
  for (const mode of ['deterministic', 'stub', 'live']) {
    assert.equal(previewsFromInstance(mode, OAUTH_CARD, SHOP_C), false);
  }
});

test("a command's preview credential is what it prints, run in the agent's folder against the launched agent (task-22.3 decision 9)", async () => {
  const command = scripted({code: 0, stdout: 'shop-c-token-0123456789\n', stderr: ''});
  assert.deepEqual(await previewCredential(OAUTH_CARD, SHOP_C, {run: command.run}), {
    credential: 'shop-c-token-0123456789',
  });
  assert.deepEqual(command.seen, [
    {
      argv: ['go', 'run', '.', 'token', '--member', 'mara', '--url', 'http://localhost:12003'],
      options: {cwd: '/apps/mocks/shop-c/agent', timeoutMs: 90_000},
    },
  ]);
});

test('a preview command that fails leaves the app out, its reason quoting the command and its last error line, never what it printed', async () => {
  const shown = '`go run . token --member mara --url http://localhost:12003`';
  const cases = [
    [
      {code: 1, stdout: 'half-a-token-0123456789', stderr: 'go: downloading\ntoken: refused\n'},
      `its preview command ${shown} exited (1): token: refused`,
    ],
    [{code: 0, stdout: '\n', stderr: ''}, `its preview command ${shown} printed nothing`],
    [
      {code: 0, stdout: 'line-one-0123456789\nline-two-0123456789\n', stderr: ''},
      `its preview command ${shown} printed more than one line`,
    ],
    [
      {timedOut: true, stdout: 'late-0123456789', stderr: ''},
      `its preview command ${shown} did not finish in 90 s`,
    ],
    [{error: 'spawn go ENOENT'}, `its preview command ${shown} could not start: spawn go ENOENT`],
  ];
  for (const [answer, reason] of cases) {
    const got = await previewCredential(OAUTH_CARD, SHOP_C, {run: scripted(answer).run});
    assert.deepEqual(got, {reason});
  }
});

test('a sign-in app that is not a kit agent and names no preview command is a reason', async () => {
  const {previewCommand: _, ...silent} = SHOP_C;
  assert.match((await previewCredential(OAUTH_CARD, silent)).reason, /names no previewCommand/);
});

test('the preview command runner hands back what the command printed, and stops one that outlives its time', async () => {
  const printed = await runPreviewCommand(
    [process.execPath, '-e', "process.stdout.write('a-token\\n'); console.error('a note')"],
    {cwd: process.cwd(), timeoutMs: 10_000},
  );
  assert.deepEqual(printed, {code: 0, stdout: 'a-token\n', stderr: 'a note\n'});
  const slow = await runPreviewCommand([process.execPath, '-e', 'setTimeout(() => {}, 30_000)'], {
    cwd: process.cwd(),
    timeoutMs: 200,
  });
  assert.equal(slow.timedOut, true);
  assert.deepEqual(
    await runPreviewCommand(['a2uiverse-no-such-program'], {cwd: process.cwd(), timeoutMs: 1_000}),
    {
      error: 'spawn a2uiverse-no-such-program ENOENT',
    },
  );
});

test('every roster preview credential names one account, one key or one command', () => {
  const fields = ['previewAs', 'previewKey', 'previewCommand'];
  for (const entry of ROSTER) {
    assert.ok(
      fields.filter(field => field in entry).length <= 1,
      `${entry.id} names more than one`,
    );
    for (const field of ['previewAs', 'previewKey']) {
      if (field in entry) assert.equal(typeof entry[field], 'string');
    }
    if ('previewCommand' in entry) assert.ok(Array.isArray(entry.previewCommand));
  }
});
