/**
 * Synthetic beat fixtures: hand-authored streams in the recorded `BeatFixture` format — two
 * plain paints, a validation-failure turn (partial paint → cleanup delete → final apology), a
 * declared question paint, a composed turn (shell layout, one slot filling,
 * one flipping to failed), a synthesis
 * turn (two storefronts merged, then re-synthesized after an in-place reorder), a platform answer
 * (the shell answering from its own data model)
 * and a capability gap (the fixed tile). They are deliberately NOT in `recordings/beats/`
 * and never enter `BEAT_FIXTURES`: they are inputs for the transition tests and the chrome
 * baselines, replayable by name through `?beat=` (see `SYNTHETIC_BEATS`). Recorded beats are
 * re-recorded through the orchestrator in 1.4. Phase 8's late-arrival and failure cases live in
 * `lateFailureBeats.ts`.
 */
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import {A2UI_VERSION, BASIC_CATALOG_ID} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import {GITHUB_CATALOG_ID as CATALOG_ID, SHOP_A_CATALOG_ID, SHOP_B_CATALOG_ID} from './catalogIds';
import {getBeatFixture, type BeatFixture, type BeatTurn} from './beatFixtures';
import {JOIN_DOCUMENT, JOIN_ITEMS, JOIN_PRODUCTS, JOIN_PRODUCTS_RETITLED} from './joinFixture';
import {DURABLE_BEATS, DURABLE_RESTING} from './durableBeats';
import {LATE_FAILURE_BEATS, LATE_FAILURE_RESTING} from './lateFailureBeats';
import {gazetteerBeats} from './gazetteerBeats';
import {redletterBeats} from './redletterBeats';
import {shadowNavigationBeat} from './shadowNavigationBeat';
import {storeLoopBeat} from './storeLoopBeats';
import {
  DOCUMENT,
  PAYLOAD,
  SHOP_A,
  SHOP_A_NAME,
  SHOP_A_REVERSED,
  SHOP_B,
  SHOP_B_NAME,
  shopAMessages,
  shopBMessages,
  SYNTHESIS_SOURCE,
  synthesisMessages,
  type SynthesisDocument,
} from './synthesisFixture';

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: A2UI_VERSION, ...m}) as unknown as AgentToRendererMessage;

/** A component id for a source: a UAX #31 identifier, a hyphen or a dot in the source an underscore. */
const idPart = (source: string) => source.replace(/[-.]/g, '_');

const base = {
  model: 'synthetic',
  recordedAt: '2026-08-14T00:00:00Z',
  contextId: 'ctx-synthetic',
  chainedFrom: null,
};

/** One slot of a layout: a vendor's, the reserved synthesis slot (`shell`), or a gap. */
interface LayoutSlot {
  source: string;
  name: string;
  state?: 'pending' | 'failed' | 'collapsed';
  /** The synthesis slot: shell content, no attribution around it (task-5.5 decision 1). */
  shell?: boolean;
  weight?: number;
  /** The synthesis slot's planned columns and join nouns, as the painter writes them (task-7.15). */
  columns?: string[];
  join?: {home: string; nouns: Record<string, string>};
}

/**
 * The layout surface as the shell painter emits it (task-6.4 decisions 1, 3, 11): the slots
 * laid along one axis, each vendor slot the `child` of an `Attribution` naming its source and
 * carrying its weight, the wrapper standing where the slot stood in the parent; the synthesis
 * slot bare. Ids are the model's — here `slot_<source>` and the painter's `attribution_` prefix.
 */
function layoutComponents(
  slots: readonly LayoutSlot[],
  axis: 'Row' | 'Column' = 'Column',
): Array<Record<string, unknown>> {
  const idOf = (s: LayoutSlot) => `slot_${idPart(s.source)}`;
  return [
    {
      id: 'root',
      component: axis,
      children: slots.map(s => (s.shell ? idOf(s) : `attribution_${idOf(s)}`)),
    },
    ...slots.flatMap((s): Array<Record<string, unknown>> => {
      const weight = s.weight !== undefined ? {weight: s.weight} : {};
      const slot = {
        id: idOf(s),
        component: 'Slot',
        source: s.source,
        state: s.state ?? 'pending',
        label: s.name,
        ...weight,
      };
      if (s.shell) {
        return [
          {
            ...slot,
            content: 'shell',
            ...(s.columns ? {columns: s.columns} : {}),
            ...(s.join ? {join: s.join} : {}),
          },
        ];
      }
      return [
        {
          id: `attribution_${idOf(s)}`,
          component: 'Attribution',
          displayName: s.name,
          source: s.source,
          child: idOf(s),
          ...weight,
        },
        slot,
      ];
    }),
  ];
}

/** The hub's first paint of a composed turn: createSurface, then the whole layout. */
function layoutPaint(
  slots: readonly LayoutSlot[],
  axis?: 'Row' | 'Column',
): AgentToRendererMessage[] {
  return [
    msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}}),
    msg({updateComponents: {surfaceId: 'shell:main', components: layoutComponents(slots, axis)}}),
  ];
}

