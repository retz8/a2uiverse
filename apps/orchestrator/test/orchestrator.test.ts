import {createServer, type Server} from 'node:http';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import type {Message} from '@a2a-js/sdk';
import {ClientFactory, type Client} from '@a2a-js/sdk/client';
import {
  a2uiDatas,
  clientMessage,
  collect,
  contextIdOf,
  contextOf,
  dataPart,
  endsTurn,
  isStatusUpdate,
  metadataOf,
  partsOf,
  requestOf,
  stampOf,
  stateOf,
  statusOf,
  taskIdOf,
  TaskState,
  textPart,
  textsOf as wordsIn,
  type WireEvent,
} from './privateWire.js';
import type {Express} from 'express';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import {dataOf} from '../src/a2a/parts.js';
import {buildOrchestrator} from '../src/app.js';
import type {PlanRecord, SynthesisRecord} from '../src/journal/types.js';
import type {LayoutSurface} from '../src/planner/document.js';
import type {Planner, PlanOutcome} from '../src/planner/planner.js';
import {PLAN_CACHE_FILE} from '../src/planner/planCache.js';
import {FakeEmbedder} from '@a2uiverse/embedder';
import {nowhere} from './fakeMarketplace.js';
import {
  commitList,
  FakePlanner,
  layoutFor,
  MalformedPlanner,
  plannedWith,
  StreamingPlanner,
  tellLayout,
  ThrowingPlanner,
} from './fakePlanner.js';
import {
  bestPriceView,
  decline,
  FakeSynthesizer,
  HeldSynthesizer,
  StreamingSynthesizer,
} from './fakeSynthesizer.js';
import type {
  SynthesisAnswer,
  SynthesisCall,
  SynthesisModel,
} from '../src/synthesizer/synthesizer.js';
import {
  A2UI_EXTENSION_URI,
  BASIC_CATALOG_ID,
  canvasParentMetadata,
  clientSessionMetadata,
  clipPaintMetaTitle,
  operationData,
  A2UI_SHELL_MIME_TYPE,
  shellPart,
  SYNTHESIS_KEY,
  type SynthesisPayload,
} from '@a2uiverse/sdk';
import type {Synthesis} from '../src/synthesizer/document.js';
import {
  deterministicScript,
  FAKE_CATALOG_ID,
  startFakeVendor,
  type FakeVendor,
  type Message as VendorMessage,
  type Script,
} from './fakeVendor.js';
import type {Part as VendorPart} from '@a2a-js/sdk-v0_3';
import {fixtureArtifact} from './registryFixture.js';
import type {FaultMap} from '../src/agentsPool/faults.js';
import {withGuidance} from '../src/agentsPool/credentialBar.js';
import type {AccountStore} from '../src/accounts/accounts.js';

const APPS = ['github', 'gmail', 'calendar'] as const;
type AppId = (typeof APPS)[number];
/** Each fake vendor's card name: the app's display name, as the card is the app (task-11.4 decision 8). */
const NAMES: Record<AppId, string> = {
  github: 'GitHub',
  gmail: 'Gmail',
  calendar: 'Google Calendar',
};

let dir: string;
let vendors: Partial<Record<AppId, FakeVendor>> = {};
let server: Server | undefined;
/** Every gate a test made, opened at teardown so a failed test leaves no press hanging. */
let gates: Array<() => void> = [];

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'a2uiverse-orch-'));
});
afterEach(async () => {
  for (const open of gates) open();
  gates = [];
  await new Promise<void>(resolve => (server ? server.close(() => resolve()) : resolve()));
  server = undefined;
  for (const vendor of Object.values(vendors)) await vendor.close().catch(() => {});
  vendors = {};
  await rm(dir, {recursive: true, force: true});
});

/** A layout with one slot per app, in the given order, stacked in a column. */
const planFor = (apps: readonly AppId[]): LayoutSurface => layoutFor(apps);

async function boot(
  options: {
    scripts?: Partial<Record<AppId, Script>>;
    planner?: Planner;
    synthesizer?: SynthesisModel;
    closeAfterInit?: AppId[];
    softDeadlineMs?: number;
    hardCapMs?: number;
    heartbeatMs?: number;
    stepQuietMs?: number;
    faults?: FaultMap;
    /** The apps installed after startup; every one unless a test says otherwise. */
    installed?: readonly AppId[];
    /** The accounts held per app (task 12.4); none unless a test says otherwise. */
    accounts?: AccountStore;
    shortlistCap?: number;
    /** The plan cache (task-17.6 decision 10); off unless a test turns it on. */
    planCache?: boolean;
  } = {},
) {
  for (const appId of APPS) {
    const vendor = await startFakeVendor({
      name: NAMES[appId],
      description: `${appId} agent`,
      script: options.scripts?.[appId],
    });
    vendors[appId] = vendor;
  }
  const ready: {app?: Express} = {};
  server = createServer((req, res) => ready.app!(req, res));
  await new Promise<void>(resolve => server!.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('no port');
  const url = `http://127.0.0.1:${address.port}`;
  const built: Parameters<typeof buildOrchestrator>[0] = {
    config: {
      port: address.port,
      baseUrl: url,
      stateDir: dir,
      debugIds: false,
      googleApiKey: undefined,
      anthropicApiKey: undefined,
      plannerModelId: 'test-model',
      plannerEffort: 'low',
      shortlistCap: options.shortlistCap ?? 5,
      planCache: options.planCache ?? false,
      synthesizerModelId: 'test-model',
      synthesizerEffort: 'low',
      softDeadlineMs: options.softDeadlineMs ?? 10_000,
      hardCapMs: options.hardCapMs ?? 300_000,
      heartbeatMs: options.heartbeatMs ?? 30_000,
      faults: options.faults ?? new Map(),
      // No marketplace in these turns: the boot's check finds it unreached and goes on.
      marketplaceUrl: await nowhere(),
      marketplaceTimeoutMs: 2_000,
    },
    overrides: {
      embedder: new FakeEmbedder(),
      planner: options.planner ?? new FakePlanner(() => planFor(APPS)),
      ...(options.synthesizer ? {synthesisModel: options.synthesizer} : {}),
      // The step quiet is its own test's to lengthen; elsewhere a step walks as soon as it can.
      stepQuietMs: options.stepQuietMs ?? 0,
      ...(options.accounts ? {accounts: options.accounts} : {}),
    },
  };
  const orchestrator = buildOrchestrator(built);
  await orchestrator.init();
  ready.app = orchestrator.app;
  // A fresh state directory is an empty registry: each fake vendor is installed through the
  // operation, handing the catalog its script paints in (task-11.4 decision 17).
  const artifact = await fixtureArtifact(FAKE_CATALOG_ID);
  for (const appId of options.installed ?? APPS) {
    const installed = await orchestrator.registry.install({
      appId,
      cardUrl: `${vendors[appId]!.url}/.well-known/agent-card.json`,
      catalogs: [artifact],
    });
    if (!installed.ok) throw new Error(`install ${appId}: ${installed.findings.join('; ')}`);
  }
  for (const appId of options.closeAfterInit ?? []) {
    await vendors[appId]!.close();
    delete vendors[appId];
  }
  const client: Client = await new ClientFactory().createFromUrl(url);
  return {url, client, orchestrator, rebuild: () => buildOrchestrator(built)};
}

/**
 * A question at the palette. It opens a composition of its own (task-9.3 decision 1): no contextId
 * unless a test sets one, and, asked from a composition, that composition as its parent (decision 2).
 */
function utterance(text: string, contextId?: string, parent?: string): Message {
  return clientMessage([textPart(text)], {
    ...(contextId ? {contextId} : {}),
    metadata: {
      a2uiRendererDataModel: {version: '1.0', surfaces: {}},
      ...(parent ? canvasParentMetadata(parent) : {}),
    },
  });
}

type AnyEvent = WireEvent;

/** The shell paints in stream order: each as its list of A2UI ops. */
function shellPaints(events: AnyEvent[]): Array<Array<Record<string, unknown>>> {
  return events
    .filter(e => isStatusUpdate(e) && stampOf(e)?.role === 'shell' && !endsTurn(e))
    .map(a2uiDatas)
    .filter(datas => datas.length > 0);
}

function slotStates(paint: Array<Record<string, unknown>>): Record<string, string> {
  const update = paint.find(d => d.updateComponents) ?? {};
  const components =
    (update.updateComponents as {components?: Array<Record<string, unknown>>})?.components ?? [];
  const states: Record<string, string> = {};
  for (const c of components) {
    if (c.component === 'Slot') states[c.source as string] = c.state as string;
  }
  return states;
}

/**
 * The journal is appended after the client's stream ends, so a line is polled for rather than
 * read. Every caller needs the lines it asks for: timing out returns short and the assertion
 * then fails on an `undefined` line, which reads as a logic bug rather than a slow disk. So the
 * timeout says what it is, and the budget is generous enough to survive `turbo run test`
 * building every other package alongside it.
 */
/** The journal's turn lines — the registry's lines, the boot's installs among them, left out. */
async function journalLines(expected: number) {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const text = await readFile(join(dir, 'intent-journal.jsonl'), 'utf8').catch(() => '');
    const lines = text
      .split('\n')
      .filter(Boolean)
      .map(l => JSON.parse(l) as Record<string, unknown>)
      .filter(line => line.kind !== 'registry');
    if (lines.length >= expected) return lines;
    if (Date.now() > deadline) {
      throw new Error(`journal never reached ${expected} line(s) — saw ${lines.length}`);
    }
    await new Promise(resolve => setTimeout(resolve, 10));
  }
}

/** A layout with the synthesis slot first, then one slot per app (task-4.4 decision 6). */
const planWithSynthesis = (apps: readonly AppId[]): LayoutSurface =>
  layoutFor(apps, {merged: 'Compare across both.'});

