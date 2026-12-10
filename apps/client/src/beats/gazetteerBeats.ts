/**
 * Gazetteer's synthetic beats (task-23.4 decision 18): the places to see app's screen as its agent
 * paints it, in a catalog of custom elements made in Vue, each drawing in its own shadow root,
 * drawn in the build the table names.
 *
 * - `gazetteer`: one canvas holding Gazetteer's Kyoto beside Redletter's Japan over Golden Week
 *   and Florin's converter, three catalogs of custom elements on one page, a slot each.
 * - `gazetteer-merge`: Gazetteer's Kyoto under a merged view of its places, each cell a ref into a
 *   row of Gazetteer's list by its name, for navigation to land on.
 */
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import {A2UI_VERSION} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import type {BeatBatch, BeatFixture, BeatTurn} from './beatFixtures';
import {HOLIDAYS_CATALOG_ID, PLACES_CATALOG_ID, RATES_CATALOG_ID} from './catalogIds';
import {GAZETTEER_KYOTO, GAZETTEER_TREE} from './gazetteerScreens';
import {REDLETTER_SOURCE, REDLETTER_SURFACE} from './redletterBeats';
import {REDLETTER_JAPAN, REDLETTER_TREE} from './redletterScreens';
import {FLORIN_PAIRS, FLORIN_TREE} from './storeLoopBeats';
import {SYNTHESIS_SOURCE, synthesisMessages, type SynthesisDocument} from './synthesisFixture';

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: A2UI_VERSION, ...m}) as unknown as AgentToRendererMessage;

type Component = Record<string, unknown> & {id: string; component: string};

const base = {
  model: 'synthetic',
  recordedAt: '2026-12-10T00:00:00Z',
  contextId: 'ctx-synthetic-gazetteer',
  chainedFrom: null,
};

/** Gazetteer's source on the canvas, and the surface its screen is painted on there. */
export const GAZETTEER_SOURCE = 'places';
export const GAZETTEER_SURFACE = `${GAZETTEER_SOURCE}:places-1`;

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

/** A vendor's screen as its agent paints it: create, the data model, the tree. */
const paintBatch = (
  offsetMs: number,
  source: string,
  surfaceId: string,
  catalogId: string,
  value: unknown,
  components: unknown[],
): BeatBatch => ({
  offsetMs,
  stamp: {source, role: 'fragment'},
  messages: [
    msg({createSurface: {surfaceId, catalogId, sendDataModel: true}}),
    msg({updateDataModel: {surfaceId, path: '/', value}}),
    msg({updateComponents: {surfaceId, components}}),
  ],
  texts: [],
});

/** Gazetteer's screen as its agent paints it: create, the data model one path at a time, the tree. */
const gazetteerBatch = (offsetMs: number): BeatBatch => ({
  offsetMs,
  stamp: {source: GAZETTEER_SOURCE, role: 'fragment'},
  messages: [
    msg({
      createSurface: {
        surfaceId: GAZETTEER_SURFACE,
        catalogId: PLACES_CATALOG_ID,
        sendDataModel: true,
      },
    }),
    ...Object.entries(GAZETTEER_KYOTO).map(([key, value]) =>
      msg({updateDataModel: {surfaceId: GAZETTEER_SURFACE, path: `/${key}`, value}}),
    ),
    msg({updateComponents: {surfaceId: GAZETTEER_SURFACE, components: GAZETTEER_TREE}}),
  ],
  texts: [],
});

/** Gazetteer beside Redletter and Florin: three catalogs of custom elements, each in its frame. */
function gazetteerBeat(): BeatFixture {
  const prompt =
    "I'm in Kyoto from 29 April to 5 May 2027: what should I see, are there public holidays, and how much is 100 dollars in euros?";
  return {
    ...base,
    name: 'synthetic-gazetteer',
    beat: 152,
    title: 'Gazetteer beside Redletter and Florin',
    prompt,
    turns: [
      utterance('synthetic-gazetteer', prompt, [
        layoutBatch([
          {
            id: 'root',
            component: 'Column',
            children: ['attribution_places', 'attribution_holidays', 'attribution_rates'],
          },
          ...vendorSlot(GAZETTEER_SOURCE, 'Gazetteer'),
          ...vendorSlot(REDLETTER_SOURCE, 'Redletter'),
          ...vendorSlot('rates', 'Florin'),
        ]),
        gazetteerBatch(40),
        paintBatch(
          50,
          REDLETTER_SOURCE,
          REDLETTER_SURFACE,
          HOLIDAYS_CATALOG_ID,
          REDLETTER_JAPAN,
          REDLETTER_TREE,
        ),
        paintBatch(
          60,
          'rates',
          'rates:converter',
          RATES_CATALOG_ID,
          FLORIN_PAIRS['USD-EUR'],
          FLORIN_TREE,
        ),
      ]),
    ],
  };
}

/** A merged view over Gazetteer's places: each row's name and line, refs into its list by name. */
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
      {id: 'heading', component: 'Text', text: '##### Places to see in Kyoto'},
      {id: 'sort', component: 'SortControl', sort: {'@path': '/sorts/0'}},
      {
        id: 'rows',
        component: 'Table',
        columns: ['Place', 'What it is'],
        children: {path: '/rows', componentId: 'row'},
      },
      {id: 'row', component: 'TableRow', children: ['c_name', 'c_about']},
      {id: 'c_name', component: 'DerivedValue', cell: {'@path': 'name'}},
      {id: 'c_about', component: 'DerivedValue', cell: {'@path': 'about'}},
    ],
  },
  dataModel: {
    rows: GAZETTEER_KYOTO.places.map(({name}) => {
      const value = (field: string) => ({
        op: 'value',
        args: [{surface: GAZETTEER_SURFACE, pointer: `/places[name="${name}"]/${field}`}],
      });
      return {name: value('name'), about: value('description')};
    }),
  } as SynthesisDocument['dataModel'],
  sorts: [
    {path: '/rows', options: [{key: '/name', label: 'Place'}], key: '/name', direction: 'asc'},
  ],
};

function gazetteerMergeBeat(): BeatFixture {
  const prompt = 'What should I see in Kyoto?';
  return {
    ...base,
    name: 'synthetic-gazetteer-merge',
    beat: 153,
    title: 'A merged view over Gazetteer’s places',
    prompt,
    turns: [
      utterance('synthetic-gazetteer-merge', prompt, [
        layoutBatch([
          {id: 'root', component: 'Column', children: ['slot_merge', 'attribution_places']},
          {
            id: 'slot_merge',
            component: 'Slot',
            source: SYNTHESIS_SOURCE,
            state: 'pending',
            label: 'Synthesis',
            content: 'shell',
            columns: ['Place', 'What it is'],
          },
          ...vendorSlot(GAZETTEER_SOURCE, 'Gazetteer'),
        ]),
        gazetteerBatch(40),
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

/** Gazetteer's beats by the name `?beat=` takes. */
export function gazetteerBeats(name: string): BeatFixture | undefined {
  if (name === 'gazetteer') return gazetteerBeat();
  if (name === 'gazetteer-merge') return gazetteerMergeBeat();
  return undefined;
}
