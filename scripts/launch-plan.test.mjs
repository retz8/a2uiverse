import assert from 'node:assert/strict';
import {join} from 'node:path';
import {test} from 'node:test';

import {DEFAULT_TIER, ROSTER, TRAVEL_TIER} from './dev-roster.mjs';
import {
  KIT_START,
  MODES,
  agentCommand,
  appsToUninstall,
  cardUrlOf,
  isKitAgent,
  launchLine,
  parseLaunchArgs,
  planLaunch,
  previewCommandOf,
  previewInstanceCommand,
  publicUrlsOf,
  resolveAgentsDir,
  runsWords,
  tiersOf,
} from './launch-plan.mjs';

const CHECKOUT = '/apps';

/** A checkout holding every roster app whole, less the paths `missing` names. */
const checkout =
  (missing = []) =>
  path =>
    path.startsWith(CHECKOUT) && !missing.some(gone => path.startsWith(join(CHECKOUT, gone)));

const plan = ({roster = ROSTER, tier = DEFAULT_TIER, only = null, missing} = {}) =>
  planLaunch({roster, tier, only, agentsDir: CHECKOUT, exists: checkout(missing)});

const ids = entries => entries.map(entry => entry.id);

test('the kit mode vocabulary is the three the entrypoint accepts', () => {
  assert.deepEqual(MODES, ['deterministic', 'stub', 'live']);
});

test('resolveAgentsDir prefers the flag, then the env, then the sibling default', () => {
  const repoRoot = '/repo/a2uiverse';
  assert.deepEqual(resolveAgentsDir({flag: '/from/flag', env: '/from/env', repoRoot}), {
    dir: '/from/flag',
    source: '--agents-dir',
  });
  assert.deepEqual(resolveAgentsDir({flag: undefined, env: '/from/env', repoRoot}), {
    dir: '/from/env',
    source: 'A2UIVERSE_AGENTS_DIR',
  });
  assert.deepEqual(resolveAgentsDir({flag: undefined, env: undefined, repoRoot}), {
    dir: '/repo/a2uiverse-apps',
    source: 'default',
  });
});

test('the roster: the five vendor apps in the default tier, the three stores in the mock tier, Weathervane and Shelfmark in the long-tail tier, Florin, Redletter and Gazetteer in the travel tier', () => {
  assert.deepEqual(tiersOf(ROSTER), ['default', 'mocks', 'long-tail', 'travel']);
  assert.deepEqual(ids(ROSTER.filter(e => e.tier === 'default')), [
    'github',
    'gmail',
    'calendar',
    'circleci',
    'linear',
  ]);
  assert.deepEqual(ids(ROSTER.filter(e => e.tier === 'mocks')), ['shop-a', 'shop-b', 'shop-c']);
  assert.deepEqual(ids(ROSTER.filter(e => e.tier === 'long-tail')), ['weather', 'books']);
  assert.deepEqual(ids(ROSTER.filter(e => e.tier === 'travel')), ['rates', 'holidays', 'places']);
});

test('the roster: one id per app and one port per app, across every tier', () => {
  assert.equal(new Set(ids(ROSTER)).size, ROSTER.length);
  assert.equal(new Set(ROSTER.map(e => e.port)).size, ROSTER.length);
});

test("the roster: an app's tier is the group folder it sits in, default or travel at the top (task-22.3 decision 4, task-23.2 decision 4)", () => {
  for (const {id, folder, tier} of ROSTER) {
    const [group, ...rest] = folder.split('/');
    if (rest.length) assert.equal(tier, group, id);
    else assert.ok([DEFAULT_TIER, TRAVEL_TIER].includes(tier), id);
  }
});