describe('orchestrator', () => {
  test('the synthesis slot is never dispatched: only the sources receive requests', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
    });
    const events = await collect(client, utterance('compare the two'));
    expect(vendors.github!.requests).toHaveLength(1);
    expect(vendors.gmail!.requests).toHaveLength(1);
    expect(vendors.calendar!.requests).toHaveLength(0);
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
    // Not dispatched means no dispatch record — and no failed slot from a dispatch that never could succeed.
    const [line] = await journalLines(1);
    const dispatched = (line.dispatch as Array<{source: string}>).map(d => d.source).sort();
    expect(dispatched).toEqual(['github', 'gmail']);
    const paints = shellPaints(events);
    expect(slotStates(paints.at(-1)!)['shell']).not.toBe('failed');
  });

  test('logs one line per inbound request and one when the turn closes, with kind, task, size and outcome (task 5.7)', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const {client} = await boot();
      const events = await collect(client, utterance('my day at a glance'));
      const taskId = taskIdOf(events[0]!);
      // The client's stream ends on the final status; the closing line lands a tick later.
      await new Promise(resolve => setTimeout(resolve, 100));
      const lines = log.mock.calls.map(c => String(c[0]));
      expect(lines.some(l => l.includes(`← utterance task=${taskId}`) && /\d+ bytes/.test(l))).toBe(
        true,
      );
      expect(
        lines.some(l => l.includes(`✓ utterance task=${taskId} completed`) && /\d+ ms/.test(l)),
      ).toBe(true);
    } finally {
      log.mockRestore();
    }
  });

  test('serves the card with the A2UI extension and the platform’s skills at the configured base URL', async () => {
    const {client, url} = await boot();
    const card = await client.getAgentCard();
    expect(card.supportedInterfaces.map(i => i.url)).toEqual([url]);
    expect(card.capabilities?.extensions.map(e => e.uri)).toEqual([A2UI_EXTENSION_URI]);
    expect(card.skills.map(s => s.id)).toEqual([
      'palette',
      'platform',
      'canvas',
      'installed-apps',
      'find-and-install',
      'publish',
    ]);
  });

  test('the Planner is handed the composition the question was asked from and a shortlist carrying the platform’s card (phase-6 decision 1, task-9.3 decision 2)', async () => {
    const planner = new FakePlanner();
    const {client} = await boot({planner});
    const [first] = await collect(client, utterance('what apps do I have?'));
    expect(planner.calls).toHaveLength(1);
    // A root composition: nothing to read from.
    expect(planner.calls[0]!.askedFrom).toBeUndefined();
    const ids = planner.calls[0]!.shortlist.map(e => e.record.id).sort();
    expect(ids).toEqual(['calendar', 'github', 'gmail', 'shell']);
    const shell = planner.calls[0]!.shortlist.find(e => e.record.id === 'shell')!;
    expect(shell.card.skills.map(s => s.id)).toContain('installed-apps');
    expect(shell.record.entitlement).toEqual([SHELL_CATALOG_ID]);

    // A question asked from that composition names it: the readers describe it.
    const [child] = await collect(
      client,
      utterance('and the calendar?', undefined, contextIdOf(first)),
    );
    expect(contextIdOf(child)).not.toBe(contextIdOf(first));
    expect(planner.calls[1]!.askedFrom).toBe(contextIdOf(first));
    const lines = await journalLines(2);
    expect(lines.find(l => l.clientContextId === contextIdOf(child))!.plan).toMatchObject({
      parent: contextIdOf(first),
    });
  });

  test('a parent the session does not hold is planned as a root (task-9.3 decision 3)', async () => {
    const planner = new FakePlanner();
    const {client} = await boot({planner});
    const events = await collect(client, utterance('hello', undefined, 'ctx-gone'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(planner.calls[0]!.askedFrom).toBeUndefined();
    const lines = await journalLines(1);
    expect(lines[0]!.plan).not.toHaveProperty('parent');
  });

  test('the Planner’s title leads the shell create as the shell’s own paintMeta, clipped to the cap (task-9.3 decision 4)', async () => {
    const long = 'Pull requests, issues and runs waiting on you across every tool';
    const {client} = await boot({
      planner: new FakePlanner(() => ({...layoutFor(['github']), title: long})),
    });
    const events = await collect(client, utterance('what needs my review?'));
    const create = events.find(
      e =>
        isStatusUpdate(e) &&
        stampOf(e)?.role === 'shell' &&
        a2uiDatas(e).some(d => d.createSurface !== undefined),
    )!;
    const parts = partsOf(create);
    expect(parts[0]).toEqual(
      shellPart({paintMeta: {surfaceId: 'shell:main', title: clipPaintMetaTitle(long)}}),
    );
    expect(dataOf(parts[1]!)?.createSurface).toBeDefined();
    // Not an A2UI message: the extractor never takes it.
    expect(a2uiDatas(create).some(d => d.paintMeta !== undefined)).toBe(false);
    const lines = await journalLines(1);
    expect(lines[0]!.plan).toMatchObject({title: clipPaintMetaTitle(long), titleClipped: true});
  });

  test('a plan without a title paints no paintMeta', async () => {
    const {client} = await boot({planner: new FakePlanner(() => layoutFor(['github']))});
    const events = await collect(client, utterance('what needs my review?'));
    const create = events.find(
      e =>
        isStatusUpdate(e) &&
        stampOf(e)?.role === 'shell' &&
        a2uiDatas(e).some(d => d.createSurface !== undefined),
    )!;
    expect(dataOf(partsOf(create)[0]!)?.createSurface).toBeDefined();
  });

  test('a message received twice runs once: the second is refused, nothing dispatched again (task-7.9)', async () => {
    // The client re-sends a request that got no answer through the tunnel, under the same
    // message id. Were the first only slow, a second run would repeat a vendor's write.
    const planner = new FakePlanner();
    const {client} = await boot({planner});
    const message = utterance('what apps do I have?');
    const first = await collect(client, message);
    expect(stateOf(first.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(planner.calls).toHaveLength(1);

    const second = await collect(client, {...message, contextId: contextOf(first)});
    const final = second.at(-1)!;
    expect(endsTurn(final)).toBe(true);
    expect(stateOf(final)).toBe(TaskState.TASK_STATE_FAILED);
    expect(planner.calls).toHaveLength(1);
    expect(await journalLines(1)).toHaveLength(1);
  });

  test('fan-out: shell paint precedes every vendor event; fragments stamped and namespaced; one final', async () => {
    const {client, orchestrator} = await boot();
    const events = await collect(client, utterance('my day at a glance'));

    // Synthetic task first, stamped as the shell.
    expect(events[0].payload?.$case).toBe('task');
    expect(stampOf(events[0])).toEqual({source: 'shell', role: 'shell'});

    // The first paint is the shell surface, before any vendor-sourced event.
    const firstVendorIndex = events.findIndex(e => stampOf(e)?.role === 'fragment');
    const shellPaintIndex = events.findIndex(
      e => stampOf(e)?.role === 'shell' && a2uiDatas(e).length > 0,
    );
    expect(shellPaintIndex).toBeGreaterThan(-1);
    expect(firstVendorIndex).toBeGreaterThan(shellPaintIndex);

    const [firstPaint] = shellPaints(events);
    expect(firstPaint[0].createSurface).toMatchObject({surfaceId: 'shell:main'});
    expect(slotStates(firstPaint)).toEqual({
      github: 'pending',
      gmail: 'pending',
      calendar: 'pending',
    });
    // Every vendor slot is wrapped in an Attribution holding it as child (task-6.4 decision 3).
    const painted = (
      firstPaint.find(d => d.updateComponents)!.updateComponents as {
        components: Array<Record<string, unknown>>;
      }
    ).components;
    for (const appId of APPS) {
      expect(painted).toContainEqual({
        id: `attribution_slot_${appId}`,
        component: 'Attribution',
        displayName: expect.any(String),
        source: appId,
        child: `slot_${appId}`,
      });
    }
    expect(painted.find(c => c.id === 'root')!.children).toEqual(
      APPS.map(appId => `attribution_slot_${appId}`),
    );

    // Every fragment event carries source + role, no slot, and namespaced surfaceIds.
    const fragmentEvents = events.filter(e => stampOf(e)?.role === 'fragment');
    expect(fragmentEvents.length).toBeGreaterThanOrEqual(3);
    const createdSurfaces = new Set<string>();
    for (const event of fragmentEvents) {
      const stamp = stampOf(event)!;
      expect(stamp).not.toHaveProperty('slot');
      for (const data of a2uiDatas(event)) {
        const create = data.createSurface as {surfaceId: string} | undefined;
        if (create) createdSurfaces.add(create.surfaceId);
      }
    }
    expect(createdSurfaces).toEqual(new Set(['github:s1', 'gmail:s1', 'calendar:s1']));
    // Each event carrying A2UI names the build the registry holds of the app's catalog
    // (task-15.6 decision 2); the settled marker carries none.
    const build = orchestrator.registry.builds('github')![FAKE_CATALOG_ID];
    expect(build).toBeDefined();
    for (const event of fragmentEvents) {
      const builds = stampOf(event)!.builds;
      if (a2uiDatas(event).length > 0) expect(builds).toEqual({[FAKE_CATALOG_ID]: build});
      else expect(builds).toBeUndefined();
    }
    // Each source's stream ends with one marker event: the stamp says settled, no parts ride it
    // (task-8.7 decision 25).
    for (const appId of APPS) {
      const own = fragmentEvents.filter(e => stampOf(e)?.source === appId);
      const last = own[own.length - 1]!;
      expect(stampOf(last)).toMatchObject({source: appId, role: 'fragment', settled: true});
      expect(a2uiDatas(last)).toEqual([]);
      expect(own.slice(0, -1).every(e => stampOf(e)?.settled === undefined)).toBe(true);
    }

    // Exactly one final, owned by the executor, completed.
    const finals = events.filter(e => endsTurn(e));
    expect(finals).toHaveLength(1);
    expect(events.at(-1)).toBe(finals[0]);
    expect(stateOf(finals[0]!)).toBe(TaskState.TASK_STATE_COMPLETED);

    // Vendors received the Planner's prose, not the utterance, with no a2uiverse metadata.
    for (const appId of APPS) {
      const [request] = vendors[appId]!.requests;
      const textPart = request.message.parts.find(p => p.kind === 'text');
      expect(textPart && 'text' in textPart ? textPart.text : '').toBe(
        withGuidance(`Paint a compact ${appId} card.`),
      );
      for (const key of Object.keys(request.message.metadata ?? {})) {
        expect(key.startsWith('a2ui')).toBe(true);
        expect(key).not.toBe('a2uiverse');
      }
    }
  });

  test('degenerate single-agent turn routes and paints; a question asked from it opens its own composition with a fresh vendor conversation (task-9.3)', async () => {
    const {client} = await boot({planner: new FakePlanner(() => planFor(['github']))});
    const [first] = await collect(client, utterance('what needs my review?'));
    const events = await collect(client, utterance('and now?', undefined, contextIdOf(first)));

    const github = vendors.github!;
    expect(contextIdOf(events[0]!)).not.toBe(contextIdOf(first));
    expect(github.contextIds).toHaveLength(2);
    expect(github.requests[1].message.contextId).toBeUndefined();
    expect(vendors.gmail!.requests).toHaveLength(0);
    const finals = events.filter(e => endsTurn(e));
    expect(finals).toHaveLength(1);
    expect(stateOf(finals[0]!)).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('one vendor down: its slot repaints failed, others unaffected, turn completes', async () => {
    const {client} = await boot({closeAfterInit: ['gmail']});
    const events = await collect(client, utterance('everything'));

    const paints = shellPaints(events);
    const last = slotStates(paints.at(-1)!);
    expect(last['gmail']).toBe('failed');
    expect(last['github']).toBe('pending');
    expect(last['calendar']).toBe('pending');
    const final = events.at(-1)!;
    expect(endsTurn(final)).toBe(true);
    expect(stateOf(final)).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('a clean completion with zero surfaces collapses its slot', async () => {
    const collapsedScript: Script = ({ctx, vendorContextId}) => [
      {
        kind: 'status-update',
        taskId: ctx.taskId,
        contextId: vendorContextId,
        final: true,
        status: {state: 'completed'},
      },
    ];
    const {client} = await boot({scripts: {calendar: collapsedScript}});
    const events = await collect(client, utterance('everything'));

    const last = slotStates(shellPaints(events).at(-1)!);
    expect(last['calendar']).toBe('collapsed');
    expect(last['github']).toBe('pending');
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('an action routes only to the surface owner, un-namespaced, with only its partition', async () => {
    const {client} = await boot();
    const [first] = await collect(client, utterance('my day'));
    const before = {
      github: vendors.github!.requests.length,
      gmail: vendors.gmail!.requests.length,
      calendar: vendors.calendar!.requests.length,
    };
    const action: Message = clientMessage(
      [
        dataPart({
          version: '1.0',
          action: {
            name: 'approve',
            surfaceId: 'github:s1',
            sourceComponentId: 'btn',
            timestamp: 't',
            context: {n: 1},
          },
        }),
      ],
      {
        contextId: contextIdOf(first),
        metadata: {
          a2uiRendererDataModel: {
            version: '1.0',
            surfaces: {'github:s1': {a: 1}, 'gmail:s1': {b: 2}},
          },
        },
      },
    );
    const events = await collect(client, action);

    expect(vendors.gmail!.requests.length).toBe(before.gmail);
    expect(vendors.calendar!.requests.length).toBe(before.calendar);
    expect(vendors.github!.requests.length).toBe(before.github + 1);
    const wire = vendors.github!.requests.at(-1)!.message;
    const received = wire.parts.find(p => p.kind === 'data');
    expect((received?.kind === 'data' ? received.data.action : {}) as object).toMatchObject({
      surfaceId: 's1',
    });
    // The press as the platform writes it to an agent, whatever marks the client's part had:
    // one message in the part, marked application/a2ui+json in its metadata, and no `mediaType`
    // on the A2A 0.3 wire (task-20.4 decision 5).
    expect(wire.parts).toEqual([
      {
        kind: 'data',
        data: {
          version: '1.0',
          action: {
            name: 'approve',
            surfaceId: 's1',
            sourceComponentId: 'btn',
            timestamp: 't',
            context: {n: 1},
          },
        },
        metadata: {mimeType: 'application/a2ui+json'},
      },
    ]);
    expect(wire.metadata?.a2uiRendererDataModel).toEqual({
      version: '1.0',
      surfaces: {s1: {a: 1}},
    });
    // A press carries the capabilities under 1.0 and asks for the one v1.0 extension, as the
    // plan's request does (task-21.13 decision 2).
    expect(wire.metadata?.a2uiRendererCapabilities).toEqual({
      '1.0': {supportedCatalogIds: [BASIC_CATALOG_ID, FAKE_CATALOG_ID]},
    });
    expect(vendors.github!.requests.at(-1)!.extensionsHeader).toBe(A2UI_EXTENSION_URI);

    // The vendor's response comes back namespaced under its own surface.
    const created = events.flatMap(e =>
      a2uiDatas(e).flatMap(d =>
        d.createSurface ? [(d.createSurface as {surfaceId: string}).surfaceId] : [],
      ),
    );
    expect(created).toEqual(['github:s1']);
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('a shell action on the shell surface is journaled and nothing else: no dispatch, no paint (task-6.5 decisions 5–6)', async () => {
    const {client} = await boot();
    const [first] = await collect(client, utterance('my day'));
    const before = Object.fromEntries(APPS.map(appId => [appId, vendors[appId]!.requests.length]));
    const action: Message = clientMessage(
      [
        dataPart({
          version: '1.0',
          action: {
            name: 'openStore',
            surfaceId: 'shell:main',
            sourceComponentId: 'gap-flight',
            timestamp: 't',
            context: {query: 'flight booking'},
          },
        }),
      ],
      {contextId: contextIdOf(first)},
    );
    const events = await collect(client, action);

    for (const appId of APPS) expect(vendors[appId]!.requests.length).toBe(before[appId]);
    expect(events.flatMap(a2uiDatas)).toEqual([]);
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
    const lines = await journalLines(2);
    expect(lines.find(l => l.kind === 'action')).toMatchObject({
      kind: 'action',
      descriptor: 'openStore on surface shell:main in shell',
      payload: {query: 'flight booking'},
      dispatch: [],
      outcome: 'completed',
    });
  });

  test('a name outside the shell’s closed action set on the shell surface is a failed turn', async () => {
    const {client} = await boot();
    const [first] = await collect(client, utterance('my day'));
    const action: Message = clientMessage(
      [
        dataPart({
          version: '1.0',
          action: {
            name: 'installApp',
            surfaceId: 'shell:main',
            sourceComponentId: 'x',
            timestamp: 't',
            context: {},
          },
        }),
      ],
      {contextId: contextIdOf(first)},
    );
    const events = await collect(client, action);
    const final = events.at(-1)!;
    expect(stateOf(final)).toBe(TaskState.TASK_STATE_FAILED);
    const [said] = wordsIn(final);
    expect(said ?? '').toContain('unknown shell action: installApp');
  });

  test('VALIDATION_FAILED flips the slot to failed via shell repaint and is journaled', async () => {
    const {client} = await boot();
    const [first] = await collect(client, utterance('my day'));
    const error: Message = clientMessage(
      [
        dataPart({
          version: '1.0',
          error: {code: 'VALIDATION_FAILED', surfaceId: 'gmail:s1', path: '/x', message: 'bad'},
        }),
      ],
      {contextId: contextIdOf(first)},
    );
    const events = await collect(client, error);

    const last = slotStates(shellPaints(events).at(-1)!);
    expect(last['gmail']).toBe('failed');
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
    // Found by kind, not by index: the two turns' lines are written asynchronously and either
    // can land first, so position in the file says nothing about which turn wrote it.
    const lines = await journalLines(2);
    expect(lines.find(l => l.kind === 'error')).toMatchObject({
      kind: 'error',
      descriptor: 'VALIDATION_FAILED on surface gmail:s1',
      outcome: 'completed',
    });
  });

  test('CATALOG_LOAD_FAILED fails the slot with the load cause, carrying the catalog (task-11.5 decision 4)', async () => {
    const {client} = await boot();
    const [first] = await collect(client, utterance('my day'));
    const error: Message = clientMessage(
      [
        dataPart({
          version: '1.0',
          error: {
            code: 'CATALOG_LOAD_FAILED',
            surfaceId: 'gmail:s1',
            message: 'the entry threw',
            catalogId: 'urn:catalog:gmail',
          },
        }),
      ],
      {contextId: contextIdOf(first)},
    );
    const events = await collect(client, error);
    expect(slotsOf(shellPaints(events).at(-1)!)['gmail']).toMatchObject({
      state: 'failed',
      failure: {cause: 'load', catalogId: 'urn:catalog:gmail'},
    });
    const lines = await journalLines(2);
    expect(lines.find(l => l.kind === 'error')).toMatchObject({
      descriptor: 'CATALOG_LOAD_FAILED on surface gmail:s1',
    });
  });

  test('a Planner call that throws is a broken turn: the final in plain words, the error on the plan’s log line, journaled failed', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const {client} = await boot({
        planner: new ThrowingPlanner(new Error('Failed after 3 attempts. Last error: Overloaded')),
      });
      const events = await collect(client, utterance('anything'));
      const taskId = taskIdOf(events[0]!);
      const final = events.at(-1)!;
      expect(endsTurn(final)).toBe(true);
      expect(stateOf(final)).toBe(TaskState.TASK_STATE_FAILED);
      expect(wordsIn(final)).toEqual([
        'A2UIVerse couldn’t answer that just now. Ask again in a moment.',
      ]);
      const lines = log.mock.calls.map(c => String(c[0]));
      const planLine = lines.find(l => l.includes(`plan task=${taskId} failed`));
      expect(planLine).toContain(
        `plan task=${taskId} failed — Failed after 3 attempts. Last error: Overloaded`,
      );
      const [line] = await journalLines(1);
      expect(line.outcome).toBe('failed');
      expect(line.kind).toBe('utterance');
    } finally {
      log.mockRestore();
    }
  });

  test('both attempts refused is a broken turn: the final in plain words, the findings on the plan’s log line, the journal keeps the attempts (task-18.2 decisions 2, 4, 6)', async () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const {client} = await boot({planner: new MalformedPlanner()});
      const events = await collect(client, utterance('anything'));
      const taskId = taskIdOf(events[0]!);
      const final = events.at(-1)!;
      expect(stateOf(final)).toBe(TaskState.TASK_STATE_FAILED);
      const [said] = wordsIn(final);
      const text = said ?? '';
      expect(text).toBe(
        'A2UIVerse couldn’t work out how to answer that. Ask again, or try other words.',
      );
      expect(text).not.toContain('no <layout-surface> block');
      const lines = log.mock.calls.map(c => String(c[0]));
      const planLine = lines.find(l => l.includes(`plan task=${taskId} malformed`));
      expect(planLine).toContain('no <layout-surface> block in the answer');
      expect(shellPaints(events)).toHaveLength(0);
      const [line] = await journalLines(1);
      expect(line.outcome).toBe('failed');
      expect(line.plan).toMatchObject({outcome: 'malformed'});
      expect((line.plan as PlanRecord).attempts).toHaveLength(2);
    } finally {
      log.mockRestore();
    }
  });

  test('a platform answer dispatches nothing: the data model and tree paint, then the final (phase-6 decision 2)', async () => {
    const answer: LayoutSurface = {
      dispatch: [],
      tree: {
        components: [
          {id: 'root', component: 'Column', children: ['line']},
          {id: 'line', component: 'Text', text: {'@path': '/answer'}},
        ],
      },
      dataModel: {answer: 'Three apps are installed.'},
    };
    const {client} = await boot({planner: new FakePlanner(answer)});
    const events = await collect(client, utterance('what apps do I have?'));
    for (const appId of APPS) expect(vendors[appId]!.requests).toHaveLength(0);
    expect(events.some(e => stampOf(e)?.role === 'fragment')).toBe(false);
    const [paint, ...rest] = shellPaints(events);
    expect(rest).toHaveLength(0);
    expect(paint!.map(d => Object.keys(d)[1])).toEqual([
      'createSurface',
      'updateDataModel',
      'updateComponents',
    ]);
    expect(paint![1]!.updateDataModel).toEqual({
      surfaceId: 'shell:main',
      value: {answer: 'Three apps are installed.'},
    });
    const final = events.at(-1)!;
    expect(endsTurn(final)).toBe(true);
    expect(stateOf(final)).toBe(TaskState.TASK_STATE_COMPLETED);
    const [line] = await journalLines(1);
    expect(line.dispatch).toEqual([]);
    expect(line.synthesis).toBeUndefined();
    expect((line.plan as PlanRecord).layoutSurface).toEqual(answer);
  });

  test('a capability gap dispatches nothing and paints the gap slot with its offer (phase-6 decision 6, task-15.4 decision 8)', async () => {
    const {client} = await boot({
      planner: new FakePlanner(layoutFor([], {gaps: ['flight booking']})),
    });
    const events = await collect(client, utterance('book me a flight'));
    for (const appId of APPS) expect(vendors[appId]!.requests).toHaveLength(0);
    const [paint] = shellPaints(events);
    const components = (
      paint!.find(d => d.updateComponents)!.updateComponents as {
        components: Array<Record<string, unknown>>;
      }
    ).components;
    expect(components).toEqual([
      {id: 'root', component: 'Column', children: ['gap_0']},
      {id: 'gap_0', component: 'Slot', gap: 'flight booking', offer: {apps: [], none: 'nothing'}},
    ]);
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('journals one line per fan-out turn: plan, non-null embedding, all dispatches, namespaced surfaces', async () => {
    const {client} = await boot();
    await collect(client, utterance('my day at a glance'));

    const [line] = await journalLines(1);
    expect(line.kind).toBe('utterance');
    expect(line.descriptor).toBe('my day at a glance');
    expect(line.outcome).toBe('completed');
    const plan = line.plan as PlanRecord;
    expect(plan.outcome).toBe('planned');
    expect(plan.layoutSurface!.dispatch).toHaveLength(3);
    expect(plan.attempts).toHaveLength(1);
    expect(plan.toolCalls).toEqual([]);
    expect(plan.planMs).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(line.embedding)).toBe(true);
    expect((line.embedding as number[]).length).toBeGreaterThan(0);
    const dispatch = line.dispatch as Array<{source: string; outcome: string}>;
    expect(dispatch.map(d => d.source).sort()).toEqual(['calendar', 'github', 'gmail']);
    const surfaces = line.surfaces as {created: string[]};
    expect([...surfaces.created].sort()).toEqual([
      'calendar:s1',
      'github:s1',
      'gmail:s1',
      'shell:main',
    ]);
  });

  test('CORS admits localhost, and a dev tunnel only when it is the orchestrator’s own (task-14.3 decision 1)', async () => {
    const {url} = await boot();
    const res = await fetch(`${url}/.well-known/agent-card.json`, {
      headers: {Origin: 'http://localhost:5173'},
    });
    expect(res.headers.get('access-control-allow-origin')).toBe('http://localhost:5173');
    for (const origin of ['https://x-5173.asse.devtunnels.ms', 'https://evil.example']) {
      const foreign = await fetch(`${url}/.well-known/agent-card.json`, {
        headers: {Origin: origin},
      });
      expect(foreign.headers.get('access-control-allow-origin')).toBeNull();
    }
  });
});

/** A storefront that paints `{items}` on its first turn and, on an action turn, whatever `onAction` says. */
function shopScript(items: unknown[], onAction?: (n: number) => Record<string, unknown>): Script {
  let actions = 0;
  return ({ctx, vendorContextId, firstTurn}) => {
    const part = (op: Record<string, unknown>) => ({
      kind: 'data' as const,
      data: {version: '1.0', ...op},
    });
    const parts = firstTurn
      ? [
          part({createSurface: {surfaceId: 's1', catalogId: 'cat'}}),
          part({updateDataModel: {surfaceId: 's1', value: {items}}}),
        ]
      : [
          part({
            updateDataModel: {
              surfaceId: 's1',
              ...(onAction?.(++actions) ?? {path: '/note', value: 'noted'}),
            },
          }),
        ];
    return [
      {
        kind: 'status-update' as const,
        taskId: ctx.taskId,
        contextId: vendorContextId,
        final: true,
        status: {
          state: 'completed' as const,
          message: {
            kind: 'message' as const,
            messageId: crypto.randomUUID(),
            role: 'agent' as const,
            parts,
            contextId: vendorContextId,
            taskId: ctx.taskId,
          },
        },
      },
    ];
  };
}

const camerasA = [
  {id: 'x100', price: 899},
  {id: 'x200', price: 1299},
];
const camerasB = [
  {id: 'x100', price: 949},
  {id: 'x200', price: 1199},
];

function synthesisEvents(events: AnyEvent[]) {
  return events.filter(e => metadataOf(e)?.[SYNTHESIS_KEY] !== undefined);
}

function payloadOf(event: AnyEvent): SynthesisPayload {
  return metadataOf(event)![SYNTHESIS_KEY] as SynthesisPayload;
}

function actionOn(surfaceId: string, contextId: string): Message {
  return clientMessage(
    [
      dataPart({
        version: '1.0',
        action: {name: 'sort', surfaceId, sourceComponentId: 'btn', timestamp: 't', context: {}},
      }),
    ],
    {contextId, metadata: {a2uiRendererDataModel: {version: '1.0', surfaces: {}}}},
  );
}

describe('synthesis (tasks 4.4, 5.4)', () => {
  const planner = () => new FakePlanner(() => planWithSynthesis(['github', 'gmail']));
  const scripts = () => ({github: shopScript(camerasA), gmail: shopScript(camerasB)});

  test('after every source resolves, the model-authored view is painted into the synthesis slot with its payload', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare camera prices'));

    // The Synthesizer saw the Planner's request and both sources by surface, in one call.
    expect(synthesizer.calls).toHaveLength(1);
    const {input, prompt} = synthesizer.calls[0]!;
    expect(input.request).toBe('Compare across both.');
    expect(input.sources.map(s => s.surface).sort()).toEqual(['github:s1', 'gmail:s1']);
    expect(input.sources.find(s => s.surface === 'github:s1')?.name).toBe('GitHub');
    expect(prompt).toContain('Compare across both.');
    expect(input.previous).toBeUndefined();

    // Vendor data events carry no generations on the stamp.
    const dataEvent = events.find(
      e => stampOf(e)?.source === 'github' && a2uiDatas(e).some(d => d.updateDataModel),
    );
    expect(stampOf(dataEvent!)).not.toHaveProperty('generations');

    // The synthesis surface: a fragment of the shell in the synthesis slot, the tree painted
    // verbatim, the derived model and sorts beside the stamp.
    const [paint, ...rest] = synthesisEvents(events);
    expect(rest).toHaveLength(0);
    expect(stampOf(paint!)).toEqual({source: 'shell', role: 'fragment'});
    const payload = payloadOf(paint!);
    expect(payload.dataModel.rows).toHaveLength(2);
    expect(payload.sorts[0]).toMatchObject({path: '/rows', key: '/best'});
    expect(metadataOf(paint!)!.a2uiverseWiring).toBeUndefined();
    const datas = a2uiDatas(paint!);
    expect(datas[0]).toMatchObject({createSurface: {surfaceId: 'shell:synthesis'}});
    const painted = (datas[1]!.updateComponents as {components: unknown[]}).components;
    expect(painted).toEqual(bestPriceView(synthesizer.calls[0]!).tree.components);

    // It paints after the last source and before the final; the slot is left to the client.
    expect(events.indexOf(paint!)).toBeLessThan(events.length - 1);
    expect(slotStates(shellPaints(events).at(-1)!)['shell']).toBe('pending');

    // The journal: the accepted document, its note, the one attempt, the dead air.
    const [line] = await journalLines(1);
    const synthesis = line.synthesis as {
      outcome: string;
      note: string;
      synthesizeDataModel: Synthesis;
      attempts: {text: string; errors: string[]}[];
      deadAirMs: unknown;
    };
    expect(synthesis.outcome).toBe('synthesized');
    expect(synthesis.note).toBe('');
    expect(synthesis.synthesizeDataModel.tree.components[0]).toMatchObject({id: 'root'});
    expect(synthesis.attempts).toHaveLength(1);
    expect(synthesis.attempts[0]!.text).toContain('<synthesize-data-model>');
    expect(synthesis.attempts[0]!.errors).toEqual([]);
    expect(typeof synthesis.deadAirMs).toBe('number');
  });

  test("the journal line carries the measurement: the shortlist's time, each request of the plan and the merge with its seam's effort, the final's instant (task-17.5 decisions 1–4)", async () => {
    const request = {
      attempt: 1,
      step: 1,
      model: {provider: 'google.generative-ai', modelId: 'gemini-3.8-flash'},
      startMs: 12,
      endMs: 40,
      modelMs: 28,
      ended: 'text' as const,
      finish: 'stop',
      usage: {promptTokens: 40000, cachedTokens: 36000},
    };
    const fake = planner();
    const measured: Planner = {
      plan: async input => ({...(await fake.plan(input)), effort: 'low', requests: [request]}),
    };
    class MeasuredSynthesizer extends FakeSynthesizer {
      override async generate(call: SynthesisCall): Promise<SynthesisAnswer> {
        const answer = await super.generate(call);
        return {
          ...answer,
          step: {
            model: request.model,
            modelMs: 30,
            stepMs: 30,
            ended: 'text',
            finish: 'stop',
            tools: [],
            usage: {promptTokens: 30000},
          },
        };
      }
    }
    const {client} = await boot({
      planner: measured,
      synthesizer: new MeasuredSynthesizer(),
      scripts: scripts(),
    });
    const events = await collect(client, utterance('compare camera prices'));
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
    const [line] = await journalLines(1);
    const plan = line.plan as PlanRecord;
    expect(plan.shortlistMs).toEqual(expect.any(Number));
    expect(plan.shortlistMs!).toBeLessThanOrEqual(plan.planMs);
    expect(plan.effort).toBe('low');
    expect(plan.requests).toEqual([request]);
    const synthesis = line.synthesis as SynthesisRecord;
    expect(synthesis.requests).toEqual([
      expect.objectContaining({attempt: 1, step: 1, modelMs: 30, usage: {promptTokens: 30000}}),
    ]);
    expect(synthesis.requests![0]!.startMs).toBeLessThanOrEqual(synthesis.deadAirMs!);
    const finalAt = Date.parse(line.finalAt as string);
    expect(finalAt).toBeGreaterThanOrEqual(Date.parse(line.at as string));
    expect(finalAt).toBeGreaterThanOrEqual(Date.parse(synthesis.release!.at));
  });

  test("a plan's cache key is on its journal line, and a clean turn stores the plan beside the journal (task-17.6 decisions 8, 11)", async () => {
    const fake = planner();
    const keyed: Planner = {
      plan: async input => {
        const outcome = await fake.plan(input);
        return outcome.kind === 'planned' ? {...outcome, cache: {key: 'k1'}} : outcome;
      },
    };
    const {client} = await boot({
      planner: keyed,
      synthesizer: new FakeSynthesizer(),
      scripts: scripts(),
      planCache: true,
    });
    const events = await collect(client, utterance('compare camera prices'));
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_COMPLETED);
    const [line] = await journalLines(1);
    const plan = line.plan as PlanRecord;
    expect(plan.cache).toEqual({key: 'k1'});
    await vi.waitFor(async () => {
      const stored = JSON.parse(await readFile(join(dir, PLAN_CACHE_FILE), 'utf8')) as {
        plans: {key: string; text: string}[];
      };
      expect(stored.plans).toEqual([
        expect.objectContaining({key: 'k1', text: plan.attempts.at(-1)!.text}),
      ]);
    });
  });

  test('a decline collapses the synthesis slot and sends no payload', async () => {
    const synthesizer = new FakeSynthesizer(decline('nothing joinable'));
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare'));
    expect(synthesisEvents(events)).toHaveLength(0);
    expect(slotStates(shellPaints(events).at(-1)!)['shell']).toBe('collapsed');
    // The reason is said once, on the collapsed slot — never as prose beside it (task 8.5).
    const spoken = events.some(e => isStatusUpdate(e) && wordsIn(e).includes('nothing joinable'));
    expect(spoken).toBe(false);
    expect(slotsOf(shellPaints(events).at(-1)!)['shell']).toMatchObject({
      declined: {reason: 'nothing joinable'},
    });
    const [line] = await journalLines(1);
    expect(line.synthesis).toMatchObject({outcome: 'declined', reason: 'nothing joinable'});
    expect((line.synthesis as {attempts: unknown[]}).attempts).toHaveLength(1);
  });

  test('a refused answer is retried once with its errors; the corrected answer paints', async () => {
    const synthesizer = new FakeSynthesizer([
      call => {
        const bad = bestPriceView(call);
        (bad.dataModel.rows as Array<{best: {op: string}}>)[0]!.best.op = 'median';
        return bad;
      },
      bestPriceView,
    ]);
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare'));
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[1]!.prompt).toContain("operator 'median'");
    expect(synthesisEvents(events)).toHaveLength(1);
    const [line] = await journalLines(1);
    const synthesis = line.synthesis as {outcome: string; attempts: {errors: string[]}[]};
    expect(synthesis.outcome).toBe('synthesized');
    expect(synthesis.attempts.map(a => a.errors.length)).toEqual([1, 0]);
  });

  test('malformed after the retry behaves as a decline, journaled apart with both attempts', async () => {
    const synthesizer = new FakeSynthesizer(call => {
      const bad = bestPriceView(call);
      (bad.dataModel.rows as Array<{best: {op: string}}>)[0]!.best.op = 'median';
      return bad;
    });
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare'));
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesisEvents(events)).toHaveLength(0);
    expect(slotStates(shellPaints(events).at(-1)!)['shell']).toBe('collapsed');
    const [line] = await journalLines(1);
    expect(line.synthesis).toMatchObject({outcome: 'malformed'});
    expect((line.synthesis as {reason: string}).reason).toContain('median');
    expect((line.synthesis as {attempts: unknown[]}).attempts).toHaveLength(2);
  });

  test('fewer than two sources: no model call, the slot collapses (§5.1)', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: scripts(),
      closeAfterInit: ['gmail'],
    });
    const events = await collect(client, utterance('compare'));
    expect(synthesizer.calls).toHaveLength(0);
    expect(slotStates(shellPaints(events).at(-1)!)['shell']).toBe('collapsed');
    const [line] = await journalLines(1);
    expect(line.synthesis).toMatchObject({outcome: 'skipped', attempts: []});
  });

  test('a scalar edit and a reorder leave every key resolving — no re-synthesis; a dropped element does', async () => {
    // The property the phase is built on (task-5.10 decision 4): refs select by key, so a
    // repaint that moves elements around re-points nothing. Only a ref that stops resolving
    // — an element that left the list — reopens the merged view.
    const synthesizer = new FakeSynthesizer();
    const github = shopScript(camerasA, n =>
      n === 1
        ? {path: '/note', value: 'scalar only'}
        : n === 2
          ? {path: '/items', value: [camerasA[1], camerasA[0]]}
          : {path: '/items', value: [camerasA[0]]},
    );
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github, gmail: shopScript(camerasB)},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    expect(synthesizer.calls).toHaveLength(1);
    const firstDocument = bestPriceView(synthesizer.calls[0]!);

    const scalar = await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesisEvents(scalar)).toHaveLength(0);

    const reorder = await collect(client, actionOn('github:s1', contextId));
    const reordered = reorder.find(e => a2uiDatas(e).some(d => d.updateDataModel))!;
    expect(stampOf(reordered)).not.toHaveProperty('generations');
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesisEvents(reorder)).toHaveLength(0);

    const drill = await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
    const again = synthesizer.calls[1]!;
    expect(again.input.previous).toEqual(firstDocument);
    const gone = (camerasA[1] as {id: string}).id;
    expect(again.input.changes!.absent.map(r => r.pointer)).toEqual([
      `/items[id="${gone}"]/id`,
      `/items[id="${gone}"]/price`,
    ]);
    expect(again.input.changes!.absent.every(r => r.surface === 'github:s1')).toBe(true);
    expect(again.prompt).toContain('The user is looking at your previous view');
    expect(again.prompt).toContain('- these refs no longer resolve:');
    const [repaint] = synthesisEvents(drill);
    expect(repaint).toBeDefined();
    const final = drill.at(-1)!;
    expect(endsTurn(final)).toBe(true);
    const lines = await journalLines(4);
    expect(lines[3]!.synthesis).toMatchObject({outcome: 'synthesized'});
  });

  test('a source the view reads nothing from fires a re-synthesis when it paints again, told which (task-7.9)', async () => {
    // The document reads GitHub alone: the other source is dispatched, arrived, and unread.
    const githubOnly = (call: SynthesisCall): Synthesis => {
      const document = bestPriceView(call);
      for (const row of document.dataModel.rows as Array<{best: {args: Array<{surface: string}>}}>)
        row.best.args = row.best.args.filter(ref => ref.surface === 'github:s1');
      return document;
    };
    const synthesizer = new FakeSynthesizer([githubOnly, githubOnly]);
    const gmail = shopScript(camerasB, () => ({path: '/note', value: 'painted again'}));
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github: shopScript(camerasA), gmail},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    expect(synthesizer.calls).toHaveLength(1);

    const repainted = await collect(client, actionOn('gmail:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
    const again = synthesizer.calls[1]!;
    expect(again.input.changes).toEqual({
      absent: [],
      appeared: [],
      unheld: [],
      repainted: ['gmail:s1'],
    });
    expect(again.prompt).toContain('- these sources painted again, and your view reads nothing');
    expect(synthesisEvents(repainted)).toHaveLength(1);

    // Accepted again over what it now holds: the same paint a second time fires nothing.
    await collect(client, actionOn('gmail:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
  });

  test('a fact that stops holding fires nothing; an entry that appears fires a re-synthesis told what appeared (task-7.6 decisions 13–15)', async () => {
    const named = (items: Array<{id: string; price: number}>, name: string) =>
      items.map((item, i) => (i === 0 ? {...item, name} : item));
    const githubItems = named(camerasA, 'Lumen X100');
    const x300 = {id: 'x300', price: 1499};
    const github = shopScript(githubItems, n =>
      n === 1
        ? {path: '/items/0/name', value: 'Verity A7'}
        : {path: '/items', value: [...githubItems, x300]},
    );
    const claimed = (call: SynthesisCall): Synthesis => {
      const document = bestPriceView(call);
      (document.dataModel.rows as Array<Record<string, unknown>>)[0]!.match = {
        'same name': {
          op: 'equal',
          args: [
            {surface: 'github:s1', pointer: '/items[id="x100"]/name'},
            {surface: 'gmail:s1', pointer: '/items[id="x100"]/name'},
          ],
        },
      };
      return document;
    };
    // The re-synthesis leaves the new camera out: the other store does not carry it.
    const synthesizer = new FakeSynthesizer([claimed, call => call.input.previous!]);
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github, gmail: shopScript(named(camerasB, 'Lumen X100'))},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    expect(synthesizer.calls).toHaveLength(1);

    // The matched name changes: the client marks the value broken; the orchestrator calls no one.
    const renamed = await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesisEvents(renamed)).toHaveLength(0);

    // A new camera appears in the list the view reads, and the name comes back with it.
    const grown = await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
    const again = synthesizer.calls[1]!;
    expect(again.input.changes).toEqual({
      absent: [],
      appeared: [{surface: 'github:s1', pointer: '/items[id="x300"]'}],
      unheld: [],
      repainted: [],
    });
    expect(again.prompt).toContain('- these entries appeared:');
    expect(synthesisEvents(grown)).toHaveLength(1);
    const lines = await journalLines(3);
    expect(lines[2]!.synthesis).toMatchObject({
      outcome: 'synthesized',
      changes: {appeared: [{surface: 'github:s1', pointer: '/items[id="x300"]'}]},
    });

    // Accepted again, the watch now holds x300: the same list repainted fires nothing.
    await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
  });
});

