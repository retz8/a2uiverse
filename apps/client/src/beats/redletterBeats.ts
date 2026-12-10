/**
 * Redletter's synthetic beats (task-23.3 decision 20): the public holidays app's screen as its
 * agent paints it, in a catalog of custom elements made in Svelte, each drawing in its own shadow
 * root, drawn in the build the table names.
 *
 * - `redletter`: one canvas holding Redletter's Japan over Golden Week beside Florin's converter,
 *   two catalogs of custom elements on one page, a slot each.
 * - `redletter-merge`: Redletter's Japan under a merged view of its days, each cell a ref into a
 *   row of Redletter's list by its date, for navigation to land on.
 */
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import {A2UI_VERSION} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import type {BeatBatch, BeatFixture, BeatTurn} from './beatFixtures';
import {HOLIDAYS_CATALOG_ID, RATES_CATALOG_ID} from './catalogIds';
import {REDLETTER_JAPAN, REDLETTER_TREE} from './redletterScreens';
import {FLORIN_PAIRS, FLORIN_TREE} from './storeLoopBeats';
import {SYNTHESIS_SOURCE, synthesisMessages, type SynthesisDocument} from './synthesisFixture';

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: A2UI_VERSION, ...m}) as unknown as AgentToRendererMessage;

type Component = Record<string, unknown> & {id: string; component: string};

const base = {
  model: 'synthetic',
  recordedAt: '2026-12-10T00:00:00Z',
  contextId: 'ctx-synthetic-redletter',
  chainedFrom: null,
};

/** Redletter's source on the canvas, and the surface its screen is painted on there. */
export const REDLETTER_SOURCE = 'holidays';
export const REDLETTER_SURFACE = `${REDLETTER_SOURCE}:holidays-1`;

const utterance = (taskId: string, prompt: string, batches: BeatBatch[]): BeatTurn => ({
  taskId,
  kind: 'utterance',
  prompt,
  action: null,
  outcome: 'completed',
  durationMs: 200,
  batches,
});

/** A vendor's slot as the painter wraps it: the `Attribution` naming its source, the `Slot`. */
const vendorSlot = (source: string, name: string): Component[] => [
  {
    id: `attribution_${source}`,
    component: 'Attribution',
    displayName: name,
    source,
    child: `slot_${source}`,
  },
  {id: `slot_${source}`, component: 'Slot', source, state: 'pending', label: name},
];

const layoutBatch = (components: Component[]): BeatBatch => ({
  offsetMs: 0,
  stamp: {source: 'shell', role: 'shell'},
  messages: [
    msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}}),
    msg({updateComponents: {surfaceId: 'shell:main', components}}),
  ],
  texts: [],
});

/** Redletter's screen as its agent paints it: create, the data model, the tree. */
const redletterBatch = (offsetMs: number): BeatBatch => ({
  offsetMs,
  stamp: {source: REDLETTER_SOURCE, role: 'fragment'},
  messages: [
    msg({
      createSurface: {
        surfaceId: REDLETTER_SURFACE,
        catalogId: HOLIDAYS_CATALOG_ID,
        sendDataModel: true,
      },
    }),
    msg({updateDataModel: {surfaceId: REDLETTER_SURFACE, path: '/', value: REDLETTER_JAPAN}}),
    msg({updateComponents: {surfaceId: REDLETTER_SURFACE, components: REDLETTER_TREE}}),
  ],
  texts: [],
});

/** Redletter beside Florin: two catalogs of custom elements, each in its own frame. */
function redletterBeat(): BeatFixture {
  const prompt =
    'Any public holidays in Japan during Golden Week, and how much is 100 dollars in euros?';
  const florinSurface = 'rates:converter';
  return {
    ...base,
    name: 'synthetic-redletter',
    beat: 149,
    title: 'Redletter beside Florin',
    prompt,
    turns: [
      utterance('synthetic-redletter', prompt, [
        layoutBatch([
          {
            id: 'root',
            component: 'Column',
            children: ['attribution_holidays', 'attribution_rates'],
          },
          ...vendorSlot(REDLETTER_SOURCE, 'Redletter'),
          ...vendorSlot('rates', 'Florin'),
        ]),
        redletterBatch(40),
        {
          offsetMs: 60,
          stamp: {source: 'rates', role: 'fragment'},
          messages: [
            msg({
              createSurface: {
                surfaceId: florinSurface,
                catalogId: RATES_CATALOG_ID,
                sendDataModel: true,
              },
            }),
            msg({
              updateDataModel: {
                surfaceId: florinSurface,
                path: '/',
                value: FLORIN_PAIRS['USD-EUR'],
              },
            }),
            msg({updateComponents: {surfaceId: florinSurface, components: FLORIN_TREE}}),
          ],
          texts: [],
        },
      ]),
    ],
  };
}

/** A merged view over Redletter's days: each row's day and name, refs into its list by date. */
const MERGE_DOCUMENT: SynthesisDocument = {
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
      {id: 'heading', component: 'Text', text: '##### Days off in Japan'},
      {id: 'sort', component: 'SortControl', sort: {'@path': '/sorts/0'}},
      {
        id: 'rows',
        component: 'Table',
        columns: ['Day', 'Holiday'],
        children: {path: '/rows', componentId: 'row'},
      },
      {id: 'row', component: 'TableRow', children: ['c_day', 'c_name']},
      {id: 'c_day', component: 'DerivedValue', cell: {'@path': 'day'}},
      {id: 'c_name', component: 'DerivedValue', cell: {'@path': 'name'}},
    ],
  },
  dataModel: {
    rows: REDLETTER_JAPAN.days.map(({date}) => {
      const value = (field: string) => ({
        op: 'value',
        args: [{surface: REDLETTER_SURFACE, pointer: `/days[date="${date}"]/${field}`}],
      });
      return {day: value('date'), name: value('name')};
    }),
  } as SynthesisDocument['dataModel'],
  sorts: [{path: '/rows', options: [{key: '/day', label: 'Day'}], key: '/day', direction: 'asc'}],
};

function redletterMergeBeat(): BeatFixture {
  const prompt = 'What days off are there in Japan during Golden Week?';
  return {
    ...base,
    name: 'synthetic-redletter-merge',
    beat: 150,
    title: 'A merged view over Redletter’s days',
    prompt,
    turns: [
      utterance('synthetic-redletter-merge', prompt, [
        layoutBatch([
          {id: 'root', component: 'Column', children: ['slot_merge', 'attribution_holidays']},
          {
            id: 'slot_merge',
            component: 'Slot',
            source: SYNTHESIS_SOURCE,
            state: 'pending',
            label: 'Synthesis',
            content: 'shell',
            columns: ['Day', 'Holiday'],
          },
          ...vendorSlot(REDLETTER_SOURCE, 'Redletter'),
        ]),
        redletterBatch(40),
        {
          offsetMs: 80,
          stamp: {source: SYNTHESIS_SOURCE, role: 'fragment'},
          messages: synthesisMessages(MERGE_DOCUMENT, SHELL_CATALOG_ID),
          synthesis: {dataModel: MERGE_DOCUMENT.dataModel, sorts: MERGE_DOCUMENT.sorts},
          texts: [],
        },
      ]),
    ],
  };
}

/** Redletter's beats by the name `?beat=` takes. */
export function redletterBeats(name: string): BeatFixture | undefined {
  if (name === 'redletter') return redletterBeat();
  if (name === 'redletter-merge') return redletterMergeBeat();
  return undefined;
}
