/**
 * Re-record beat fixtures through the orchestrator (task 1.4, spec decisions 2–3).
 *
 *   pnpm --filter @a2uiverse/client record:beats -- --model gemini-3.8-flash [--beats 1,2,10-18]
 *       [--url http://localhost:10001] [--fault-port 10091] [--out recordings/beats]
 *
 * Captures what the client receives from the hub — source stamp and synthesis payload included — one `BeatBatch` per
 * stream event, into the `BeatFixture` shape the canvas replays. Run against the LLM agent on
 * the stub tool backend so no account data lands in committed fixtures. Beat 3 is a follow-up
 * asked from beat 2's canvas, so asking for 3 pulls 2 in: each opens a canvas of its own, 3's
 * naming 2's as its parent (task-9.3 decision 1).
 *
 * Beats 10–18 are Phase 8's cases (task 8.6): each runs through an orchestrator the recorder
 * starts on `--fault-port` with the case's fault map and deadlines, on a state directory of its own,
 * over the agents already running — the deterministic roster: every app the orchestrator at `--url`
 * has installed is installed into it (task-11.6 decision 12). The reader's presses and the client's failure report are
 * sent on streams of their own, as the canvas sends them, and recorded beside the turn. A take
 * that does not show its case is taken again.
 *
 * Beats 19–25 are Phase 9's cases (task 9.8): sessions of several canvases, each through an
 * orchestrator of the recorder's own like Phase 8's, driven as the canvas drives them — questions
 * naming their parent, actions and presses on the canvas they name, a step carrying the paint it
 * restores, a close — and checked against the journal lines the take wrote as well as its streams.
 *
 * Beat 26 is task 10.9's, a session of the same kind: CircleCI's history branching after a Back,
 * every step landing on a combination seen and every drill-down titled.
 *
 * Beats 31–34 are the store loop's (task-15.10 decision 7), sessions of the same kind whose
 * orchestrator gets only the daily apps the beat names, its marketplace offering the rest: the
 * daily orchestrator launched on the mock roster with `--publish --leave-uninstalled shop-b`, the
 * marketplace up. Each installs from the offer by id, sends `useApp`, connects Shop B's key and
 * sends the slot's resume press.
 *
 * Beat 35 is task-19.6's: beat 1's question again, through the daily orchestrator as beats 1–9
 * are, a recording of its own with three pull requests and both paints accepted.
 *
 * Beat 36 is task-20.12's: beat 5's question on the kit apps spread over the six paths, a binding
 * at an A2A version each, through the daily orchestrator as beats 1–9 are, so the client's replay
 * tests hold fragments that reached the hub on gRPC and HTTP+JSON at A2A 1.0 and on JSON-RPC and
 * HTTP+JSON at A2A 0.3.
 *
 * Beats 37–39 are task-21.20's: beat 1's, beat 5's and beat 9's questions recorded fresh on A2UI
 * v1.0 through the daily orchestrator as beats 1–9 are, beside the converted beats.
 *
 * Every orchestrator a beat runs through is signed in first, through the real flow (task-12.12
 * decision 5): a canvas opened with a question about the platform, then each app that asks sign-in
 * signed in from it as the fake accounts the beat names, or as its one account. The orchestrator
 * numbers the accounts, so its vault need not be empty: an account it already holds is left as it
 * is, on whatever number it has, and any other is added under the next. The sign-in line says which,
 * and names every account the vault holds besides. The Planner plans over those too: one that lapsed
 * paints a sign-in tile into the recording, and a command for an app holding two takes the account
 * choice, no fragment painted, unless they are signed out from the App Library first. A take showing
 * the account choice is flagged.
 */