/** An in-turn shell repaint: the whole tree again, a slot's state flipped (task-6.4 decision 11). */
function layoutRepaint(
  slots: readonly LayoutSlot[],
  axis?: 'Row' | 'Column',
): AgentToRendererMessage[] {
  return [
    msg({updateComponents: {surfaceId: 'shell:main', components: layoutComponents(slots, axis)}}),
  ];
}

const GITHUB: LayoutSlot = {source: 'github', name: 'GitHub'};
const GMAIL: LayoutSlot = {source: 'gmail', name: 'Gmail'};

/**
 * The wire shape of a server-side validation failure, as the agent's `_teardown` produces it:
 * the partial paint streams, then the cleanup `deleteSurface`, then the apology prose.
 */
export const VALIDATION_FAILURE_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-validation-failure',
  beat: 101,
  title: 'Validation-failure turn',
  prompt: 'show me something the agent cannot build',
  turns: [
    {
      taskId: 'synthetic-failure',
      kind: 'utterance',
      prompt: 'show me something the agent cannot build',
      action: null,
      outcome: 'apology',
      durationMs: 300,
      batches: [
        {
          offsetMs: 0,
          messages: [msg({createSurface: {surfaceId: 'doomed-view', catalogId: CATALOG_ID}})],
          texts: [],
        },
        {
          offsetMs: 100,
          messages: [
            msg({
              updateComponents: {
                surfaceId: 'doomed-view',
                components: [{id: 'root', component: 'Text', text: 'half-built content'}],
              },
            }),
          ],
          texts: [],
        },
        {
          offsetMs: 200,
          messages: [msg({deleteSurface: {surfaceId: 'doomed-view'}})],
          texts: ['I could not build that view.'],
        },
      ],
    },
  ],
};

/** A plain painted surface — what an ordinary completed turn leaves on the stage. */
function plainPaint(name: string, surfaceId: string, prompt: string, heading: string): BeatFixture {
  return {
    ...base,
    name,
    beat: 0,
    title: heading,
    prompt,
    turns: [
      {
        taskId: name,
        kind: 'utterance',
        prompt,
        action: null,
        outcome: 'completed',
        durationMs: 200,
        batches: [
          {
            offsetMs: 0,
            messages: [msg({createSurface: {surfaceId, catalogId: CATALOG_ID}})],
            texts: [],
          },
          {
            offsetMs: 100,
            messages: [
              msg({
                updateComponents: {
                  surfaceId,
                  components: [
                    {id: 'root', component: 'Stack', direction: 'vertical', children: ['h', 'p']},
                    {id: 'h', component: 'Heading', text: heading},
                    {id: 'p', component: 'Text', text: `Painted for “${prompt}”.`},
                  ],
                },
              }),
            ],
            texts: [],
          },
        ],
      },
    ],
  };
}

/** One catalog's components on the mixed surface, each drawn by its own catalog. */
const MIXED_PARTS = {
  github: [
    {id: 'gh_text', component: 'Text', text: 'GitHub text'},
    {
      id: 'gh_button',
      component: 'Button',
      child: 'gh_button_label',
      action: {event: {name: 'noop'}},
    },
    {id: 'gh_button_label', component: 'Text', text: 'GitHub button'},
  ],
  shopA: [
    {id: 'shop_text', component: 'Text', text: 'Shop A text'},
    {
      id: 'shop_button',
      component: 'Button',
      child: 'shop_button_label',
      action: {event: {name: 'noop'}},
    },
    {id: 'shop_button_label', component: 'Text', text: 'Shop A button'},
  ],
  basic: [
    {id: 'basic_text', component: 'Text', text: 'Basic text'},
    {
      id: 'basic_button',
      component: 'Button',
      child: 'basic_button_label',
      action: {event: {name: 'noop'}},
    },
    {id: 'basic_button_label', component: 'Text', text: 'Basic button'},
  ],
} as const;

/** Each part named in a catalog of its own, as a component of a surface in another catalog. */
const inCatalog = (parts: ReadonlyArray<Record<string, unknown>>, catalogId: string) =>
  parts.map(part => ({...part, '@catalogId': catalogId}));

/** A paint of one surface on the stage: its catalog, its components. */
function stagePaint(
  name: string,
  surfaceId: string,
  catalogId: string,
  components: ReadonlyArray<Record<string, unknown>>,
): BeatFixture {
  const prompt = 'show the three catalogs';
  return {
    ...base,
    name,
    beat: 0,
    title: 'Three catalogs',
    prompt,
    turns: [
      {
        taskId: name,
        kind: 'utterance',
        prompt,
        action: null,
        outcome: 'completed',
        durationMs: 200,
        batches: [
          {offsetMs: 0, messages: [msg({createSurface: {surfaceId, catalogId}})], texts: []},
          {
            offsetMs: 100,
            messages: [msg({updateComponents: {surfaceId, components}})],
            texts: [],
          },
        ],
      },
    ],
  };
}

/**
 * A surface mixing two app catalogs and the basic catalog (task-21.14 decisions 1 and 2): the
 * GitHub catalog's, holding its own text and button, a Shop A column with its own and the basic
 * catalog's inside it, and the basic catalog's beside it. Each part is drawn in its own catalog's
 * frame, so it looks as it does on a surface of its own (`MIXED_ALONE_BEATS`).
 */
