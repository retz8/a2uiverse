#!/usr/bin/env node
/**
 * Launch the apps of the dev roster from the sibling `a2uiverse-apps` checkout, and install them.
 *
 *   pnpm dev:agents [--tier mocks | --tier default,mocks] [--only github,gmail] [--mode deterministic|stub|live] [--agents-dir <path>] [--no-install | --publish [--leave-uninstalled shop-b]] [--agent-state <dir>] [--publisher-file <path>]
 *   pnpm agents:list [--tier mocks | --tier default,mocks] [--publish]
 *
 * `A2UIVERSE_PUBLIC_URL`, a pattern with a `{port}` slot (a tunnel address), gives each agent the
 * public address the browser reaches its sign-in pages at (task-12.12 decision 2).
 *
 * Apps are never built in this repo and never depend on it (SPEC §13), so this is the one place
 * that knows how to start them: the roster (`dev-roster.mjs`) names each app, its folder in the
 * checkout, its tier and its port. A launch runs one tier, the default one unless `--tier` says
 * otherwise (task-11.6 decisions 1 to 4), or several joined by commas (task-13.8 decision 21).
 *
 * A launch starts every agent — and, under `--then` (what `dev:all` uses), the platform — at once,
 * each agent by its roster entry's command, the kit's unless the entry names its own (task-22.3
 * decision 2), in a process group of its own that stopping the launch stops whole. It builds the
 * catalog packages through the checkout's own turbo, and packs each with this repo's Stellify; an
 * app with no catalog package is installed from its card URL alone (task-22.3 decision 3). Once the
 * orchestrator answers, each app is installed through its install operation as
 * soon as its own card answers; then the roster apps this launch did not install — another tier's,
 * those `--only` left out, those that failed — are uninstalled, so the registry holds what runs
 * (decisions 5 to 9). With no orchestrator answering, the agents run, not installed. Stopping
 * uninstalls nothing: the next launch reconciles (decision 10). Under `--no-install` the agents run
 * and nothing is built, packed, installed or uninstalled: the apps are installed by hand through the
 * registry command (task-11.8 decision 5). The mode reaches kit agents alone; the launch line and the
 * listing say what each other app runs (task-22.3 decision 8).
 *
 * Under `--publish` each app goes through the marketplace the orchestrator installs from (task-13.6):
 * the dev publisher `a2uiverse-apps` is established once, kept in the launcher's own file
 * (`launch-marketplace.mjs`); then each app, once its card answers, is previewed when its card
 * requires sign-in, with a credential the launcher obtains (`launch-preview.mjs`), published, and
 * installed from the marketplace by its id alone, so every app the launch installs counts as
 * installed from the marketplace. `--publisher-file` keeps the dev publisher in that file instead
 * (task-14.10 decision 4). `--leave-uninstalled` names apps published and left uninstalled — in the
 * Store, not on the canvas, for the store loop to offer (task-15.10 decision 2); the reconcile takes
 * out an install of one an earlier launch left. Under `--mode live`, whose kit agents refuse the fake accounts, each
 * kit sign-in app's preview is taken from a deterministic instance of the same checkout on free ports,
 * its sign-in store in a temporary folder, stopped once the preview is captured; the app is then
 * published against the live agent's card (task-13.7 decision 8). A sign-in app that is not a kit
 * agent is previewed from the launched agent under every mode (task-22.3 decision 9). An app with
 * no catalog package is previewed and published with nothing packed. A marketplace that does not
 * answer, or a publisher that cannot be established, installs nothing, as an orchestrator that does
 * not answer; a refused preview,
 * publish or install leaves that app out, as any failure does. The reconcile stays the registry's:
 * the launcher never unpublishes. The notices of the dev publisher's apps this launch did not
 * publish are printed at the end.
 *
 * `--list` is the same plan halted before anything starts: what it reports is what a launch would
 * run, and it exits non-zero when it reports something that would stop one (decision 11).
 *
 * The launcher hands no credential to an agent. Each agent loads its own `agent/.env`, and refuses
 * to start rather than degrade when a mode's credential is missing — so an agent that does not come
 * up is reported by name and left out, never papered over. Under `--publish` the launcher holds two
 * of its own: the dev publisher's token, in its file and never printed, and each sign-in app's
 * preview credential, for that one preview.
 */
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdtemp, rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