/** The Slot components of a shell paint, by source. */
function slotsOf(paint: Array<Record<string, unknown>>): Record<string, Record<string, unknown>> {
  const update = paint.find(d => d.updateComponents) ?? {};
  const components =
    (update.updateComponents as {components?: Array<Record<string, unknown>>})?.components ?? [];
  return Object.fromEntries(
    components.filter(c => c.component === 'Slot').map(c => [c.source as string, c]),
  );
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/** The same script, answering only after `ms`; a Task first, so the vendor's task id is known. */
function after(ms: number, script: Script): Script {
  return async function* (s) {
    yield {
      kind: 'task' as const,
      id: s.ctx.taskId,
      contextId: s.vendorContextId,
      status: {state: 'submitted' as const},
    };
    await wait(ms);
    for await (const event of script({...s, firstTurn: true})) {
      if (event.kind !== 'task') yield event;
    }
  };
}

/** A vendor that ends its task failed, with words or without. */
function failing(words?: string): Script {
  return ({ctx, vendorContextId}) => [
    {
      kind: 'status-update',
      taskId: ctx.taskId,
      contextId: vendorContextId,
      final: true,
      status: {
        state: 'failed',
        ...(words
          ? {
              message: {
                kind: 'message' as const,
                messageId: crypto.randomUUID(),
                role: 'agent' as const,
                parts: [{kind: 'text' as const, text: words}],
                contextId: vendorContextId,
                taskId: ctx.taskId,
              },
            }
          : {}),
      },
    },
  ];
}

/** A vendor that completes its task in words alone, with no surface. */
function inWords(words: string): Script {
  return ({ctx, vendorContextId}) => [
    {
      kind: 'status-update',
      taskId: ctx.taskId,
      contextId: vendorContextId,
      final: true,
      status: {
        state: 'completed',
        message: {
          kind: 'message' as const,
          messageId: crypto.randomUUID(),
          role: 'agent' as const,
          parts: [{kind: 'text' as const, text: words}],
          contextId: vendorContextId,
          taskId: ctx.taskId,
        },
      },
    },
  ];
}

function textsIn(events: AnyEvent[]): string[] {
  return events.flatMap(e => wordsIn(e));
}

describe('late arrival and failure (task 8.3)', () => {
  const three = ['github', 'gmail', 'calendar'] as const;

  test('the soft deadline releases the synthesis over what arrived; the straggler mounts free inside the turn', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(600, shopScript(camerasA)),
      },
      softDeadlineMs: 100,
    });
    const events = await collect(client, utterance('compare'));
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesizer.calls[0]!.input.sources.map(s => s.source).sort()).toEqual([
      'github',
      'gmail',
    ]);
    expect(synthesizer.calls[0]!.input.missing).toEqual([
      {source: 'calendar', name: 'Google Calendar', state: 'loading'},
    ]);
    // The merge lands before the straggler; the straggler's fragment still arrives in the turn.
    const merged = events.findIndex(e => metadataOf(e)?.[SYNTHESIS_KEY] !== undefined);
    const late = events.findIndex(
      e => stampOf(e)?.source === 'calendar' && a2uiDatas(e).some(d => d.createSurface),
    );
    expect(merged).toBeGreaterThan(-1);
    expect(late).toBeGreaterThan(merged);
    expect(endsTurn(events.at(-1)!)).toBe(true);
    const [line] = await journalLines(1);
    expect(line.synthesis).toMatchObject({
      outcome: 'synthesized',
      release: {by: 'soft-deadline'},
      sources: ['github', 'gmail'],
      missing: [{source: 'calendar', state: 'loading'}],
    });
    expect(line.deadlines).toEqual({softMs: 100, capMs: 300_000});
  });

  test('under a join the home source is waited for, never on the soft deadline', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(three, {
          merged: 'Join.',
          join: {home: 'calendar', nouns: {github: 'PRs', gmail: 'threads', calendar: 'events'}},
        }),
      ),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(400, shopScript(camerasA)),
      },
      softDeadlineMs: 50,
    });
    await collect(client, utterance('join'));
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesizer.calls[0]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
      'gmail',
    ]);
    const [line] = await journalLines(1);
    expect(line.synthesis).toMatchObject({release: {by: 'home'}});
  });

  test('the hard cap fails the slot with timeout; the answer past it is held, never relayed', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: after(500, shopScript(camerasB))},
      hardCapMs: 150,
    });
    const events = await collect(client, utterance('everything'));
    const gmail = slotsOf(shellPaints(events).at(-1)!)['gmail']!;
    expect(gmail).toMatchObject({state: 'failed', failure: {cause: 'timeout'}});
    expect(
      events.some(e => stampOf(e)?.source === 'gmail' && a2uiDatas(e).some(d => d.createSurface)),
    ).toBe(false);
    // The line closes when the held answer has arrived: it says when.
    const [line] = await journalLines(1);
    const record = (line.dispatch as Array<Record<string, unknown>>).find(
      d => d.source === 'gmail',
    )!;
    expect(record.cappedAt).toBeDefined();
    expect(record.heldAt).toBeDefined();
    expect(record.outcome).toBe('completed');
  });

  test('a failed vendor’s cause and words ride on its Slot, and nowhere else', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: failing('Rate limited — try again in a minute.')},
    });
    const events = await collect(client, utterance('everything'));
    expect(slotsOf(shellPaints(events).at(-1)!)['gmail']).toMatchObject({
      state: 'failed',
      failure: {cause: 'vendor', message: 'Rate limited — try again in a minute.'},
    });
    expect(textsIn(events)).not.toContain('Rate limited — try again in a minute.');
    const [line] = await journalLines(1);
    expect(
      (line.dispatch as Array<Record<string, unknown>>).find(d => d.source === 'gmail'),
    ).toMatchObject({cause: 'vendor', vendorMessage: 'Rate limited — try again in a minute.'});
  });

  test('a vendor down is unreachable, with no words', async () => {
    const {client} = await boot({closeAfterInit: ['gmail']});
    const events = await collect(client, utterance('everything'));
    const gmail = slotsOf(shellPaints(events).at(-1)!)['gmail']!;
    expect(gmail).toMatchObject({state: 'failed', failure: {cause: 'unreachable'}});
    expect(gmail.failure).not.toHaveProperty('message');
  });

  test('the fault map reaches a vendor failure without the vendor being asked', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      faults: new Map([['gmail', {fault: 'fail', message: 'boom'}]]),
    });
    const events = await collect(client, utterance('everything'));
    expect(slotsOf(shellPaints(events).at(-1)!)['gmail']).toMatchObject({
      failure: {cause: 'vendor', message: 'boom'},
    });
    expect(vendors.gmail!.requests).toHaveLength(0);
  });

  test('a failed home source collapses the merge at once, with no call, in the shell’s words', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(three, {
          merged: 'Join.',
          join: {home: 'gmail', nouns: {github: 'PRs', gmail: 'threads', calendar: 'events'}},
        }),
      ),
      synthesizer,
      scripts: {github: shopScript(camerasA), gmail: failing(), calendar: shopScript(camerasB)},
    });
    const events = await collect(client, utterance('join'));
    expect(synthesizer.calls).toHaveLength(0);
    const slots = slotsOf(shellPaints(events).at(-1)!);
    expect(slots['shell']).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'home', home: 'Gmail threads'},
    });
    expect(slots['gmail']).toMatchObject({state: 'failed', noun: 'Gmail threads'});
    const [line] = await journalLines(1);
    expect(line.synthesis).toMatchObject({outcome: 'home', collapse: 'home', attempts: []});
  });

  test('too few arrivals collapse the merge naming who answered', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      scripts: {github: shopScript(camerasA)},
      closeAfterInit: ['gmail'],
    });
    const events = await collect(client, utterance('compare'));
    expect(slotsOf(shellPaints(events).at(-1)!)['shell']).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'few', answered: ['GitHub'], failed: ['gmail']},
    });
  });

  test('a decline paints its reason on the slot; a malformed merge says it couldn’t be made', async () => {
    const scripts = {github: shopScript(camerasA), gmail: shopScript(camerasB)};
    const declined = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer: new FakeSynthesizer(decline('No price lines up.')),
      scripts,
    });
    const declinedEvents = await collect(declined.client, utterance('compare'));
    expect(slotsOf(shellPaints(declinedEvents).at(-1)!)['shell']).toMatchObject({
      state: 'collapsed',
      declined: {reason: 'No price lines up.'},
    });
  });

  test('the merge that could not be made collapses to the shell’s line', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer: new FakeSynthesizer('no block at all'),
      scripts: {github: shopScript(camerasA), gmail: shopScript(camerasB)},
    });
    const events = await collect(client, utterance('compare'));
    expect(slotsOf(shellPaints(events).at(-1)!)['shell']).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'unmade'},
    });
  });

  test('the column marks and the join nouns are painted from plan time', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(['github', 'gmail'], {
          merged: 'Join.',
          columns: ['PR', 'Latest mail'],
          columnSources: ['github', 'gmail'],
          join: {home: 'github', nouns: {github: 'PRs', gmail: 'threads'}},
        }),
      ),
      synthesizer: new FakeSynthesizer(decline('x')),
    });
    const events = await collect(client, utterance('join'));
    const first = slotsOf(shellPaints(events)[0]!);
    expect(first['shell']).toMatchObject({
      columns: ['PR', 'Latest mail'],
      columnSources: ['github', 'gmail'],
    });
    expect(first['github']).toMatchObject({noun: 'GitHub PRs'});
    expect(first['gmail']).toMatchObject({noun: 'Gmail threads'});
  });

  test('a question inside an existing context is refused: a question opens a composition of its own (task-9.3 decision 1)', async () => {
    const planner = new FakePlanner(() => layoutFor(['github']));
    const {client} = await boot({planner});
    const [first] = await collect(client, utterance('first'));
    const events = await collect(client, utterance('second', contextIdOf(first)));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_FAILED);
    expect(wordsIn(finalOf(events))).toEqual(['A question opens a context of its own.']);
    expect(planner.calls).toHaveLength(1);
    const lines = await journalLines(2);
    expect(lines.find(l => l.refused)).toMatchObject({
      refused: 'A question opens a context of its own.',
      outcome: 'failed',
    });
  });

  test('a second question opens its own composition: the first runs on to its answer (task-9.3, phase-9 decision 6)', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: after(1_500, shopScript(camerasB))},
    });
    const firstTurn = streamOf(client, utterance('first'));
    await until(() => firstTurn.events.length > 0, 'the first composition opened');
    const contextId = contextOf(firstTurn.events);
    await wait(200);
    const second = await collect(client, utterance('second', undefined, contextId));
    expect(contextIdOf(second[0]!)).not.toBe(contextId);
    expect(stateOf(finalOf(second))).toBe(TaskState.TASK_STATE_COMPLETED);
    const events = await firstTurn.done;
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(arrivedIn(events, 'gmail')).toBe(true);
    expect(vendors.gmail!.methods).not.toContain('tasks/cancel');
  });

  test('closing a composition still loading cancels its turn: its vendor told, journaled closed; nothing reaches it after (task-9.3 decision 5)', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: after(1_500, shopScript(camerasB))},
    });
    const firstTurn = streamOf(client, utterance('first'));
    await until(
      () => firstTurn.events.some(e => stampOf(e)?.source === 'github' && stampOf(e)?.settled),
      'GitHub settled',
    );
    const contextId = contextOf(firstTurn.events);
    const closed = await collect(client, press('close', [], contextId));
    expect(stateOf(finalOf(closed))).toBe(TaskState.TASK_STATE_COMPLETED);
    const events = await firstTurn.done;
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_CANCELED);
    await until(() => vendors.gmail!.methods.includes('tasks/cancel'), 'Gmail cancelled');
    const later = await collect(client, actionOn('github:s1', contextId));
    expect(stateOf(finalOf(later))).toBe(TaskState.TASK_STATE_FAILED);
    expect(wordsIn(finalOf(later))).toEqual(['This context is closed.']);
    const again = await collect(client, press('close', [], contextId));
    expect(stateOf(finalOf(again))).toBe(TaskState.TASK_STATE_FAILED);
    const lines = await journalLines(4);
    expect(lines.find(l => l.kind === 'utterance')).toMatchObject({
      closed: true,
      outcome: 'cancelled',
    });
    expect(lines.find(l => l.kind === 'operation' && !l.refused)).toMatchObject({
      outcome: 'completed',
      composition: lines.find(l => l.kind === 'utterance')!.turnId,
    });
  });

  test('closing a composition before it is planned: the Planner’s call aborted, the turn cancelled', async () => {
    const held = gate();
    const planner: Planner = {
      plan: async input => {
        await Promise.race([
          held.opened,
          new Promise((_, reject) =>
            input.signal?.addEventListener('abort', () => reject(new Error('aborted')), {
              once: true,
            }),
          ),
        ]);
        return {kind: 'planned', document: layoutFor(['github']), attempts: [], toolCalls: []};
      },
    };
    const {client} = await boot({planner});
    const turn = streamOf(client, utterance('first'));
    await until(() => turn.events.length > 0, 'the composition opened');
    const contextId = contextOf(turn.events);
    const closed = await collect(client, press('close', [], contextId));
    expect(stateOf(finalOf(closed))).toBe(TaskState.TASK_STATE_COMPLETED);
    const events = await turn.done;
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_CANCELED);
    held.open();
  });

  test('a late arrival stays out of the merge until a press includes it: an unrelated action re-synthesizes nothing', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(300, shopScript(camerasA)),
      },
      softDeadlineMs: 50,
    });
    const events = await collect(client, utterance('compare'));
    expect(synthesizer.calls).toHaveLength(1);
    await collect(client, actionOn('github:s1', contextOf(events)));
    expect(synthesizer.calls).toHaveLength(1);
  });

  test('a paint the client could not draw fails its slot invalid; a home source’s takes the merge down', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(['github', 'gmail'], {
          merged: 'Join.',
          join: {home: 'github', nouns: {github: 'PRs', gmail: 'threads'}},
        }),
      ),
      synthesizer,
      scripts: {github: shopScript(camerasA), gmail: shopScript(camerasB)},
    });
    const [first] = await collect(client, utterance('join'));
    const report = (surfaceId: string): Message =>
      clientMessage(
        [
          dataPart({
            version: '1.0',
            error: {code: 'VALIDATION_FAILED', surfaceId, path: '/', message: 'bad'},
          }),
        ],
        {contextId: contextIdOf(first!)},
      );
    const events = await collect(client, report('github:s1'));
    const slots = slotsOf(shellPaints(events).at(-1)!);
    expect(slots['github']).toMatchObject({state: 'failed', failure: {cause: 'invalid'}});
    expect(slots['shell']).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'home', home: 'GitHub PRs'},
    });
    expect(synthesizer.calls).toHaveLength(1);
  });

  test('a paint with a credential input the agent does not repair fails its slot credential; the field never reaches the client (task 12.7)', async () => {
    const painted: Script = ({ctx, vendorContextId}) => [
      {
        kind: 'status-update',
        taskId: ctx.taskId,
        contextId: vendorContextId,
        final: true,
        status: {
          state: 'completed',
          message: {
            kind: 'message',
            messageId: crypto.randomUUID(),
            role: 'agent',
            contextId: vendorContextId,
            taskId: ctx.taskId,
            parts: [
              {
                kind: 'data',
                data: {version: '1.0', createSurface: {surfaceId: 's1', catalogId: 'cat'}},
              },
              {
                kind: 'data',
                data: {
                  version: '1.0',
                  updateComponents: {
                    surfaceId: 's1',
                    components: [{id: 'root', component: 'Text', text: 'Pay'}],
                  },
                },
              },
            ],
          },
        },
      },
    ];
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github'])),
      scripts: {github: painted},
      faults: new Map([['github', {fault: 'credential' as const, every: true}]]),
    });
    const events = await collect(client, utterance('pay'));
    expect(JSON.stringify(events)).not.toContain('obscured');
    const slots = slotsOf(shellPaints(events).at(-1)!);
    expect(slots['github']).toMatchObject({state: 'failed', failure: {cause: 'credential'}});
    expect(vendors.github!.requests).toHaveLength(2);
  });
});