export const MIXED_CATALOGS_BEAT = stagePaint('synthetic-mixed-catalogs', 'mixed', CATALOG_ID, [
  {
    id: 'root',
    component: 'Stack',
    direction: 'vertical',
    children: ['gh_text', 'gh_button', 'shop', 'basic_text', 'basic_button'],
  },
  ...MIXED_PARTS.github,
  {
    id: 'shop',
    component: 'Column',
    children: ['shop_text', 'shop_button', 'inner_text'],
    '@catalogId': SHOP_A_CATALOG_ID,
  },
  ...inCatalog(MIXED_PARTS.shopA, SHOP_A_CATALOG_ID),
  {
    id: 'inner_text',
    component: 'Text',
    text: 'Basic text in Shop A',
    '@catalogId': BASIC_CATALOG_ID,
  },
  ...inCatalog(MIXED_PARTS.basic, BASIC_CATALOG_ID),
]);

/** Each catalog's parts of the mixed surface on a surface of its own, by `?beat=` name. */
export const MIXED_ALONE_BEATS: Readonly<Record<string, BeatFixture>> = {
  'mixed-catalogs-github': stagePaint('synthetic-mixed-catalogs-github', 'alone', CATALOG_ID, [
    {id: 'root', component: 'Stack', direction: 'vertical', children: ['gh_text', 'gh_button']},
    ...MIXED_PARTS.github,
  ]),
  'mixed-catalogs-shop-a': stagePaint(
    'synthetic-mixed-catalogs-shop-a',
    'alone',
    SHOP_A_CATALOG_ID,
    [
      {id: 'root', component: 'Column', children: ['shop_text', 'shop_button']},
      ...MIXED_PARTS.shopA,
    ],
  ),
  'mixed-catalogs-basic': stagePaint('synthetic-mixed-catalogs-basic', 'alone', BASIC_CATALOG_ID, [
    {id: 'root', component: 'Column', children: ['basic_text', 'basic_button']},
    ...MIXED_PARTS.basic,
  ]),
};

export const PLAIN_PAINT_BEAT = plainPaint(
  'synthetic-plain',
  'plain-view',
  'show me my pull requests',
  'Pull requests',
);
export const SECOND_PLAIN_PAINT_BEAT = plainPaint(
  'synthetic-plain-2',
  'plain-view-2',
  'show me my notifications',
  'Notifications',
);

/**
 * A composed turn as the hub streams one: the shell paints its layout with both slots pending
 * before any agent has answered, one fragment fills its slot, and the other slot flips to failed
 * by shell repaint when its agent does not deliver. Both slots' surfaces would carry their own
 * vendor catalog in life; here the one that paints uses the only vendor catalog installed.
 */
export const COMPOSED_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-composed',
  beat: 103,
  title: 'Composed turn',
  prompt: 'what needs my attention',
  turns: [
    {
      taskId: 'synthetic-composed',
      kind: 'utterance',
      prompt: 'what needs my attention',
      action: null,
      outcome: 'completed',
      durationMs: 400,
      batches: [
        // First paint: layout and pending slots, before any dispatch has answered.
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutPaint([GITHUB, GMAIL]),
          texts: [],
        },
        // One agent answers: its fragment fills its own slot, namespaced by the hub.
        {
          offsetMs: 150,
          stamp: {source: 'github', role: 'fragment'},
          messages: [
            msg({createSurface: {surfaceId: 'github:pr-list', catalogId: CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId: 'github:pr-list',
                components: [
                  {id: 'root', component: 'Stack', direction: 'vertical', children: ['h']},
                  {id: 'h', component: 'Heading', text: 'Pull requests'},
                ],
              },
            }),
          ],
          // Prose arrives in stream chunks — a sentence splits mid-word across events.
          texts: ['Here are the 4 P', 'Rs awaiting your review.'],
        },
        // A source can speak without painting. This one answers in prose and never delivers a
        // fragment, which is why prose lives in the shell's region and not inside a slot.
        {
          offsetMs: 220,
          stamp: {source: 'gmail', role: 'fragment'},
          messages: [],
          texts: ['I could not reach the mailbox.'],
        },
        // The other never delivers: the hub flips its slot by repainting its own surface.
        {
          offsetMs: 300,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutRepaint([GITHUB, {...GMAIL, state: 'failed'}]),
          texts: [],
        },
      ],
    },
  ],
};

/**
 * The degenerate composition: one agent, one slot. Structurally identical to the multi-slot
 * case — there is no second render path — so the only difference is visual weight.
 */
