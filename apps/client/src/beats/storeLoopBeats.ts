/**
 * The store loop's synthetic beats (task-15.10 decision 6): what the orchestrator paints on its own,
 * hand-built in the recorded format, beside the beats recorded where the Planner writes.
 *
 * - The gap the Store could not be reached for: the second quiet line, "Couldn't reach the Store."
 * - The update tile on beat 31's canvas — Shop A answered, Shop B installed but unable to paint in
 *   what it is installed with — its gap the app's slot as the painter makes it, one beat per line:
 *   needs an update, and the Store waiting on its publisher. Update's Retry is answered by beat 31's
 *   recorded fill, the slot keeping its update until Shop B's answer lands; and the slot Shop B was
 *   uninstalled from, on its failure tile.
 * - CircleCI's update that asks for more, its Retry answered by the needs-more-access tile: the
 *   account held lacks the new permission.
 * - Per-paint builds: two questions about Shop A, the first painted in one build and the second in
 *   another, the builds named on the hub's stamp as the test names them — `per-paint-builds:<first
 *   artifact id>:<second artifact id>` — so a canvas stands open across the move.
 * - The build's tags (task-23.1 decision 12): the tag fixture, a catalog of custom elements of its
 *   own, painted in three slots of one canvas — its first build, its second, and its twin under a
 *   second catalog id that gives the same tags — named as the test names them, `tag-builds:<first>:
 *   <second>:<twin>`.
 * - Florin (task-23.2 decision 20): the exchange rates app's converter, as its agent paints it,
 *   in two slots of one canvas, drawn in the build the table names for its catalog — `florin`.
 * - The GitHub catalog's ProgressBar alone in one slot, drawn in the build the table names, whose
 *   sheet writes its two variables on `:root` in forced-colours mode (task-23.8 decision 14) —
 *   `progress-bar`.
 *
 * Replayed for the reader's hand (`&byhand`), each press the reader makes is answered by the beat's.
 */
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import {A2UI_VERSION} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import {getBeatFixture, type BeatBatch, type BeatFixture, type BeatTurn} from './beatFixtures';
import {
  GITHUB_CATALOG_ID,
  RATES_CATALOG_ID,
  SHOP_A_CATALOG_ID,
  TAG_CATALOG_ID,
  TAG_TWIN_CATALOG_ID,
} from './catalogIds';

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: A2UI_VERSION, ...m}) as unknown as AgentToRendererMessage;

const base = {
  model: 'synthetic',
  recordedAt: '2026-10-22T00:00:00Z',
  contextId: 'ctx-synthetic-store-loop',
  chainedFrom: null,
};

type Component = Record<string, unknown> & {id: string; component: string};

/** One utterance turn of shell batches. */
const utterance = (taskId: string, prompt: string, batches: BeatBatch[]): BeatTurn => ({
  taskId,
  kind: 'utterance',
  prompt,
  action: null,
  outcome: 'completed',
  durationMs: 200,
  batches,
});

/** A Retry pressed on `source`, answered by `batches`. */
const retry = (taskId: string, source: string, batches: BeatBatch[]): BeatTurn => ({
  taskId,
  kind: 'press',
  prompt: '',
  action: null,
  operation: {kind: 'retry', sources: [source]},
  outcome: 'completed',
  durationMs: 200,
  batches,
});

const shellBatch = (offsetMs: number, components: Component[], create = false): BeatBatch => ({
  offsetMs,
  stamp: {source: 'shell', role: 'shell'},
  messages: [
    ...(create
      ? [msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}})]
      : []),
    msg({updateComponents: {surfaceId: 'shell:main', components}}),
  ],
  texts: [],
});

/** The gap the marketplace was not reached for: the painter stamps why there is no app. */
export const STORE_UNREACHED_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-gap-unreached',
  beat: 140,
  title: 'Capability gap, the Store unreached',
  prompt: 'book me a flight to Tokyo',
  turns: [
    utterance('synthetic-gap-unreached', 'book me a flight to Tokyo', [
      shellBatch(
        0,
        [
          {id: 'root', component: 'Column', children: ['flight']},
          {
            id: 'flight',
            component: 'Slot',
            gap: 'flight booking',
            offer: {apps: [], none: 'unreached'},
          },
        ],
        true,
      ),
    ]),
  ],
};

/** Shop B's account, as beat 31 connected it. */
const SHOP_B_SOURCE = 'shop-b.1';
const SHOP_B_GAP = 'Shop B';

