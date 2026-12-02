/**
 * The launcher's plan, pure over the roster and what the checkout holds: which apps a launch runs,
 * which roster entries it skips and why, whether the launch can be trusted to run at all, and — once
 * it has run — which installed apps the reconcile takes out.
 *
 * The rule it encodes is the one the launcher always had — degrade when an app cannot run, stop
 * when the run cannot be trusted (task-11.6 decision 11). An entry missing from the checkout is
 * skipped and named, the rest launch; an unknown tier or `--only` id, `--only` naming a skipped
 * entry, or two entries of the tier on one port stops the launch: a smaller set is honest, a set
 * that is not what was asked for, or whose ids do not map to distinct processes, is not.
 */
import {join, resolve} from 'node:path';
import {parseArgs} from 'node:util';

/** The kit's mode vocabulary (`a2ui_agent_kit.modes`). Fixed-size, so it stays a literal here. */
export const MODES = ['deterministic', 'stub', 'live'];

/**
 * How a kit agent starts: the default of a roster entry's `start` (task-22.3 decision 2). `command`
 * always runs; `publicUrl` is added when the launch has a public address pattern, `stateDir` when it
 * names a folder for the agents' state. The slots are `{host}`, `{port}`, `{publicUrl}` and
 * `{stateDir}`, and `{mode}`, which the launch's mode fills for a kit agent alone (decision 8).
 */
export const KIT_START = {
  command: [
    'uv',
    'run',
    'python',
    '-m',
    'app',
    '--mode',
    '{mode}',
    '--host',
    '{host}',
    '--port',
    '{port}',
  ],
  publicUrl: ['--public-url', '{publicUrl}'],
  stateDir: ['--state-dir', '{stateDir}'],
};

/** A kit agent is an entry that says nothing of how it starts (task-22.3 decision 2). */
export const isKitAgent = entry => !entry.start;

/** Each `{slot}` of each word filled from `values`; a slot with no value is the roster's mistake. */
function fill(words, values, owner) {
  return words.map(word =>
    word.replace(/\{(\w+)\}/g, (slot, name) => {
      if (!(name in values)) throw new Error(`${owner}'s command leaves ${slot} unfilled`);
      return values[name];
    }),
  );
}

/**
 * The launcher's command line: its options, or the error that stops it. `--no-install` starts the
 * agents and neither packs nor installs them, the registry left as it is (task-11.8 decision 5).
 * `--publish` publishes each app to the marketplace and installs it from there by id (task-13.6
 * decision 1): a usage error beside `--no-install`. Beside `--mode live`, whose agents refuse the
 * fake accounts a preview signs in as, each sign-in app is previewed from a deterministic instance
 * (task-13.7 decision 8). `--publisher-file` keeps the dev publisher in a file of the caller's in
 * place of the launcher's own, so a run on a marketplace of its own never touches it (task-14.10
 * decision 4). `--leave-uninstalled` names apps `--publish` publishes and leaves uninstalled, for the
 * store loop to offer (task-15.10 decision 2): a usage error without `--publish`.
 */
export function parseLaunchArgs(args, {defaultTier}) {
  const {values} = parseArgs({
    args,
    options: {
      tier: {type: 'string', default: defaultTier},
      only: {type: 'string'},
      mode: {type: 'string', default: 'deterministic'},
      then: {type: 'string'},
      'agents-dir': {type: 'string'},
      list: {type: 'boolean', default: false},
      'no-install': {type: 'boolean', default: false},
      publish: {type: 'boolean', default: false},
      'agent-state': {type: 'string'},
      'publisher-file': {type: 'string'},
      'leave-uninstalled': {type: 'string'},
    },
    allowPositionals: false,
  });
  // The mode→behavior mapping lives in the kit; only the vocabulary is checked here, so a typo
  // fails now rather than after every agent dies on it.
  if (!MODES.includes(values.mode)) {
    return {error: `unknown --mode '${values.mode}' (expected ${MODES.join(' | ')})`};
  }
  if (values.publish && values['no-install']) {
    return {
      error:
        '--publish installs every app from the marketplace and --no-install installs nothing: pass one',
    };
  }
  if (values['leave-uninstalled'] && !values.publish) {
    return {
      error: '--leave-uninstalled names apps published and left uninstalled: it needs --publish',
    };
  }
  return {
    tier: values.tier,
    mode: values.mode,
    only: idsOf(values.only),
    then: values.then,
    agentsDir: values['agents-dir'],
    list: values.list,
    install: !values['no-install'],
    publish: values.publish,
    // Each agent's sign-in store under this folder, not its own (task-12.13 decision 55).
    ...(values['agent-state'] ? {agentState: resolve(values['agent-state'])} : {}),
    ...(values['publisher-file'] ? {publisherFile: resolve(values['publisher-file'])} : {}),
    ...(values['leave-uninstalled'] ? {leaveUninstalled: idsOf(values['leave-uninstalled'])} : {}),
  };
}

