/**
 * The launcher's dev roster (task-11.6 decisions 1 to 3): every app the launcher starts from the
 * apps checkout — its id, its folder in the checkout, its tier and its port. A launch runs one tier,
 * or several joined by commas. An app in a group folder is in that group's tier (task-22.3 decision
 * 4); an app at the top of the checkout is in `default`, or in `travel`, the apps that answer a
 * travel question together (task-23.2 decision 4). `long-tail` and `travel` are in no launch that
 * does not name them.
 * The port is fixed here, the number the agent's own default carries, so the card URL the registry
 * stores stays right across restarts; a new app's author picks it at scaffold time and adds the app
 * here. The platform assigns no port: an app installed from outside the checkout is reached at its
 * own card URL.
 *
 * By the scaffolder's convention an app's folder holds its agent in `agent/` and its catalog package
 * in `<id>-catalog/`, the package named after the folder.
 *
 * An entry that says nothing more is a kit agent, started by the kit's command (`KIT_START` in
 * `launch-plan.mjs`). An agent that is not a kit agent names its own (task-22.3 decision 2): `start`
 * holds its `command`, and, where it takes them, the arguments for a public address (`publicUrl`)
 * and a state directory (`stateDir`), each word's `{host}`, `{port}`, `{publicUrl}` and `{stateDir}`
 * filled by the launcher; it runs in `agent/` all the same. Its `catalog` names its catalog package,
 * when it has one (decision 3); `alwaysLive` says it calls a model on every question (decision 8).
 *
 * Under `--publish` an app whose card requires sign-in is previewed with a credential of the
 * launcher's own (task-13.6 decision 8): `previewAs` names the fake account the kit's
 * non-interactive entry signs the preview in as, the account the platform's recorder signs that app
 * in as; `previewKey` is the demo key of an app on an API key, its README's; `previewCommand` is the
 * command, run in `agent/`, that prints the credential of a sign-in app that is not a kit agent
 * (task-22.3 decision 9). `store` says where an agent that is not a kit agent keeps its sign-in
 * store, under its folder, for the secret sweep: its key files and its sign-in file (decision 10).
 */
export const DEFAULT_TIER = 'default';

/** The tier of the apps that answer a travel question together, at the top of the checkout. */
export const TRAVEL_TIER = 'travel';

export const ROSTER = [
  {id: 'github', folder: 'github', tier: DEFAULT_TIER, port: 11001, previewAs: 'retz8'},
  {id: 'gmail', folder: 'gmail', tier: DEFAULT_TIER, port: 11002, previewAs: 'you'},
  {id: 'calendar', folder: 'calendar', tier: DEFAULT_TIER, port: 11003, previewAs: 'you'},
  {id: 'circleci', folder: 'circleci', tier: DEFAULT_TIER, port: 11004, previewAs: 'retz8'},
  {id: 'linear', folder: 'linear', tier: DEFAULT_TIER, port: 11005, previewAs: 'me'},
  {id: 'shop-a', folder: 'mocks/shop-a', tier: 'mocks', port: 12001},
  {
    id: 'shop-b',
    folder: 'mocks/shop-b',
    tier: 'mocks',
    port: 12002,
    previewKey: 'northlight-demo-key-4f7c2a',
  },
  {
    id: 'shop-c',
    folder: 'mocks/shop-c',
    tier: 'mocks',
    port: 12003,
    start: {
      command: ['go', 'run', '.', '--host', '{host}', '--port', '{port}'],
      publicUrl: ['--public-url', '{publicUrl}'],
      stateDir: ['--state-dir', '{stateDir}'],
    },
    previewCommand: [
      'go',
      'run',
      '.',
      'token',
      '--member',
      'mara',
      '--url',
      'http://{host}:{port}',
    ],
    store: {dir: 'agent/.state', keys: ['card-key.pem', 'id-token-key.pem'], signIn: 'signin.json'},
  },
  {
    id: 'weather',
    folder: 'long-tail/weather',
    tier: 'long-tail',
    port: 13001,
    start: {command: ['uv', 'run', 'weathervane', '--host', '{host}', '--port', '{port}']},
    alwaysLive: true,
  },
  {
    id: 'books',
    folder: 'long-tail/books',
    tier: 'long-tail',
    port: 13002,
    start: {command: ['pnpm', 'start', '--host', '{host}', '--port', '{port}']},
    catalog: 'books-catalog',
    alwaysLive: true,
  },
  {id: 'rates', folder: 'rates', tier: TRAVEL_TIER, port: 11007},
  {id: 'holidays', folder: 'holidays', tier: TRAVEL_TIER, port: 11008},
  {id: 'places', folder: 'places', tier: TRAVEL_TIER, port: 11009},
];