/** A gate the test opens by hand. */
function gate(): {opened: Promise<void>; open: () => void} {
  let open!: () => void;
  const opened = new Promise<void>(resolve => (open = resolve));
  gates.push(open);
  return {opened, open};
}

/** The same script, each press on it answered only once `opened` resolves. */
function pressHeld(opened: Promise<void>, script: Script): Script {
  return async function* (s) {
    if (!s.firstTurn) await opened;
    for await (const event of script(s)) yield event;
  };
}

/** A turn's events as they arrive, and the whole of them once it ends. */
function streamOf(client: Client, message: Message) {
  const events: AnyEvent[] = [];
  const done = (async () => {
    for await (const e of client.sendMessageStream(requestOf(message))) events.push(e);
    return events;
  })();
  return {events, done};
}

async function until(check: () => boolean, what: string) {
  const deadline = Date.now() + 5_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error(`never: ${what}`);
    await wait(10);
  }
}

const arrivedIn = (events: AnyEvent[], source: string) =>
  events.some(e => stampOf(e)?.source === source && a2uiDatas(e).some(d => d.updateDataModel));

const itemsOf = (call: SynthesisCall, source: string) =>
  (call.input.sources.find(s => s.source === source)?.data as {items: unknown[]}).items;

describe('quiescence (task 8.10)', () => {
  const three = ['github', 'gmail', 'calendar'] as const;

  test('a press holds the first merge past the soft deadline; it lands once, over what the fragment then shows', async () => {
    const press = gate();
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: pressHeld(
          press.opened,
          shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        ),
        gmail: shopScript(camerasB),
        calendar: after(3_000, shopScript(camerasA)),
      },
      softDeadlineMs: 300,
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(
      () => arrivedIn(turn.events, 'github') && arrivedIn(turn.events, 'gmail'),
      'both arrived',
    );
    const action = streamOf(client, actionOn('github:s1', contextId));
    await until(() => vendors.github!.requests.length === 2, 'the press reached GitHub');

    // Well past the soft deadline, the press still out: nothing is made.
    await wait(700);
    expect(synthesizer.calls).toHaveLength(0);

    press.open();
    await action.done;
    const events = await turn.done;
    expect(synthesizer.calls).toHaveLength(1);
    expect(itemsOf(synthesizer.calls[0]!, 'github')).toEqual([camerasA[0]]);
    expect(synthesisEvents(events)).toHaveLength(1);
    const lines = await journalLines(2);
    const line = lines.find(l => l.turnId === taskIdOf(events[0]!))!;
    expect(line.synthesis).toMatchObject({release: {by: 'soft-deadline'}});
    const waited = (line.synthesis as {waited: Array<{source: string; ms: number}>}).waited;
    expect(waited.map(w => w.source)).toEqual(['github']);
    expect(waited[0]!.ms).toBeGreaterThan(300);
  });

  test('a merge in the making never lands before the press is answered; an answer that changes nothing lets it land as made', async () => {
    const press = gate();
    const made = gate();
    const synthesizer = new HeldSynthesizer([made.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {
        github: pressHeld(
          press.opened,
          shopScript(camerasA, () => ({path: '/items', value: camerasA})),
        ),
        gmail: shopScript(camerasB),
      },
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(() => synthesizer.calls.length === 1, 'the merge is being made');
    const action = streamOf(client, actionOn('github:s1', contextId));
    await until(() => vendors.github!.requests.length === 2, 'the press reached GitHub');

    made.open();
    await wait(300);
    expect(synthesisEvents(turn.events)).toHaveLength(0);

    press.open();
    await action.done;
    const events = await turn.done;
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesisEvents(events)).toHaveLength(1);
  });

  test('a stream open and silent sends a heartbeat: an empty working event, nothing to paint (task-8.7 decision 31)', async () => {
    const made = gate();
    const synthesizer = new HeldSynthesizer([made.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {github: shopScript(camerasA), gmail: shopScript(camerasB)},
      heartbeatMs: 200,
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(() => synthesizer.calls.length === 1, 'the merge is being made');
    const working = (e: AnyEvent) =>
      isStatusUpdate(e) && stateOf(e) === TaskState.TASK_STATE_WORKING && !endsTurn(e);
    const bare = (e: AnyEvent) =>
      working(e) && statusOf(e)?.message === undefined && stampOf(e) === undefined;
    // The silence starts at the first beat: what the turn sent before it may still be arriving
    // as the merge begins, and one stream delivers in order.
    const opened = turn.events.length;
    await until(() => turn.events.slice(opened).some(bare), 'a first beat');
    const before = turn.events.findIndex((e, i) => i >= opened && bare(e));
    await wait(700);
    const beats = turn.events.slice(before).filter(working);
    expect(beats.length).toBeGreaterThanOrEqual(2);
    for (const beat of beats) {
      expect(statusOf(beat)?.message).toBeUndefined();
      expect(stampOf(beat)).toBeUndefined();
    }
    made.open();
    const events = await turn.done;
    expect(synthesisEvents(events)).toHaveLength(1);
  });

  test('a press whose answer changes the fragment throws the merge in the making away; it is made again once, after', async () => {
    const made = gate();
    const synthesizer = new HeldSynthesizer([made.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {
        github: shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        gmail: shopScript(camerasB),
      },
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(() => synthesizer.calls.length === 1, 'the merge is being made');
    const action = await collect(client, actionOn('github:s1', contextId));
    made.open();
    const events = await turn.done;

    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[0]!.signal?.aborted).toBe(true);
    expect(itemsOf(synthesizer.calls[1]!, 'github')).toEqual([camerasA[0]]);
    expect(synthesizer.calls[1]!.input.previous).toBeUndefined();
    expect(synthesisEvents([...events, ...action])).toHaveLength(1);
    const lines = await journalLines(2);
    const line = lines.find(l => l.turnId === taskIdOf(events[0]!))!;
    expect(line.synthesis).toMatchObject({
      outcome: 'synthesized',
      thrownAway: [{changed: ['github:s1']}],
    });
  });

  test('one merge in the making at a time: a press during a rebuild throws it away, and it is made once after both', async () => {
    const rebuild = gate();
    const gmailPress = gate();
    const synthesizer = new HeldSynthesizer([undefined, rebuild.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {
        github: shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        gmail: pressHeld(
          gmailPress.opened,
          shopScript(camerasB, () => ({path: '/items', value: [camerasB[0]]})),
        ),
      },
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('compare', contextId));
    expect(synthesizer.calls).toHaveLength(1);

    const first = streamOf(client, actionOn('github:s1', contextId));
    await until(() => synthesizer.calls.length === 2, 'the rebuild is being made');
    const second = streamOf(client, actionOn('gmail:s1', contextId));
    await until(() => vendors.gmail!.requests.length === 2, 'the press reached Gmail');
    gmailPress.open();
    const events = [...(await first.done), ...(await second.done)];

    expect(synthesizer.calls).toHaveLength(3);
    expect(synthesizer.calls[1]!.signal?.aborted).toBe(true);
    const absent = synthesizer.calls[2]!.input.changes!.absent.map(r => r.surface);
    expect(new Set(absent)).toEqual(new Set(['github:s1', 'gmail:s1']));
    expect(synthesisEvents(events)).toHaveLength(1);
  });

  test('a press in a fragment the merge does not read neither holds it nor throws it away', async () => {
    const rebuild = gate();
    const calendarPress = gate();
    const calendarShop = shopScript(camerasA, () => ({path: '/items', value: []}));
    const synthesizer = new HeldSynthesizer([undefined, rebuild.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        gmail: shopScript(camerasB),
        // Arrives after the merge, so the merge does not read it.
        calendar: async function* (s) {
          await (s.firstTurn ? wait(300) : calendarPress.opened);
          for await (const event of calendarShop(s)) yield event;
        },
      },
      softDeadlineMs: 50,
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('compare', contextId));
    expect(synthesizer.calls[0]!.input.sources.map(s => s.source).sort()).toEqual([
      'github',
      'gmail',
    ]);

    const calendar = streamOf(client, actionOn('calendar:s1', contextId));
    await until(() => vendors.calendar!.requests.length === 2, 'the press reached Calendar');
    const github = streamOf(client, actionOn('github:s1', contextId));
    await until(() => synthesizer.calls.length === 2, 'the rebuild is being made');
    rebuild.open();
    expect(synthesisEvents(await github.done)).toHaveLength(1);
    expect(calendar.events.some(e => endsTurn(e))).toBe(false);

    calendarPress.open();
    await calendar.done;
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[1]!.signal?.aborted).toBe(false);
  });

  test('a source reported undrawable while the merge is made throws it away; it is made again once, without it (task-8.7 decision 25)', async () => {
    const made = gate();
    const synthesizer = new HeldSynthesizer([made.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        gmail: shopScript(camerasB),
        calendar: shopScript(camerasA),
      },
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(() => synthesizer.calls.length === 1, 'the merge is being made');
    await collect(
      client,
      clientMessage(
        [
          dataPart({
            version: '1.0',
            error: {code: 'VALIDATION_FAILED', surfaceId: 'gmail:s1', path: '/', message: 'bad'},
          }),
        ],
        {contextId},
      ),
    );
    made.open();
    const events = await turn.done;
    expect(synthesisEvents(events)).toHaveLength(1);
    // The call over Gmail's data was aborted the moment the report took Gmail out; the one that
    // landed read the set without it, and no Gmail row can reach the client.
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[0]!.signal?.aborted).toBe(true);
    expect(synthesizer.calls[1]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
    ]);
    const lines = await journalLines(2);
    const line = lines.find(l => l.turnId === taskIdOf(events[0]!))!;
    expect(line.synthesis).toMatchObject({
      outcome: 'synthesized',
      thrownAway: [{changed: ['gmail']}],
    });

    // The next rebuild runs over the merge's own set, Gmail no longer in it.
    await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(3);
    expect(synthesizer.calls[2]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
    ]);
  });

  test('a source arriving while the first merge waits on a press joins it, with no Include', async () => {
    const press = gate();
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: pressHeld(press.opened, shopScript(camerasA)),
        gmail: shopScript(camerasB),
        calendar: after(1_000, shopScript(camerasA)),
      },
      softDeadlineMs: 400,
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(
      () => arrivedIn(turn.events, 'github') && arrivedIn(turn.events, 'gmail'),
      'both arrived',
    );
    const action = streamOf(client, actionOn('github:s1', contextId));
    await until(() => arrivedIn(turn.events, 'calendar'), 'the straggler arrived');
    expect(synthesizer.calls).toHaveLength(0);
    press.open();
    await action.done;
    await turn.done;

    expect(synthesizer.calls).toHaveLength(1);
    const {input} = synthesizer.calls[0]!;
    expect(input.sources.map(s => s.source).sort()).toEqual(['calendar', 'github', 'gmail']);
    expect(input.missing).toBeUndefined();
  });
});

/** A press on the composition, as the client sends it (task-8.4 decision 14). */
function press(
  kind: 'retry' | 'include' | 'tryAgain' | 'close' | 'useAccount',
  sources: string[],
  contextId: string,
): Message {
  return clientMessage([dataPart(operationData({kind, sources}, '1.0'))], {contextId});
}

/** The script answering as on a first turn: a vendor answering a new task paints anew. */
const repaint = (script: Script): Script => after(0, script);

/** One script per request, in order; the last answers every request after it. */
function sequence(...scripts: Script[]): Script {
  let n = 0;
  return s => scripts[Math.min(n++, scripts.length - 1)]!(s);
}

const shellSlotOf = (events: AnyEvent[]) => slotsOf(shellPaints(events).at(-1)!)['shell']!;

const finalOf = (events: AnyEvent[]) => events.at(-1)!;

describe('the person’s now in the words of each request (task-12.13 decision 47)', () => {
  const CLOCK = {now: '2026-10-09T14:20:00+09:00', timeZone: 'Asia/Seoul'};
  const NOW = "The person's local time is Friday 9 October 2026, 14:20 (Asia/Seoul).";

  test('a request carries the time the utterance was asked at; nothing a2uiverse rides the vendor wire', async () => {
    const {client} = await boot({planner: new FakePlanner(() => layoutFor(['github']))});
    const message = utterance('cameras');
    message.metadata = {...message.metadata, ...clientSessionMetadata('page-1', undefined, CLOCK)};
    await collect(client, message);
    const [request] = vendors.github!.requests;
    const text = request!.message.parts.find(p => p.kind === 'text');
    expect(text && 'text' in text ? text.text : '').toBe(
      `${withGuidance(`Paint a compact github card.`)} ${NOW}`,
    );
    expect(Object.keys(request!.message.metadata ?? {})).not.toContain('a2uiverse');
  });

  test('a Retry says the time it was pressed at; a request with no clock says none', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github'])),
      scripts: {github: sequence(failing(), repaint(shopScript(camerasA)))},
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('cameras', contextId));
    const retry = press('retry', ['github'], contextId);
    retry.metadata = clientSessionMetadata('page-1', undefined, {
      now: '2026-10-10T08:05:00+09:00',
      timeZone: 'Asia/Seoul',
    });
    await collect(client, retry);
    const [first, again] = vendors.github!.requests;
    const words = (r: typeof first) => {
      const text = r!.message.parts.find(p => p.kind === 'text');
      return text && 'text' in text ? text.text : '';
    };
    expect(words(first)).toBe(withGuidance('Paint a compact github card.'));
    expect(words(again)).toBe(
      `${withGuidance('Paint a compact github card.')} The person's local time is Saturday 10 October 2026, 08:05 (Asia/Seoul).`,
    );
  });
});

describe('one press at a time per fragment (task-12.13 decision 46)', () => {
  test('a second press into a fragment while its first still runs is refused: the app gets one request', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github'])),
      scripts: {github: sequence(shopScript(camerasA), after(400, shopScript(camerasA)))},
    });
    const first = await collect(client, utterance('cameras'));
    const contextId = contextOf(first);
    const running = streamOf(client, actionOn('github:s1', contextId));
    await until(() => vendors.github!.requests.length === 2, 'the first press reached the app');
    const second = await collect(client, actionOn('github:s1', contextId));
    expect(stateOf(finalOf(second))).toBe(TaskState.TASK_STATE_FAILED);
    expect(wordsIn(finalOf(second))).toEqual([
      'GitHub is still working on that. Try again once it has finished.',
    ]);
    expect(stateOf(finalOf(await running.done))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(vendors.github!.requests).toHaveLength(2);
    const lines = await journalLines(3);
    expect(lines.find(l => l.refused)).toMatchObject({
      refused: 'GitHub is still working on that. Try again once it has finished.',
    });
  });

  test('a press into a fragment while a Retry on that app still runs is refused: the app gets no second write', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github'])),
      scripts: {
        github: sequence(
          shopScript(camerasA),
          failing('Busy.'),
          after(400, shopScript(camerasA)),
          shopScript(camerasA),
        ),
      },
    });
    const first = await collect(client, utterance('cameras'));
    const contextId = contextOf(first);
    await collect(client, actionOn('github:s1', contextId));
    const retrying = streamOf(client, press('retry', ['github'], contextId));
    await until(() => vendors.github!.requests.length === 3, 'the Retry reached the app');
    const second = await collect(client, actionOn('github:s1', contextId));
    expect(stateOf(finalOf(second))).toBe(TaskState.TASK_STATE_FAILED);
    expect(wordsIn(finalOf(second))).toEqual([
      'GitHub is still working on that. Try again once it has finished.',
    ]);
    await retrying.done;
    expect(vendors.github!.requests).toHaveLength(3);
  });
});