import {asksSignIn, fetchLiveCard, readCard} from '@a2uiverse/card';
import {
  artifactFiles,
  claim,
  describeNotice,
  listPublished,
  preview,
  publish,
  stellify,
} from '@a2uiverse/stellify';

import {DEFAULT_TIER, ROSTER} from './dev-roster.mjs';
import {
  agentCommand,
  appsToUninstall,
  launchLine,
  parseLaunchArgs,
  planLaunch,
  previewInstanceCommand,
  publicUrlsOf,
  resolveAgentsDir,
  runsWords,
} from './launch-plan.mjs';
import {
  DEV_PUBLISHER,
  establishPublisher,
  noticesLeft,
  previewWords,
  publisherFileOf,
  publisherLine,
  publisherOfToken,
  publisherState,
  readPublisherFile,
  writePublisherFile,
} from './launch-marketplace.mjs';
import {previewCredential, previewsFromInstance} from './launch-preview.mjs';
import {
  cardAnswers,
  installBody,
  installByIdBody,
  orchestratorOf,
  Registry,
  CannotWrite,
} from './launch-registry.mjs';

const SCRIPTS_DIR = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(SCRIPTS_DIR, '..');
/** The dev publisher's file under `--publish` (task-13.6 decision 4), unless `--publisher-file` names one. */
const PUBLISHER_FILE = publisherFileOf(SCRIPTS_DIR);
const ORCHESTRATOR_DIR = resolve(REPO_ROOT, 'apps', 'orchestrator');

/** How long an agent has to answer its card before it counts as never having come up. */
const CARD_TIMEOUT_MS = 90_000;
/**
 * How long to wait for the orchestrator: under `dev:all` it builds its workspace dependencies first.
 * Under `--publish` the marketplace is waited for as long (task-13.6 decision 6).
 */
const ORCHESTRATOR_TIMEOUT_MS = 180_000;
/** How long an agent's card may take to read under `--publish`, as Stellify's own card fetch. */
const CARD_READ_TIMEOUT_MS = 10_000;
const POLL_MS = 500;

const COLORS = ['\x1b[36m', '\x1b[35m', '\x1b[33m', '\x1b[32m', '\x1b[34m', '\x1b[31m'];
const DIM = '\x1b[2m';
const RESET = '\x1b[0m';

const log = message => console.error(`dev:agents — ${message}`);

/** The preview instances running under `--mode live --publish`, stopped with the launch. */
const previewInstances = new Set();

/**
 * Start an agent's command in a process group of its own, so that stopping it stops whatever it
 * started: `go run` keeps the program it built running when only `go` is signalled.
 */
function spawnAgent([program, ...args], cwd) {
  return spawn(program, args, {cwd, stdio: ['ignore', 'pipe', 'pipe'], detached: true});
}

/** Signal an agent's whole process group; one that never started has none. */
function stopGroup(child, signal = 'SIGINT') {
  if (child.pid === undefined) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    // The group is gone already.
  }
}

function fail(message) {
  log(message);
  process.exit(2);
}

function parse() {
  const parsed = parseLaunchArgs(process.argv.slice(2), {defaultTier: DEFAULT_TIER});
  if (parsed.error) fail(parsed.error);
  return parsed;
}