test('the roster: the ten kit agents say nothing of how they start; Shop C, Weathervane and Shelfmark name their commands (task-22.3 decisions 2 and 5)', () => {
  assert.deepEqual(ids(ROSTER.filter(isKitAgent)), [
    'github',
    'gmail',
    'calendar',
    'circleci',
    'linear',
    'shop-a',
    'shop-b',
    'rates',
    'holidays',
    'places',
  ]);
  assert.deepEqual(
    ROSTER.filter(entry => !isKitAgent(entry)).map(({id, folder, tier, port}) => ({
      id,
      folder,
      tier,
      port,
    })),
    [
      {id: 'shop-c', folder: 'mocks/shop-c', tier: 'mocks', port: 12003},
      {id: 'weather', folder: 'long-tail/weather', tier: 'long-tail', port: 13001},
      {id: 'books', folder: 'long-tail/books', tier: 'long-tail', port: 13002},
    ],
  );
});

test('every roster command fills every slot, under every mode, with and without the options', () => {
  const options = [{}, {publicUrl: 'https://tunnel.example', agentState: '/tmp/agents'}];
  for (const entry of ROSTER) {
    for (const mode of MODES) {
      for (const option of options) {
        for (const word of agentCommand(entry, mode, option)) assert.doesNotMatch(word, /[{}]/);
      }
    }
    if (entry.previewCommand) {
      for (const word of previewCommandOf(entry)) assert.doesNotMatch(word, /[{}]/);
    }
  }
});

test('every roster tier launches whole from a whole checkout', () => {
  for (const tier of tiersOf(ROSTER)) {
    const {fatal, entries, selected} = plan({tier});
    assert.deepEqual(fatal, []);
    assert.deepEqual(ids(selected), ids(entries));
  }
});

test('the default tier runs the vendor apps alone; the mock tier the three stores alone; the long-tail tier Weathervane and Shelfmark alone; the travel tier Florin, Redletter and Gazetteer alone', () => {
  assert.deepEqual(ids(plan().selected), ['github', 'gmail', 'calendar', 'circleci', 'linear']);
  assert.deepEqual(ids(plan({tier: 'mocks'}).selected), ['shop-a', 'shop-b', 'shop-c']);
  assert.deepEqual(ids(plan({tier: 'long-tail'}).selected), ['weather', 'books']);
  assert.deepEqual(ids(plan({tier: 'travel'}).selected), ['rates', 'holidays', 'places']);
});

test('an entry is placed by the convention: its agent, its catalog package, its card URL', () => {
  const [shopA] = plan({tier: 'mocks'}).selected;
  assert.equal(shopA.agentDir, '/apps/mocks/shop-a/agent');
  assert.equal(shopA.catalogDir, '/apps/mocks/shop-a/shop-a-catalog');
  assert.equal(shopA.catalogPackage, 'shop-a-catalog');
  assert.equal(shopA.cardUrl, 'http://localhost:12001/.well-known/agent-card.json');
  assert.equal(cardUrlOf(11001), 'http://localhost:11001/.well-known/agent-card.json');
});

test('an entry that is not a kit agent is placed in its agent folder, with no catalog unless it names one (task-22.3 decisions 3 and 7)', () => {
  const shopC = plan({tier: 'mocks'}).selected.find(e => e.id === 'shop-c');
  assert.equal(shopC.agentDir, '/apps/mocks/shop-c/agent');
  assert.equal(shopC.catalogPackage, null);
  assert.equal(shopC.catalogDir, null);
  assert.equal(shopC.cardUrl, 'http://localhost:12003/.well-known/agent-card.json');
  const books = plan({tier: 'long-tail'}).selected.find(e => e.id === 'books');
  assert.equal(books.agentDir, '/apps/long-tail/books/agent');
  assert.equal(books.catalogPackage, 'books-catalog');
  assert.equal(books.catalogDir, '/apps/long-tail/books/books-catalog');
  assert.equal(books.cardUrl, 'http://localhost:13002/.well-known/agent-card.json');
});