describe('Include, Retry and Try again (task 8.4)', () => {
  const three = ['github', 'gmail', 'calendar'] as const;

  test('Retry puts the slot back to loading, sends the same request again, and folds the arrival into the landed merge with no second press', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: sequence(failing('Busy.'), repaint(shopScript(camerasA))),
      },
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(slotsOf(shellPaints(plan).at(-1)!)['calendar']).toMatchObject({state: 'failed'});
    expect(shellSlotOf(plan)).toMatchObject({merged: ['github', 'gmail']});

    const events = await collect(client, press('retry', ['calendar'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    const paints = shellPaints(events);
    expect(slotsOf(paints[0]!)['calendar']).toMatchObject({state: 'pending'});
    expect(slotsOf(paints[0]!)['calendar']).not.toHaveProperty('failure');
    const requests = vendors.calendar!.requests.map(r => textsOf(r.message));
    expect(requests).toEqual([requests[0], requests[0]]);

    expect(synthesizer.calls).toHaveLength(2);
    const {input} = synthesizer.calls[1]!;
    expect(input.joined).toEqual([{source: 'calendar', name: 'Google Calendar'}]);
    expect(input.previous).toBeDefined();
    expect(input.utterance).toBe('compare');
    expect(input.sources.map(s => s.source).sort()).toEqual(['calendar', 'github', 'gmail']);
    expect(synthesisEvents(events)).toHaveLength(1);
    expect(shellSlotOf(events)).toMatchObject({merged: ['github', 'gmail', 'calendar']});
    expect(shellSlotOf(events)).not.toHaveProperty('working');

    const lines = await journalLines(2);
    const line = lines.find(l => l.kind === 'operation')!;
    expect(line).toMatchObject({
      descriptor: 'retry calendar',
      composition: taskIdOf(plan[0]!),
      outcome: 'completed',
      synthesis: {outcome: 'synthesized', release: {by: 'retry'}, joined: ['calendar']},
    });
  });

  test('Retry draws an answer held past the hard cap at once, on its own stream, with no second request', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: after(400, shopScript(camerasB))},
      hardCapMs: 150,
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('everything', contextId));
    expect(slotsOf(shellPaints(plan).at(-1)!)['gmail']).toMatchObject({
      failure: {cause: 'timeout'},
    });
    await journalLines(1); // the plan's line closes once the held answer is in

    const events = await collect(client, press('retry', ['gmail'], contextId));
    expect(vendors.gmail!.requests).toHaveLength(1);
    const drawn = events.filter(
      e => stampOf(e)?.source === 'gmail' && a2uiDatas(e).some(d => d.createSurface),
    );
    expect(drawn).toHaveLength(1);
    expect(taskIdOf(drawn[0]!)).toBe(taskIdOf(events[0]!));
    const lines = await journalLines(2);
    const record = (
      lines.find(l => l.kind === 'operation')!.dispatch as Array<Record<string, unknown>>
    )[0]!;
    expect(record).toMatchObject({source: 'gmail', outcome: 'completed'});
    expect(record.heldAt).toBeDefined();
    expect(record.drawnAt).toBeDefined();
  });

  test('racing a dispatch still running past its cap: the re-dispatch arriving first fills the slot and the original is cancelled', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: sequence(after(3_000, shopScript(camerasB)), repaint(shopScript(camerasA)))},
      hardCapMs: 150,
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('everything', contextId));
    const events = await collect(client, press('retry', ['gmail'], contextId));
    expect(vendors.gmail!.requests).toHaveLength(2);
    expect(
      events.some(e => stampOf(e)?.source === 'gmail' && a2uiDatas(e).some(d => d.createSurface)),
    ).toBe(true);
    await until(() => vendors.gmail!.methods.includes('tasks/cancel'), 'the original cancelled');
    const lines = await journalLines(1);
    const retried = lines.find(l => l.kind === 'operation');
    expect(retried).toBeDefined();
    expect((retried!.dispatch as Array<Record<string, unknown>>)[0]).toMatchObject({
      race: 'won',
    });
  });

  test('racing: the original arriving first is drawn on the Retry’s stream and the re-dispatch is cancelled', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {
        gmail: sequence(after(600, shopScript(camerasB)), after(5_000, shopScript(camerasA))),
      },
      hardCapMs: 400,
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('everything', contextId));
    const events = await collect(client, press('retry', ['gmail'], contextId));
    const drawn = events.filter(
      e => stampOf(e)?.source === 'gmail' && a2uiDatas(e).some(d => d.updateDataModel),
    );
    expect(drawn).toHaveLength(1);
    expect(JSON.stringify(a2uiDatas(drawn[0]!))).toContain('949'); // camerasB: the original's
    expect(taskIdOf(drawn[0]!)).toBe(taskIdOf(events[0]!));
    await until(() => vendors.gmail!.methods.includes('tasks/cancel'), 'the re-dispatch cancelled');
  });

  test('Retry after a press that failed sends that press again, not the plan’s request (task-11.8 decision 23)', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planFor(['github'])),
      scripts: {github: sequence(deterministicScript, failing('Busy.'), deterministicScript)},
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('my pull requests', contextId));
    const pressed = await collect(client, actionOn('github:s1', contextId));
    expect(slotsOf(shellPaints(pressed).at(-1)!)['github']).toMatchObject({state: 'failed'});

    const events = await collect(client, press('retry', ['github'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    const [, sent, again] = vendors.github!.requests.map(r => r.message);
    const actionOf = (message: VendorMessage) =>
      message.parts.flatMap(p => (p.kind === 'data' && 'action' in p.data ? [p.data.action] : []));
    expect(actionOf(again!)).toEqual(actionOf(sent!));
    expect(actionOf(again!)).toHaveLength(1);
    expect(textsOf(again!)).toEqual([]);
    expect(again!.messageId).not.toBe(sent!.messageId);
    expect(slotsOf(shellPaints(events).at(-1)!)['github']).not.toMatchObject({state: 'failed'});
  });

  test('a Retry of a press that fails again keeps the press for the next Retry', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planFor(['github'])),
      scripts: {
        github: sequence(
          deterministicScript,
          failing('Busy.'),
          failing('Busy.'),
          deterministicScript,
        ),
      },
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('my pull requests', contextId));
    await collect(client, actionOn('github:s1', contextId));
    const failedAgain = await collect(client, press('retry', ['github'], contextId));
    expect(slotsOf(shellPaints(failedAgain).at(-1)!)['github']).toMatchObject({state: 'failed'});
    await collect(client, press('retry', ['github'], contextId));
    const actions = vendors.github!.requests.map(
      r => r.message.parts.filter(p => p.kind === 'data' && 'action' in p.data).length,
    );
    expect(actions).toEqual([0, 1, 1, 1]);
  });

  test('a retry that fails again brings the tile back with its new cause and words', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: sequence(failing('Rate limited.'), failing('Still down.'))},
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('everything', contextId));
    const events = await collect(client, press('retry', ['gmail'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(slotsOf(shellPaints(events)[0]!)['gmail']).toMatchObject({state: 'pending'});
    expect(slotsOf(shellPaints(events).at(-1)!)['gmail']).toMatchObject({
      state: 'failed',
      failure: {cause: 'vendor', message: 'Still down.'},
    });
  });

  test('a source retried before the first merge rejoins the pack: the one merge takes it, the turn running beside the press', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: sequence(failing(), after(100, shopScript(camerasB))),
        calendar: after(800, shopScript(camerasA)),
      },
      softDeadlineMs: 5_000,
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(
      () =>
        shellPaints(turn.events).some(paint => slotStates(paint)['gmail'] === 'failed') &&
        arrivedIn(turn.events, 'github'),
      'Gmail failed fast',
    );
    const retry = await collect(client, press('retry', ['gmail'], contextId));
    expect(stateOf(finalOf(retry))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesisEvents(retry)).toHaveLength(0);

    const events = await turn.done;
    expect(arrivedIn(events, 'calendar')).toBe(true);
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesizer.calls[0]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
      'gmail',
    ]);
    expect(synthesisEvents(events)).toHaveLength(1);
  });

  test('a late arrival waits on the merge slot; one Include folds it in with one call, the working sentence painted while it runs', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(300, shopScript(camerasA)),
      },
      softDeadlineMs: 50,
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(plan)).toMatchObject({merged: ['github', 'gmail'], late: ['calendar']});

    const events = await collect(client, press('include', ['calendar'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(slotsOf(shellPaints(events)[0]!)['shell']).toMatchObject({
      working: {sources: ['calendar']},
    });
    expect(slotsOf(shellPaints(events)[0]!)['shell']).not.toHaveProperty('late');
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[1]!.input.joined).toEqual([
      {source: 'calendar', name: 'Google Calendar'},
    ]);
    expect(synthesizer.calls[1]!.prompt).toContain('asked to include sources');
    expect(synthesisEvents(events)).toHaveLength(1);
    const shell = shellSlotOf(events);
    expect(shell).toMatchObject({merged: ['github', 'gmail', 'calendar']});
    expect(shell).not.toHaveProperty('late');
    expect(shell).not.toHaveProperty('working');
    const lines = await journalLines(2);
    expect(lines.find(l => l.kind === 'operation')).toMatchObject({
      descriptor: 'include calendar',
      synthesis: {release: {by: 'include'}, joined: ['calendar']},
    });
  });

  test('a fold-in that fails keeps the landed view: the source late again, the failure said on the slot', async () => {
    const synthesizer = new FakeSynthesizer([bestPriceView, 'no block', 'no block']);
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(300, shopScript(camerasA)),
      },
      softDeadlineMs: 50,
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('compare', contextId));
    const events = await collect(client, press('include', ['calendar'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesisEvents(events)).toHaveLength(0);
    const shell = shellSlotOf(events);
    expect(shell.state).toBe('pending');
    expect(shell).not.toHaveProperty('collapse');
    expect(shell).toMatchObject({
      merged: ['github', 'gmail'],
      late: ['calendar'],
      callFailed: {kind: 'include', sources: ['calendar']},
    });
    const lines = await journalLines(2);
    expect(lines.find(l => l.kind === 'operation')!.synthesis).toMatchObject({
      outcome: 'malformed',
      kept: true,
    });
  });

  test('a re-synthesis after a press inside a fragment that fails keeps the view; Try again walks again and remakes it', async () => {
    const synthesizer = new FakeSynthesizer([bestPriceView, 'no block', 'no block', bestPriceView]);
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {
        github: shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        gmail: shopScript(camerasB),
      },
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('compare', contextId));
    const action = await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(3);
    expect(synthesizer.calls[1]!.input.utterance).toBe('compare');
    expect(shellSlotOf(action)).toMatchObject({callFailed: {kind: 'update', sources: []}});
    expect(shellSlotOf(action).state).toBe('pending');

    const events = await collect(client, press('tryAgain', [], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(4);
    expect(synthesizer.calls[3]!.input.changes).toBeDefined();
    expect(synthesisEvents(events)).toHaveLength(1);
    expect(shellSlotOf(events)).not.toHaveProperty('callFailed');
  });

  test('a merge collapsed for its failed home source comes back through Retry: nothing moves until it lands, made over every arrived source', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(three, {
          merged: 'Join.',
          join: {home: 'gmail', nouns: {github: 'PRs', gmail: 'threads', calendar: 'events'}},
        }),
      ),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: sequence(failing(), after(200, shopScript(camerasB))),
        calendar: shopScript(camerasA),
      },
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('join', contextId));
    expect(shellSlotOf(plan)).toMatchObject({state: 'collapsed', collapse: {cause: 'home'}});

    const events = await collect(client, press('retry', ['gmail'], contextId));
    const first = slotsOf(shellPaints(events)[0]!)['shell']!;
    expect(first).toMatchObject({state: 'collapsed', retrying: ['gmail']});
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesizer.calls[0]!.input.previous).toBeUndefined();
    expect(synthesizer.calls[0]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
      'gmail',
    ]);
    // Until the view lands the slot stays collapsed: only its words change.
    const beforeLanding = shellPaints(events).slice(0, -1);
    expect(beforeLanding.every(paint => slotStates(paint)['shell'] === 'collapsed')).toBe(true);
    expect(synthesisEvents(events)).toHaveLength(1);
    const shell = shellSlotOf(events);
    expect(shell.state).toBe('pending');
    expect(shell).not.toHaveProperty('collapse');
    expect(shell).not.toHaveProperty('retrying');
    expect(shell).toMatchObject({merged: ['github', 'gmail', 'calendar']});
  });

  test('a source back through Retry over a merge still too few says it answered: the line written afresh (task-12.13 decision 34)', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {github: sequence(failing(), repaint(shopScript(camerasA))), gmail: failing()},
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(plan)).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'few', answered: [], failed: ['github', 'gmail']},
    });

    const events = await collect(client, press('retry', ['github'], contextId));
    expect(synthesizer.calls).toHaveLength(0);
    expect(arrivedIn(events, 'github')).toBe(true);
    expect(shellSlotOf(events)).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'few', answered: ['GitHub'], failed: ['gmail']},
    });
  });

  test('a press that fails under a merge already too few takes its source off the line: the line written afresh (task-15.11 decision 34)', async () => {
    const {client, orchestrator} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      scripts: {github: shopScript(camerasA)},
      closeAfterInit: ['gmail'],
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(plan)).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'few', answered: ['GitHub'], failed: ['gmail']},
    });

    await orchestrator.registry.uninstall('github');
    const events = await collect(client, actionOn('github:s1', contextId));
    expect(slotsOf(shellPaints(events).at(-1)!)['github']).toMatchObject({state: 'failed'});
    expect(shellSlotOf(events)).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'few', answered: [], failed: ['github', 'gmail']},
    });
  });

  test('Retry on the merge’s line takes a source that answered in words alone: its request goes again (task-12.13 decision 35)', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      scripts: {
        github: sequence(inWords('Unable to reach GitHub.'), repaint(shopScript(camerasA))),
        gmail: failing(),
      },
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(plan)).toMatchObject({
      state: 'collapsed',
      collapse: {cause: 'few', answered: [], failed: ['github', 'gmail']},
    });

    const events = await collect(client, press('retry', ['github'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(vendors.github!.requests).toHaveLength(2);
    expect(arrivedIn(events, 'github')).toBe(true);
    expect(shellSlotOf(events)).toMatchObject({
      collapse: {cause: 'few', answered: ['GitHub'], failed: ['gmail']},
    });
  });

  test('Try again makes a merge that couldn’t be made', async () => {
    const synthesizer = new FakeSynthesizer(['no block', 'no block', bestPriceView]);
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer,
      scripts: {github: shopScript(camerasA), gmail: shopScript(camerasB)},
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(plan)).toMatchObject({state: 'collapsed', collapse: {cause: 'unmade'}});
    const events = await collect(client, press('tryAgain', [], contextId));
    expect(synthesizer.calls).toHaveLength(3);
    expect(synthesisEvents(events)).toHaveLength(1);
    expect(shellSlotOf(events).state).toBe('pending');
    const lines = await journalLines(2);
    expect(lines.find(l => l.kind === 'operation')).toMatchObject({
      descriptor: 'try again',
      synthesis: {release: {by: 'tryAgain'}},
    });
  });

  test('after a decline a late source is offered Include, which makes the merge over every arrived source', async () => {
    const synthesizer = new FakeSynthesizer([decline('Nothing lines up.'), bestPriceView]);
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(300, shopScript(camerasA)),
      },
      softDeadlineMs: 50,
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(plan)).toMatchObject({
      state: 'collapsed',
      declined: {reason: 'Nothing lines up.'},
      late: ['calendar'],
    });
    const events = await collect(client, press('include', ['calendar'], contextId));
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[1]!.input.previous).toBeUndefined();
    expect(synthesizer.calls[1]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
      'gmail',
    ]);
    expect(synthesisEvents(events)).toHaveLength(1);
    expect(shellSlotOf(events)).not.toHaveProperty('declined');
  });

  test('a retried source arriving while the merge is made folds in straight after, as its own call', async () => {
    const made = gate();
    const synthesizer = new HeldSynthesizer([made.opened]);
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(three, {merged: 'Compare.'})),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: sequence(failing(), repaint(shopScript(camerasA))),
      },
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(() => synthesizer.calls.length === 1, 'the merge is being made');
    const retry = streamOf(client, press('retry', ['calendar'], contextId));
    await until(() => vendors.calendar!.requests.length === 2, 'the retry reached Calendar');
    await wait(100);
    made.open();
    const events = await turn.done;
    const retried = await retry.done;
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[0]!.signal?.aborted).toBe(false);
    expect(synthesizer.calls[1]!.input.joined).toEqual([
      {source: 'calendar', name: 'Google Calendar'},
    ]);
    expect(synthesisEvents(events)).toHaveLength(1);
    expect(synthesisEvents(retried)).toHaveLength(1);
  });

  test('a press the composition cannot take is refused, saying why', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail'])),
      synthesizer: new FakeSynthesizer(),
      scripts: {github: shopScript(camerasA), gmail: shopScript(camerasB)},
    });
    const contextId = crypto.randomUUID();
    const none = await collect(client, press('retry', ['gmail'], crypto.randomUUID()));
    expect(stateOf(finalOf(none))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(none)).toContain('No such context.');

    await collect(client, utterance('compare', contextId));
    const notFailed = await collect(client, press('retry', ['gmail'], contextId));
    expect(stateOf(finalOf(notFailed))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(notFailed)).toContain('Gmail has not failed.');
    const nothingLate = await collect(client, press('include', ['gmail'], contextId));
    expect(textsIn(nothingLate)).toContain('No source is waiting to be included.');
    const nothingToTry = await collect(client, press('tryAgain', [], contextId));
    expect(textsIn(nothingToTry)).toContain('There is nothing to try again.');
    const lines = await journalLines(5);
    expect(lines.filter(l => l.refused).map(l => l.outcome)).toEqual([
      'failed',
      'failed',
      'failed',
      'failed',
    ]);
  });

  test('closing the composition ends a Retry in flight: cancelled, its vendor told, journaled closed (task-9.3 decision 5)', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {gmail: sequence(failing(), after(5_000, shopScript(camerasB)))},
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('first', contextId));
    const retry = streamOf(client, press('retry', ['gmail'], contextId));
    await until(() => vendors.gmail!.requests.length === 2, 'the retry reached Gmail');
    await wait(100);
    await collect(client, press('close', [], contextId));
    const events = await retry.done;
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_CANCELED);
    await until(() => vendors.gmail!.methods.includes('tasks/cancel'), 'the retry cancelled');
    const lines = await journalLines(3);
    expect(lines.find(l => l.kind === 'operation' && l.closed)).toMatchObject({
      closed: true,
      outcome: 'cancelled',
    });
  });
});

/** The words of a message as a vendor received it, on its A2A 0.3 wire. */
function textsOf(message: VendorMessage): string[] {
  return message.parts.flatMap(p => (p.kind === 'text' ? [p.text] : []));
}

/**
 * A storefront that paints its list on the first turn and, on each action, paints anew on the
 * next surface id — a drill-down as a new surface, its list on it — so every action is a step
 * in its history (task-9.4 decision 1).
 */
function drillScript(items: unknown[]): Script {
  let paints = 0;
  return ({ctx, vendorContextId}) => {
    const surfaceId = `s${++paints}`;
    const part = (op: Record<string, unknown>) => ({
      kind: 'data' as const,
      data: {version: '1.0', ...op},
    });
    return [
      {
        kind: 'status-update' as const,
        taskId: ctx.taskId,
        contextId: vendorContextId,
        final: true,
        status: {
          state: 'completed' as const,
          message: {
            kind: 'message' as const,
            messageId: crypto.randomUUID(),
            role: 'agent' as const,
            parts: [
              part({createSurface: {surfaceId, catalogId: 'cat'}}),
              part({updateDataModel: {surfaceId, value: {items}}}),
            ],
            contextId: vendorContextId,
            taskId: ctx.taskId,
          },
        },
      },
    ];
  };
}

/** A fragment stepped in its history, as the client reports it: the paint's data model rides along. */
function step(
  source: string,
  index: number,
  contextId: string,
  surfaces: Record<string, unknown>,
): Message {
  return clientMessage(
    [dataPart(operationData({kind: 'step', sources: [source], step: index}, '1.0'))],
    {contextId, metadata: {a2uiRendererDataModel: {version: '1.0', surfaces}}},
  );
}