/** Prefix every line so interleaved processes stay readable. */
function pipe(stream, prefix, sink) {
  let held = '';
  stream.setEncoding('utf8');
  stream.on('data', chunk => {
    const lines = (held + chunk).split('\n');
    held = lines.pop() ?? '';
    for (const line of lines) sink.write(`${prefix} ${line}\n`);
  });
  stream.on('end', () => {
    if (held) sink.write(`${prefix} ${held}\n`);
  });
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

/** Poll `check` until it holds or `ms` pass; `gone` ends the wait early with its reason. */
async function waitFor(check, ms, gone = () => null) {
  const deadline = Date.now() + ms;
  while (Date.now() < deadline) {
    if (gone()) return false;
    if (await check()) return true;
    await sleep(POLL_MS);
  }
  return false;
}

/**
 * Start one agent on its roster port, by its entry's command (task-22.3 decision 2), and begin
 * waiting for its card. `ready` resolves to null once the card answers, or to the reason it never
 * came up — a toolchain missing from the machine among them (decision 7). `publicUrl`, when set, is
 * where the browser reaches the agent's sign-in pages; its card and the rest stay on `localhost`.
 * `agentState`, when set, holds the agent's sign-in store in place of its own (task-12.13 decision
 * 55). Each reaches an agent whose command takes it.
 */
function start(entry, mode, color, publicUrl, agentState) {
  const child = spawnAgent(agentCommand(entry, mode, {publicUrl, agentState}), entry.agentDir);
  const prefix = `${color}[${entry.id}]${RESET}`;
  pipe(child.stdout, prefix, process.stdout);
  pipe(child.stderr, prefix, process.stderr);
  let exitedWith = null;
  const exited = new Promise(r => {
    child.on('error', err => {
      console.error(`${prefix} failed to spawn: ${err.message}`);
      exitedWith = `failed to spawn: ${err.message}`;
      r();
    });
    child.on('exit', code => {
      // One agent dying is a degraded composition, not a dead session: its siblings keep serving
      // and the orchestrator paints its slot as failed.
      console.error(`${prefix} exited (${code ?? 'signal'})`);
      exitedWith ??= `exited (${code ?? 'signal'})`;
      r();
    });
  });
  const ready = waitFor(
    () => cardAnswers(entry.cardUrl),
    CARD_TIMEOUT_MS,
    () => exitedWith,
  ).then(up =>
    up
      ? null
      : exitedWith
        ? `never came up: ${exitedWith} before its card answered`
        : `never came up: its card did not answer on ${entry.port} in ${CARD_TIMEOUT_MS / 1000} s`,
  );
  return {entry, child, exited, ready};
}

/** Run a command, its output prefixed; resolves to its exit code (null when it could not start). */
function run(command, args, {cwd, prefix}) {
  return new Promise(r => {
    const child = spawn(command, args, {cwd, stdio: ['ignore', 'pipe', 'pipe']});
    if (prefix) {
      pipe(child.stdout, prefix, process.stderr);
      pipe(child.stderr, prefix, process.stderr);
    } else {
      child.stdout.resume();
      child.stderr.resume();
    }
    child.on('error', () => r(null));
    child.on('exit', code => r(code));
  });
}

/**
 * Build the launched catalog packages through the checkout's own turbo (decision 6), an unchanged
 * package a cache hit. One run builds them all; when it fails, each package is built alone to name
 * the ones that did not build — the others answer from the cache. Returns each failure's reason.
 */
async function buildCatalogs(agentsDir, entries) {
  const filters = entries.map(entry => `--filter=${entry.catalogPackage}`);
  const prefix = `${DIM}[build]${RESET}`;
  const code = await run(
    'pnpm',
    ['exec', 'turbo', 'run', 'build', ...filters, '--continue', '--output-logs=errors-only'],
    {cwd: agentsDir, prefix},
  );
  const failures = new Map();
  if (code === 0) return failures;
  for (const entry of entries) {
    const alone = await run(
      'pnpm',
      ['exec', 'turbo', 'run', 'build', `--filter=${entry.catalogPackage}`, '--output-logs=none'],
      {cwd: agentsDir},
    );
    if (alone !== 0) {
      failures.set(entry.id, `${entry.catalogPackage} did not build — see [build] above`);
    }
  }
  return failures;
}

/** Pack each built catalog with this repo's Stellify (decision 7): its files, or the findings. */
async function packCatalog(entry) {
  const result = await stellify(entry.catalogDir);
  if (result.findings.length > 0) {
    const findings = result.findings.map(f => `\n    ${f.file}: ${f.reason}`).join('');
    return {reason: `Stellify refused ${entry.catalogPackage}:${findings}`};
  }
  return {files: artifactFiles(result)};
}

const indented = lines => lines.map(line => `\n    ${line}`).join('');

/** A port nothing listens on now, the operating system's choice. */
function freePort() {
  return new Promise((r, reject) => {
    const server = createServer();
    server.on('error', reject);
    server.listen(0, 'localhost', () => {
      const {port} = server.address();
      server.close(() => r(port));
    });
  });
}

/**
 * A sign-in app's preview instance under `--mode live --publish` (task-13.7 decision 8): the same
 * checkout in deterministic mode on a free port and a free gRPC port, its sign-in store in a
 * temporary folder. Resolves
 * to `{card, cardUrl, stop}` once its card answers, or `{reason}`; `stop` ends it and removes the
 * folder.
 */
async function startPreviewInstance(entry) {
  const port = await freePort();
  const grpcPort = await freePort();
  const stateDir = await mkdtemp(join(tmpdir(), `a2uiverse-preview-${entry.id}-`));
  const cardUrl = `http://localhost:${port}/.well-known/agent-card.json`;
  const child = spawnAgent(previewInstanceCommand(port, grpcPort, stateDir), entry.agentDir);
  const prefix = `${DIM}[${entry.id} preview]${RESET}`;
  pipe(child.stdout, prefix, process.stdout);
  pipe(child.stderr, prefix, process.stderr);
  let exitedWith = null;
  const exited = new Promise(r => {
    child.on('error', err => {
      exitedWith ??= `failed to spawn: ${err.message}`;
      r();
    });
    child.on('exit', code => {
      exitedWith ??= `exited (${code ?? 'signal'})`;
      r();
    });
  });
  const instance = {child, exited, stateDir};
  previewInstances.add(instance);
  const stop = async () => {
    stopGroup(child);
    await exited;
    previewInstances.delete(instance);
    await rm(stateDir, {recursive: true, force: true});
  };
  const up = await waitFor(
    () => cardAnswers(cardUrl),
    CARD_TIMEOUT_MS,
    () => exitedWith,
  );
  if (!up) {
    await stop();
    return {
      reason: `its preview instance never came up: ${exitedWith ?? `its card did not answer on ${port} in ${CARD_TIMEOUT_MS / 1000} s`}`,
    };
  }
  try {
    return {card: await readLiveCard(cardUrl), cardUrl, stop};
  } catch (err) {
    await stop();
    return {reason: `its preview instance's card could not be read: ${err.message}`};
  }
}

/**
 * An agent's live card, fetched as the platform fetches one and read through the card's one
 * reading (task-20.3 decision 19). Throws when it cannot be fetched or does not read.
 */
async function readLiveCard(cardUrl) {
  return readCard((await fetchLiveCard(cardUrl, {timeoutMs: CARD_READ_TIMEOUT_MS})).served);
}

/**
 * The preview of `entry`, whose live `card` requires sign-in: its document, or the reason it was
 * not captured. Under `--mode live` a kit agent's is taken from a preview instance and the
 * credential obtained there; otherwise from the launched agent. `files` is its catalog's, or null
 * for an app with none, previewed with nothing packed.
 */
async function capturePreview(entry, card, files, {marketplace, publisher}, mode) {
  const instance = previewsFromInstance(mode, card, entry)
    ? await startPreviewInstance(entry)
    : {card, cardUrl: entry.cardUrl, stop: async () => {}};
  if (instance.reason) return {reason: instance.reason};
  try {
    const {credential, reason} = await previewCredential(instance.card, entry);
    if (reason) return {reason};
    const result = await preview({
      appId: entry.id,
      cardUrl: instance.cardUrl,
      catalogs: catalogsOf(files),
      credential,
      marketplace,
      publisher,
    });
    if (result.findings.length)
      return {reason: `its preview was refused:${indented(result.findings)}`};
    return {document: result.document};
  } finally {
    await instance.stop();
  }
}

/** The catalogs a preview or a publish hands: the packed one's files, or none (task-22.3 decision 3). */
const catalogsOf = files => (files ? [files] : []);

/**
 * Preview, then publish, one app under `--publish` (task-13.6 decisions 7 to 9): the reason it is
 * left out, or null once the marketplace took it. The preview runs only for a card that requires
 * sign-in, with the credential `previewCredential` obtains, its document held in memory and handed
 * to publish; for any other card the marketplace captures the preview itself. The publish always
 * names the launched agent's card, and hands its catalog's files, or nothing packed.
 */
async function publishApp(entry, files, {marketplace, publisher, token}, mode) {
  let card;
  try {
    card = await readLiveCard(entry.cardUrl);
  } catch (err) {
    return `its card could not be read: ${err.message}`;
  }
  let captured;
  if (asksSignIn(card)) {
    const {document, reason} = await capturePreview(
      entry,
      card,
      files,
      {marketplace, publisher},
      mode,
    );
    if (reason) return reason;
    captured = document;
  }
  const answer = await publish({
    marketplace,
    token,
    appId: entry.id,
    cardUrl: entry.cardUrl,
    catalogs: catalogsOf(files),
    ...(captured ? {preview: captured} : {}),
  });
  if (!answer.ok) return `the marketplace refused it:${indented(answer.findings)}`;
  log(answer.summary);
  for (const note of answer.notes) log(`${entry.id}: ${note}`);
  return null;
}

/** The dev publisher, established before any publish; null when the marketplace path cannot run. */
async function devPublisher(marketplace, publisherFile) {
  const established = await establishPublisher({
    marketplace,
    path: publisherFile,
    api: {claim, publisherOf: publisherOfToken},
    read: readPublisherFile,
    write: writePublisherFile,
  });
  if (!established.ok) {
    log(`${established.words} · the apps run, not installed`);
    return null;
  }
  log(
    established.claimed === 'again'
      ? `claimed ${DEV_PUBLISHER} again at ${marketplace}: it no longer knew the token in ${publisherFile}`
      : established.claimed
        ? `claimed ${DEV_PUBLISHER} at ${marketplace}, its token kept in ${publisherFile}`
        : `publishing as ${DEV_PUBLISHER} to ${marketplace}`,
  );
  return established.record;
}

/**
 * Build, pack, install and reconcile (decisions 5 to 9). Only the apps with a catalog package are
 * built and packed; the others are installed from their card URL alone (task-22.3 decision 3).
 * Every failure is reported by name with its reason and leaves that app out; the reconcile then
 * takes out any install of it an earlier launch left behind. `marketplace`, under `--publish`, is
 * where each app is published before it is installed from there by id (task-13.6), as the dev
 * publisher held in `publisherFile`.
 */
async function installLaunch(
  selected,
  running,
  registry,
  agentsDir,
  {marketplace, publisherFile, leaveUninstalled},
  mode,
) {
  const failed = new Map();
  const leftUninstalled = [];
  const report = (id, reason) => {
    failed.set(id, reason);
    log(`${id} left out — ${reason}`);
  };

  const orchestratorUp = waitFor(
    () => cardAnswers(`${registry.url}/.well-known/agent-card.json`),
    ORCHESTRATOR_TIMEOUT_MS,
  );
  const marketplaceUp =
    marketplace && waitFor(() => cardAnswers(`${marketplace}/index.json`), ORCHESTRATOR_TIMEOUT_MS);

  const withCatalog = selected.filter(e => e.catalogPackage);
  if (withCatalog.length) {
    log(`building ${withCatalog.map(e => e.catalogPackage).join(', ')}…`);
    for (const [id, reason] of await buildCatalogs(agentsDir, withCatalog)) report(id, reason);
  }
  /** Each app still in the launch, with its packed catalog's files, or null when it has none. */
  const packed = new Map();
  for (const entry of selected.filter(e => !failed.has(e.id))) {
    if (!entry.catalogPackage) {
      packed.set(entry.id, null);
      continue;
    }
    const {files, reason} = await packCatalog(entry);
    if (reason) report(entry.id, reason);
    else packed.set(entry.id, files);
  }

  if (!(await orchestratorUp)) {
    log(
      `no orchestrator answered at ${registry.url} in ${ORCHESTRATOR_TIMEOUT_MS / 1000} s · the apps run, not installed`,
    );
    return;
  }
  await registry.readToken();

  let publisher = null;
  if (marketplace) {
    if (!(await marketplaceUp)) {
      log(
        `no marketplace answered at ${marketplace} in ${ORCHESTRATOR_TIMEOUT_MS / 1000} s · the apps run, not installed`,
      );
      return;
    }
    publisher = await devPublisher(marketplace, publisherFile);
    if (!publisher) return;
  }

  const installed = [];
  const published = [];
  await Promise.all(
    [...packed].map(async ([id, files]) => {
      const {entry, ready} = running.get(id);
      const notUp = await ready;
      if (notUp) return report(id, notUp);
      if (publisher) {
        const notPublished = await publishApp(entry, files, publisher, mode);
        if (notPublished) return report(id, notPublished);
        published.push(id);
        if (leaveUninstalled.includes(id)) {
          leftUninstalled.push(id);
          return log(`${id} published, left uninstalled (--leave-uninstalled)`);
        }
      }
      let answer;
      try {
        answer = await registry.install(
          publisher ? installByIdBody(id) : installBody(id, entry.cardUrl, files),
        );
      } catch (err) {
        if (err instanceof CannotWrite) throw err;
        return report(id, `the install did not complete: ${err.message}`);
      }
      if (!answer.ok) {
        return report(
          id,
          `the orchestrator refused it:${answer.findings.map(f => `\n    ${f}`).join('')}`,
        );
      }
      installed.push(id);
      log(answer.summary ?? `installed ${id}`);
      for (const note of answer.notes ?? []) log(`${id}: ${note}`);
    }),
  );

  const uninstalled = [];
  const records = await registry.installed();
  for (const id of appsToUninstall({
    installedIds: records.map(record => record.id),
    roster: ROSTER,
    launchedIds: installed,
  })) {
    const answer = await registry.uninstall(id);
    if (!answer.ok) {
      log(`could not uninstall ${id}:${answer.findings.map(f => `\n    ${f}`).join('')}`);
      continue;
    }
    uninstalled.push(id);
    log(
      `uninstalled ${id} — ${
        failed.has(id)
          ? 'it failed this launch'
          : leftUninstalled.includes(id)
            ? 'left uninstalled this launch'
            : 'not in this launch'
      }`,
    );
  }

  if (publisher) {
    const listed = await listPublished({
      marketplace: publisher.marketplace,
      publisher: publisher.publisher,
    });
    if (!listed.ok) log(`the notices could not be read:${indented(listed.findings)}`);
    else for (const notice of noticesLeft(listed.notices, published)) log(describeNotice(notice));
  }

  const parts = [`installed ${installed.length ? installed.sort().join(', ') : 'nothing'}`];
  if (publisher)
    parts.unshift(`published ${published.length ? published.sort().join(', ') : 'nothing'}`);
  if (leftUninstalled.length) parts.push(`left uninstalled ${leftUninstalled.sort().join(', ')}`);
  if (failed.size) parts.push(`left out ${[...failed.keys()].sort().join(', ')}`);
  if (uninstalled.length) parts.push(`uninstalled ${uninstalled.sort().join(', ')}`);
  log(parts.join(' · '));
}

/**
 * The listing (decision 11), each app with what it runs under the mode (task-22.3 decision 8). Under
 * `--publish` it also names the marketplace, the dev publisher's file as it stands, and what each
 * sign-in app's preview signs in with — read from disk, nothing contacted, the exit code unchanged
 * (task-13.6 decision 13) — and, under `--mode live`, that a kit agent does so on a deterministic
 * instance (task-13.7 decision 8).
 */
function printListing({dir, source}, {tier, entries, fatal}, publishing, mode) {
  console.log(`agents dir: ${dir} (${source})`);
  console.log(`tier: ${tier}`);
  if (publishing) {
    console.log(`marketplace: ${publishing.marketplace}`);
    console.log(publisherLine(publishing.known, publishing.publisherFile));
    if (publishing.leaveUninstalled.length)
      console.log(`left uninstalled: ${publishing.leaveUninstalled.join(', ')}`);
  }
  const rows = entries.map(e => [
    e.id,
    e.folder,
    String(e.port),
    runsWords(e, mode),
    ...(publishing ? [previewWords(e, mode)] : []),
    e.ok ? 'ok' : `skipped: ${e.reason}`,
  ]);
  if (!rows.length) console.log('  no apps in this tier');
  const widths = (rows[0] ?? []).map((_, n) => Math.max(...rows.map(r => r[n].length), 0));
  for (const row of rows) {
    const cells = row.map((cell, n) =>
      n === row.length - 1 ? cell : n === 2 ? cell.padStart(widths[n]) : cell.padEnd(widths[n]),
    );
    console.log(`  ${cells.join('  ')}`);
  }
  for (const problem of fatal) console.log(`fatal: ${problem}`);
}

async function main() {
  const {
    tier,
    mode,
    only,
    then,
    agentsDir,
    list,
    install,
    publish: toMarketplace,
    agentState,
    publisherFile = PUBLISHER_FILE,
    leaveUninstalled = [],
  } = parse();
  const orchestrator = orchestratorOf({env: process.env, orchestratorDir: ORCHESTRATOR_DIR});
  const marketplace = toMarketplace ? orchestrator.marketplaceUrl : null;

  const resolved = resolveAgentsDir({
    flag: agentsDir,
    env: process.env.A2UIVERSE_AGENTS_DIR,
    repoRoot: REPO_ROOT,
  });
  if (!existsSync(resolved.dir)) {
    fail(
      `agents dir not found at ${resolved.dir} (${resolved.source}). ` +
        'Pass --agents-dir or set A2UIVERSE_AGENTS_DIR to the a2uiverse-apps checkout.',
    );
  }

  const publicUrls = publicUrlsOf(process.env.A2UIVERSE_PUBLIC_URL);
  if (publicUrls.error) fail(publicUrls.error);

  const plan = planLaunch({
    roster: ROSTER,
    tier,
    only,
    leaveUninstalled,
    agentsDir: resolved.dir,
    exists: existsSync,
  });

  if (list) {
    const publishing = marketplace && {
      marketplace,
      publisherFile,
      known: publisherState(await readPublisherFile(publisherFile), marketplace, publisherFile),
      leaveUninstalled,
    };
    printListing(resolved, plan, publishing, mode);
    process.exit(plan.fatal.length ? 2 : 0);
  }

  log(`agents dir ${resolved.dir} (${resolved.source})`);
  for (const entry of plan.entries.filter(e => !e.ok)) log(`skipping ${entry.id}: ${entry.reason}`);
  if (plan.fatal.length) {
    for (const problem of plan.fatal) log(problem);
    process.exit(2);
  }
  const {selected} = plan;
  if (!selected.length) fail(`no launchable apps in the ${tier} tier`);

  log(launchLine(selected, mode, tier));
  if (publicUrls.pattern) log(`sign-in pages at ${publicUrls.pattern} (A2UIVERSE_PUBLIC_URL)`);
  if (agentState) log(`sign-in stores under ${agentState} (--agent-state)`);
  if (marketplace)
    log(`publishing to ${marketplace} as ${DEV_PUBLISHER}, installing from there (--publish)`);
  if (marketplace && publisherFile !== PUBLISHER_FILE)
    log(`the dev publisher kept in ${publisherFile} (--publisher-file)`);
  if (leaveUninstalled.length)
    log(`${leaveUninstalled.join(', ')} published and left uninstalled (--leave-uninstalled)`);
  const running = new Map(
    selected.map((entry, i) => [
      entry.id,
      start(entry, mode, COLORS[i % COLORS.length], publicUrls.of(entry.port), agentState),
    ]),
  );

  /**
   * Ctrl-C tears the whole launch down — each agent's process group, and the platform if we
   * started it. Each agent runs in a group of its own, apart from the terminal's, so the launcher
   * stops every group itself, and again as it exits, whatever ends it.
   */
  let platform = null;
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    const instances = [...previewInstances];
    for (const {child} of [...running.values(), ...instances]) stopGroup(child);
    platform?.kill('SIGINT');
    await Promise.all([...running.values(), ...instances].map(r => r.exited));
    await Promise.all(instances.map(i => rm(i.stateDir, {recursive: true, force: true})));
    process.exit();
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  process.on('SIGHUP', stop);
  process.on('exit', () => {
    for (const {child} of [...running.values(), ...previewInstances]) stopGroup(child);
  });

  if (then) {
    platform = spawn(then, {cwd: REPO_ROOT, shell: true, stdio: 'inherit'});
    platform.on('exit', code => {
      process.exitCode = code ?? 0;
      stop();
    });
  }

  if (!install) {
    log('--no-install · the apps run, not installed');
    await new Promise(() => {});
  }

  const registry = new Registry(orchestrator);
  try {
    await installLaunch(
      selected,
      running,
      registry,
      resolved.dir,
      {marketplace, publisherFile, leaveUninstalled},
      mode,
    );
  } catch (err) {
    log(err instanceof CannotWrite ? err.message : `installing stopped: ${err.message}`);
  }
  await new Promise(() => {});
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