import {mkdir, readFile, stat, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import type {A2AMessageSender} from '../src/a2a/client';
import {VALIDATION_FAILED} from '../src/a2a/messages';
import type {BeatBatch, BeatFixture, BeatTurn} from '../src/beats/beatFixtures';
import {batchOf} from './lib/batch';
import type {
  BeatSpec,
  FaultCase,
  JournalLine,
  RecordedCase,
  SessionCase,
  SessionPlatform,
} from './lib/beats';
import {accountChoicesIn, BEATS} from './lib/beats';
import {
  createSender,
  drivePress,
  driveReport,
  driveTurn,
  parseBeatList,
  supportedCatalogIds,
  type DrivenTurn,
  type TimedEvent,
} from './lib/drive';
import {startOrchestrator} from './lib/orchestrator';
import {Session} from './lib/session';
import {
  heldBeside,
  openCanvas,
  signIn,
  signInLine,
  signInSource,
  type Accounts,
} from './lib/signIn';

/** The orchestrator's own defaults (`apps/orchestrator/src/config.ts`), unless a case shortens one. */
const SOFT_DEADLINE_SECONDS = 10;
const HARD_CAP_SECONDS = 300;

/** Like the source recorder: a turn that never painted is retried before it is flagged. */
const MAX_ATTEMPTS = 3;

const nameOf = (spec: BeatSpec) => `beat-${spec.beat}-${spec.slug}`;

/** Sign the orchestrator at `url` in before a beat runs through it. */
async function signedIn(
  url: string,
  sender: A2AMessageSender,
  catalogIds: string[],
  accounts?: Accounts,
): Promise<void> {
  const canvas = await openCanvas(sender, catalogIds);
  const signedInNow = await signIn(url, canvas, accounts);
  console.log(`  ${signInLine(signedInNow, await heldBeside(url, signedInNow))}`);
}

/** Group the wanted beats so a chained beat always follows the beat it continues. */
function groupsOf(wanted: number[]): BeatSpec[][] {
  const set = new Set(wanted);
  for (const spec of BEATS) if (spec.chains && set.has(spec.beat)) set.add(spec.beat - 1);
  const groups: BeatSpec[][] = [];
  for (const spec of BEATS) {
    if (!set.has(spec.beat)) continue;
    if (spec.chains && groups.length) groups[groups.length - 1].push(spec);
    else groups.push([spec]);
  }
  return groups;
}

/** One take of a turn: its batches, and when it painted. */
async function takeTurn(
  sender: A2AMessageSender,
  prompt: string,
  parent: string | undefined,
  catalogIds: string[],
): Promise<{batches: BeatBatch[]; driven: DrivenTurn}> {
  const batches: BeatBatch[] = [];
  const driven = await driveTurn(sender, prompt, parent, catalogIds, collect(batches));
  return {batches, driven};
}

const collect =
  (batches: BeatBatch[]) =>
  ({atMs, event}: TimedEvent) => {
    const batch = batchOf(event, atMs);
    if (batch) batches.push(batch);
  };

const painted = (batches: readonly BeatBatch[]) =>
  batches.some(b => b.messages.some(m => 'createSurface' in m));

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** A stream beside the turn, as the beat keeps it. */
const besideTurn = (
  kind: 'press' | 'failure-report',
  atMs: number,
  batches: BeatBatch[],
  driven: DrivenTurn,
  extra: Partial<BeatTurn> = {},
): BeatTurn => ({
  taskId: driven.taskId,
  kind,
  prompt: '',
  action: null,
  ...extra,
  atMs,
  batches,
  outcome: 'completed',
  durationMs: driven.durationMs,
});

/**
 * One take of a Phase 8 case, in a fresh conversation: the turn to its final, then the client's
 * report, then each press once its time has come — each on a stream of its own, timed from the
 * turn's send.
 */
async function takeCase(
  sender: A2AMessageSender,
  spec: BeatSpec,
  fault: FaultCase,
  catalogIds: string[],
): Promise<{turns: BeatTurn[]; contextId: string; recorded: RecordedCase}> {
  const started = performance.now();
  const since = () => Math.round(performance.now() - started);
  const {batches, driven} = await takeTurn(sender, spec.prompt, undefined, catalogIds);
  const contextId = driven.contextId ?? '';
  const turns: BeatTurn[] = [
    {
      taskId: driven.taskId,
      kind: 'utterance',
      prompt: spec.prompt,
      action: null,
      batches,
      outcome: painted(batches) ? 'completed' : 'apology',
      durationMs: driven.durationMs,
    },
  ];
  const recorded: RecordedCase = {turn: batches, presses: [], report: undefined};

  // The canvas judges its fragments once the turn's stream ends, and reports what it cannot draw.
  if (fault.report) {
    const surfaceId = batches
      .filter(b => b.stamp?.role === 'fragment' && b.stamp.source === fault.report)
      .flatMap(b => b.messages)
      .map(m => (m as {createSurface?: {surfaceId: string}}).createSurface?.surfaceId)
      .find(Boolean);
    if (surfaceId) {
      const atMs = since();
      const answer: BeatBatch[] = [];
      const reported = await driveReport(
        sender,
        {
          code: VALIDATION_FAILED,
          surfaceId,
          path: '/',
          message: 'components failed catalog validation',
        },
        contextId,
        catalogIds,
        collect(answer),
      );
      turns.push(besideTurn('failure-report', atMs, answer, reported));
      recorded.report = answer;
    }
  }

  for (const press of fault.presses ?? []) {
    const wait = (press.atLeastMs ?? 0) - since();
    if (wait > 0) await sleep(wait);
    const atMs = since();
    const answer: BeatBatch[] = [];
    const pressed = await drivePress(
      sender,
      press.operation,
      contextId,
      catalogIds,
      collect(answer),
    );
    turns.push(besideTurn('press', atMs, answer, pressed, {operation: press.operation}));
    recorded.presses.push(answer);
  }
  return {turns, contextId, recorded};
}

async function main() {
  const {values} = parseArgs({
    options: {
      url: {type: 'string', default: 'http://localhost:10001'},
      beats: {type: 'string', default: '1,2,3'},
      model: {type: 'string'},
      out: {type: 'string', default: 'recordings/beats'},
      'fault-port': {type: 'string', default: '10091'},
    },
  });
  if (!values.model) {
    console.error(
      '--model <name> is required (the model the agent was started with; recorded, not detected)',
    );
    process.exit(2);
  }
  const outDir = resolve(values.out);
  await mkdir(outDir, {recursive: true});
  const wanted = parseBeatList(values.beats);
  const catalogIds = await supportedCatalogIds();
  const recordedAt = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  let flagged = 0;

  const plain = wanted.filter(beat => {
    const spec = BEATS.find(s => s.beat === beat);
    return !spec?.fault && !spec?.session;
  });
  if (plain.length > 0) {
    const sender = await createSender(values.url);
    const named = Object.assign(
      {},
      ...plain.map(beat => BEATS.find(s => s.beat === beat)?.accounts ?? {}),
    ) as Accounts;
    await signedIn(values.url, sender, catalogIds, named);
    for (const group of groupsOf(plain)) {
      let contextId: string | undefined;
      let chainedFrom: string | null = null;
      for (const spec of group) {
        const name = nameOf(spec);
        console.log(`▶ ${name}: ${spec.prompt}`);
        let take!: Awaited<ReturnType<typeof takeTurn>>;
        for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
          take = await takeTurn(sender, spec.prompt, contextId, catalogIds);
          if (painted(take.batches) || attempt === MAX_ATTEMPTS) break;
          console.log(`  attempt ${attempt}: no createSurface — retrying`);
        }
        const {batches, driven} = take;
        contextId = driven.contextId;
        const ok = painted(batches);
        const fixture: BeatFixture = {
          name,
          beat: spec.beat,
          title: spec.title,
          prompt: spec.prompt,
          model: values.model,
          recordedAt: recordedAt(),
          contextId: contextId ?? '',
          chainedFrom,
          turns: [
            {
              taskId: driven.taskId,
              kind: 'utterance',
              prompt: spec.prompt,
              action: null,
              batches,
              outcome: ok ? 'completed' : 'apology',
              durationMs: driven.durationMs,
            },
          ],
        };
        const path = await write(outDir, fixture);
        const choices = accountChoicesIn(batches);
        const problem = !ok
          ? 'no createSurface'
          : choices.length
            ? `asks which account of ${choices.join(', ')}, no fragment`
            : undefined;
        // The client-side first-paint reading (task 6.6 decision 3): the shell's layout, then the
        // first vendor fragment, as offsets from send.
        const paintAt = (test: (b: BeatBatch) => boolean) =>
          batches.find(b => b.messages.some(m => 'createSurface' in m) && test(b))?.offsetMs;
        const layoutMs = paintAt(b => b.stamp?.role === 'shell');
        const fragmentMs = paintAt(b => b.stamp?.role === 'fragment' && b.stamp.source !== 'shell');
        console.log(
          `  ${problem ? `FLAGGED (${problem})` : 'ok'} · ${batches.length} batches · ${driven.durationMs} ms` +
            ` · layout ${layoutMs ?? '—'} ms · first fragment ${fragmentMs ?? '—'} ms → ${path}`,
        );
        if (problem) flagged += 1;
        chainedFrom = name;
      }
    }
  }

  for (const spec of BEATS.filter(s => s.fault && wanted.includes(s.beat))) {
    const fault = spec.fault!;
    const name = nameOf(spec);
    const deadlines = {
      softDeadlineSeconds: SOFT_DEADLINE_SECONDS,
      hardCapSeconds: fault.hardCapSeconds ?? HARD_CAP_SECONDS,
    };
    console.log(`▶ ${name}: ${spec.prompt} · faults ${JSON.stringify(fault.faults)}`);
    const orchestrator = await startOrchestrator(
      {
        port: Number(values['fault-port']),
        faults: fault.faults,
        model: values.model,
        installFrom: values.url,
        ...deadlines,
      },
      name,
    );
    console.log(
      `  orchestrator on ${orchestrator.url} · ${orchestrator.apps.join(', ')} · log ${orchestrator.log}`,
    );
    try {
      const sender = await createSender(orchestrator.url);
      await signedIn(orchestrator.url, sender, catalogIds, spec.accounts);
      let take!: Awaited<ReturnType<typeof takeCase>>;
      let problem: string | undefined;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        take = await takeCase(sender, spec, fault, catalogIds);
        problem = painted(take.recorded.turn) ? fault.shows(take.recorded) : 'nothing painted';
        if (!problem || attempt === MAX_ATTEMPTS) break;
        console.log(`  attempt ${attempt}: ${problem} — retrying`);
      }
      const fixture: BeatFixture = {
        name,
        beat: spec.beat,
        title: spec.title,
        prompt: spec.prompt,
        model: values.model,
        recordedAt: recordedAt(),
        contextId: take.contextId,
        chainedFrom: null,
        deadlines,
        faults: fault.faults,
        turns: take.turns,
      };
      const path = await write(outDir, fixture);
      const sides = take.turns.slice(1).map(t => `${t.kind} at ${t.atMs} ms (${t.batches.length})`);
      console.log(
        `  ${problem ? `FLAGGED (${problem})` : 'ok'} · ${take.recorded.turn.length} batches` +
          `${sides.length ? ` · ${sides.join(' · ')}` : ''} → ${path}`,
      );
      if (problem) flagged += 1;
    } finally {
      await orchestrator.stop();
    }
  }
  for (const spec of BEATS.filter(s => s.session && wanted.includes(s.beat))) {
    const session = spec.session!;
    const name = nameOf(spec);
    const deadlines = {
      softDeadlineSeconds: session.softDeadlineSeconds ?? SOFT_DEADLINE_SECONDS,
      hardCapSeconds: HARD_CAP_SECONDS,
    };
    const faults = session.faults ?? {};
    console.log(`▶ ${name} · faults ${JSON.stringify(faults)}`);
    const orchestrator = await startOrchestrator(
      {
        port: Number(values['fault-port']),
        faults,
        model: values.model,
        installFrom: values.url,
        ...(session.installs ? {installs: session.installs} : {}),
        ...deadlines,
      },
      name,
    );
    console.log(
      `  orchestrator on ${orchestrator.url} · ${orchestrator.apps.join(', ') || 'no app'} · log ${orchestrator.log}`,
    );
    try {
      const sender = await createSender(orchestrator.url);
      await signedIn(orchestrator.url, sender, catalogIds, spec.accounts);
      // A take tried again starts where the first did: what a take installed is uninstalled.
      const installed = new Set<string>();
      const platform: SessionPlatform = {
        install: appId => {
          installed.add(appId);
          return orchestrator.install(appId);
        },
        signIn: (canvas, source, as) =>
          signInSource(orchestrator.url, canvas.context(), source, as),
      };
      let take!: Awaited<ReturnType<typeof takeSession>>;
      let problem: string | undefined;
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
        for (const appId of installed) await orchestrator.uninstall(appId);
        installed.clear();
        try {
          take = await takeSession(sender, session, catalogIds, orchestrator.journal, platform);
          problem = session.shows(take);
        } catch (err) {
          problem = err instanceof Error ? err.message : String(err);
        }
        if (!problem || attempt === MAX_ATTEMPTS) break;
        console.log(`  attempt ${attempt}: ${problem} — retrying`);
      }
      if (!take) throw new Error(`${name}: no take (${problem})`);
      const fixture: BeatFixture = {
        name,
        beat: spec.beat,
        title: spec.title,
        prompt: spec.prompt,
        model: values.model,
        recordedAt: recordedAt(),
        contextId: take.canvases[0]?.context() ?? '',
        chainedFrom: null,
        deadlines,
        ...(Object.keys(faults).length ? {faults} : {}),
        turns: take.turns,
      };
      const path = await write(outDir, fixture);
      const turns = take.turns.map(t => `${t.kind}${t.atMs !== undefined ? `@${t.atMs}` : ''}`);
      console.log(`  ${problem ? `FLAGGED (${problem})` : 'ok'} · ${turns.join(' · ')} → ${path}`);
      if (problem) flagged += 1;
    } finally {
      await orchestrator.stop();
    }
  }
  process.exit(flagged ? 1 : 0);
}

/** How long the journal takes to write a take's last lines: each is embedded before it lands. */
const JOURNAL_SETTLE_MS = 3_000;

/** One take of a Phase 9 session, and the journal lines it wrote. */
async function takeSession(
  sender: A2AMessageSender,
  session: SessionCase,
  catalogIds: string[],
  journal: string,
  platform: SessionPlatform,
) {
  const from = await stat(journal).then(
    s => s.size,
    () => 0,
  );
  const driven = new Session(sender, catalogIds);
  await session.run(driven, platform);
  await new Promise(r => setTimeout(r, JOURNAL_SETTLE_MS));
  const text = await readFile(journal).then(
    b => b.subarray(from).toString('utf8'),
    () => '',
  );
  const lines = text
    .split('\n')
    .filter(Boolean)
    .map(line => JSON.parse(line) as JournalLine);
  return {turns: driven.turns, canvases: driven.canvases, journal: lines};
}

async function write(outDir: string, fixture: BeatFixture): Promise<string> {
  const path = resolve(outDir, `${fixture.name}.json`);
  await writeFile(path, JSON.stringify(fixture, null, 2) + '\n');
  return path;
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