describe("the fragment's history (tasks 9.4, 10.9)", () => {
  const planner = () => new FakePlanner(() => planWithSynthesis(['github', 'gmail']));

  test('a step back to a combination already seen restores its wiring with no call, the partition put back; the current index is a no-op', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github: drillScript(camerasA), gmail: shopScript(camerasB)},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    expect(synthesizer.calls).toHaveLength(1);

    // The drill-down paints a new surface: the list's refs go absent, the walk calls.
    await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[1]!.input.sources.map(s => s.surface).sort()).toEqual([
      'github:s2',
      'gmail:s1',
    ]);

    // Back to the list: the combination was seen, so nothing is called and nothing painted.
    const back = await collect(
      client,
      step('github', 0, contextId, {'github:s1': {items: camerasA}}),
    );
    expect(stateOf(finalOf(back))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesisEvents(back)).toHaveLength(0);

    // The partition was put back: a press inside the other fragment walks over the list's
    // wiring and finds every ref resolving — had the detail stayed, the walk would have called.
    await collect(client, actionOn('gmail:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);

    // The index the fragment already shows: accepted, nothing else.
    const same = await collect(
      client,
      step('github', 0, contextId, {'github:s1': {items: camerasA}}),
    );
    expect(stateOf(finalOf(same))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(2);

    const lines = await journalLines(5);
    const steps = lines.filter(l => l.descriptor === 'step github to 0');
    expect(steps).toHaveLength(2);
    expect(steps[0]).toMatchObject({
      kind: 'operation',
      composition: taskIdOf(first[0]!),
      outcome: 'completed',
      step: {combination: {github: 0, gmail: 0}, seen: true, walk: 'silent'},
    });
    expect(steps[0]).not.toHaveProperty('synthesis');
    expect(steps[0]).not.toHaveProperty('refused');
  });

  test('a step to a combination never seen falls to the walk and its call, released by the step, and is remembered', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github: drillScript(camerasA), gmail: drillScript(camerasB)},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    await collect(client, actionOn('github:s1', contextId));
    await collect(client, actionOn('gmail:s1', contextId));
    expect(synthesizer.calls).toHaveLength(3);

    // GitHub back to its list while Gmail stays on its detail: never seen together.
    const unseen = await collect(
      client,
      step('github', 0, contextId, {'github:s1': {items: camerasA}}),
    );
    expect(stateOf(finalOf(unseen))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(4);
    const again = synthesizer.calls[3]!;
    expect(again.input.sources.map(s => s.surface).sort()).toEqual(['github:s1', 'gmail:s2']);
    expect(again.input.changes!.absent.every(r => r.surface === 'github:s2')).toBe(true);
    expect(synthesisEvents(unseen)).toHaveLength(1);

    // Gmail back to its list too: the opening combination, seen — no call.
    const seen = await collect(
      client,
      step('gmail', 0, contextId, {'gmail:s1': {items: camerasB}}),
    );
    expect(synthesizer.calls).toHaveLength(4);
    expect(synthesisEvents(seen)).toHaveLength(0);
    // And forward again to the combination the step just filed: no call either.
    await collect(client, step('gmail', 1, contextId, {'gmail:s2': {items: camerasB}}));
    expect(synthesizer.calls).toHaveLength(4);

    const lines = await journalLines(6);
    expect(lines.find(l => l.descriptor === 'step github to 0')).toMatchObject({
      step: {combination: {github: 0, gmail: 1}, seen: false, walk: 'landed'},
      synthesis: {outcome: 'synthesized', release: {by: 'step'}},
    });
    expect(lines.find(l => l.descriptor === 'step gmail to 0')).toMatchObject({
      step: {combination: {github: 0, gmail: 0}, seen: true, walk: 'silent'},
    });
    expect(lines.find(l => l.descriptor === 'step gmail to 1')).toMatchObject({
      step: {combination: {github: 0, gmail: 1}, seen: true, walk: 'silent'},
    });
  });

  test('a combination never seen is covered by a wiring remembered over fewer sources: restored with no call, the source that painted since late for Include (task-9.9 decision 16)', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail', 'calendar'])),
      synthesizer,
      scripts: {
        github: drillScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: sequence(
          failing('Calendar is not responding right now.'),
          repaint(shopScript(camerasA)),
        ),
      },
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    // The merge over GitHub's list and Gmail, Calendar failed: remembered at {github 0, gmail 0}.
    expect(synthesizer.calls).toHaveLength(1);
    // GitHub drills down, then Calendar's Retry is folded in over the detail.
    await collect(client, actionOn('github:s1', contextId));
    await collect(client, press('retry', ['calendar'], contextId));
    expect(synthesizer.calls).toHaveLength(3);

    // Back on GitHub: its list with Calendar was never merged; the list without it was.
    const back = await collect(
      client,
      step('github', 0, contextId, {'github:s1': {items: camerasA}}),
    );
    expect(stateOf(finalOf(back))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(3);
    expect(synthesisEvents(back)).toHaveLength(0);
    expect(shellSlotOf(back)).toMatchObject({merged: ['github', 'gmail'], late: ['calendar']});

    // Include folds Calendar in: the one call, on request.
    await collect(client, press('include', ['calendar'], contextId));
    expect(synthesizer.calls).toHaveLength(4);

    // Forward to the detail, merged with Calendar: seen, nothing late.
    const forward = await collect(
      client,
      step('github', 1, contextId, {'github:s2': {items: camerasA}}),
    );
    expect(synthesizer.calls).toHaveLength(4);
    expect(synthesisEvents(forward)).toHaveLength(0);

    const lines = await journalLines(6);
    expect(lines.find(l => l.descriptor === 'step github to 0')).toMatchObject({
      step: {
        combination: {github: 0, gmail: 0, calendar: 0},
        seen: false,
        late: ['calendar'],
        walk: 'silent',
      },
    });
    expect(lines.find(l => l.descriptor === 'step github to 1')).toMatchObject({
      step: {combination: {github: 1, gmail: 0, calendar: 0}, seen: true, walk: 'silent'},
    });
  });

  test('a step back to a paint a failed press stood on restores the merge made over it, not the failure (task-15.12 decision 10)', async () => {
    const synthesizer = new FakeSynthesizer();
    const drill = drillScript(camerasA);
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {
        github: sequence(drill, failing('GitHub is not responding right now.'), drill),
        gmail: shopScript(camerasB),
      },
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    expect(synthesizer.calls).toHaveLength(1);

    // A press inside GitHub's list fails: no paint, the merge too few over Gmail alone.
    const failed = await collect(client, actionOn('github:s1', contextId));
    expect(shellSlotOf(failed)).toMatchObject({state: 'collapsed'});
    // Its Retry paints anew: the merge comes back over the new paint.
    await collect(client, press('retry', ['github'], contextId));
    expect(synthesizer.calls).toHaveLength(2);

    // Back to the list the press failed on: the merge made over it, with no call.
    const back = await collect(
      client,
      step('github', 0, contextId, {'github:s1': {items: camerasA}}),
    );
    expect(stateOf(finalOf(back))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesisEvents(back)).toHaveLength(0);

    const lines = await journalLines(4);
    expect(lines.find(l => l.descriptor === 'step github to 0')).toMatchObject({
      step: {combination: {github: 0, gmail: 0}, seen: true, walk: 'silent'},
    });
  });

  test('a step back to a combination seen brings back a merge the walk declined, repainted with no call (task-16.11)', async () => {
    const synthesizer = new FakeSynthesizer([bestPriceView, decline('Nothing lines up now.')]);
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github: drillScript(camerasA), gmail: shopScript(camerasB)},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    expect(synthesizer.calls).toHaveLength(1);

    // The drill-down's walk declines: the merge collapses to the Synthesizer's words.
    const drilled = await collect(client, actionOn('github:s1', contextId));
    expect(synthesizer.calls).toHaveLength(2);
    expect(shellSlotOf(drilled)).toMatchObject({
      state: 'collapsed',
      declined: {reason: 'Nothing lines up now.'},
    });

    // Back to the list the merge was accepted over: the view comes back, with no call.
    const back = await collect(
      client,
      step('github', 0, contextId, {'github:s1': {items: camerasA}}),
    );
    expect(synthesizer.calls).toHaveLength(2);
    expect(shellPaints(back)).not.toHaveLength(0);
    expect(shellSlotOf(back)).not.toMatchObject({state: 'collapsed'});
    expect(shellSlotOf(back)).not.toHaveProperty('declined');
    expect(shellSlotOf(back)).toMatchObject({merged: ['github', 'gmail']});
  });

  test("a later step abandons the walk an earlier step's unseen combination started, its call aborted; the combination is journaled as the step made it (task-9.9 decision 17)", async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>(resolve => (release = resolve));
    const synthesizer = new FakeSynthesizer();
    const generate = synthesizer.generate.bind(synthesizer);
    const signals: (AbortSignal | undefined)[] = [];
    synthesizer.generate = async call => {
      signals.push(call.signal);
      // The fourth call is the unseen step's walk: held until the next step has come, and
      // ended by its signal as the model's call is.
      if (synthesizer.calls.length === 3)
        await Promise.race([
          gate,
          new Promise((_, reject) =>
            call.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
          ),
        ]);
      return generate(call);
    };
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {github: drillScript(camerasA), gmail: drillScript(camerasB)},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    await collect(client, actionOn('github:s1', contextId));
    await collect(client, actionOn('gmail:s1', contextId));
    expect(synthesizer.calls).toHaveLength(3);

    // GitHub back to its list, Gmail on its detail: never seen, the walk calls — and waits.
    const unseen = collect(client, step('github', 0, contextId, {'github:s1': {items: camerasA}}));
    await until(() => signals.length === 4, "the unseen step's walk");
    // Forward again before it lands: {github 1, gmail 1} was seen.
    const forward = await collect(
      client,
      step('github', 1, contextId, {'github:s2': {items: camerasA}}),
    );
    expect(signals[3]!.aborted).toBe(true);
    release();
    const abandoned = await unseen;
    expect(synthesisEvents(abandoned)).toHaveLength(0);
    expect(synthesisEvents(forward)).toHaveLength(0);
    // The abandoned call was made and ended; no other was.
    expect(signals).toHaveLength(4);
    expect(synthesizer.calls).toHaveLength(3);

    const lines = await journalLines(5);
    expect(lines.find(l => l.descriptor === 'step github to 0')).toMatchObject({
      step: {combination: {github: 0, gmail: 1}, seen: false, walk: 'abandoned'},
    });
    expect(lines.find(l => l.descriptor === 'step github to 1')).toMatchObject({
      step: {combination: {github: 1, gmail: 1}, seen: true, walk: 'silent'},
    });
  });

  test('a step inside the quiet abandons the walk the step before it would have started: no call is made (task-10.9 decision 7)', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      stepQuietMs: 300,
      scripts: {github: drillScript(camerasA), gmail: drillScript(camerasB)},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    await collect(client, actionOn('github:s1', contextId));
    await collect(client, actionOn('gmail:s1', contextId));
    expect(synthesizer.calls).toHaveLength(3);

    // GitHub back to its list, Gmail on its detail: never seen — but forward again at once.
    const unseen = collect(client, step('github', 0, contextId, {'github:s1': {items: camerasA}}));
    await new Promise(resolve => setTimeout(resolve, 50));
    const forward = await collect(
      client,
      step('github', 1, contextId, {'github:s2': {items: camerasA}}),
    );
    const abandoned = await unseen;
    expect(stateOf(finalOf(abandoned))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesisEvents(abandoned)).toHaveLength(0);
    expect(synthesisEvents(forward)).toHaveLength(0);
    expect(synthesizer.calls).toHaveLength(3);

    const lines = await journalLines(5);
    const passed = lines.find(l => l.descriptor === 'step github to 0');
    expect(passed).toMatchObject({
      step: {combination: {github: 0, gmail: 1}, seen: false, walk: 'abandoned'},
    });
    expect(passed).not.toHaveProperty('synthesis');
    expect(lines.find(l => l.descriptor === 'step github to 1')).toMatchObject({
      step: {combination: {github: 1, gmail: 1}, seen: true, walk: 'silent'},
    });
  });

  test('a paint after a step back drops nothing; a paint the source never made, a source that never painted, or a step carrying no paint is refused', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() => planWithSynthesis(['github', 'gmail', 'calendar'])),
      synthesizer,
      scripts: {github: drillScript(camerasA), gmail: shopScript(camerasB), calendar: failing()},
    });
    const first = await collect(client, utterance('compare camera prices'));
    const contextId = contextOf(first);
    await collect(client, actionOn('github:s1', contextId));
    await collect(client, actionOn('github:s2', contextId));
    await collect(client, step('github', 0, contextId, {'github:s1': {items: camerasA}}));
    // The vendor answers the next press with a new paint: paint 3, paint 2 still there.
    await collect(client, actionOn('github:s1', contextId));
    const kept = await collect(
      client,
      step('github', 2, contextId, {'github:s3': {items: camerasA}}),
    );
    expect(stateOf(finalOf(kept))).toBe(TaskState.TASK_STATE_COMPLETED);
    const never4 = await collect(
      client,
      step('github', 4, contextId, {'github:s5': {items: camerasA}}),
    );
    expect(stateOf(finalOf(never4))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(never4)).toContain('GitHub has no paint 4.');

    const never = await collect(client, step('calendar', 0, contextId, {'calendar:s1': {}}));
    expect(stateOf(finalOf(never))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(never)).toContain('Google Calendar has not painted.');
    const bare = await collect(
      client,
      step('github', 0, contextId, {'gmail:s1': {items: camerasB}}),
    );
    expect(stateOf(finalOf(bare))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(bare)).toContain('The step carries no paint.');

    const lines = await journalLines(9);
    expect(lines.filter(l => l.refused).map(l => l.refused)).toEqual([
      'GitHub has no paint 4.',
      'Google Calendar has not painted.',
      'The step carries no paint.',
    ]);
  });
});

describe('the registry on the running orchestrator (task 11.4)', () => {
  const onlyGithub = () => new FakePlanner(() => planFor(['github']));

  test('an empty registry is a valid boot: the platform’s card is the only routable one', async () => {
    const {orchestrator} = await boot({installed: []});
    expect(orchestrator.registry.list()).toEqual([]);
    expect(orchestrator.registry.routable().map(app => app.record.id)).toEqual(['shell']);
  });

  test('an install over HTTP, with the token from the state directory, is live on the next turn and survives a restart', async () => {
    const planner = onlyGithub();
    const {url, client, rebuild} = await boot({installed: [], planner});
    const token = (await readFile(join(dir, 'registry', 'write-token'), 'utf8')).trim();
    const artifact = await fixtureArtifact(FAKE_CATALOG_ID);
    const response = await fetch(`${url}/registry/install`, {
      method: 'POST',
      headers: {'content-type': 'application/json', authorization: `Bearer ${token}`},
      body: JSON.stringify({
        appId: 'github',
        cardUrl: `${vendors.github!.url}/.well-known/agent-card.json`,
        catalogs: [
          {
            files: Object.fromEntries(
              [...artifact].map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')]),
            ),
          },
        ],
      }),
    });
    expect(response.status).toBe(200);

    await collect(client, utterance('my pull requests'));
    expect(planner.calls[0]!.shortlist.map(e => e.record.id).sort()).toEqual(['github', 'shell']);
    expect(vendors.github!.requests).toHaveLength(1);

    const restarted = rebuild();
    await restarted.init();
    expect(restarted.registry.list().map(app => app.id)).toEqual(['github']);
  });

  test('each agent is told its own entitlement; a paint outside it fails the slot with the catalog cause and never reaches the client', async () => {
    const outside: Script = ({ctx, vendorContextId}) => [
      {
        kind: 'message',
        messageId: crypto.randomUUID(),
        role: 'agent',
        parts: [
          {
            kind: 'data',
            data: {version: '1.0', createSurface: {surfaceId: 's1', catalogId: 'urn:other'}},
          },
        ],
        contextId: vendorContextId,
        taskId: ctx.taskId,
      },
    ];
    const {client} = await boot({planner: onlyGithub(), scripts: {github: outside}});
    const asked = utterance('my pull requests');
    asked.metadata = {
      ...asked.metadata,
      a2uiRendererCapabilities: {'1.0': {supportedCatalogIds: ['every', 'catalog']}},
    };
    const events = await collect(client, asked);
    expect(vendors.github!.requests[0]!.message.metadata?.a2uiRendererCapabilities).toEqual({
      '1.0': {supportedCatalogIds: [BASIC_CATALOG_ID, FAKE_CATALOG_ID]},
    });
    expect(slotsOf(shellPaints(events).at(-1)!)['github']).toMatchObject({
      state: 'failed',
      failure: {cause: 'catalog', catalogId: 'urn:other'},
    });
    const created = events.flatMap(a2uiDatas).filter(d => d.createSurface);
    expect(
      created.every(d => (d.createSurface as {catalogId: string}).catalogId !== 'urn:other'),
    ).toBe(true);
  });

  test('an action inside the fragment of an app uninstalled since fails its slot as not installed', async () => {
    const {client, orchestrator} = await boot({planner: onlyGithub()});
    const [first] = await collect(client, utterance('my pull requests'));
    expect(await orchestrator.registry.uninstall('github')).toEqual({
      ok: true,
      appId: 'github',
      accounts: [],
    });
    const events = await collect(client, actionOn('github:s1', contextIdOf(first)!));
    expect(slotsOf(shellPaints(events).at(-1)!)['github']).toMatchObject({
      state: 'failed',
      failure: {cause: 'uninstalled'},
    });
    expect(vendors.github!.requests).toHaveLength(1);
    // The slot says it; the press's end carries no words of the shell's (task-15.11 decision 31).
    const final = events.at(-1)!;
    expect(stateOf(final)).toBe(TaskState.TASK_STATE_FAILED);
    expect(statusOf(final)?.message).toBeUndefined();
  });
});

describe('two accounts of one app (task 12.4)', () => {
  /** Gmail with two accounts held: two sources of one app. */
  const twoGmail: AccountStore = {
    accountsOf: appId =>
      appId === 'gmail'
        ? [
            {n: 1, label: 'alice@example.com'},
            {n: 2, label: 'bob@example.com'},
          ]
        : [],
    nextAccount: () => 3,
  };
  const bothAccounts = () => new FakePlanner(() => layoutFor(['gmail.1', 'gmail.2']));

  test('each account is a source of its own: dispatched to the one agent, stamped, namespaced and journaled by source', async () => {
    const {client} = await boot({planner: bothAccounts(), accounts: twoGmail});
    const events = await collect(client, utterance('my mail'));

    const gmail = vendors.gmail!;
    expect(gmail.requests).toHaveLength(2);
    expect(gmail.contextIds).toHaveLength(2);
    expect(vendors.github!.requests).toHaveLength(0);
    const created = events.flatMap(a2uiDatas).flatMap(d => {
      const create = d.createSurface as {surfaceId: string} | undefined;
      return create ? [create.surfaceId] : [];
    });
    expect(new Set(created)).toEqual(new Set(['shell:main', 'gmail.1:s1', 'gmail.2:s1']));
    const stamped = new Set(
      events.filter(e => stampOf(e)?.role === 'fragment').map(e => stampOf(e)!.source),
    );
    expect(stamped).toEqual(new Set(['gmail.1', 'gmail.2']));
    const painted = shellPaints(events)[0]!.find(d => d.updateComponents)!.updateComponents as {
      components: Array<Record<string, unknown>>;
    };
    expect(painted.components).toContainEqual(
      expect.objectContaining({
        component: 'Attribution',
        displayName: 'Gmail',
        source: 'gmail.2',
        account: 'bob@example.com',
      }),
    );
    const [line] = await journalLines(1);
    expect((line.dispatch as Array<{source: string}>).map(d => d.source).sort()).toEqual([
      'gmail.1',
      'gmail.2',
    ]);
  });

  test('an action inside a fragment goes to the account that painted it, in that account’s own conversation (decision 7)', async () => {
    const {client} = await boot({planner: bothAccounts(), accounts: twoGmail});
    const [first] = await collect(client, utterance('my mail'));
    const gmail = vendors.gmail!;
    // The vendor's conversation for each account, by the request that opened it.
    const conversationOf = (source: string) =>
      gmail.contextIds[
        gmail.requests.findIndex(r =>
          r.message.parts.some(p => p.kind === 'text' && p.text.includes(source)),
        )
      ];
    const events = await collect(client, actionOn('gmail.2:s1', contextIdOf(first)!));
    expect(gmail.requests).toHaveLength(3);
    expect(gmail.requests[2]!.message.contextId).toBe(conversationOf('gmail.2'));
    expect(gmail.requests[2]!.message.contextId).not.toBe(conversationOf('gmail.1'));
    const stamped = events
      .filter(e => stampOf(e)?.role === 'fragment')
      .map(e => stampOf(e)!.source);
    expect(new Set(stamped)).toEqual(new Set(['gmail.2']));
    const lines = await journalLines(2);
    expect((lines[1]!.dispatch as Array<{source: string}>).map(d => d.source)).toEqual(['gmail.2']);
  });

  test('a fault keyed by a source fails that account alone; keyed by the app it fails every account (decision 8)', async () => {
    const one = await boot({
      planner: bothAccounts(),
      accounts: twoGmail,
      faults: new Map([['gmail.2', {fault: 'fail' as const}]]),
    });
    const alone = slotStates(shellPaints(await collect(one.client, utterance('my mail'))).at(-1)!);
    expect(alone).toEqual({'gmail.1': 'pending', 'gmail.2': 'failed'});
    for (const vendor of Object.values(vendors)) await vendor.close();
    vendors = {};
    await new Promise<void>(resolve => server!.close(() => resolve()));
    server = undefined;
    const every = await boot({
      planner: bothAccounts(),
      accounts: twoGmail,
      faults: new Map([['gmail', {fault: 'fail' as const}]]),
    });
    const both = slotStates(shellPaints(await collect(every.client, utterance('my mail'))).at(-1)!);
    expect(both).toEqual({'gmail.1': 'failed', 'gmail.2': 'failed'});
  });

  test('a question asked from a canvas holding two accounts keeps their app plannable', async () => {
    const planner = bothAccounts();
    // With no room on the shortlist, only what the viewed canvas holds is kept on it.
    const {client} = await boot({planner, accounts: twoGmail, shortlistCap: 0});
    const [first] = await collect(client, utterance('my mail'));
    await collect(client, utterance('and the older ones?', undefined, contextIdOf(first)));
    expect(planner.calls[1]!.shortlist.map(entry => entry.record.id)).toEqual(['gmail']);
  });

  test('the Synthesizer is shown each account by the source’s name (decision 6)', async () => {
    const synthesizer = new FakeSynthesizer(decline('nothing to join'));
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(['gmail.1', 'gmail.2'], {merged: 'Both inboxes, latest first.'}),
      ),
      synthesizer,
      accounts: twoGmail,
    });
    await collect(client, utterance('all my mail'));
    const {input, prompt} = synthesizer.calls[0]!;
    expect(input.sources.map(({source, name}) => ({source, name}))).toEqual(
      expect.arrayContaining([
        {source: 'gmail.1', name: 'Gmail · alice@example.com'},
        {source: 'gmail.2', name: 'Gmail · bob@example.com'},
      ]),
    );
    expect(prompt).toContain('from: Gmail · bob@example.com (gmail.2)');
  });
});

