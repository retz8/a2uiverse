/**
 * Navigation into shadow roots (task-23.5 decision 6): the navigation fixture, a catalog of plain
 * `HTMLElement` entries whose containers draw their children inside their own shadow roots, under a
 * merged view of the days it lists. The fragment's root is a panel holding a panel that repeats one
 * line per day, each row inside the list's open shadow root, inside the root's, and a sealed box
 * whose shadow root is closed. Each cell of the merged view is a ref into a row by its date.
 *
 * `shadow-navigation:<build>` names the fixture's build, which is in no table.
 */
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import {A2UI_VERSION} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import type {BeatFixture} from './beatFixtures';
import {NAV_CATALOG_ID} from './catalogIds';
import {REDLETTER_JAPAN} from './redletterScreens';
import {SYNTHESIS_SOURCE, synthesisMessages, type SynthesisDocument} from './synthesisFixture';

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: A2UI_VERSION, ...m}) as unknown as AgentToRendererMessage;

/** The fixture's source on the canvas, and the surface it paints there. */
export const NAV_SOURCE = 'nav';
export const NAV_SURFACE = `${NAV_SOURCE}:days`;

/** The days the fragment lists: Redletter's year of Japan's public holidays. */
const DAYS = REDLETTER_JAPAN.year.days.map(({date, name}) => ({date, name}));

/** A merged view over the fixture's days: each row's day and name, refs into its list by date. */
const MERGE_DOCUMENT: SynthesisDocument = {
  tree: {
    components: [
      {id: 'root', component: 'Column', children: ['heading', 'rows']},
      {id: 'heading', component: 'Text', text: '##### Days off in Japan'},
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
    rows: DAYS.map(({date}) => {
      const value = (field: string) => ({
        op: 'value',
        args: [{surface: NAV_SURFACE, pointer: `/days[date="${date}"]/${field}`}],
      });
      return {day: value('date'), name: value('name')};
    }),
  } as SynthesisDocument['dataModel'],
  sorts: [{path: '/rows', options: [{key: '/day', label: 'Day'}], key: '/day', direction: 'asc'}],
};

/** The fixture's screen: a list of rows two shadow roots deep, and a closed box beside it. */
const NAV_TREE = [
  {
    id: 'root',
    component: 'Panel',
    heading: 'Public holidays in Japan',
    children: ['list', 'aside'],
  },
  {id: 'list', component: 'Panel', children: {path: '/days', componentId: 'row'}},
  {id: 'row', component: 'Line', text: {'@path': 'name'}},
  {id: 'aside', component: 'Sealed', children: ['aside_text']},
  {id: 'aside_text', component: 'Line', text: {'@path': '/year'}},
];

export function shadowNavigationBeat(build: string): BeatFixture {
  const prompt = 'What public holidays does Japan have this year?';
  const taskId = 'synthetic-shadow-navigation';
  return {
    name: taskId,
    beat: 151,
    title: 'Navigation into shadow roots',
    model: 'synthetic',
    recordedAt: '2026-12-10T00:00:00Z',
    contextId: 'ctx-synthetic-shadow-navigation',
    chainedFrom: null,
    prompt,
    turns: [
      {
        taskId,
        kind: 'utterance',
        prompt,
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
                    {id: 'root', component: 'Column', children: ['slot_merge', 'attribution_nav']},
                    {
                      id: 'slot_merge',
                      component: 'Slot',
                      source: SYNTHESIS_SOURCE,
                      state: 'pending',
                      label: 'Synthesis',
                      content: 'shell',
                      columns: ['Day', 'Holiday'],
                    },
                    {
                      id: 'attribution_nav',
                      component: 'Attribution',
                      displayName: 'Holidays',
                      source: NAV_SOURCE,
                      child: 'slot_nav',
                    },
                    {
                      id: 'slot_nav',
                      component: 'Slot',
                      source: NAV_SOURCE,
                      state: 'pending',
                      label: 'Holidays',
                    },
                  ],
                },
              }),
            ],
            texts: [],
          },
          {
            offsetMs: 40,
            stamp: {source: NAV_SOURCE, role: 'fragment', builds: {[NAV_CATALOG_ID]: build}},
            messages: [
              msg({
                createSurface: {
                  surfaceId: NAV_SURFACE,
                  catalogId: NAV_CATALOG_ID,
                  sendDataModel: true,
                },
              }),
              msg({
                updateDataModel: {
                  surfaceId: NAV_SURFACE,
                  path: '/',
                  value: {days: DAYS, year: `${DAYS.length} public holidays`},
                },
              }),
              msg({updateComponents: {surfaceId: NAV_SURFACE, components: NAV_TREE}}),
            ],
            texts: [],
          },
          {
            offsetMs: 80,
            stamp: {source: SYNTHESIS_SOURCE, role: 'fragment'},
            messages: synthesisMessages(MERGE_DOCUMENT, SHELL_CATALOG_ID),
            synthesis: {dataModel: MERGE_DOCUMENT.dataModel, sorts: MERGE_DOCUMENT.sorts},
            texts: [],
          },
        ],
      },
    ],
  };
}