/** What the update tile is drawn from (task-15.5 decision 8), as the painter writes it. */
type UpdateFacts = Record<string, unknown> & {state: string};

/** Shop B's forced update: its installed line retired, the Store holding the version that paints. */
export const SHOP_B_NEEDS_UPDATE: UpdateFacts = {
  state: 'update-required',
  installedVersion: '0.0.9',
  publishedVersion: '0.1.0',
  newScopes: [],
  publisher: 'a2uiverse-apps',
};

/** Shop B ahead of the Store: its live card changed, the Store waiting on its publisher. */
const SHOP_B_WAITING: UpdateFacts = {
  state: 'ahead-of-store',
  installedVersion: '0.0.9',
  publishedVersion: '0.1.0',
  publisher: 'a2uiverse-apps',
};

/**
 * Beat 31's shell components with its gap the app's slot, as the painter makes a filled gap: the
 * same id, holding Shop B's source, wrapped in its marker, `slot` laid over it.
 */
function asShopBSlot(components: readonly Component[], slot: Record<string, unknown>): Component[] {
  const gap = components.find(c => c.component === 'Slot' && c.gap === SHOP_B_GAP);
  if (!gap) return [...components];
  const wrapper = `attribution_${gap.id}`;
  const rewire = (value: unknown) => (value === gap.id ? wrapper : value);
  return components.flatMap((c): Component[] => {
    if (c === gap) {
      const {gap: _gap, offer: _offer, ...kept} = c;
      return [
        {
          id: wrapper,
          component: 'Attribution',
          displayName: 'Shop B',
          source: SHOP_B_SOURCE,
          child: gap.id,
          ...(typeof c.weight === 'number' ? {weight: c.weight} : {}),
        },
        {...kept, source: SHOP_B_SOURCE, label: 'Shop B', ...slot} as Component,
      ];
    }
    return [
      {
        ...c,
        ...(typeof c.child === 'string' ? {child: rewire(c.child)} : {}),
        ...(Array.isArray(c.children) ? {children: c.children.map(rewire)} : {}),
      },
    ];
  });
}

/** A batch with every shell layout in it changed by `change`. */
function withLayout(batch: BeatBatch, change: (components: Component[]) => Component[]) {
  return {
    ...batch,
    messages: batch.messages.map(message => {
      const update = (message as {updateComponents?: {surfaceId: string; components: Component[]}})
        .updateComponents;
      if (batch.stamp?.role !== 'shell' || update?.surfaceId !== 'shell:main') return message;
      return msg({
        updateComponents: {...update, components: change(update.components)},
      });
    }),
  };
}

/** The last shell layout a turn paints: its components on `shell:main`. */
function lastLayout(turn: BeatTurn): Component[] | undefined {
  for (const batch of [...turn.batches].reverse()) {
    if (batch.stamp?.role !== 'shell') continue;
    for (const message of [...batch.messages].reverse()) {
      const update = (message as {updateComponents?: {surfaceId: string; components: Component[]}})
        .updateComponents;
      if (update?.surfaceId === 'shell:main') return update.components;
    }
  }
  return undefined;
}

/**
 * Beat 31's canvas with Shop B on the update tile, its line drawn from `update`; when Shop B can be
 * updated, the slot's Retry answered by beat 31's recorded fill, the slot keeping its update in the
 * repaint before Shop B's answer; while the Store waits on its publisher, Check again answered as
 * the orchestrator answers it — the slot pending with its line kept, then the same line, the Store
 * still waiting (task-15.11 decision 50).
 */
function shopBUpdateBeat(name: string, beat: number, update: UpdateFacts): BeatFixture | undefined {
  const recorded = getBeatFixture(31);
  const first = recorded?.turns[0];
  const fill = recorded?.turns.find(t => t.operation?.kind === 'retry');
  if (!recorded || !first || !fill) return undefined;
  const turns: BeatTurn[] = [
    {
      ...first,
      taskId: name,
      batches: first.batches.map(b =>
        withLayout(b, components => asShopBSlot(components, {state: 'update', update})),
      ),
    },
  ];
  if (update.state !== 'ahead-of-store') {
    let kept = false;
    turns.push(
      retry(
        `${name}-retry`,
        SHOP_B_SOURCE,
        fill.batches.map(b => {
          // The first repaint before the answer keeps the update the line was drawn from.
          if (kept || b.stamp?.role !== 'shell') return b;
          kept = true;
          return withLayout(b, components =>
            components.map(c =>
              c.source === SHOP_B_SOURCE && c.component === 'Slot' ? {...c, update} : c,
            ),
          );
        }),
      ),
    );
  } else {
    const layout = lastLayout(first);
    if (layout) {
      turns.push(
        retry(`${name}-retry`, SHOP_B_SOURCE, [
          shellBatch(0, asShopBSlot(layout, {state: 'pending', update})),
          shellBatch(300, asShopBSlot(layout, {state: 'update', update})),
        ]),
      );
    }
  }
  return {...recorded, ...base, name, beat, title: name, turns};
}