describe('the account choice (task 12.6)', () => {
  const twoGmail: AccountStore = {
    accountsOf: appId =>
      appId === 'gmail'
        ? [
            {n: 1, label: 'alice@example.com'},
            {n: 2, label: 'bob@example.com'},
          ]
        : [],
    nextAccount: () => 3,
  };
  const asking = (): LayoutSurface => ({
    dispatch: [{chooseAccount: 'gmail', request: 'Draft a reply to Bob saying I will be late.'}],
    tree: {components: [{id: 'root', component: 'Slot', chooseAccount: 'gmail'}]},
    dataModel: {},
  });

  test('a command naming no account paints the choice and calls no agent; an account’s press sends the plan’s request to it, painted in that slot (decisions 5, 6)', async () => {
    const {client} = await boot({planner: new FakePlanner(asking), accounts: twoGmail});
    const contextId = crypto.randomUUID();
    const turn = await collect(client, utterance('reply to Bob that I will be late', contextId));
    expect(stateOf(finalOf(turn))).toBe(TaskState.TASK_STATE_COMPLETED);
    const gmail = vendors.gmail!;
    expect(gmail.requests).toHaveLength(0);
    const [choice] = shellPaints(turn)[0]!.find(d => d.updateComponents)!.updateComponents!
      .components as Array<Record<string, unknown>>;
    expect(choice).toEqual({
      id: 'root',
      component: 'Slot',
      chooseAccount: 'gmail',
      label: 'Gmail',
      accounts: [
        {source: 'gmail.1', label: 'alice@example.com'},
        {source: 'gmail.2', label: 'bob@example.com'},
      ],
    });

    const pressed = await collect(client, press('useAccount', ['gmail.2'], contextId));
    expect(stateOf(finalOf(pressed))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(gmail.requests).toHaveLength(1);
    expect(gmail.requests[0]!.message.parts).toEqual([
      {kind: 'text', text: withGuidance('Draft a reply to Bob saying I will be late.')},
    ]);
    expect(slotsOf(shellPaints(pressed)[0]!)['gmail.2']).toMatchObject({
      id: 'root',
      state: 'pending',
      label: 'Gmail · bob@example.com',
    });
    const stamped = new Set(
      pressed.filter(e => stampOf(e)?.role === 'fragment').map(e => stampOf(e)!.source),
    );
    expect(stamped).toEqual(new Set(['gmail.2']));
    const lines = await journalLines(2);
    expect((lines[1]!.dispatch as Array<{source: string}>).map(d => d.source)).toEqual(['gmail.2']);
  });

  test('a press naming an account no choice offers, or a choice already made, is refused', async () => {
    const {client} = await boot({planner: new FakePlanner(asking), accounts: twoGmail});
    const contextId = crypto.randomUUID();
    await collect(client, utterance('reply to Bob', contextId));
    const offered = await collect(client, press('useAccount', ['gmail.3'], contextId));
    expect(stateOf(finalOf(offered))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(offered)).toContain('No account choice here offers gmail.3.');
    await collect(client, press('useAccount', ['gmail.1'], contextId));
    const again = await collect(client, press('useAccount', ['gmail.2'], contextId));
    expect(textsIn(again)).toContain('No account choice here offers gmail.2.');
    expect(vendors.gmail!.requests).toHaveLength(1);
  });
});

describe('the store loop (task 15.4)', () => {
  /** The press that fills a gap's slot with an app it offered, as the client sends it. */
  const useApp = (appId: string, gap: string, contextId: string): Message =>
    clientMessage([dataPart(operationData({kind: 'useApp', sources: [appId], gap}, '1.0'))], {
      contextId,
    });
  const REQUEST = 'Show my calendar for today.';
  /** This plan's search, as the Planner's tool call recorded it: Google Calendar found in the Store. */
  const searched = (words: string) => [
    {
      name: 'search_store',
      args: {words},
      result: {
        apps: [
          {
            appId: 'calendar',
            name: 'Google Calendar',
            publisher: 'acme',
            description: 'Your calendar.',
            skills: [],
          },
        ],
      },
    },
  ];
  const offering = (request: string | undefined, merged?: string) =>
    new FakePlanner(
      () =>
        layoutFor(['github'], {
          ...(merged ? {merged} : {}),
          gaps: [{gap: 'calendar', offers: [{app: 'calendar', ...(request ? {request} : {})}]}],
        }),
      {toolCalls: searched('calendar')},
    );
  /** Installs the offered app the way the Store's install does: through the registry. */
  const install = async (orchestrator: Awaited<ReturnType<typeof boot>>['orchestrator']) => {
    const installed = await orchestrator.registry.install({
      appId: 'calendar',
      cardUrl: `${vendors.calendar!.url}/.well-known/agent-card.json`,
      catalogs: [await fixtureArtifact(FAKE_CATALOG_ID)],
    });
    if (!installed.ok) throw new Error(installed.findings.join('; '));
  };
  const gapSlot = (events: AnyEvent[]) =>
    (
      shellPaints(events)
        .at(-1)!
        .find(d => d.updateComponents)!.updateComponents as {
        components: Array<Record<string, unknown>>;
      }
    ).components.find(c => c.id === 'gap_0')!;

  test('the offer is painted at first paint from this plan’s search; the offered app is not called (decision 8)', async () => {
    const {client} = await boot({planner: offering(REQUEST), installed: ['github', 'gmail']});
    const turn = await collect(client, utterance('what is on my calendar?'));
    expect(gapSlot(turn)).toEqual({
      id: 'gap_0',
      component: 'Slot',
      gap: 'calendar',
      offer: {
        apps: [
          {
            appId: 'calendar',
            name: 'Google Calendar',
            publisher: 'acme',
            description: 'Your calendar.',
          },
        ],
      },
    });
    expect(vendors.calendar!.requests).toHaveLength(0);
  });

  test('useApp before the install is refused; once installed it fills the gap’s slot — the request the Planner wrote sent to the app, painted under its source there, no second plan (decisions 9–11)', async () => {
    const planner = offering(REQUEST);
    const {client, orchestrator} = await boot({planner, installed: ['github', 'gmail']});
    const contextId = crypto.randomUUID();
    await collect(client, utterance('what is on my calendar?', contextId));

    const early = await collect(client, useApp('calendar', 'calendar', contextId));
    expect(stateOf(finalOf(early))).toBe(TaskState.TASK_STATE_FAILED);
    expect(textsIn(early)).toContain('calendar is not installed.');

    await install(orchestrator);
    const pressed = await collect(client, useApp('calendar', 'calendar', contextId));
    expect(stateOf(finalOf(pressed))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(planner.calls).toHaveLength(1);
    expect(vendors.calendar!.requests).toHaveLength(1);
    expect(vendors.calendar!.requests[0]!.message.parts).toEqual([
      {kind: 'text', text: withGuidance(REQUEST)},
    ]);
    const [first] = shellPaints(pressed);
    const components = (
      first!.find(d => d.updateComponents)!.updateComponents as {
        components: Array<Record<string, unknown>>;
      }
    ).components;
    // Until its first answer the slot keeps the offer it came from, its marker waiting (task-15.8
    // decision 2).
    expect(components.find(c => c.id === 'attribution_gap_0')).toMatchObject({
      component: 'Attribution',
      source: 'calendar',
      child: 'gap_0',
      fromOffer: true,
    });
    expect(components.find(c => c.id === 'gap_0')).toEqual({
      id: 'gap_0',
      component: 'Slot',
      source: 'calendar',
      state: 'pending',
      label: 'Google Calendar',
      offered: {
        gap: 'calendar',
        apps: [
          {
            appId: 'calendar',
            name: 'Google Calendar',
            publisher: 'acme',
            description: 'Your calendar.',
          },
        ],
        appId: 'calendar',
      },
    });
    const stamped = new Set(
      pressed.filter(e => stampOf(e)?.role === 'fragment').map(e => stampOf(e)!.source),
    );
    expect(stamped).toEqual(new Set(['calendar']));

    // Filled once: a second press finds the gap showing its app.
    const again = await collect(client, useApp('calendar', 'calendar', contextId));
    expect(textsIn(again)).toContain("'calendar' already shows an app.");
    expect(vendors.calendar!.requests).toHaveLength(1);

    const lines = await journalLines(4);
    expect(lines.map(l => l.descriptor)).toEqual(
      expect.arrayContaining(["useApp calendar on gap 'calendar'"]),
    );
    const refused = lines.filter(l => l.descriptor === "useApp calendar on gap 'calendar'");
    expect(refused.map(l => l.outcome)).toEqual(['failed', 'completed', 'failed']);
  });

  test('a gap the canvas does not have, or an app it did not offer, is refused (decision 10)', async () => {
    const {client} = await boot({planner: offering(REQUEST)});
    const contextId = crypto.randomUUID();
    await collect(client, utterance('what is on my calendar?', contextId));
    const missing = await collect(client, useApp('calendar', 'flights', contextId));
    expect(textsIn(missing)).toContain("No gap here is 'flights'.");
    const other = await collect(client, useApp('gmail', 'calendar', contextId));
    expect(textsIn(other)).toContain("'calendar' does not offer gmail.");
  });

  test('beside an offer the merge collapses with one source; the installed app’s first answer makes it, the press its Retry (decision 6)', async () => {
    const synthesizer = new FakeSynthesizer();
    const {client, orchestrator} = await boot({
      planner: offering(REQUEST, 'Compare.'),
      synthesizer,
      installed: ['github', 'gmail'],
      scripts: {github: shopScript(camerasA), calendar: shopScript(camerasB)},
    });
    const contextId = crypto.randomUUID();
    const turn = await collect(client, utterance('compare', contextId));
    expect(shellSlotOf(turn)).toMatchObject({state: 'collapsed', collapse: {cause: 'few'}});
    expect(synthesizer.calls).toHaveLength(0);

    await install(orchestrator);
    const pressed = await collect(client, useApp('calendar', 'calendar', contextId));
    expect(slotsOf(shellPaints(pressed)[0]!)['shell']).toMatchObject({
      state: 'collapsed',
      retrying: ['calendar'],
    });
    expect(synthesizer.calls).toHaveLength(1);
    expect(synthesizer.calls[0]!.input.sources.map(s => s.source).sort()).toEqual([
      'calendar',
      'github',
    ]);
    // The app installed from the offer is named with the gap it filled (task 23.10).
    expect(synthesizer.calls[0]!.input.installed).toEqual([
      {source: 'calendar', name: 'Google Calendar', gap: 'calendar'},
    ]);
    expect(synthesisEvents(pressed)).toHaveLength(1);
    expect(shellSlotOf(pressed)).toMatchObject({merged: ['github', 'calendar']});
  });

  test('an offer with no request: nothing dispatched, the slot repaints to the installed line, bare (decision 12)', async () => {
    const {client, orchestrator} = await boot({
      planner: offering(undefined),
      installed: ['github', 'gmail'],
    });
    const contextId = crypto.randomUUID();
    await collect(client, utterance('install Google Calendar', contextId));
    await install(orchestrator);
    const pressed = await collect(client, useApp('calendar', 'calendar', contextId));
    expect(stateOf(finalOf(pressed))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(vendors.calendar!.requests).toHaveLength(0);
    expect(gapSlot(pressed)).toEqual({
      id: 'gap_0',
      component: 'Slot',
      gap: 'calendar',
      installed: {appId: 'calendar', name: 'Google Calendar'},
    });
  });
});

describe('the Planner’s answer streamed (task 17.9)', () => {
  /** The ids of the components a shell paint carries, in order. */
  const idsOf = (paint: Array<Record<string, unknown>>) =>
    (
      (paint.find(d => d.updateComponents)?.updateComponents as {
        components?: Array<{id: string}>;
      }) ?? {}
    ).components?.map(c => c.id) ?? [];
  const opsOf = (paint: Array<Record<string, unknown>>) =>
    paint.map(d => Object.keys(d).find(key => key !== 'version'));
  const isFragment = (e: AnyEvent) => stampOf(e)?.role === 'fragment';
  /** Whether the source's paint reached the client. */
  const paintedBy = (events: AnyEvent[], source: string) =>
    events.some(e => stampOf(e)?.source === source && a2uiDatas(e).some(d => d.createSurface));
  const isShellPaint = (e: AnyEvent) =>
    isStatusUpdate(e) && stampOf(e)?.role === 'shell' && a2uiDatas(e).length > 0;
  const both = (): LayoutSurface => ({title: 'Both apps', ...layoutFor(['github', 'gmail'])});
  const malformed = (): PlanOutcome => ({
    kind: 'malformed',
    attempts: [
      {text: 'first', errors: ["/tree: no Slot holds source 'gmail', which the dispatch names"]},
      {text: 'second', errors: ["/tree: no Slot holds source 'gmail', which the dispatch names"]},
    ],
    toolCalls: [],
  });

  test('the sources are dispatched the moment the list is committed, before any layout is written (decision 1)', async () => {
    const plan = both();
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        await until(
          () => vendors.github!.requests.length === 1 && vendors.gmail!.requests.length === 1,
          'both sources asked before the layout is written',
        );
        tellLayout(stream, plan);
        return plannedWith(plan);
      }),
    });
    const events = await collect(client, utterance('both'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(vendors.github!.requests).toHaveLength(1);
    expect(vendors.calendar!.requests).toHaveLength(0);
    expect(paintedBy(events, 'github')).toBe(true);
  });

  test('the layout reaches the client component by component: created with the first, repainted with each after, painted whole once checked (decision 3)', async () => {
    const plan = both();
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        tellLayout(stream, plan);
        return plannedWith(plan);
      }),
    });
    const events = await collect(client, utterance('both'));
    const paints = events
      .slice(0, events.findIndex(isFragment))
      .filter(isShellPaint)
      .map(a2uiDatas);
    expect(paints.map(idsOf)).toEqual([
      ['root'],
      ['root', 'attribution_slot_github', 'slot_github'],
      ['root', 'attribution_slot_github', 'slot_github', 'attribution_slot_gmail', 'slot_gmail'],
      ['root', 'attribution_slot_github', 'slot_github', 'attribution_slot_gmail', 'slot_gmail'],
    ]);
    expect(opsOf(paints[0]!)).toEqual(['createSurface', 'updateComponents']);
    for (const paint of paints.slice(1)) expect(opsOf(paint)).toEqual(['updateComponents']);
    // A parent written before its slot names the slot's marker once the slot is painted.
    const root = (paint: Array<Record<string, unknown>>) =>
      (
        paint.find(d => d.updateComponents)!.updateComponents as {
          components: Array<{id: string; children?: string[]}>;
        }
      ).components[0]!.children;
    expect(root(paints[0]!)).toEqual(['slot_github', 'slot_gmail']);
    expect(root(paints[1]!)).toEqual(['attribution_slot_github', 'slot_gmail']);
    expect(root(paints[3]!)).toEqual(['attribution_slot_github', 'attribution_slot_gmail']);
    // The title rides the create, ahead of it.
    const create = events.find(e => isShellPaint(e))!;
    const meta = partsOf(create)[0]!;
    expect(meta).toMatchObject({
      metadata: {mimeType: A2UI_SHELL_MIME_TYPE},
      mediaType: A2UI_SHELL_MIME_TYPE,
    });
  });

  test('the data model written after the first component is painted on its own (decision 3)', async () => {
    const plan: LayoutSurface = {
      ...both(),
      dataModel: {greeting: 'Hello'},
    };
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        stream.piece({component: plan.tree.components[0]!});
        stream.piece({dataModel: plan.dataModel});
        for (const component of plan.tree.components.slice(1)) stream.piece({component});
        return plannedWith(plan);
      }),
    });
    const events = await collect(client, utterance('both'));
    const paints = events.filter(isShellPaint).map(a2uiDatas);
    expect(opsOf(paints[0]!)).toEqual(['createSurface', 'updateComponents']);
    expect(paints[1]).toEqual([
      {version: '1.0', updateDataModel: {surfaceId: 'shell:main', value: {greeting: 'Hello'}}},
    ]);
  });

  test('what a source sends is held until the layout is complete and checked, then released in order (decision 5)', async () => {
    const plan = both();
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        tellLayout(stream, plan, 1);
        // Both sources answer while the layout is still being written.
        await until(
          () => vendors.github!.requests.length === 1 && vendors.gmail!.requests.length === 1,
          'both asked',
        );
        await wait(300);
        for (const component of plan.tree.components.slice(1)) stream.piece({component});
        return plannedWith(plan);
      }),
    });
    const events = await collect(client, utterance('both'));
    const first = events.findIndex(isFragment);
    expect(first).toBeGreaterThan(0);
    const before = events.slice(0, first).filter(isShellPaint);
    // The create, a repaint per later component, and the layout painted whole.
    expect(before).toHaveLength(1 + (plan.tree.components.length - 1) + 1);
    expect(
      events
        .slice(first)
        .filter(isShellPaint)
        .every(e => idsOf(a2uiDatas(e)).length !== 1),
    ).toBe(true);
    expect(paintedBy(events, 'github')).toBe(true);
    expect(paintedBy(events, 'gmail')).toBe(true);
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('a retry’s layout replaces the half-drawn one in one step; the sources were asked once (decisions 2, 7)', async () => {
    const first = both();
    const retry: LayoutSurface = {
      ...first,
      title: 'Your two apps',
      tree: {
        components: [
          {id: 'root', component: 'Row', children: ['gh', 'gm']},
          {id: 'gh', component: 'Slot', source: 'github'},
          {id: 'gm', component: 'Slot', source: 'gmail'},
        ],
      },
    };
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, first);
        tellLayout(stream, first, 2);
        return plannedWith(retry, [
          {
            text: 'first',
            errors: ["/tree: no Slot holds source 'gmail', which the dispatch names"],
          },
          {text: 'retry', errors: []},
        ]);
      }),
    });
    const events = await collect(client, utterance('both'));
    const paints = events.filter(isShellPaint).map(a2uiDatas);
    expect(paints.slice(0, 2).map(idsOf)).toEqual([
      ['root'],
      ['root', 'attribution_slot_github', 'slot_github'],
    ]);
    expect(opsOf(paints[2]!)).toEqual(['deleteSurface', 'createSurface', 'updateComponents']);
    expect(paints[2]![0]).toEqual({version: '1.0', deleteSurface: {surfaceId: 'shell:main'}});
    expect(idsOf(paints[2]!)).toEqual(['root', 'attribution_gh', 'gh', 'attribution_gm', 'gm']);
    // The swap carries the retry's title ahead of its create.
    const swap = events.filter(isShellPaint)[2]!;
    const parts = partsOf(swap);
    const meta = parts.findIndex(
      p =>
        (dataOf(p) as {paintMeta?: {title?: string}} | undefined)?.paintMeta?.title ===
        'Your two apps',
    );
    const createAt = parts.findIndex(p => 'createSurface' in (dataOf(p) ?? {}));
    expect(meta).toBeGreaterThanOrEqual(0);
    expect(meta).toBeLessThan(createAt);
    expect(paints.slice(3).flatMap(idsOf)).not.toContain('slot_github');
    expect(events.findIndex(isFragment)).toBeGreaterThan(events.indexOf(swap));
    expect(vendors.github!.requests).toHaveLength(1);
    expect(vendors.gmail!.requests).toHaveLength(1);
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
  });

  test('a second failure takes the half-drawn layout down and cancels the sources asked; nothing of theirs is shown (decisions 2, 7)', async () => {
    const plan = both();
    const {client} = await boot({
      scripts: {
        github: after(2_000, deterministicScript),
        gmail: after(2_000, deterministicScript),
      },
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        tellLayout(stream, plan, 2);
        await until(
          () => vendors.github!.requests.length === 1 && vendors.gmail!.requests.length === 1,
          'both asked',
        );
        return malformed();
      }),
    });
    const events = await collect(client, utterance('both'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_FAILED);
    const said = wordsIn(finalOf(events))[0];
    expect(said).toBe(
      'A2UIVerse couldn’t work out how to answer that. Ask again, or try other words.',
    );
    expect(said).not.toContain('no Slot holds');
    const paints = events.filter(isShellPaint).map(a2uiDatas);
    expect(paints.at(-1)).toEqual([{version: '1.0', deleteSurface: {surfaceId: 'shell:main'}}]);
    expect(events.some(isFragment)).toBe(false);
    await until(() => vendors.github!.methods.includes('tasks/cancel'), 'GitHub cancelled');
    await until(() => vendors.gmail!.methods.includes('tasks/cancel'), 'Gmail cancelled');
    const [line] = await journalLines(1);
    expect((line!.plan as PlanRecord).outcome).toBe('malformed');
    expect((line!.dispatch as Array<{outcome: string}>).map(d => d.outcome)).toEqual([
      'cancelled',
      'cancelled',
    ]);
    // No composition is left behind for the context.
    const later = await collect(client, press('retry', ['github'], contextOf(events)));
    expect(stateOf(finalOf(later))).toBe(TaskState.TASK_STATE_FAILED);
  });

  test('a model call failing once the list is committed breaks the turn the same way', async () => {
    const plan = both();
    const {client} = await boot({
      scripts: {
        github: after(2_000, deterministicScript),
        gmail: after(2_000, deterministicScript),
      },
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        tellLayout(stream, plan, 1);
        await until(() => vendors.github!.requests.length === 1, 'GitHub asked');
        throw new Error('quota exceeded');
      }),
    });
    const events = await collect(client, utterance('both'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_FAILED);
    expect(wordsIn(finalOf(events))).toEqual([
      'A2UIVerse couldn’t answer that just now. Ask again in a moment.',
    ]);
    expect(events.filter(isShellPaint).map(a2uiDatas).at(-1)).toEqual([
      {version: '1.0', deleteSurface: {surfaceId: 'shell:main'}},
    ]);
    await until(() => vendors.github!.methods.includes('tasks/cancel'), 'GitHub cancelled');
  });

  test('closing the composition while its layout is written cancels the plan and the sources asked', async () => {
    const plan = both();
    const {client} = await boot({
      scripts: {
        github: after(2_000, deterministicScript),
        gmail: after(2_000, deterministicScript),
      },
      planner: new StreamingPlanner(async (stream, input) => {
        commitList(stream, plan);
        tellLayout(stream, plan, 1);
        await until(() => input.signal!.aborted, 'the plan aborted');
        throw new Error('aborted');
      }),
    });
    const turn = streamOf(client, utterance('both'));
    await until(() => turn.events.some(isShellPaint), 'the first piece painted');
    await until(() => vendors.github!.requests.length === 1, 'GitHub asked');
    const closed = await collect(client, press('close', [], contextOf(turn.events)));
    expect(stateOf(finalOf(closed))).toBe(TaskState.TASK_STATE_COMPLETED);
    const events = await turn.done;
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_CANCELED);
    expect(events.some(isFragment)).toBe(false);
    await until(() => vendors.github!.methods.includes('tasks/cancel'), 'GitHub cancelled');
  });

  test('a press on the composition while its layout is written waits for the layout', async () => {
    const plan = both();
    const written = gate();
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        tellLayout(stream, plan, 1);
        await written.opened;
        for (const component of plan.tree.components.slice(1)) stream.piece({component});
        return plannedWith(plan);
      }),
    });
    const turn = streamOf(client, utterance('both'));
    await until(() => turn.events.some(isShellPaint), 'the first piece painted');
    const retry = streamOf(client, press('retry', ['github'], contextOf(turn.events)));
    await wait(200);
    expect(retry.events.some(e => endsTurn(e))).toBe(false);
    written.open();
    expect(stateOf(finalOf(await retry.done))).toBe(TaskState.TASK_STATE_FAILED);
    await turn.done;
  });

  test('the journal: the instant the first piece left beside planMs, which keeps its meaning — the layout complete and checked (decision 8)', async () => {
    const plan = both();
    const {client} = await boot({
      planner: new StreamingPlanner(async stream => {
        commitList(stream, plan);
        tellLayout(stream, plan, 1);
        await wait(150);
        for (const component of plan.tree.components.slice(1)) stream.piece({component});
        return plannedWith(plan);
      }),
    });
    await collect(client, utterance('both'));
    const [line] = await journalLines(1);
    const record = line!.plan as PlanRecord;
    expect(record.firstPieceMs).toEqual(expect.any(Number));
    expect(record.planMs - record.firstPieceMs!).toBeGreaterThanOrEqual(100);
  });

  test('a plan that arrives whole paints whole and dispatches at once, its first piece the whole layout (decision 11)', async () => {
    const {client} = await boot({planner: new FakePlanner(() => both())});
    const events = await collect(client, utterance('both'));
    const paints = events.filter(isShellPaint).map(a2uiDatas);
    expect(opsOf(paints[0]!)).toEqual(['createSurface', 'updateComponents']);
    expect(idsOf(paints[0]!)).toHaveLength(5);
    const [line] = await journalLines(1);
    const record = line!.plan as PlanRecord;
    expect(record.firstPieceMs).toBeGreaterThanOrEqual(record.planMs);
  });
});