test('an entry that is not a kit agent launches with no project file of the kit; its folder, its agent folder and a catalog it names are checked (task-22.3 decision 7)', () => {
  const noProject = path => path.startsWith(CHECKOUT) && !path.endsWith('pyproject.toml');
  const {selected} = planLaunch({
    roster: ROSTER,
    tier: 'mocks',
    agentsDir: CHECKOUT,
    exists: noProject,
  });
  assert.deepEqual(ids(selected), ['shop-c']);
  const cases = [
    ['mocks/shop-c', 'no mocks/shop-c/ in the checkout'],
    ['mocks/shop-c/agent', 'no mocks/shop-c/agent/ in the checkout'],
  ];
  for (const [missing, reason] of cases) {
    const shopC = plan({tier: 'mocks', missing: [missing]}).entries.find(e => e.id === 'shop-c');
    assert.equal(shopC.ok, false);
    assert.equal(shopC.reason, reason);
  }
  const books = plan({tier: 'long-tail', missing: ['long-tail/books/books-catalog']}).entries.find(
    e => e.id === 'books',
  );
  assert.equal(books.ok, false);
  assert.equal(books.reason, 'no long-tail/books/books-catalog/package.json');
});

test("an entry's start command is filled: Shop C takes its public address and state directory when the launch has them, Weathervane and Shelfmark nothing more, none the mode (task-22.3 decisions 2, 6 and 8)", () => {
  const [shopC, weather, books] = ROSTER.filter(entry => !isKitAgent(entry));
  for (const mode of MODES) {
    assert.deepEqual(agentCommand(shopC, mode), [
      'go',
      'run',
      '.',
      '--host',
      'localhost',
      '--port',
      '12003',
    ]);
    assert.deepEqual(
      agentCommand(shopC, mode, {
        publicUrl: 'https://tunnel-12003.example',
        agentState: '/tmp/agents',
      }),
      [
        'go',
        'run',
        '.',
        '--host',
        'localhost',
        '--port',
        '12003',
        '--public-url',
        'https://tunnel-12003.example',
        '--state-dir',
        join('/tmp/agents', 'shop-c'),
      ],
    );
    assert.deepEqual(
      agentCommand(weather, mode, {
        publicUrl: 'https://tunnel-13001.example',
        agentState: '/tmp/agents',
      }),
      ['uv', 'run', 'weathervane', '--host', 'localhost', '--port', '13001'],
    );
    assert.deepEqual(
      agentCommand(books, mode, {
        publicUrl: 'https://tunnel-13002.example',
        agentState: '/tmp/agents',
      }),
      ['pnpm', 'start', '--host', 'localhost', '--port', '13002'],
    );
  }
});