/** Beat 31's canvas with Shop B uninstalled since: its slot on the failure tile, Retry kept. */
function shopBUninstalledBeat(): BeatFixture | undefined {
  const recorded = getBeatFixture(31);
  const first = recorded?.turns[0];
  if (!recorded || !first) return undefined;
  const name = 'synthetic-update-uninstalled';
  return {
    ...recorded,
    ...base,
    name,
    beat: 143,
    title: name,
    chainedFrom: null,
    turns: [
      {
        ...first,
        taskId: name,
        batches: first.batches.map(b =>
          withLayout(b, components =>
            asShopBSlot(components, {state: 'failed', failure: {cause: 'uninstalled'}}),
          ),
        ),
      },
    ],
  };
}

const CIRCLECI_SOURCE = 'circleci.1';
const BUILDS_QUESTION = 'How are my builds doing?';

/** CircleCI's slot alone under its marker, `slot` laid over it. */
const circleciLayout = (slot: Record<string, unknown>): Component[] => [
  {id: 'root', component: 'Column', children: ['attribution_circleci']},
  {
    id: 'attribution_circleci',
    component: 'Attribution',
    displayName: 'CircleCI',
    source: CIRCLECI_SOURCE,
    child: 'circleci',
  },
  {id: 'circleci', component: 'Slot', source: CIRCLECI_SOURCE, label: 'CircleCI', ...slot},
];

/**
 * CircleCI's card update that asks for more — to rerun and cancel workflows — on the update tile;
 * its Retry, once updated, answered by the needs-more-access tile: the account held lacks the new
 * permission, a second step (phase-15 decision 15).
 */
export const CIRCLECI_UPDATE_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-update-asks-more',
  beat: 142,
  title: 'An update that asks for more',
  prompt: BUILDS_QUESTION,
  turns: [
    utterance('synthetic-update-asks-more', BUILDS_QUESTION, [
      shellBatch(
        0,
        circleciLayout({
          state: 'update',
          update: {
            state: 'card-update',
            installedVersion: '0.0.9',
            publishedVersion: '0.1.0',
            newScopes: [{scheme: 'signIn', scopes: ['pipelines.write']}],
            publisher: 'a2uiverse-apps',
          },
        }),
        true,
      ),
    ]),
    retry('synthetic-update-asks-more-retry', CIRCLECI_SOURCE, [
      shellBatch(0, circleciLayout({state: 'pending'})),
      shellBatch(
        40,
        circleciLayout({
          state: 'authority',
          authority: {cause: 'more', scopes: ['Rerun and cancel your workflows']},
        }),
      ),
    ]),
  ],
};

const SHOP_A_SOURCE = 'shop-a';

/**
 * One question about Shop A's cameras, its fragment beat 31's recorded paint — whose Price and
 * Rating take the store's accent — drawn in `build`.
 */
function shopAQuestion(
  taskId: string,
  prompt: string,
  build: string,
  paint: readonly AgentToRendererMessage[],
): BeatTurn {
  const layout: Component[] = [
    {id: 'root', component: 'Column', children: ['attribution_shop_a']},
    {
      id: 'attribution_shop_a',
      component: 'Attribution',
      displayName: 'Shop A',
      source: SHOP_A_SOURCE,
      child: 'shop_a',
    },
    {id: 'shop_a', component: 'Slot', source: SHOP_A_SOURCE, state: 'pending', label: 'Shop A'},
  ];
  return utterance(taskId, prompt, [
    shellBatch(0, layout, true),
    {
      offsetMs: 40,
      stamp: {source: SHOP_A_SOURCE, role: 'fragment', builds: {[SHOP_A_CATALOG_ID]: build}},
      messages: structuredClone([...paint]),
      texts: [],
    },
  ]);
}