/** A comma-joined list of app ids, or null when there is none. */
const idsOf = list =>
  list
    ? list
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
    : null;

/**
 * The command that starts one agent on `localhost` and its roster port, the program first: its
 * entry's `start`, the kit's by default (task-22.3 decisions 2 and 6). `publicUrl`, when set, is
 * where the browser reaches its sign-in pages; `agentState`, when set, the folder holding each
 * agent's sign-in store, the agent's own under it by its id (task-12.13 decision 55). Each is passed
 * to an agent whose `start` takes it, and the mode to a kit agent alone (task-22.3 decision 8).
 */
export function agentCommand(entry, mode, {publicUrl, agentState} = {}) {
  const start = entry.start ?? KIT_START;
  const values = {
    host: 'localhost',
    port: String(entry.port),
    ...(isKitAgent(entry) ? {mode} : {}),
    ...(publicUrl ? {publicUrl} : {}),
    ...(agentState ? {stateDir: join(agentState, entry.id)} : {}),
  };
  return fill(
    [
      ...start.command,
      ...(publicUrl ? (start.publicUrl ?? []) : []),
      ...(agentState ? (start.stateDir ?? []) : []),
    ],
    values,
    entry.id,
  );
}

/**
 * The command that prints the preview credential of a sign-in app that is not a kit agent, run in
 * its agent's folder against the agent the launcher started (task-22.3 decision 9).
 */
export const previewCommandOf = entry =>
  fill(entry.previewCommand, {host: 'localhost', port: String(entry.port)}, entry.id);

/**
 * Under `--mode live --publish`, the command that starts a kit sign-in app's preview instance
 * (task-13.7 decision 8): the same checkout in deterministic mode on `port`, gRPC on `grpcPort`, its
 * sign-in store in `stateDir`, and no public address, since no browser reaches it. Both ports are
 * its own, apart from the live agent's beside it (task 20.9). The fake accounts sign in there, and
 * one card serves every mode, so its paint is at the live card's version.
 */
export function previewInstanceCommand(port, grpcPort, stateDir) {
  return [
    ...agentCommand({port}, 'deterministic'),
    '--grpc-port',
    String(grpcPort),
    '--state-dir',
    stateDir,
  ];
}

/**
 * What an app runs under the launch's mode (task-22.3 decision 8): a kit agent the mode itself; an
 * agent that is not one is started the same way under every mode, and one that calls a model on
 * every question says so on its entry.
 */
export function runsWords(entry, mode) {
  if (isKitAgent(entry)) return mode;
  return entry.alwaysLive ? 'live whatever the mode' : 'the same under every mode';
}

/** The launch line: the kit agents in the launch's mode, then each other app with what it runs. */
export function launchLine(selected, mode, tier) {
  const kit = selected.filter(isKitAgent);
  const parts = [
    ...(kit.length ? [`${kit.map(e => e.id).join(', ')} in ${mode} mode`] : []),
    ...selected.filter(e => !isKitAgent(e)).map(e => `${e.id} ${runsWords(e, mode)}`),
  ];
  return `${parts.join(' · ')} (${tier} tier)`;
}

/** Where the apps checkout is, and which source said so — echoed on every run and every listing. */
export function resolveAgentsDir({flag, env, repoRoot}) {
  if (flag) return {dir: resolve(flag), source: '--agents-dir'};
  if (env) return {dir: resolve(env), source: 'A2UIVERSE_AGENTS_DIR'};
  return {dir: resolve(repoRoot, '..', 'a2uiverse-apps'), source: 'default'};
}

/**
 * Each agent's public address — where the browser reaches its sign-in pages — from
 * `A2UIVERSE_PUBLIC_URL`, a pattern with a `{port}` slot the agent's roster port fills; unset, every
 * agent stays on `localhost` (task-12.12 decision 2). A pattern the launcher cannot fill stops it.
 */
export function publicUrlsOf(pattern) {
  if (!pattern) return {pattern: null, of: () => null};
  if (!pattern.includes('{port}')) {
    return {error: `A2UIVERSE_PUBLIC_URL '${pattern}' has no {port} slot for each agent's port`};
  }
  if (!/^https?:\/\//.test(pattern)) {
    return {error: `A2UIVERSE_PUBLIC_URL '${pattern}' is not an http(s) address`};
  }
  return {pattern, of: port => pattern.replaceAll('{port}', String(port))};
}

/** The URL the registry fetches an app's card from: its agent, on its roster port. */
export const cardUrlOf = port => `http://localhost:${port}/.well-known/agent-card.json`;