describe('the synthesis fragment streamed (task 17.10)', () => {
  const planner = () => new FakePlanner(() => planWithSynthesis(['github', 'gmail']));
  const scripts = () => ({github: shopScript(camerasA), gmail: shopScript(camerasB)});
  const opsOf = (event: AnyEvent) =>
    a2uiDatas(event).map(d => Object.keys(d).find(key => key !== 'version'));
  const isTakeDown = (e: AnyEvent) =>
    stampOf(e)?.source === 'shell' &&
    stampOf(e)?.role === 'fragment' &&
    a2uiDatas(e).some(d => d.deleteSurface);
  const isShell = (e: AnyEvent) =>
    isStatusUpdate(e) && stampOf(e)?.role === 'shell' && a2uiDatas(e).length > 0;
  const rowsOf = (event: AnyEvent) => payloadOf(event).dataModel.rows as unknown[];
  /** The best-price view with its second row's operator refused. */
  const badRow = (call: SynthesisCall): Synthesis => {
    const document = bestPriceView(call);
    (document.dataModel.rows as Array<{best: {op: string}}>)[1]!.best.op = 'median';
    return document;
  };
  /** The best-price view on another tree: its sort control under the rows. */
  const otherTree = (call: SynthesisCall): Synthesis => {
    const document = bestPriceView(call);
    document.tree.components[0]!.children = ['rows', 'sort'];
    return document;
  };

  test('the tree paints the view into its reserved slot with its rows to come, each row rides an event of its own, and the document as accepted lands as the payload alone (decisions 1, 3, 4, 9)', async () => {
    const synthesizer = new StreamingSynthesizer();
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare camera prices'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    const paints = synthesisEvents(events);
    expect(paints).toHaveLength(4);
    const [first, row1, row2, landed] = paints as [AnyEvent, AnyEvent, AnyEvent, AnyEvent];
    expect(opsOf(first)).toEqual(['createSurface', 'updateComponents']);
    expect(payloadOf(first)).toEqual({
      dataModel: {rows: []},
      sorts: [expect.objectContaining({path: '/rows'})],
      partial: true,
    });
    for (const piece of [row1, row2]) {
      expect(opsOf(piece)).toEqual([]);
      expect(statusOf(piece)?.message).toBeUndefined();
      expect(payloadOf(piece).partial).toBe(true);
      expect(stampOf(piece)).toEqual({source: 'shell', role: 'fragment'});
    }
    expect(rowsOf(row1)).toHaveLength(1);
    expect(rowsOf(row2)).toHaveLength(2);
    expect(opsOf(landed)).toEqual([]);
    expect(payloadOf(landed)).not.toHaveProperty('partial');
    expect(rowsOf(landed)).toHaveLength(2);
    // The merge's set is painted on the slot only once the document is accepted.
    const slotsBefore = events.slice(0, events.indexOf(landed)).filter(e => isShell(e));
    for (const paint of slotsBefore.map(a2uiDatas).filter(d => d.length > 0)) {
      expect(slotsOf(paint)['shell']).not.toHaveProperty('merged');
    }
    expect(shellSlotOf(events)).toMatchObject({merged: ['github', 'gmail']});
    expect(events.some(isTakeDown)).toBe(false);
    const [line] = await journalLines(1);
    const record = line!.synthesis as SynthesisRecord;
    expect(record.outcome).toBe('synthesized');
    expect(record.firstRowMs).toEqual(expect.any(Number));
    expect(record.firstRowMs!).toBeLessThanOrEqual(record.deadAirMs!);
  });

  test('a row failing its own check stops the painting; the retry’s view replaces the half-drawn one in one step (decisions 5, 6)', async () => {
    const synthesizer = new StreamingSynthesizer([badRow, otherTree]);
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare camera prices'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    const paints = synthesisEvents(events);
    expect(paints).toHaveLength(3);
    const [first, row1, landed] = paints as [AnyEvent, AnyEvent, AnyEvent];
    expect(opsOf(first)).toEqual(['createSurface', 'updateComponents']);
    expect(rowsOf(row1)).toHaveLength(1);
    expect(payloadOf(row1).partial).toBe(true);
    // The retry's tree, painted whole over the half-drawn one, its payload beside it.
    expect(opsOf(landed)).toEqual(['createSurface', 'updateComponents']);
    expect(payloadOf(landed)).not.toHaveProperty('partial');
    expect(rowsOf(landed)).toHaveLength(2);
    expect(events.some(isTakeDown)).toBe(false);
    expect(synthesizer.calls).toHaveLength(2);
    const [line] = await journalLines(1);
    const record = line!.synthesis as SynthesisRecord;
    expect(record.outcome).toBe('synthesized');
    expect(record.attempts!.map(a => a.errors.length)).toEqual([1, 0]);
    expect(record.firstRowMs).toEqual(expect.any(Number));
  });

  test('a second failure collapses the slot to couldn’t be made, then takes the half-drawn view down; Try again makes the merge afresh, landing whole (decisions 6, 7)', async () => {
    const synthesizer = new StreamingSynthesizer([badRow, badRow, bestPriceView]);
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const contextId = crypto.randomUUID();
    const events = await collect(client, utterance('compare camera prices', contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesisEvents(events)).toHaveLength(2);
    const takeDown = events.findIndex(isTakeDown);
    expect(takeDown).toBeGreaterThan(0);
    const collapsed = events.findIndex(
      e => isShell(e) && slotsOf(a2uiDatas(e))['shell']?.state === 'collapsed',
    );
    expect(collapsed).toBeGreaterThan(0);
    expect(collapsed).toBeLessThan(takeDown);
    expect(shellSlotOf(events)).toMatchObject({state: 'collapsed', collapse: {cause: 'unmade'}});
    const [line] = await journalLines(1);
    expect(line!.synthesis).toMatchObject({outcome: 'malformed', collapse: 'unmade'});
    expect((line!.synthesis as SynthesisRecord).firstRowMs).toEqual(expect.any(Number));

    const again = await collect(client, press('tryAgain', [], contextId));
    expect(stateOf(finalOf(again))).toBe(TaskState.TASK_STATE_COMPLETED);
    const paints = synthesisEvents(again);
    expect(paints).toHaveLength(1);
    expect(opsOf(paints[0]!)).toEqual(['createSurface', 'updateComponents']);
    expect(payloadOf(paints[0]!)).not.toHaveProperty('partial');
    expect(shellSlotOf(again)).toMatchObject({merged: ['github', 'gmail']});
  });

  test('a model error after the view began takes it down the same way', async () => {
    // The pieces: the tree, the sorts, the model's opening, the list's, the first row.
    const synthesizer = new StreamingSynthesizer(bestPriceView, {
      throwAfter: {piece: 4, error: new Error('quota exceeded')},
    });
    const {client} = await boot({planner: planner(), synthesizer, scripts: scripts()});
    const events = await collect(client, utterance('compare camera prices'));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    const paints = synthesisEvents(events);
    expect(paints).toHaveLength(2);
    expect(rowsOf(paints[1]!)).toHaveLength(1);
    expect(events.some(isTakeDown)).toBe(true);
    expect(shellSlotOf(events)).toMatchObject({state: 'collapsed', collapse: {cause: 'unmade'}});
    const [line] = await journalLines(1);
    expect(line!.synthesis).toMatchObject({
      outcome: 'failed',
      reason: 'quota exceeded',
      collapse: 'unmade',
    });
  });

  test('a first synthesis thrown away while it streams keeps the half-drawn view; the merge made again lands whole (decision 8)', async () => {
    const held = gate();
    // Held before the second row is written: the half-drawn view shows one row meanwhile. The
    // merge made again writes another tree, so its landing is seen to replace the first.
    const synthesizer = new StreamingSynthesizer([bestPriceView, otherTree], {
      hold: piece => (piece === 5 ? held.opened : undefined),
    });
    const {client} = await boot({
      planner: planner(),
      synthesizer,
      scripts: {
        github: shopScript(camerasA, () => ({path: '/items', value: [camerasA[0]]})),
        gmail: shopScript(camerasB),
      },
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare camera prices', contextId));
    await until(() => synthesisEvents(turn.events).length === 2, 'one row drawn');
    const action = await collect(client, actionOn('github:s1', contextId));
    held.open();
    const events = await turn.done;
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    expect(synthesizer.calls).toHaveLength(2);
    expect(synthesizer.calls[0]!.signal?.aborted).toBe(true);
    expect(synthesizer.calls[1]!.onText).toBeUndefined();
    const paints = synthesisEvents([...events, ...action]);
    expect(paints).toHaveLength(3);
    expect(rowsOf(paints[1]!)).toHaveLength(1);
    // Nothing taken down: the half-drawn view stays until the remade merge replaces it whole.
    expect([...events, ...action].some(isTakeDown)).toBe(false);
    expect(opsOf(paints[2]!)).toEqual(['createSurface', 'updateComponents']);
    expect(payloadOf(paints[2]!)).not.toHaveProperty('partial');
    expect(rowsOf(paints[2]!)).toHaveLength(1);
    const lines = await journalLines(2);
    const line = lines.find(l => l.turnId === taskIdOf(events[0]!))!;
    expect(line.synthesis).toMatchObject({
      outcome: 'synthesized',
      thrownAway: [{changed: ['github:s1']}],
      firstRowMs: expect.any(Number),
    });
  });

  test('a re-synthesis lands whole: Include folds a late source in with one paint (decision 7)', async () => {
    const synthesizer = new StreamingSynthesizer();
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(['github', 'gmail', 'calendar'], {merged: 'Compare.'}),
      ),
      synthesizer,
      scripts: {
        github: shopScript(camerasA),
        gmail: shopScript(camerasB),
        calendar: after(600, shopScript(camerasA)),
      },
      softDeadlineMs: 150,
    });
    const contextId = crypto.randomUUID();
    const plan = await collect(client, utterance('compare', contextId));
    expect(synthesisEvents(plan).length).toBeGreaterThanOrEqual(4);
    expect(shellSlotOf(plan)).toMatchObject({late: ['calendar']});
    const events = await collect(client, press('include', ['calendar'], contextId));
    expect(stateOf(finalOf(events))).toBe(TaskState.TASK_STATE_COMPLETED);
    const paints = synthesisEvents(events);
    expect(paints).toHaveLength(1);
    expect(opsOf(paints[0]!)).toEqual(['createSurface', 'updateComponents']);
    expect(payloadOf(paints[0]!)).not.toHaveProperty('partial');
    expect(synthesizer.calls[1]!.onText).toBeUndefined();
    expect(shellSlotOf(events)).toMatchObject({merged: ['github', 'gmail', 'calendar']});
  });
});

describe('a renderer function call (task-21.13 decisions 8 to 10)', () => {
  const CALL = {'@call': 'formatString', args: {value: 'x'}, catalogId: BASIC_CATALOG_ID};
  const callOf = (functionCallId: string, surfaceId?: string) => ({
    kind: 'data' as const,
    data: {
      version: '1.0',
      callRendererFunction: {functionCallId, ...(surfaceId ? {surfaceId} : {}), callFunction: CALL},
    },
  });

  /**
   * A first turn that paints `s1`, calls a function and keeps its stream open until the answer's
   * turn has arrived; the answer's turn records whether the first was still open, and replies.
   */
  function heldOpen(functionCallId: string, surfaceId?: string) {
    const answered = gate();
    const seen: {openWhenAnswered?: boolean} = {};
    let firstEnded = false;
    const script: Script = async function* ({ctx, vendorContextId, firstTurn}) {
      const status = (state: 'working' | 'completed', parts: VendorPart[] = []) => ({
        kind: 'status-update' as const,
        taskId: ctx.taskId,
        contextId: vendorContextId,
        final: state === 'completed',
        status: {
          state,
          message: {
            kind: 'message' as const,
            messageId: crypto.randomUUID(),
            role: 'agent' as const,
            parts,
            contextId: vendorContextId,
            taskId: ctx.taskId,
          },
        },
      });
      if (firstTurn) {
        yield status('working', [
          {
            kind: 'data',
            data: {version: '1.0', createSurface: {surfaceId: 's1', catalogId: 'cat'}},
          },
          callOf(functionCallId, surfaceId),
        ]);
        await answered.opened;
        firstEnded = true;
        yield status('completed');
        return;
      }
      seen.openWhenAnswered = !firstEnded;
      answered.open();
      yield status('completed', [
        {kind: 'data', data: {version: '1.0', updateDataModel: {surfaceId: 's1', value: {}}}},
      ]);
    };
    return {script, seen};
  }

  const callsIn = (events: AnyEvent[]) =>
    events
      .flatMap(a2uiDatas)
      .flatMap(d => (d.callRendererFunction ? [d.callRendererFunction] : []));

  const answerOf = (data: Record<string, unknown>, contextId: string) =>
    clientMessage([dataPart({version: '1.0', ...data})], {
      contextId,
      metadata: {a2uiRendererDataModel: {version: '1.0', surfaces: {}}},
    });

  test('calls with a surface and without reach the client namespaced, two sources’ call_1 as two ids; the answer and an error reach each agent under its own id, in its own conversation, its stream still open', async () => {
    const github = heldOpen('call_1', 's1');
    const gmail = heldOpen('call_1');
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github', 'gmail'])),
      scripts: {github: github.script, gmail: gmail.script},
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('what time is it', contextId));
    await until(() => callsIn(turn.events).length === 2, 'both calls relayed');
    expect(callsIn(turn.events)).toEqual(
      expect.arrayContaining([
        {functionCallId: 'github:call_1', surfaceId: 'github:s1', callFunction: CALL},
        {functionCallId: 'gmail:call_1', callFunction: CALL},
      ]),
    );

    const answered = streamOf(
      client,
      answerOf(
        {rendererFunctionResponse: {functionCallId: 'github:call_1', value: 'x'}},
        contextId,
      ),
    );
    const failed = streamOf(
      client,
      answerOf(
        {error: {code: 'FUNCTION_FAILED', message: 'No.', functionCallId: 'gmail:call_1'}},
        contextId,
      ),
    );
    await Promise.all([answered.done, failed.done, turn.done]);
    const [githubFirst, githubAnswer] = vendors.github!.requests;
    expect(githubAnswer!.message.parts.map(p => (p as {data?: unknown}).data)).toEqual([
      {version: '1.0', rendererFunctionResponse: {functionCallId: 'call_1', value: 'x'}},
    ]);
    expect(githubAnswer!.message.taskId).toBeUndefined();
    expect(githubAnswer!.message.contextId).toBe(vendors.github!.contextIds[0]);
    expect(githubFirst!.message.contextId).toBeUndefined();
    expect(githubAnswer!.message.metadata?.a2uiRendererCapabilities).toEqual({
      '1.0': {supportedCatalogIds: [BASIC_CATALOG_ID, FAKE_CATALOG_ID]},
    });
    const gmailAnswer = vendors.gmail!.requests[1]!;
    expect(gmailAnswer.message.parts.map(p => (p as {data?: unknown}).data)).toEqual([
      {version: '1.0', error: {code: 'FUNCTION_FAILED', message: 'No.', functionCallId: 'call_1'}},
    ]);
    expect(gmailAnswer.message.contextId).toBe(vendors.gmail!.contextIds[0]);
    expect(github.seen.openWhenAnswered).toBe(true);
    expect(gmail.seen.openWhenAnswered).toBe(true);
    // What the agent replied is relayed as its fragment.
    expect(answered.events.flatMap(a2uiDatas)).toEqual([
      {version: '1.0', updateDataModel: {surfaceId: 'github:s1', value: {}}},
    ]);
  });

  test('a merge that would read the source waits for the answer’s dispatch to settle', async () => {
    const answer = gate();
    const synthesizer = new FakeSynthesizer();
    const calling: Script = async function* (s) {
      for await (const event of shopScript(camerasA)(s)) {
        const message = event.kind === 'status-update' ? event.status.message : undefined;
        if (!s.firstTurn || !message) {
          yield event;
          continue;
        }
        yield {
          ...event,
          status: {
            ...event.status,
            message: {...message, parts: [...message.parts, callOf('call_1')]},
          },
        } as typeof event;
      }
    };
    const {client} = await boot({
      planner: new FakePlanner(() =>
        layoutFor(['github', 'gmail', 'calendar'], {merged: 'Compare.'}),
      ),
      synthesizer,
      scripts: {
        github: pressHeld(answer.opened, calling),
        gmail: shopScript(camerasB),
        calendar: after(3_000, shopScript(camerasA)),
      },
      softDeadlineMs: 300,
    });
    const contextId = crypto.randomUUID();
    const turn = streamOf(client, utterance('compare', contextId));
    await until(
      () => arrivedIn(turn.events, 'github') && arrivedIn(turn.events, 'gmail'),
      'both arrived',
    );
    const answered = streamOf(
      client,
      answerOf(
        {rendererFunctionResponse: {functionCallId: 'github:call_1', value: 'x'}},
        contextId,
      ),
    );
    await until(() => vendors.github!.requests.length === 2, 'the answer reached GitHub');
    await wait(700);
    expect(synthesizer.calls).toHaveLength(0);
    answer.open();
    await answered.done;
    await turn.done;
    expect(synthesizer.calls).toHaveLength(1);
  });

  test('an answer that cannot be delivered is journaled and draws nothing: the slot stays as it was', async () => {
    const {client} = await boot({
      planner: new FakePlanner(() => layoutFor(['github'])),
      scripts: {
        github: async function* (s) {
          for await (const event of deterministicScript(s)) {
            const message = event.kind === 'status-update' ? event.status.message : undefined;
            yield message
              ? ({
                  ...event,
                  status: {
                    ...event.status,
                    message: {...message, parts: [...message.parts, callOf('call_1')]},
                  },
                } as typeof event)
              : event;
          }
        },
      },
    });
    const contextId = crypto.randomUUID();
    const events = await collect(client, utterance('my pull requests', contextId));
    expect(callsIn(events)).toHaveLength(1);
    await vendors.github!.close();
    delete vendors.github;
    const answered = await collect(
      client,
      answerOf(
        {rendererFunctionResponse: {functionCallId: 'github:call_1', value: 'x'}},
        contextId,
      ),
    );
    expect(shellPaints(answered)).toEqual([]);
    expect(answered.flatMap(a2uiDatas)).toEqual([]);
    const lines = await journalLines(2);
    const line = lines.find(l => l.turnId === taskIdOf(answered[0]!))!;
    expect(line.dispatch).toEqual([
      expect.objectContaining({source: 'github', outcome: 'failed', cause: 'unreachable'}),
    ]);
  });

  test('a callAgentFunction from the client is journaled and not routed', async () => {
    const {client} = await boot({planner: new FakePlanner(() => layoutFor(['github']))});
    const contextId = crypto.randomUUID();
    await collect(client, utterance('my pull requests', contextId));
    const events = await collect(
      client,
      answerOf(
        {callAgentFunction: {functionCallId: 'c1', callFunction: {'@call': 'x', args: {}}}},
        contextId,
      ),
    );
    expect(stateOf(events.at(-1)!)).toBe(TaskState.TASK_STATE_FAILED);
    expect(vendors.github!.requests).toHaveLength(1);
  });
});