/**
 * Per-paint builds (task-15.6; task-15.10 decision 11): Shop A painted in its first build, then —
 * a newer build installed meanwhile — a second question painting Shop A in that one, the first
 * canvas standing open across the move.
 */
function perPaintBuildsBeat(first: string, second: string): BeatFixture | undefined {
  const paint = getBeatFixture(31)
    ?.turns[0]?.batches.filter(
      b => b.stamp?.role === 'fragment' && b.stamp.source === SHOP_A_SOURCE,
    )
    .flatMap(b => b.messages);
  if (!paint?.length) return undefined;
  return {
    ...base,
    name: 'synthetic-per-paint-builds',
    beat: 144,
    title: 'Per-paint builds',
    prompt: 'What cameras does Shop A have?',
    turns: [
      shopAQuestion('synthetic-builds-first', 'What cameras does Shop A have?', first, paint),
      shopAQuestion('synthetic-builds-second', 'Show me Shop A’s cameras again.', second, paint),
    ],
  };
}

/** The tag fixture's three fragments: each its source, its slot's component id, its name, its catalog, and the rate it binds. */
const TAG_FRAGMENTS = [
  {
    source: 'tags-first',
    id: 'first',
    name: 'Rates, first build',
    catalogId: TAG_CATALOG_ID,
    rate: '161.2',
  },
  {
    source: 'tags-second',
    id: 'second',
    name: 'Rates, second build',
    catalogId: TAG_CATALOG_ID,
    rate: '161.4',
  },
  {
    source: 'tags-twin',
    id: 'twin',
    name: 'Rates, twin',
    catalogId: TAG_TWIN_CATALOG_ID,
    rate: '161.6',
  },
] as const;

/**
 * The build's tags (task-23.1 decision 12): one canvas holding the tag fixture three times — two
 * builds of its catalog, and its twin under a second catalog id that gives the same tags — each
 * fragment two figures in a stack, the second bound to its data model.
 */
function tagBuildsBeat(builds: readonly [string, string, string]): BeatFixture {
  const prompt = 'What are the exchange rates?';
  const layout: Component[] = [
    {id: 'root', component: 'Column', children: TAG_FRAGMENTS.map(f => `attribution_${f.id}`)},
    ...TAG_FRAGMENTS.flatMap(({source, id, name}): Component[] => [
      {
        id: `attribution_${id}`,
        component: 'Attribution',
        displayName: name,
        source,
        child: `slot_${id}`,
      },
      {id: `slot_${id}`, component: 'Slot', source, state: 'pending', label: name},
    ]),
  ];
  return {
    ...base,
    name: 'synthetic-tag-builds',
    beat: 146,
    title: 'The build’s tags',
    prompt,
    turns: [
      utterance('synthetic-tag-builds', prompt, [
        shellBatch(0, layout, true),
        ...TAG_FRAGMENTS.map(({source, catalogId, rate}, i): BeatBatch => {
          const surfaceId = `${source}:rates`;
          return {
            offsetMs: 40 + i * 20,
            stamp: {source, role: 'fragment', builds: {[catalogId]: builds[i]!}},
            messages: [
              msg({createSurface: {surfaceId, catalogId}}),
              msg({
                updateComponents: {
                  surfaceId,
                  components: [
                    {id: 'root', component: 'Stack', children: ['euro', 'yen']},
                    {id: 'euro', component: 'Stat', label: 'EUR', value: '0.92'},
                    {id: 'yen', component: 'Stat', label: 'JPY', value: {'@path': '/yen'}},
                  ],
                },
              }),
              msg({updateDataModel: {surfaceId, path: '/yen', value: rate}}),
            ],
            texts: [],
          };
        }),
      ]),
    ],
  };
}