export const COMPOSED_SOLO_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-composed-solo',
  beat: 104,
  title: 'Composed turn, one slot',
  prompt: 'show me my pull requests',
  turns: [
    {
      taskId: 'synthetic-composed-solo',
      kind: 'utterance',
      prompt: 'show me my pull requests',
      action: null,
      outcome: 'completed',
      durationMs: 250,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutPaint([GITHUB]),
          texts: [],
        },
        {
          offsetMs: 120,
          stamp: {source: 'github', role: 'fragment'},
          messages: [
            msg({createSurface: {surfaceId: 'github:pr-list', catalogId: CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId: 'github:pr-list',
                components: [
                  {id: 'root', component: 'Stack', direction: 'vertical', children: ['h']},
                  {id: 'h', component: 'Heading', text: 'Pull requests'},
                ],
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/**
 * A composed turn where one fragment asks a question. It stays in its slot as it painted itself,
 * nothing raised or dimmed; the progress line says the app needs the reader's answer (task-12.13
 * decision 37).
 */
export const COMPOSED_QUESTION_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-composed-question',
  beat: 105,
  title: 'Composed turn with a question',
  prompt: 'what needs my attention',
  turns: [
    {
      taskId: 'synthetic-composed-question',
      kind: 'utterance',
      prompt: 'what needs my attention',
      action: null,
      outcome: 'completed',
      durationMs: 400,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutPaint([GITHUB, GMAIL]),
          texts: [],
        },
        {
          offsetMs: 120,
          stamp: {source: 'github', role: 'fragment'},
          messages: [
            msg({createSurface: {surfaceId: 'github:pr-list', catalogId: CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId: 'github:pr-list',
                components: [
                  {id: 'root', component: 'Stack', direction: 'vertical', children: ['h']},
                  {id: 'h', component: 'Heading', text: 'Pull requests'},
                ],
              },
            }),
          ],
          texts: [],
        },
        {
          offsetMs: 240,
          stamp: {source: 'gmail', role: 'fragment'},
          messages: [
            // The declared marker, not a dialog component: the question renders inline in its
            // slot, and the progress line says Gmail needs the reader's answer.
            msg({paintMeta: {surfaceId: 'gmail:ask', kind: 'question'}}),
            msg({createSurface: {surfaceId: 'gmail:ask', catalogId: SHELL_CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId: 'gmail:ask',
                components: [
                  {id: 'root', component: 'Column', children: ['q', 'hint']},
                  {id: 'q', component: 'Text', text: 'Which account?'},
                  {id: 'hint', component: 'Text', text: 'Work, or personal?'},
                ],
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/**
 * The shell's layout for a synthesis turn: the synthesis slot first — shell content, no
 * attribution around it (task-5.5 decision 1) — then one attributed slot per store, in a row.
 */
const SYNTHESIS_SLOTS: LayoutSlot[] = [
  {
    source: SYNTHESIS_SOURCE,
    name: 'Synthesis',
    shell: true,
    columns: ['Camera', SHOP_A_NAME, SHOP_B_NAME, 'In stock'],
    join: {home: 'shop-a', nouns: {'shop-a': 'cameras', 'shop-b': 'listings'}},
  },
  {source: 'shop-a', name: SHOP_A_NAME},
  {source: 'shop-b', name: SHOP_B_NAME},
];

/**
 * A synthesis turn as the hub streams one (tasks 4.4, 5.4), over the sdk's camera comparison
 * example (task-5.5 decision 7): the shell reserves the synthesis slot at first paint; two
 * storefronts of unrelated shapes fill their slots; the model-authored view is painted into the
 * reserved slot with its payload beside the stamp. A second, action turn reorders shop A's list
 * in place on the vendor's own event, and — every ref being keyed — nothing goes stale and no
 * re-synthesis follows (phase decision 6). Both storefronts paint in the shell catalog here for control —
 * the stream is authored, not recorded, and the mocks' catalogs would add nothing it tests.
 */
export const SYNTHESIS_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-synthesis',
  beat: 106,
  title: 'Synthesis turn',
  prompt: 'compare camera prices across both stores',
  turns: [
    {
      taskId: 'synthetic-synthesis',
      kind: 'utterance',
      prompt: 'compare camera prices across both stores',
      action: null,
      outcome: 'completed',
      durationMs: 2600,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutPaint(SYNTHESIS_SLOTS, 'Row'),
          texts: [],
        },
        {
          offsetMs: 400,
          stamp: {source: 'shop-a', role: 'fragment'},
          messages: shopAMessages(SHELL_CATALOG_ID),
          texts: [],
        },
        {
          offsetMs: 700,
          stamp: {source: 'shop-b', role: 'fragment'},
          messages: shopBMessages(SHELL_CATALOG_ID),
          texts: [],
        },
        // Dead air: the Synthesizer's model call. Then the merged view claims its slot.
        {
          offsetMs: 2600,
          stamp: {source: 'shell', role: 'fragment'},
          messages: synthesisMessages(DOCUMENT, SHELL_CATALOG_ID),
          synthesis: PAYLOAD,
          texts: [],
        },
      ],
    },
    {
      taskId: 'synthetic-synthesis-reorder',
      kind: 'surface-action',
      prompt: '',
      action: {
        name: 'reorder',
        context: {},
        surfaceId: SHOP_A,
        sourceComponentId: 'list',
        timestamp: '2026-09-04T00:00:00Z',
      },
      outcome: 'completed',
      durationMs: 300,
      batches: [
        // The vendor's own event reorders the list. Keyed refs survive it: the view holds.
        {
          offsetMs: 0,
          stamp: {source: 'shop-a', role: 'fragment'},
          messages: [
            msg({
              updateDataModel: {
                surfaceId: SHOP_A,
                path: '/items',
                value: SHOP_A_REVERSED.map(item => ({...item})),
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/**
 * A merged view written for navigation (task-7.7): the two storefronts painted in their own
 * catalogs, so their components mount inside the markers a tap lands by, under a document whose
 * cells name a rendered field, a field neither storefront renders, and — in its second row — a
 * join held by judgment alone.
 */
const navigationRow = (id: string, match: Record<string, unknown>) => {
  const ref = (surface: string, pointer: string) => ({surface, pointer});
  const value = (surface: string, pointer: string) => ({
    op: 'value',
    args: [ref(surface, pointer)],
  });
  return {
    name: value(SHOP_A, `/items[id="${id}"]/name`),
    priceA: value(SHOP_A, `/items[id="${id}"]/price`),
    priceB: value(SHOP_B, `/products[sku="${id}"]/price`),
    inStock: value(SHOP_A, `/items[id="${id}"]/inStock`),
    match,
  };
};

const NAVIGATION_DOCUMENT: SynthesisDocument = {
  tree: {
    components: [
      {id: 'root', component: 'Column', children: ['head', 'rows']},
      {
        id: 'head',
        component: 'Row',
        justify: 'spaceBetween',
        align: 'center',
        children: ['heading', 'sort'],
      },
      {id: 'heading', component: 'Text', text: '##### Cameras in both stores'},
      {id: 'sort', component: 'SortControl', sort: {'@path': '/sorts/0'}},
      {
        id: 'rows',
        component: 'Table',
        columns: ['Camera', SHOP_A_NAME, SHOP_B_NAME, 'In stock'],
        children: {path: '/rows', componentId: 'row'},
      },
      {id: 'row', component: 'TableRow', children: ['c_name', 'c_a', 'c_b', 'c_stock']},
      {id: 'c_name', component: 'DerivedValue', cell: {'@path': 'name'}},
      {id: 'c_a', component: 'DerivedValue', cell: {'@path': 'priceA'}, format: {kind: 'number'}},
      {id: 'c_b', component: 'DerivedValue', cell: {'@path': 'priceB'}, format: {kind: 'number'}},
      {id: 'c_stock', component: 'DerivedValue', cell: {'@path': 'inStock'}},
    ],
  },
  dataModel: {
    rows: [
      navigationRow('lumen-x100', {
        'model number': {
          op: 'equal',
          args: [
            {surface: SHOP_A, pointer: '/items[id="lumen-x100"]/id'},
            {surface: SHOP_B, pointer: '/products[sku="lumen-x100"]/sku'},
          ],
        },
      }),
      navigationRow('verity-a7', {
        'same camera': {
          op: 'judged',
          args: [
            {surface: SHOP_A, pointer: '/items[id="verity-a7"]/name'},
            {surface: SHOP_B, pointer: '/products[sku="verity-a7"]/title'},
          ],
        },
      }),
    ],
  } as SynthesisDocument['dataModel'],
  sorts: [
    {
      path: '/rows',
      options: [{key: '/priceA', label: SHOP_A_NAME}],
      key: '/priceA',
      direction: 'asc',
    },
  ],
};

export const NAVIGATION_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-navigation',
  beat: 109,
  title: 'Navigation from a merged cell',
  prompt: 'compare camera prices across both stores',
  turns: [
    {
      taskId: 'synthetic-navigation',
      kind: 'utterance',
      prompt: 'compare camera prices across both stores',
      action: null,
      outcome: 'completed',
      durationMs: 900,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutPaint(SYNTHESIS_SLOTS, 'Row'),
          texts: [],
        },
        {
          offsetMs: 300,
          stamp: {source: 'shop-a', role: 'fragment'},
          messages: shopAMessages(SHOP_A_CATALOG_ID),
          texts: [],
        },
        {
          offsetMs: 500,
          stamp: {source: 'shop-b', role: 'fragment'},
          messages: shopBMessages(SHOP_B_CATALOG_ID),
          texts: [],
        },
        {
          offsetMs: 900,
          stamp: {source: 'shell', role: 'fragment'},
          messages: synthesisMessages(NAVIGATION_DOCUMENT, SHELL_CATALOG_ID),
          synthesis: {dataModel: NAVIGATION_DOCUMENT.dataModel, sorts: NAVIGATION_DOCUMENT.sorts},
          texts: [],
        },
      ],
    },
  ],
};

/**
 * The join's states on a rendered canvas (task-7.9 decisions 1, 6): each row carries a list of
 * Northlight's offers, one row's held by a fact and the other's by judgment, under one sort
 * declaration for the list inside every row. A second, action turn is Northlight retitling one
 * matched listing in place: both refs still resolve, the fact fails, and the values it cut off
 * are drawn broken. No re-synthesis follows — a broken fact fires nothing (task-7.6 decision 13).
 */
export const JOIN_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-join',
  beat: 110,
  title: 'The join, guessed and broken',
  prompt: 'which offers are there for my cameras?',
  turns: [
    {
      taskId: 'synthetic-join',
      kind: 'utterance',
      prompt: 'which offers are there for my cameras?',
      action: null,
      outcome: 'completed',
      durationMs: 900,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: layoutPaint(SYNTHESIS_SLOTS, 'Row'),
          texts: [],
        },
        {
          offsetMs: 300,
          stamp: {source: 'shop-a', role: 'fragment'},
          messages: shopAMessages(SHOP_A_CATALOG_ID, JOIN_ITEMS),
          texts: [],
        },
        {
          offsetMs: 500,
          stamp: {source: 'shop-b', role: 'fragment'},
          messages: shopBMessages(SHOP_B_CATALOG_ID, JOIN_PRODUCTS),
          texts: [],
        },
        {
          offsetMs: 900,
          stamp: {source: 'shell', role: 'fragment'},
          messages: synthesisMessages(JOIN_DOCUMENT, SHELL_CATALOG_ID),
          synthesis: {dataModel: JOIN_DOCUMENT.dataModel, sorts: JOIN_DOCUMENT.sorts},
          texts: [],
        },
      ],
    },
    {
      taskId: 'synthetic-join-retitle',
      kind: 'surface-action',
      prompt: '',
      action: {
        name: 'retitle',
        context: {},
        surfaceId: SHOP_B,
        sourceComponentId: 'list',
        timestamp: '2026-09-20T00:00:00Z',
      },
      outcome: 'completed',
      durationMs: 300,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shop-b', role: 'fragment'},
          messages: [
            msg({
              updateDataModel: {
                surfaceId: SHOP_B,
                path: '/products',
                value: JOIN_PRODUCTS_RETITLED.map(product => ({...product})),
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/**
 * A question past the header's four lines (task 7.14): the entity-join recording (beat 9)
 * replayed under a paragraph that ends in its own utterance, so the header clips and the ask —
 * the last sentence — sits behind "Show all". The agents' output is the recording's, unchanged.
 */
export const LONG_QUESTION =
  "I'm wrapping up Phase 7 before Friday's demo. A few of my Linear issues already have pull requests open, and I think a CI run failed over the weekend, but I've lost track of which is which. I also want to know whether any of those pull requests is still waiting on a review, and whether the issue about the shell-action report hanging through the tunnel ever got a branch pushed. What's the status of what I'm working on, and is anything blocked?";

function longQuestionBeat(): BeatFixture | undefined {
  const recorded = getBeatFixture(9);
  if (!recorded) return undefined;
  return {
    ...recorded,
    name: 'synthetic-long-question',
    beat: 116,
    title: 'A question past four lines',
    prompt: LONG_QUESTION,
    turns: recorded.turns.map((turn, i) => (i === 0 ? {...turn, prompt: LONG_QUESTION} : turn)),
  };
}

/** Far enough that a paced replay never reaches the merge while a page is looked at. */
const MERGE_HELD_MS = 10 * 60 * 1000;

/**
 * A recorded turn caught while the merge is made (task 7.15): every batch before the merged
 * view's own arrives at once, and the merged view is held back, so a paced replay rests with the
 * fragments filled and the reserved slot pending — the design canvas's merging board.
 */
function mergeHeldBack(fixture: BeatFixture | undefined, name: string, beat: number) {
  if (!fixture) return undefined;
  return {
    ...fixture,
    name,
    beat,
    title: `${fixture.title}, the merge held back`,
    turns: fixture.turns.map(turn => {
      const merge = turn.batches.findIndex(
        batch => batch.stamp?.source === SYNTHESIS_SOURCE && batch.stamp.role === 'fragment',
      );
      if (merge < 0) return turn;
      return {
        ...turn,
        batches: turn.batches.map((batch, i) => ({
          ...batch,
          offsetMs: i < merge ? 0 : MERGE_HELD_MS,
        })),
      };
    }),
  };
}

/** Resolve a synthetic beat by the name `?beat=` accepts. */
export function syntheticBeat(name: string): BeatFixture | undefined {
  switch (name) {
    case 'plain':
      return PLAIN_PAINT_BEAT;
    case 'plain-2':
      return SECOND_PLAIN_PAINT_BEAT;
    case 'validation':
      return VALIDATION_FAILURE_BEAT;
    case 'question':
      return QUESTION_BEAT;
    case 'composed':
      return COMPOSED_BEAT;
    case 'composed-solo':
      return COMPOSED_SOLO_BEAT;
    case 'composed-question':
      return COMPOSED_QUESTION_BEAT;
    case 'synthesis':
      return SYNTHESIS_BEAT;
    case 'navigation':
      return NAVIGATION_BEAT;
    case 'join':
      return JOIN_BEAT;
    case 'platform-answer':
      return PLATFORM_ANSWER_BEAT;
    case 'gap':
      return GAP_BEAT;
    case 'account-choice':
      return ACCOUNT_CHOICE_BEAT;
    case 'long-question':
      return longQuestionBeat();
    case 'merging':
      return mergeHeldBack(getBeatFixture(9), 'synthetic-merging', 117);
    case 'long-merging':
      return mergeHeldBack(longQuestionBeat(), 'synthetic-long-merging', 118);
    case 'trail':
      return trailBeat();
    case 'mixed-catalogs':
      return MIXED_CATALOGS_BEAT;
    default:
      // The store loop's (task-15.10 decision 6), then
      // Phase 8's and Phase 9's cases by the name less its prefix — `?beat=fast-failure` — and
      // each resting mid-way: `?beat=fast-failure-offered`, `?beat=step-unseen-working`.
      return (
        MIXED_ALONE_BEATS[name] ??
        storeLoopBeat(name) ??
        redletterBeats(name) ??
        gazetteerBeats(name) ??
        shadowNavigation(name) ??
        [...LATE_FAILURE_BEATS, ...LATE_FAILURE_RESTING, ...DURABLE_BEATS, ...DURABLE_RESTING].find(
          fixture => fixture.name === `synthetic-${name}`,
        )
      );
  }
}

/**
 * An action inside the root canvas's GitHub fragment (task-9.7 decision 7): the list repainted
 * under its own id as one pull request, titled — so that fragment's marker shows Back, named by
 * the list's title, on a real canvas from real stacks.
 */
const OPEN_PULL_REQUEST: BeatTurn = {
  taskId: 'synthetic-trail-open-pr',
  kind: 'surface-action',
  prompt: '',
  action: {
    name: 'open',
    context: {},
    surfaceId: 'github:pr-list',
    sourceComponentId: 'h',
    timestamp: '2026-09-25T00:00:00Z',
  },
  outcome: 'completed',
  durationMs: 120,
  batches: [
    {
      offsetMs: 0,
      stamp: {source: 'github', role: 'fragment'},
      messages: [
        msg({paintMeta: {surfaceId: 'github:pr-list', title: 'PR #42'}}),
        msg({createSurface: {surfaceId: 'github:pr-list', catalogId: CATALOG_ID}}),
        msg({
          updateComponents: {
            surfaceId: 'github:pr-list',
            components: [
              {id: 'root', component: 'Stack', direction: 'vertical', children: ['h', 'p']},
              {id: 'h', component: 'Heading', text: 'PR #42 — Resend a request the tunnel lost'},
              {id: 'p', component: 'Text', text: 'Open · 2 approvals · checks passing'},
            ],
          },
        }),
      ],
      texts: [],
    },
  ],
};

/**
 * The trail (task-9.6 decision 14): four questions, each a canvas of its own — a root, a child
 * asked from live, a branch asked from the first canvas, and the newest still loading with its
 * merge held back — so the rail shows every mark at once: Live, Viewing, from, the loading mark;
 * and the band stands on any past one. The first and third carry the Planner's title on the
 * layout surface; the second keeps the question as its label; the fourth, beat 9, carries the
 * title its recording holds. The root's GitHub fragment is
 * titled and then repainted by an action inside it (task-9.7 decision 7), so its marker shows
 * Back to the list.
 */
function trailBeat(): BeatFixture | undefined {
  const held = mergeHeldBack(getBeatFixture(9), 'synthetic-trail', 119);
  if (!held) return undefined;
  const titled = (turn: BeatTurn, title: string): BeatTurn => ({
    ...turn,
    batches: turn.batches.map((batch, i) =>
      i === 0
        ? {
            ...batch,
            messages: [msg({paintMeta: {surfaceId: 'shell:main', title}}), ...batch.messages],
          }
        : batch,
    ),
  });
  /** The vendor's own title on the batch that creates `surfaceId`: what names the step. */
  const fragmentTitled = (turn: BeatTurn, surfaceId: string, title: string): BeatTurn => ({
    ...turn,
    batches: turn.batches.map(batch =>
      batch.messages.some(
        message =>
          (message as {createSurface?: {surfaceId?: string}}).createSurface?.surfaceId ===
          surfaceId,
      )
        ? {...batch, messages: [msg({paintMeta: {surfaceId, title}}), ...batch.messages]}
        : batch,
    ),
  });
  return {
    ...held,
    title: 'The trail',
    prompt: COMPOSED_BEAT.prompt,
    turns: [
      fragmentTitled(
        titled(COMPOSED_BEAT.turns[0], 'Needs attention today'),
        'github:pr-list',
        'Pull requests',
      ),
      OPEN_PULL_REQUEST,
      PLATFORM_ANSWER_BEAT.turns[0],
      {...titled(SYNTHESIS_BEAT.turns[0], 'Camera prices, both stores'), askedFrom: 0},
      ...held.turns,
    ],
  };
}

/**
 * A platform answer (phase-6 decisions 2, 8): the Planner answers "what apps do I have?" itself,
 * in the shell catalog, from the installed-apps reader. No slot, no vendor: `shell:main` carries
 * a data model of literals — the apps as plain values — and a tree bound to it through the
 * catalog's list template, with a button into the App Library. The hub sends the data model
 * ahead of the tree (task-6.4 decision 11), and the turn closes right after first paint.
 */
export const PLATFORM_ANSWER_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-platform-answer',
  beat: 107,
  title: 'Platform answer',
  prompt: 'what apps do I have?',
  turns: [
    {
      taskId: 'synthetic-platform-answer',
      kind: 'utterance',
      prompt: 'what apps do I have?',
      action: null,
      outcome: 'completed',
      durationMs: 200,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: [
            msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}}),
            msg({
              updateDataModel: {
                surfaceId: 'shell:main',
                value: {
                  apps: [
                    {name: 'GitHub', skills: 'Pull requests, issues, reviews'},
                    {name: 'Gmail', skills: 'Inbox, search, drafting'},
                    {name: 'Google Calendar', skills: 'Events, RSVPs, scheduling'},
                  ],
                },
              },
            }),
            msg({
              updateComponents: {
                surfaceId: 'shell:main',
                components: [
                  {id: 'root', component: 'Column', children: ['heading', 'apps', 'manage']},
                  {id: 'heading', component: 'Text', text: 'Three apps are installed.'},
                  {
                    id: 'apps',
                    component: 'Table',
                    columns: ['App', 'What it does'],
                    children: {path: '/apps', componentId: 'app_row'},
                  },
                  {id: 'app_row', component: 'TableRow', children: ['app_name', 'app_skills']},
                  {id: 'app_name', component: 'Text', text: {'@path': 'name'}},
                  {id: 'app_skills', component: 'Text', text: {'@path': 'skills'}},
                  {
                    id: 'manage',
                    component: 'Button',
                    child: 'manage_label',
                    action: {functionCall: {'@call': 'openAppLibrary', args: {}}},
                  },
                  {id: 'manage_label', component: 'Text', text: 'Manage apps'},
                ],
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/**
 * A capability gap (phase-6 decision 6) with nothing to offer (phase-15 decision 6): nothing
 * installed serves "book me a flight" and nothing in the Store does, so the Planner names the gap
 * and places a `Slot` for it, and the painter stamps why there is no app; the catalog draws the
 * quiet line, whose Search the Store opens the Store with the gap as the query. No vendor is
 * dispatched, no prose is painted, and the turn closes at first paint.
 */
export const GAP_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-gap',
  beat: 108,
  title: 'Capability gap',
  prompt: 'book me a flight to Tokyo',
  turns: [
    {
      taskId: 'synthetic-gap',
      kind: 'utterance',
      prompt: 'book me a flight to Tokyo',
      action: null,
      outcome: 'completed',
      durationMs: 200,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: [
            msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId: 'shell:main',
                components: [
                  {id: 'root', component: 'Column', children: ['flight']},
                  {
                    id: 'flight',
                    component: 'Slot',
                    gap: 'flight booking',
                    offer: {apps: [], none: 'nothing'},
                  },
                ],
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/**
 * The account choice (task-12.6 decision 5): a command for Gmail, which has two accounts, naming
 * neither — the slot asks which, one press per account by its label.
 */
export const ACCOUNT_CHOICE_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-account-choice',
  beat: 119,
  title: 'Account choice',
  prompt: 'reply to Bob that I will be late',
  turns: [
    {
      taskId: 'synthetic-account-choice',
      kind: 'utterance',
      prompt: 'reply to Bob that I will be late',
      action: null,
      outcome: 'completed',
      durationMs: 200,
      batches: [
        {
          offsetMs: 0,
          stamp: {source: 'shell', role: 'shell'},
          messages: [
            msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}}),
            msg({
              updateComponents: {
                surfaceId: 'shell:main',
                components: [
                  {id: 'root', component: 'Column', children: ['ask']},
                  {
                    id: 'ask',
                    component: 'Slot',
                    chooseAccount: 'gmail',
                    label: 'Gmail',
                    accounts: [
                      {source: 'gmail.1', label: 'alice@example.com'},
                      {source: 'gmail.2', label: 'bob@example.com'},
                    ],
                  },
                ],
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/** A question paint: declared `kind="question"`, carried by a ConfirmationDialog root. */
export const QUESTION_BEAT: BeatFixture = {
  ...base,
  name: 'synthetic-question',
  beat: 102,
  title: 'Question paint',
  prompt: 'do the ambiguous thing',
  turns: [
    {
      taskId: 'synthetic-question',
      kind: 'utterance',
      prompt: 'do the ambiguous thing',
      action: null,
      outcome: 'completed',
      durationMs: 200,
      batches: [
        {
          offsetMs: 0,
          messages: [
            // The agent declares a question; the ConfirmationDialog root is its own convention,
            // validated agent-side, and no longer something the canvas infers.
            msg({paintMeta: {surfaceId: 'which-repo', kind: 'question'}}),
            msg({createSurface: {surfaceId: 'which-repo', catalogId: CATALOG_ID}}),
          ],
          texts: [],
        },
        {
          offsetMs: 100,
          messages: [
            msg({
              updateComponents: {
                surfaceId: 'which-repo',
                components: [
                  {
                    id: 'root',
                    component: 'ConfirmationDialog',
                    title: 'Which repository?',
                    confirmButtonContent: 'a2ui-project/a2ui',
                    cancelButtonContent: 'Somewhere else',
                    confirmAction: {event: {name: 'choose-a2ui-repo', context: {}}},
                    cancelAction: {event: {name: 'choose-other-repo', context: {}}},
                    children: ['body'],
                  },
                  {
                    id: 'body',
                    component: 'Text',
                    text: 'You have PRs in more than one repository.',
                  },
                ],
              },
            }),
          ],
          texts: [],
        },
      ],
    },
  ],
};

/** `shadow-navigation:<build>`: navigation into shadow roots, in the fixture's build (task-23.5). */
function shadowNavigation(name: string): BeatFixture | undefined {
  const build = /^shadow-navigation:([\w-]+)$/.exec(name)?.[1];
  return build ? shadowNavigationBeat(build) : undefined;
}