/** The tiers the roster names, in roster order. */
export const tiersOf = roster => [...new Set(roster.map(entry => entry.tier))];

/**
 * An entry's catalog package, a folder of its app folder named as the package (task-22.3 decision
 * 3): a kit agent's `<id>-catalog` by the scaffolder's convention; another agent's the one its
 * `catalog` names, or none.
 */
const catalogPackageOf = entry =>
  isKitAgent(entry) ? `${entry.id}-catalog` : (entry.catalog ?? null);

/**
 * One roster entry against the checkout: where its agent and its catalog package are, or why it
 * cannot launch. `exists` answers for a path, so the plan reads nothing itself. A kit agent needs
 * its agent's project file; another agent only its agent folder, a toolchain it needs left to its
 * start (task-22.3 decision 7).
 */
function placeEntry(entry, agentsDir, exists) {
  const dir = join(agentsDir, entry.folder);
  const agentDir = join(dir, 'agent');
  const catalogPackage = catalogPackageOf(entry);
  const catalogDir = catalogPackage ? join(dir, catalogPackage) : null;
  const placed = {
    ...entry,
    dir,
    agentDir,
    catalogDir,
    catalogPackage,
    cardUrl: cardUrlOf(entry.port),
  };
  if (!exists(dir)) return {...placed, ok: false, reason: `no ${entry.folder}/ in the checkout`};
  if (isKitAgent(entry) && !exists(join(agentDir, 'pyproject.toml'))) {
    return {...placed, ok: false, reason: `no ${entry.folder}/agent/pyproject.toml`};
  }
  if (!isKitAgent(entry) && !exists(agentDir)) {
    return {...placed, ok: false, reason: `no ${entry.folder}/agent/ in the checkout`};
  }
  if (catalogPackage && !exists(join(catalogDir, 'package.json'))) {
    return {...placed, ok: false, reason: `no ${entry.folder}/${catalogPackage}/package.json`};
  }
  return {...placed, ok: true};
}

/**
 * The launch: the entries of the tier — or of several, joined by commas (task-13.8 decision 21) —
 * placed against the checkout, narrowed by `only`, judged. `entries` is every entry of those tiers
 * — what the listing prints; `selected` is what runs. `leaveUninstalled` must name apps that run:
 * an app the launch does not run cannot be published by it (task-15.10 decision 2).
 */
export function planLaunch({roster, tier, only, leaveUninstalled, agentsDir, exists}) {
  const fatal = [];
  const tiers = tiersOf(roster);
  const asked = tier
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);
  if (!asked.length || asked.some(t => !tiers.includes(t))) {
    fatal.push(
      `unknown --tier '${tier}' (expected ${tiers.join(' | ')}, or several joined by commas)`,
    );
    return {tier, entries: [], selected: [], fatal};
  }

  const entries = roster
    .filter(entry => asked.includes(entry.tier))
    .map(entry => placeEntry(entry, agentsDir, exists));
  let selected = entries.filter(entry => entry.ok);

  if (only?.length) {
    const known = new Set(entries.map(entry => entry.id));
    const unknown = only.filter(id => !known.has(id));
    if (unknown.length) {
      fatal.push(
        `unknown app id${unknown.length > 1 ? 's' : ''} in --only for the ${tier} tier: ${unknown.join(', ')}`,
      );
    }
    for (const skipped of entries.filter(entry => !entry.ok && only.includes(entry.id))) {
      fatal.push(`--only names ${skipped.id}, which cannot be launched: ${skipped.reason}`);
    }
    selected = selected.filter(entry => only.includes(entry.id));
  }

  const notRun = (leaveUninstalled ?? []).filter(id => !selected.some(entry => entry.id === id));
  if (notRun.length) {
    fatal.push(`--leave-uninstalled names ${notRun.join(', ')}, which this launch does not run`);
  }

  const byPort = new Map();
  for (const entry of entries)
    byPort.set(entry.port, [...(byPort.get(entry.port) ?? []), entry.id]);
  for (const [port, ids] of byPort) {
    if (ids.length > 1) fatal.push(`port ${port} is claimed by ${ids.join(' and ')}`);
  }

  return {tier, entries, selected, fatal};
}

/**
 * The reconcile (task-11.6 decisions 8 and 9): of the apps the registry holds, the roster apps this
 * launch did not install — another tier's, those `--only` left out, and those that failed — go. An
 * installed app the roster does not name is left alone.
 */
export function appsToUninstall({installedIds, roster, launchedIds}) {
  const rosterIds = new Set(roster.map(entry => entry.id));
  const launched = new Set(launchedIds);
  return installedIds.filter(id => rosterIds.has(id) && !launched.has(id));
}