/** Florin's converter as its agent paints it: its tree, and the data model of two pairs. */
export const FLORIN_TREE: Component[] = [
  {
    id: 'root',
    component: 'Card',
    title: {'@call': 'formatString', args: {value: '${/quote/base} to ${/quote/quote}'}},
    children: ['converter', 'result', 'rate', 'divider', 'history_title', 'history', 'credit'],
  },
  {id: 'converter', component: 'Stack', children: ['amount', 'pair']},
  {
    id: 'amount',
    component: 'NumberField',
    label: {'@call': 'formatString', args: {value: 'Amount in ${/quote/base}'}},
    value: {'@path': '/amount'},
  },
  {
    id: 'pair',
    component: 'Stack',
    direction: 'horizontal',
    align: 'end',
    children: ['from', 'swap', 'to'],
  },
  {
    id: 'from',
    component: 'Select',
    label: 'From',
    value: {'@path': '/choice/from'},
    options: {'@path': '/currencies'},
    action: {
      event: {
        name: 'choose-currency',
        context: {from: {'@path': '/choice/from'}, to: {'@path': '/choice/to'}},
      },
    },
  },
  {
    id: 'swap',
    component: 'Button',
    label: 'Swap',
    variant: 'outline',
    action: {
      event: {
        name: 'swap-currencies',
        context: {from: {'@path': '/quote/base'}, to: {'@path': '/quote/quote'}},
      },
    },
  },
  {
    id: 'to',
    component: 'Select',
    label: 'To',
    value: {'@path': '/choice/to'},
    options: {'@path': '/currencies'},
    action: {
      event: {
        name: 'choose-currency',
        context: {from: {'@path': '/choice/from'}, to: {'@path': '/choice/to'}},
      },
    },
  },
  {
    id: 'result',
    component: 'Text',
    variant: 'figure',
    text: {
      '@call': 'formatCurrency',
      args: {
        value: {
          '@call': 'convertAmount',
          args: {amount: {'@path': '/amount'}, rate: {'@path': '/quote/rate'}},
        },
        currency: {'@path': '/quote/quote'},
      },
    },
  },
  {
    id: 'rate',
    component: 'Text',
    variant: 'caption',
    text: {
      '@call': 'formatString',
      args: {
        value:
          "1 ${/quote/base} = ${/quote/rate} ${/quote/quote} on ${formatDate(value:${/quote/date}, format:'d MMM yyyy')}",
      },
    },
  },
  {id: 'divider', component: 'Separator'},
  {id: 'history_title', component: 'Text', variant: 'title', text: 'Last 7 days'},
  {id: 'history', component: 'List', children: {path: '/rows', componentId: 'day'}},
  {
    id: 'day',
    component: 'Item',
    label: {'@call': 'formatDate', args: {value: {'@path': 'date'}, format: 'E d MMM'}},
    value: {'@path': 'rate'},
  },
  {id: 'credit', component: 'Text', variant: 'caption', text: 'Rates from Frankfurter'},
];

export const FLORIN_PAIRS = {
  'USD-EUR': {
    amount: 100,
    choice: {from: 'USD', to: 'EUR'},
    quote: {base: 'USD', quote: 'EUR', rate: 0.92157, date: '2026-12-08'},
    currencies: [
      {value: 'CHF', label: 'CHF · Swiss Franc'},
      {value: 'EUR', label: 'EUR · Euro'},
      {value: 'GBP', label: 'GBP · British Pound'},
      {value: 'JPY', label: 'JPY · Japanese Yen'},
      {value: 'KRW', label: 'KRW · South Korean Won'},
      {value: 'USD', label: 'USD · United States Dollar'},
    ],
    rows: [
      {date: '2026-12-08', rate: '0.92157'},
      {date: '2026-12-07', rate: '0.92293'},
      {date: '2026-12-06', rate: '0.92421'},
      {date: '2026-12-05', rate: '0.92404'},
      {date: '2026-12-04', rate: '0.9237'},
      {date: '2026-12-03', rate: '0.92225'},
      {date: '2026-12-02', rate: '0.91886'},
    ],
  },
  'GBP-JPY': {
    amount: 100,
    choice: {from: 'GBP', to: 'JPY'},
    quote: {base: 'GBP', quote: 'JPY', rate: 208.71, date: '2026-12-08'},
    currencies: [
      {value: 'CHF', label: 'CHF · Swiss Franc'},
      {value: 'EUR', label: 'EUR · Euro'},
      {value: 'GBP', label: 'GBP · British Pound'},
      {value: 'JPY', label: 'JPY · Japanese Yen'},
      {value: 'KRW', label: 'KRW · South Korean Won'},
      {value: 'USD', label: 'USD · United States Dollar'},
    ],
    rows: [
      {date: '2026-12-08', rate: '208.71'},
      {date: '2026-12-07', rate: '208.77'},
      {date: '2026-12-06', rate: '208.77'},
      {date: '2026-12-05', rate: '208.76'},
      {date: '2026-12-04', rate: '208.77'},
      {date: '2026-12-03', rate: '209.12'},
      {date: '2026-12-02', rate: '209.53'},
    ],
  },
};