test("the kit's command is the default of the same mechanism, the mode filled for a kit agent alone", () => {
  assert.deepEqual(KIT_START.command, [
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
  ]);
  const naming = {id: 'x', port: 13009, start: {command: ['x', '--mode', '{mode}']}};
  assert.throws(() => agentCommand(naming, 'live'), /x's command leaves \{mode\} unfilled/);
});

test("Shop C's preview credential is its store's token command as the trade member, against the store the launcher started (task-22.3 decision 9)", () => {
  const shopC = ROSTER.find(entry => entry.id === 'shop-c');
  assert.deepEqual(previewCommandOf(shopC), [
    'go',
    'run',
    '.',
    'token',
    '--member',
    'mara',
    '--url',
    'http://localhost:12003',
  ]);
});

test('what each app runs: a kit agent the launch mode, Weathervane and Shelfmark live whatever the mode, Shop C the same under every mode (task-22.3 decision 8)', () => {
  const byId = id => ROSTER.find(entry => entry.id === id);
  assert.equal(runsWords(byId('shop-a'), 'stub'), 'stub');
  assert.equal(runsWords(byId('weather'), 'deterministic'), 'live whatever the mode');
  assert.equal(runsWords(byId('books'), 'live'), 'live whatever the mode');
  assert.equal(runsWords(byId('shop-c'), 'live'), 'the same under every mode');
  const selected = plan({tier: 'mocks,long-tail'}).selected;
  assert.equal(
    launchLine(selected, 'deterministic', 'mocks,long-tail'),
    'shop-a, shop-b in deterministic mode · shop-c the same under every mode · weather live whatever the mode · books live whatever the mode (mocks,long-tail tier)',
  );
  assert.equal(
    launchLine(plan({tier: 'long-tail'}).selected, 'stub', 'long-tail'),
    'weather live whatever the mode · books live whatever the mode (long-tail tier)',
  );
  assert.equal(
    launchLine(plan().selected, 'live', 'default'),
    'github, gmail, calendar, circleci, linear in live mode (default tier)',
  );
});

test('several tiers joined by commas launch together, --only narrowing across them', () => {
  const both = plan({tier: 'default,mocks'});
  assert.deepEqual(both.fatal, []);
  assert.deepEqual(ids(both.selected), [
    'github',
    'gmail',
    'calendar',
    'circleci',
    'linear',
    'shop-a',
    'shop-b',
    'shop-c',
  ]);
  assert.deepEqual(ids(plan({tier: 'mocks, default', only: ['linear', 'shop-a']}).selected), [
    'linear',
    'shop-a',
  ]);
});

test('an unknown tier stops the launch, naming the tiers there are', () => {
  const unknown =
    "unknown --tier 'staging' (expected default | mocks | long-tail | travel, or several joined by commas)";
  const {fatal, selected} = plan({tier: 'staging'});
  assert.deepEqual(selected, []);
  assert.deepEqual(fatal, [unknown]);
  assert.deepEqual(plan({tier: 'default,staging'}).fatal, [
    "unknown --tier 'default,staging' (expected default | mocks | long-tail | travel, or several joined by commas)",
  ]);
});

test('an entry missing from the checkout is skipped and named; the rest launch', () => {
  const cases = [
    ['linear', 'no linear/ in the checkout'],
    ['linear/agent', 'no linear/agent/pyproject.toml'],
    ['linear/linear-catalog', 'no linear/linear-catalog/package.json'],
  ];
  for (const [missing, reason] of cases) {
    const {fatal, entries, selected} = plan({missing: [missing]});
    assert.deepEqual(fatal, []);
    assert.deepEqual(ids(selected), ['github', 'gmail', 'calendar', 'circleci']);
    const linear = entries.find(e => e.id === 'linear');
    assert.equal(linear.ok, false);
    assert.equal(linear.reason, reason);
  }
});

test('--only narrows inside the tier', () => {
  const {fatal, selected} = plan({only: ['gmail', 'github']});
  assert.deepEqual(fatal, []);
  assert.deepEqual(ids(selected), ['github', 'gmail']);
});

test('--only naming an app outside the tier stops the launch', () => {
  assert.deepEqual(plan({only: ['github', 'shop-a']}).fatal, [
    'unknown app id in --only for the default tier: shop-a',
  ]);
  assert.deepEqual(plan({tier: 'mocks', only: ['nope', 'github']}).fatal, [
    'unknown app ids in --only for the mocks tier: nope, github',
  ]);
});

test('--only naming a skipped entry stops the launch; a skipped entry it does not name does not', () => {
  assert.deepEqual(plan({only: ['linear'], missing: ['linear']}).fatal, [
    '--only names linear, which cannot be launched: no linear/ in the checkout',
  ]);
  const {fatal, selected} = plan({only: ['github'], missing: ['linear']});
  assert.deepEqual(fatal, []);
  assert.deepEqual(ids(selected), ['github']);
});

test('two entries of the tier on one port stop the launch, even when --only picks one of them', () => {
  const roster = [
    {id: 'a', folder: 'a', tier: 'default', port: 11001},
    {id: 'b', folder: 'b', tier: 'default', port: 11001},
    {id: 'c', folder: 'c', tier: 'other', port: 11001},
  ];
  assert.deepEqual(plan({roster, only: ['a']}).fatal, ['port 11001 is claimed by a and b']);
  assert.deepEqual(plan({roster, tier: 'other'}).fatal, []);
});

test('the reconcile takes out the other tier, what --only left out, and what failed', () => {
  const installedIds = ['github', 'gmail', 'linear', 'shop-a', 'shop-b'];
  assert.deepEqual(
    appsToUninstall({
      installedIds,
      roster: ROSTER,
      launchedIds: ['github', 'gmail', 'linear', 'shop-a', 'shop-b'],
    }),
    [],
  );
  assert.deepEqual(
    appsToUninstall({installedIds, roster: ROSTER, launchedIds: ['shop-a', 'shop-b']}),
    ['github', 'gmail', 'linear'],
  );
  assert.deepEqual(
    appsToUninstall({installedIds, roster: ROSTER, launchedIds: ['github', 'gmail']}),
    ['linear', 'shop-a', 'shop-b'],
  );
});

test('the reconcile takes out Shop C, Weathervane and Shelfmark from a launch that does not run them, an install by hand included (task-22.3 decision 11)', () => {
  assert.deepEqual(
    appsToUninstall({
      installedIds: ['github', 'shop-c', 'weather', 'books'],
      roster: ROSTER,
      launchedIds: ['github'],
    }),
    ['shop-c', 'weather', 'books'],
  );
});

test('the reconcile leaves alone an installed app the roster does not name', () => {
  assert.deepEqual(
    appsToUninstall({
      installedIds: ['hello-agent', 'github', 'gmail'],
      roster: ROSTER,
      launchedIds: ['github'],
    }),
    ['gmail'],
  );
});

const parseArgsOf = args => parseLaunchArgs(args, {defaultTier: DEFAULT_TIER});

test('a launch installs unless --no-install says otherwise', () => {
  assert.equal(parseArgsOf([]).install, true);
  assert.equal(parseArgsOf(['--no-install']).install, false);
  assert.equal(parseArgsOf(['--tier', 'mocks', '--no-install']).install, false);
});

test('parseLaunchArgs defaults to the default tier in deterministic mode, splitting --only', () => {
  assert.deepEqual(parseArgsOf(['--only', 'github, gmail,']), {
    tier: DEFAULT_TIER,
    mode: 'deterministic',
    only: ['github', 'gmail'],
    then: undefined,
    agentsDir: undefined,
    list: false,
    install: true,
    publish: false,
  });
});

test('parseLaunchArgs names an unknown mode as the error that stops the launch', () => {
  assert.deepEqual(parseArgsOf(['--mode', 'replay']), {
    error: "unknown --mode 'replay' (expected deterministic | stub | live)",
  });
});

test('--publish installs from the marketplace, in every mode (task-13.6 decision 1, task-13.7 decision 8)', () => {
  for (const mode of ['deterministic', 'stub', 'live']) {
    const parsed = parseArgsOf(['--publish', '--mode', mode]);
    assert.equal(parsed.publish, true);
    assert.equal(parsed.install, true);
  }
  assert.equal(parseArgsOf(['--publish', '--list']).publish, true);
});

test('--publish is a usage error beside --no-install (task-13.6 decision 1)', () => {
  assert.match(parseArgsOf(['--publish', '--no-install']).error, /--no-install installs nothing/);
});

test('a preview instance is the checkout in deterministic mode on its own ports and store, with no public address (task-13.7 decision 8, task 20.9)', () => {
  assert.deepEqual(previewInstanceCommand(53117, 53118, '/tmp/a2uiverse-preview-github-x'), [
    'uv',
    'run',
    'python',
    '-m',
    'app',
    '--mode',
    'deterministic',
    '--host',
    'localhost',
    '--port',
    '53117',
    '--grpc-port',
    '53118',
    '--state-dir',
    '/tmp/a2uiverse-preview-github-x',
  ]);
});

test('publicUrlsOf fills each agent its own port from the pattern, and is off when unset', () => {
  const urls = publicUrlsOf('https://abc-{port}.asse.devtunnels.ms');
  assert.equal(urls.of(11001), 'https://abc-11001.asse.devtunnels.ms');
  assert.equal(urls.of(12002), 'https://abc-12002.asse.devtunnels.ms');
  assert.equal(publicUrlsOf(undefined).of(11001), null);
  assert.equal(publicUrlsOf('').of(11001), null);
});

test('publicUrlsOf refuses a pattern with no port slot, or not on http(s)', () => {
  assert.match(publicUrlsOf('https://abc.asse.devtunnels.ms').error, /\{port\}/);
  assert.match(publicUrlsOf('abc-{port}.devtunnels.ms').error, /http/);
});

test('--publisher-file keeps the dev publisher in that file; unset, the launcher keeps its own (task-14.10 decision 4)', () => {
  const parsed = parseLaunchArgs(['--publish', '--publisher-file', 'scratch/publisher.json'], {
    defaultTier: DEFAULT_TIER,
  });
  assert.equal(parsed.publisherFile, join(process.cwd(), 'scratch/publisher.json'));
  assert.equal(
    parseLaunchArgs(['--publish'], {defaultTier: DEFAULT_TIER}).publisherFile,
    undefined,
  );
});

test('--agent-state gives each agent a sign-in store of its own under the folder; unset, the agent keeps its own (task-12.13 decision 55)', () => {
  const parsed = parseLaunchArgs(['--agent-state', 'scratch/agents'], {defaultTier: DEFAULT_TIER});
  assert.equal(parsed.agentState, join(process.cwd(), 'scratch/agents'));
  assert.equal(parseLaunchArgs([], {defaultTier: DEFAULT_TIER}).agentState, undefined);
  const github = {id: 'github', port: 11001};
  assert.deepEqual(agentCommand(github, 'deterministic', {agentState: '/tmp/agents'}), [
    'uv',
    'run',
    'python',
    '-m',
    'app',
    '--mode',
    'deterministic',
    '--host',
    'localhost',
    '--port',
    '11001',
    '--state-dir',
    join('/tmp/agents', 'github'),
  ]);
  assert.deepEqual(agentCommand(github, 'live', {publicUrl: 'https://tunnel-11001.example'}), [
    'uv',
    'run',
    'python',
    '-m',
    'app',
    '--mode',
    'live',
    '--host',
    'localhost',
    '--port',
    '11001',
    '--public-url',
    'https://tunnel-11001.example',
  ]);
});

test('--leave-uninstalled names apps --publish publishes and leaves uninstalled; without --publish it is a usage error (task-15.10 decision 2)', () => {
  assert.deepEqual(
    parseArgsOf(['--publish', '--leave-uninstalled', 'calendar, shop-b,']).leaveUninstalled,
    ['calendar', 'shop-b'],
  );
  assert.equal(parseArgsOf(['--publish']).leaveUninstalled, undefined);
  assert.match(parseArgsOf(['--leave-uninstalled', 'shop-b']).error, /needs --publish/);
});

test('--leave-uninstalled naming an app the launch does not run stops it (task-15.10 decision 2)', () => {
  const ok = planLaunch({
    roster: ROSTER,
    tier: 'default,mocks',
    only: ['github', 'shop-b'],
    leaveUninstalled: ['shop-b'],
    agentsDir: CHECKOUT,
    exists: checkout(),
  });
  assert.deepEqual(ok.fatal, []);
  const stopped = planLaunch({
    roster: ROSTER,
    tier: 'default,mocks',
    only: ['github'],
    leaveUninstalled: ['shop-b', 'nowhere'],
    agentsDir: CHECKOUT,
    exists: checkout(),
  });
  assert.deepEqual(stopped.fatal, [
    '--leave-uninstalled names shop-b, nowhere, which this launch does not run',
  ]);
});