/**
 * Florin (task-23.2 decision 20): one canvas holding Florin's converter twice — US dollars to euros
 * and pounds to yen, a slot each — as its agent paints it, drawn in the build the table names.
 */
function florinBeat(): BeatFixture {
  const prompt = 'How much is 100 dollars in euros, and pounds in yen?';
  const fragments = [
    {source: 'rates-dollars', id: 'dollars', name: 'Florin', model: FLORIN_PAIRS['USD-EUR']},
    {source: 'rates-pounds', id: 'pounds', name: 'Florin', model: FLORIN_PAIRS['GBP-JPY']},
  ];
  const layout: Component[] = [
    {id: 'root', component: 'Column', children: fragments.map(f => `attribution_${f.id}`)},
    ...fragments.flatMap(({source, id, name}): Component[] => [
      {
        id: `attribution_${id}`,
        component: 'Attribution',
        displayName: name,
        source,
        child: `slot_${id}`,
      },
      {id: `slot_${id}`, component: 'Slot', source, state: 'pending', label: name},
    ]),
  ];
  return {
    ...base,
    name: 'synthetic-florin',
    beat: 147,
    title: 'Florin, twice',
    prompt,
    turns: [
      utterance('synthetic-florin', prompt, [
        shellBatch(0, layout, true),
        ...fragments.map(({source, model}, i): BeatBatch => {
          const surfaceId = `${source}:converter`;
          return {
            offsetMs: 40 + i * 20,
            stamp: {source, role: 'fragment'},
            messages: [
              msg({createSurface: {surfaceId, catalogId: RATES_CATALOG_ID, sendDataModel: true}}),
              msg({updateDataModel: {surfaceId, path: '/', value: model}}),
              msg({updateComponents: {surfaceId, components: FLORIN_TREE}}),
            ],
            texts: [],
          };
        }),
      ]),
    ],
  };
}

/**
 * The GitHub catalog's ProgressBar (task-23.8 decision 14): one slot holding a bar at 60 per cent,
 * drawn in the build the table names.
 */
function progressBarBeat(): BeatFixture {
  const prompt = 'How far along are the checks?';
  const source = 'github-checks';
  const layout: Component[] = [
    {id: 'root', component: 'Column', children: ['attribution_checks']},
    {
      id: 'attribution_checks',
      component: 'Attribution',
      displayName: 'GitHub',
      source,
      child: 'slot_checks',
    },
    {id: 'slot_checks', component: 'Slot', source, state: 'pending', label: 'GitHub'},
  ];
  const surfaceId = `${source}:checks`;
  return {
    ...base,
    name: 'synthetic-progress-bar',
    beat: 148,
    title: 'A ProgressBar',
    prompt,
    turns: [
      utterance('synthetic-progress-bar', prompt, [
        shellBatch(0, layout, true),
        {
          offsetMs: 40,
          stamp: {source, role: 'fragment'},
          messages: [
            msg({createSurface: {surfaceId, catalogId: GITHUB_CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId,
                components: [
                  {
                    id: 'root',
                    component: 'ProgressBar',
                    progress: 60,
                    barSize: 'large',
                    accessibility: {label: 'Checks'},
                  },
                ],
              },
            }),
          ],
          texts: [],
        },
      ]),
    ],
  };
}

/** The store loop's synthetic beats by the name `?beat=` takes. */
export function storeLoopBeat(name: string): BeatFixture | undefined {
  switch (name) {
    case 'gap-unreached':
      return STORE_UNREACHED_BEAT;
    case 'update-needed':
      return shopBUpdateBeat('synthetic-update-needed', 141, SHOP_B_NEEDS_UPDATE);
    case 'update-waiting':
      return shopBUpdateBeat('synthetic-update-waiting', 145, SHOP_B_WAITING);
    case 'update-asks-more':
      return CIRCLECI_UPDATE_BEAT;
    case 'update-uninstalled':
      return shopBUninstalledBeat();
    case 'florin':
      return florinBeat();
    case 'progress-bar':
      return progressBarBeat();
    default: {
      const builds = /^per-paint-builds:([\w-]+):([\w-]+)$/.exec(name);
      if (builds) return perPaintBuildsBeat(builds[1]!, builds[2]!);
      const tags = /^tag-builds:([\w-]+):([\w-]+):([\w-]+)$/.exec(name);
      return tags ? tagBuildsBeat([tags[1]!, tags[2]!, tags[3]!]) : undefined;
    }
  }
}
