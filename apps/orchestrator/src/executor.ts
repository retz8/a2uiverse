import {randomUUID} from 'node:crypto';
import {TaskState, type Message, type Part, type Task} from '@a2a-js/sdk';
import type {AgentExecutor, ExecutionEventBus, RequestContext} from '@a2a-js/sdk/server';
import {
  A2UI_RENDERER_DATA_MODEL_KEY,
  a2uiPart,
  clipPaintMetaTitle,
  parseSourceId,
  parseSurfaceId,
  readCanvasParent,
  readClientSession,
  type A2uiComponent,
  type CompositionOperation,
  type SynthesisPayload,
} from '@a2uiverse/sdk';
import {SHELL_ACTIONS, type SlotCollapse} from '@a2uiverse/shell-catalog/schema';
import {dataOf, textPart, userMessage} from './a2a/parts.js';
import {
  statusUpdate,
  workingUpdate,
  type WireContext,
  type WireEvent,
  type WireStatusUpdate,
} from './a2a/wire.js';
import type {Sources} from './accounts/accounts.js';
import type {AgentsPool} from './agentsPool/agentsPool.js';
import {requestWords} from './agentsPool/requestWords.js';
import {STAMP_KEY} from './agentsPool/relay.js';
import type {DispatchHandle, DispatchOutcome, DispatchRecord} from './agentsPool/types.js';
import type {Compositions} from './composition/compositions.js';
import {
  classifyTurn,
  unnamespaceAction,
  unnamespaceAnswer,
  type Turn,
} from './composition/classify.js';
import {composeFragment, retask, withoutFailureWords} from './composition/fragmentRelay.js';
import {changeAccount, firesResynthesis, seenOf, watchOf} from './composition/integrity.js';
import {
  synthesisEnvelope,
  synthesisParts,
  synthesisTakeDown,
} from './composition/synthesisPainter.js';
import {vendorMetadata} from './composition/partition.js';
import {
  shellCreateParts,
  shellDataModelParts,
  shellEnvelope,
  shellRepaintParts,
  shellTakeDownParts,
  shellTitleParts,
} from './composition/shellPainter.js';
import {
  addAccountOf,
  addedAccounts,
  addingFor,
  chooseAccount,
  compositionFrom,
  fillGap,
  inSlotOrder,
  lateSources,
  outcomeToSlotState,
  synthesisSlot,
  type CompositionState,
  type GapFill,
  type HeldAnswer,
  type Operation,
  type Owed,
  type OwedPress,
  type Sink,
  type SlotEntry,
  type SlotFailure,
  type SynthesisEnd,
} from './composition/state.js';
import type {PressWait} from './composition/presses.js';
import {decideTrigger, mergePossible} from './composition/trigger.js';
import type {IntentJournal, JournalTurn} from './journal/intentJournal.js';
import type {PlanRecord, SynthesisRecord, SynthesisRelease} from './journal/types.js';
import {elapsedMs, logLine} from './log.js';
import {emptyTouches, mergeTouches, touchesOf, type SurfaceTouches} from './journal/surfaces.js';
import type {CommittedPlan, LayoutPiece, PlanMeasure, Planner} from './planner/planner.js';
import {searchesOf} from './planner/storeSearch.js';
import {SHELL_SOURCE_ID} from './registry/types.js';
import type {Router} from './router/router.js';
import type {ChangeAccount, InstalledSource, MissingSource} from './synthesizer/prompt.js';
import type {Synthesis} from './synthesizer/document.js';
import type {SynthesisMeasure, SynthesisStream, Synthesizer} from './synthesizer/synthesizer.js';
import type {UpdateFinding} from './registry/updateTile.js';
import type {AuthorityNeed, Standing} from './vault/vault.js';

/** The vault as the executor reaches it (task 12.5): the card checked, the quiet line kept. */
export interface SignInGate {
  /** The card checked against the vault for the source, with no network. */
  standing(source: string): Standing;
  /** Whether the session already saw the app's full tile; the first ask marks it shown. */
  quietFor(session: string | undefined, appId: string): boolean;
}

export interface OrchestratorDeps {
  /** Each app's sources and each source's name (task-12.4 decision 3). */
  sources: Sources;
  pool: AgentsPool;
  journal: IntentJournal;
  router: Router;
  planner: Planner;
  synthesizer: Synthesizer;
  /** The session's compositions — one composition per context — shared with the Planner's readers. */
  compositions: Compositions;
  /**
   * The soft deadline and the hard cap (task-8.3 decisions 1–3). The executor runs the soft
   * deadline; the AgentsPool enforces the cap; the journal records both per turn.
   */
  deadlines: {softMs: number; capMs: number};
  /**
   * The heartbeat (task-8.7 decision 31): a stream open with nothing sent for this long sends an
   * empty working event, so a proxy's idle timeout — the dev tunnel cuts a silent response at
   * 100 s — never ends a turn waiting on a slow source or the hard cap.
   */
  heartbeatMs: number;
  /** The quiet after a step before its walk starts (task-10.9 decision 7). */
  stepQuietMs: number;
  /** The vault's check before dispatch (task 12.5); none checks nothing. */
  gate?: SignInGate;
  /**
   * The update check (task 15.5), as first paint reads it: an app whose live card names nothing it
   * is installed with is dispatched for its update tile, never shown its sign-in first. A Retry
   * from the update tile fetches the app's live card again before it goes (task-16.11).
   */
  updates?: {catalogsChanged(appId: string): boolean; refetched(appId: string): Promise<unknown>};
  /**
   * The build of each of an app's catalogs the registry holds now, named on each event of it the
   * hub relays (task-15.6 decision 2); none names no build.
   */
  builds?: (appId: string) => Readonly<Record<string, string>> | undefined;
}

/** An utterance turn from its arrival until its last dispatch ends: what closing the composition ends. */
interface LiveTurn {
  taskId: string;
  controller: AbortController;
  journal: JournalTurn;
  /** What a close keeps of a composition closed before it was planned (task-9.3 decision 5). */
  utterance: string;
  parent?: string;
  openedAt: number;
}

/**
 * Why a synthesis runs. The turn's one automatic release, over every source arrived by then; a
 * collapsed merge made afresh at a press, the same way (task-8.4 decision 8); or a re-synthesis
 * of the landed view — the sources a press folds in, and the walk — walked as it is made.
 */
type SynthesisRun =
  | {kind: 'first'; by: 'settled' | 'soft-deadline' | 'home'; at: number; signal: AbortSignal}
  | {kind: 'make'; by: SynthesisRelease; at: number; signal: AbortSignal}
  | {kind: 'again'; by: SynthesisRelease; at: number; joining: string[]; signal: AbortSignal};

/** What the pump does with a dispatch beyond relaying it. */
interface PumpOptions {
  /** Flip the slot per outcome when the dispatch ends. */
  collapse: boolean;
  /** Once aborted, the dispatch settles nothing: the turn ended, or a Retry race was lost. */
  signal?: AbortSignal;
  onSettled?: () => void;
  /** Hold the answer until it ends, drawn whole or not at all — a Retry race (task-8.4 decision 5). */
  buffer?: boolean;
  /** A retried source: once the merge is decided its arrival is folded in, never late. */
  folding?: boolean;
  /**
   * A renderer function's answer (task-21.13 decision 10): a dispatch the agent never answered
   * changes nothing on the slot — no failure tile, no sign-in, no update tile.
   */
  delivery?: boolean;
  /**
   * The plan's layout, checked and painted — true — or the plan broken — false: until it settles
   * nothing of the dispatch reaches the client and its end flips nothing; then what it sent is
   * relayed in order, or dropped (task-17.9 decision 5).
   */
  layout?: Promise<boolean>;
}

/**
 * The turn (SPEC §5) at M6. Utterance: Router → Planner (the one model call, the readers as
 * steps inside it) → shell paint of the model-authored layout → fan-out → slot-lifecycle repaints
 * → synthesis into the reserved slot when the trigger releases it → one turn-final once every
 * dispatch has arrived, failed or reached the hard cap. The trigger (task-8.3 decisions 1, 4, 8):
 * a merge is possible once two sources arrived, the home source among them under a join; every
 * source settled releases it, and while some are still out the soft deadline — quiet after the
 * last settle — releases it without them; a failed home source, or too few arrivals, collapses
 * the merge with no call. A dispatch past its hard cap fails its slot and runs on, what it answers
 * held until Retry; the turn's journal line closes when the last dispatch ends. A composition is
 * held per A2A context (task 9.3): an utterance opens one — refused when it arrives inside a
 * context the session already holds — names the context it was asked from, and runs on after
 * the user leaves it; nothing ends it but the close, which aborts its dispatches and their vendors told to cancel,
 * its model calls, what it held, and every press still running on it, and lets the composition
 * go, a light record kept. A turn that dispatches nothing — a platform answer, a gap — closes
 * right after first paint. Action: owner-only dispatch, no Router/Planner; then, if the partition
 * change invalidated the live synthesis, re-synthesis inline before the final over the merge's
 * own source set, handed the previous document and what broke (task-5.4 decision 6).
 * Quiescence (task-8.10): the press is in flight until its dispatch settles, and the merge that
 * reads its source — the first or a re-synthesis — is made and lands only once it is answered;
 * an answer that changed what the merge in the making reads throws it away and it is made again.
 * One merge is in the making at a time; everything owed meanwhile — the walk after a press
 * inside a fragment, the sources a press folds in — is made as one call once it lands (task-8.4
 * decision 7). Operation (task 8.4): the reader's press on the composition — Retry, Include, Try
 * again, and the close — on its own stream, running beside the turn. A shell action — one of the shell catalog's
 * closed set, raised on a shell surface and handled by the client itself (SPEC §7) — is journaled
 * and nothing else: no dispatch, no paint. Client error: the slot fails `invalid` by shell
 * repaint, its data out of the merge. Composition state is canonical here; the shell surface is
 * its projection.
 */
export class OrchestratorExecutor implements AgentExecutor {
  readonly #deps: OrchestratorDeps;
  readonly #compositions: Compositions;
  /**
   * The message ids already taken in, newest last (task-7.9). The client re-sends a request that
   * got no answer through the tunnel under the same id; were the first only slow to answer, a
   * second run would repeat a vendor's write. Bounded: a retry follows its original by seconds.
   */
  readonly #received = new Set<string>();
  /** Per context, the utterance turn still running, if any. */
  readonly #live = new Map<string, LiveTurn>();

  constructor(deps: OrchestratorDeps) {
    this.#deps = deps;
    this.#compositions = deps.compositions;
  }

  async execute(ctx: RequestContext, bus: ExecutionEventBus): Promise<void> {
    // Always first: the task store needs a Task before any update, and a
    // cancel arriving before the first paint must find the task.
    bus.publish({kind: 'task', data: syntheticTask(ctx)});
    const {messageId} = ctx.userMessage;
    if (this.#received.has(messageId)) {
      logLine(`← duplicate message=${messageId} task=${ctx.taskId} — refused`);
      bus.publish(finalStatus(ctx, FAILED, 'This request was already received.'));
      return;
    }
    this.#received.add(messageId);
    if (this.#received.size > RECEIVED_IDS_KEPT) {
      this.#received.delete(this.#received.values().next().value as string);
    }
    const stopHeartbeat = this.#heartbeat(ctx, bus);
    const turnKind = classifyTurn(ctx.userMessage);
    const startedAt = Date.now();
    logLine(
      `← ${turnKind.kind} task=${ctx.taskId} ctx=${ctx.contextId} ${JSON.stringify(ctx.userMessage).length} bytes`,
    );
    let turn: JournalTurn | undefined;
    let outcome = 'completed';
    try {
      // A question opens a context of its own (task-9.3 decision 1): one arriving inside a
      // context the session holds — open, closed, or still planning — is refused. A closed
      // composition takes nothing else either (decision 5).
      const refused =
        turnKind.kind === 'utterance' &&
        (this.#compositions.has(ctx.contextId) || this.#live.has(ctx.contextId))
          ? 'A question opens a context of its own.'
          : turnKind.kind !== 'utterance' && this.#compositions.isClosed(ctx.contextId)
            ? 'This context is closed.'
            : undefined;
      if (refused) {
        turn = this.#deps.journal.open({
          turnId: ctx.taskId,
          clientContextId: ctx.contextId,
          message: ctx.userMessage,
        });
        turn.refused(refused);
        throw new Error(refused);
      }
      switch (turnKind.kind) {
        case 'utterance': {
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
          });
          await this.#utteranceTurn(ctx, bus, turn, turnKind.text);
          break;
        }
        case 'action': {
          const owner = parseSurfaceId(turnKind.surfaceId)?.source;
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
            source: owner,
          });
          if (owner === SHELL_SOURCE_ID) {
            this.#shellActionTurn(turnKind);
            bus.publish(finalStatus(ctx, COMPLETED));
            await turn.close('completed');
            break;
          }
          await this.#actionTurn(ctx, bus, turn, turnKind);
          break;
        }
        case 'operation': {
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
          });
          await this.#operationTurn(ctx, bus, turn, turnKind.operation);
          break;
        }
        case 'clientError': {
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
          });
          this.#clientErrorTurn({ctx, bus, turn}, turnKind);
          bus.publish(finalStatus(ctx, COMPLETED));
          await turn.close('completed');
          break;
        }
        case 'functionAnswer': {
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
            source: parseSurfaceId(turnKind.callId)?.source,
          });
          await this.#functionAnswerTurn(ctx, bus, turn, turnKind);
          break;
        }
        case 'agentFunction': {
          // Not routed (phase-21 decision 5; task-21.13 decision 11): journaled, and no answer.
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
          });
          const reason = 'A2UIVerse does not route agent function calls.';
          turn.refused(reason);
          throw new Error(reason);
        }
        case 'unknown':
          turn = this.#deps.journal.open({
            turnId: ctx.taskId,
            clientContextId: ctx.contextId,
            message: ctx.userMessage,
          });
          throw new Error('unrecognized client message');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      outcome = `failed (${message})`;
      bus.publish(finalStatus(ctx, FAILED, message));
      await turn?.close('failed');
    } finally {
      stopHeartbeat();
      bus.finished();
      logLine(
        `${outcome === 'completed' ? '✓' : '✗'} ${turnKind.kind} task=${ctx.taskId} ${outcome} ${elapsedMs(startedAt)} ms`,
      );
    }
  }

  /**
   * The heartbeat on this request's stream (task-8.7 decision 31): every publish resets the
   * clock; when it runs past the interval an empty working event goes out — no parts, no stamp,
   * nothing the client paints — so bytes keep flowing while the turn waits. Stopped with the
   * stream's end.
   */
  #heartbeat(ctx: RequestContext, bus: ExecutionEventBus): () => void {
    const every = this.#deps.heartbeatMs;
    if (!(every > 0)) return () => {};
    const publish = bus.publish.bind(bus);
    let last = Date.now();
    bus.publish = event => {
      last = Date.now();
      publish(event);
    };
    const timer = setInterval(
      () => {
        if (Date.now() - last < every) return;
        last = Date.now();
        publish(workingUpdate(ctx));
      },
      Math.max(50, Math.floor(every / 4)),
    );
    timer.unref?.();
    return () => {
      clearInterval(timer);
      bus.publish = publish;
    };
  }

  async cancelTask(taskId: string): Promise<void> {
    // Every handle of the turn aborts; the pumps observe it as 'cancelled'.
    for (const [contextId, live] of this.#live) {
      if (live.taskId !== taskId) continue;
      this.#live.delete(contextId);
      live.controller.abort();
    }
    for (const state of this.#compositions.openStates()) {
      for (const operation of state.operations) {
        if (operation.taskId === taskId) operation.controller.abort();
      }
    }
    this.#deps.pool.cancel(taskId);
  }

  /**
   * The user closed the composition (task-9.3 decision 5): its running utterance turn ends — model
   * calls aborted, dispatches aborted and their vendors told to cancel, past the hard cap too, so
   * what it would have held is dropped — every press running on it ends the same way and what
   * they owed settles, the composition is let go with a light record kept, and the vendors'
   * conversations for it are forgotten. False when the context holds no composition.
   */
  #closeComposition(contextId: string): boolean {
    const live = this.#live.get(contextId);
    const state = this.#compositions.get(contextId);
    if (!live && !state) return false;
    if (live) {
      this.#live.delete(contextId);
      logLine(`⤫ task=${live.taskId} composition closed`);
      live.journal.compositionClosed();
      live.controller.abort();
      this.#deps.pool.cancel(live.taskId);
    }
    if (state) {
      state.retired.abort();
      for (const operation of state.operations) {
        logLine(`⤫ task=${operation.taskId} composition closed`);
        operation.journal.compositionClosed();
        operation.controller.abort();
        this.#deps.pool.cancel(operation.taskId);
      }
      const owed = state.owed;
      state.owed = undefined;
      for (const press of owed?.presses ?? []) press.resolve('none');
      this.#compositions.close(contextId);
    } else if (live) {
      // Closed before it was planned: the record is what the utterance turn knew.
      this.#compositions.closeUnplanned(contextId, {
        utterance: live.utterance,
        ...(live.parent !== undefined ? {parent: live.parent} : {}),
        openedAt: live.openedAt,
        closedAt: Date.now(),
        answered: [],
      });
    }
    this.#deps.pool.forget(contextId);
    return true;
  }

  async #utteranceTurn(
    ctx: RequestContext,
    bus: ExecutionEventBus,
    turn: JournalTurn,
    text: string,
  ): Promise<void> {
    const openedAt = Date.now();
    // The composition this question was asked from (task-9.3 decisions 2, 3): the readers describe
    // it; one the session does not hold is logged and the composition planned as a root.
    const named = readCanvasParent(ctx.userMessage.metadata)?.parent;
    let parent = named;
    if (named !== undefined && !this.#compositions.has(named)) {
      logLine(`← parent ctx=${named} not held — task=${ctx.taskId} planned as a root`);
      parent = undefined;
    }
    const live: LiveTurn = {
      taskId: ctx.taskId,
      controller: new AbortController(),
      journal: turn,
      utterance: text,
      ...(parent !== undefined ? {parent} : {}),
      openedAt,
    };
    this.#live.set(ctx.contextId, live);
    const {signal} = live.controller;
    const done = () => {
      if (this.#live.get(ctx.contextId) === live) this.#live.delete(ctx.contextId);
    };
    /**
     * The layout checked and painted, or the plan broken: what the turn's sources send waits on it
     * (task-17.9 decision 5). Settled on every way out of the turn.
     */
    let painted!: (checked: boolean) => void;
    const layoutPainted = new Promise<boolean>(resolve => (painted = resolve));
    const closed = async () => {
      painted(false);
      done();
      bus.publish(finalStatus(ctx, CANCELED));
      await turn.close('cancelled');
    };
    turn.deadlines(this.#deps.deadlines);
    const sink: Sink = {ctx, bus, turn};

    // The turn from its dispatch list on (task 17.9): opened the moment the Planner commits the
    // list or, for a plan that arrives whole, once it returns.
    let state!: CompositionState;
    let opened = false;
    let vendorSources: string[] = [];
    let merge: SlotEntry | undefined;
    // A union join has no home source: every source is a peer for the trigger.
    let home: string | undefined;
    let runs: {settled: Promise<DispatchOutcome>; drained: Promise<void>}[] = [];
    const settled = new Set<string>();
    // What the turn waits on past its own dispatches: a source retried before the release.
    const wakers = new Set<() => void>();
    const wake = () => {
      for (const waker of [...wakers]) waker();
    };
    let released: Promise<void> | undefined;
    let softDeadline: ReturnType<typeof setTimeout> | undefined;
    const disarm = () => {
      clearTimeout(softDeadline);
      softDeadline = undefined;
    };
    const release = (by: 'settled' | 'soft-deadline' | 'home') => {
      disarm();
      state.mergeDecided = true;
      logLine(`merge task=${ctx.taskId} released (${by})`);
      released = this.#making(state, () =>
        this.#synthesize([sink], state, {kind: 'first', by, at: Date.now(), signal}),
      ).then(() => {});
      wake();
    };
    // Weighs the trigger after every settle, and after a slot fails outside the turn's own
    // dispatches — a paint the client could not draw.
    const evaluate = (justSettled?: string) => {
      if (!merge || state.mergeDecided || signal.aborted) return disarm();
      const decision = decideTrigger({
        sources: vendorSources,
        settled,
        arrived: state.arrived,
        ...(home !== undefined ? {home} : {}),
        ...(justSettled !== undefined ? {justSettled} : {}),
      });
      switch (decision.kind) {
        case 'wait':
          return disarm();
        case 'arm':
          disarm();
          softDeadline = setTimeout(() => {
            softDeadline = undefined;
            if (state.mergeDecided || signal.aborted) return;
            if (mergePossible(state.arrived, home)) release('soft-deadline');
          }, this.#deps.deadlines.softMs);
          return;
        case 'release':
          return release(decision.by);
        case 'collapse':
          disarm();
          this.#collapseMerge(
            [sink],
            state,
            decision.cause === 'home'
              ? {collapse: homeCollapse(state, home!)}
              : {collapse: this.#fewCollapse(state, state.arrived)},
            decision.cause === 'home'
              ? {outcome: 'home', collapse: 'home', attempts: []}
              : {
                  outcome: 'skipped',
                  reason: `${state.arrived.size} source(s) arrived`,
                  collapse: 'few',
                  attempts: [],
                },
          );
          return wake();
      }
    };

    /**
     * The dispatch list committed (task-17.9 decision 1): the composition opened over it, each
     * slot whose app the vault cannot meet taking its authority, every other source dispatched at
     * once — what it sends held until the layout is painted (decision 5) — and the merge's
     * trigger armed for when its sources settle.
     */
    const open = (plan: CommittedPlan): void => {
      // Each gap's offer drawn from this plan's searches (task-15.4 decisions 3, 8).
      state = compositionFrom(
        {
          ...(plan.title !== undefined ? {title: plan.title} : {}),
          dispatch: plan.dispatch,
          dataModel: {},
          tree: {components: []},
        },
        this.#deps.sources,
        text,
        {
          turnId: ctx.taskId,
          metadata: ctx.userMessage.metadata,
          ...(parent !== undefined ? {parent} : {}),
          openedAt,
        },
        searchesOf(plan.toolCalls),
      );
      opened = true;
      state.layoutPainted = layoutPainted;
      const session = readClientSession(ctx.userMessage.metadata)?.session;
      if (session !== undefined) state.session = session;
      // The card checked before dispatch (phase-12 decision 5): a slot whose app the vault cannot
      // meet takes its authority at first paint and its agent is not called — unless the app cannot
      // paint in what it is installed with, whose update comes before its sign-in (task-15.5
      // decision 2): the pool's check stops that dispatch and the slot takes the update tile.
      for (const {plan: slot} of state.slots.values()) {
        if (slot.source === SHELL_SOURCE_ID) continue;
        const slotApp = parseSourceId(slot.source)?.appId ?? slot.source;
        // An app the platform cannot reach is asked no sign-in (task-20.3 decision 13): the
        // pool's check stops its dispatch and the slot takes the failure tile.
        if (!this.#deps.sources.reachable(slotApp)) continue;
        if (this.#deps.updates?.catalogsChanged(slotApp)) continue;
        const standing = this.#deps.gate?.standing(slot.source);
        if (standing?.kind !== 'need') continue;
        this.#takeAuthority(state, slot.source, standing.need);
        // Journaled as the pool journals a dispatch it stops for sign-in: failed, the agent not
        // called, the authority it needs (task-15.11 decision 27).
        const at = new Date().toISOString();
        turn.dispatched({
          source: slot.source,
          clientContextId: ctx.contextId,
          clientTaskId: ctx.taskId,
          startedAt: at,
          endedAt: at,
          outcome: 'failed',
          error: 'the app needs sign-in',
          authority: standing.need,
          deadlineMs: this.#deps.deadlines.capMs,
        });
      }
      this.#compositions.open(ctx.contextId, state);

      // The synthesis slot is the shell's own (task-4.4 decision 6): never dispatched.
      const sources = [...state.slots.values()].filter(({plan}) => plan.source !== SHELL_SOURCE_ID);
      vendorSources = sources.map(({plan}) => plan.source);
      merge = synthesisSlot(state);
      home = merge?.plan.join?.home ?? undefined;
      state.reevaluate = () => {
        evaluate();
        wake();
      };
      // A source retried before the merge is decided rejoins the pack (task-8.4 decision 6): out
      // again from the press — the soft deadline's quiet not restarted — and settled again when its
      // re-dispatch ends. The turn waits for it as for any dispatch of its own.
      state.trigger = {
        unsettle: source => {
          settled.delete(source);
          wake();
        },
        settle: source => {
          settled.add(source);
          evaluate(source);
          wake();
        },
      };
      // A slot needing sign-in resolves at once, like a failed source (phase-12 decision 18).
      for (const {plan} of sources) {
        if (state.slots.get(plan.source)?.state === 'authority') settled.add(plan.source);
      }
      runs = sources
        .filter(({plan}) => state.slots.get(plan.source)?.state !== 'authority')
        .map(({plan: slot}) => {
          const request = textRequest(
            requestWords(slot.request, ctx.userMessage.metadata),
            vendorMetadata(ctx.userMessage.metadata, slot.source),
          );
          const handle = this.#deps.pool.dispatch(slot.source, {
            clientContextId: ctx.contextId,
            clientTaskId: ctx.taskId,
            message: request,
            fromPlan: true,
          });
          return this.#pump(sink, state, handle, slot.source, {
            collapse: true,
            signal,
            layout: layoutPainted,
            onSettled: () => {
              settled.add(slot.source);
              evaluate(slot.source);
            },
          });
        });
    };

    // The layout on the client (task-17.9 decision 3): created with its first piece, each piece
    // after it a repaint of the tree so far.
    let created = false;
    /** The title the create carried. */
    let shownTitle: string | undefined;
    let firstPieceMs: number | undefined;
    const paintShell = (parts: Part[]) => {
      const event = shellEnvelope(ctx, parts);
      bus.publish(event);
      turn.surfaces(touchesOf(event));
      if (firstPieceMs !== undefined) return;
      firstPieceMs = Date.now() - openedAt;
      logLine(`plan task=${ctx.taskId} first piece painted ${firstPieceMs} ms`);
    };
    const create = () => {
      paintShell(shellCreateParts(state));
      created = true;
      shownTitle = state.title;
    };
    const piece = (piece: LayoutPiece) => {
      if (!opened || signal.aborted) return;
      if ('dataModel' in piece) {
        state.layout.dataModel = piece.dataModel;
        if (created) paintShell(shellDataModelParts(state));
        return;
      }
      state.layout.tree.components.push(piece.component);
      this.#addingTile(state, piece.component);
      if (created) paintShell(shellRepaintParts(state));
      else create();
    };
    /**
     * The plan broke once its list was committed (task-17.9 decisions 2, 7): the half-drawn layout
     * taken down, the sources asked cancelled at their vendors, nothing they sent shown, the
     * composition let go.
     */
    const breakOff = async () => {
      painted(false);
      if (!opened) return;
      if (created) {
        const takeDown = shellEnvelope(ctx, shellTakeDownParts());
        bus.publish(takeDown);
        turn.surfaces(touchesOf(takeDown));
      }
      live.controller.abort();
      this.#deps.pool.cancel(ctx.taskId);
      this.#compositions.discard(ctx.contextId);
      await Promise.all(runs.map(run => run.drained));
    };

    // The first-paint clock (task-6.6 decision 3): from here to the tree accepted, the shortlist
    // included, since nothing paints before either.
    let outcome;
    let shortlistMs: number | undefined;
    try {
      // Asked from a view: the apps on screen there stay plannable (phase-9 decision 12).
      const viewed = parent !== undefined ? this.#compositions.get(parent) : undefined;
      const onScreen = [
        ...new Set(
          [...(viewed?.slots.keys() ?? [])]
            .filter(source => source !== SHELL_SOURCE_ID)
            .map(source => this.#deps.sources.appOf(source)),
        ),
      ];
      const shortlistAt = Date.now();
      const shortlist = await this.#deps.router.shortlist(text, onScreen);
      shortlistMs = Date.now() - shortlistAt;
      signal.throwIfAborted();
      outcome = await this.#deps.planner.plan({
        utterance: text,
        shortlist,
        ...(parent !== undefined ? {askedFrom: parent} : {}),
        signal,
        clock: {origin: openedAt, task: ctx.taskId},
        stream: {
          committed: plan => {
            logLine(`plan task=${ctx.taskId} list committed ${Date.now() - openedAt} ms`);
            open(plan);
          },
          piece,
        },
      });
    } catch (err) {
      if (signal.aborted) return closed();
      await breakOff();
      done();
      // A call that threw — the Router's or the Planner's: a broken turn, its final in plain
      // words, the error on the plan's line beside a malformed plan's findings.
      logLine(
        `plan task=${ctx.taskId} failed — ${err instanceof Error ? err.message : String(err)}`,
      );
      throw new Error(PLAN_FAILED_WORDS);
    }
    if (signal.aborted) return closed();
    const planMs = Date.now() - openedAt;
    const fromCache =
      outcome.kind === 'planned' && outcome.cache?.hit ? ' from the plan cache' : '';
    // A plan refused twice: the last attempt's findings on its line (task-18.2 decision 4).
    const findings =
      outcome.kind === 'malformed' ? `: ${outcome.attempts.at(-1)?.errors.join('; ')}` : '';
    logLine(`plan task=${ctx.taskId} ${outcome.kind} ${planMs} ms${fromCache}${findings}`);
    if (outcome.kind === 'malformed') {
      turn.plan({
        outcome: outcome.kind,
        attempts: outcome.attempts,
        toolCalls: outcome.toolCalls,
        planMs,
        ...(firstPieceMs !== undefined ? {firstPieceMs} : {}),
        ...planMeasure(outcome, shortlistMs),
      });
      await breakOff();
      done();
      // Both attempts refused: a broken turn, its final in plain words, the findings on the
      // plan's line and in the journal (task-18.2 decisions 1–4).
      throw new Error(
        'A2UIVerse couldn’t work out how to answer that. Ask again, or try other words.',
      );
    }

    // A plan that arrives whole — from the plan cache, or a Planner that tells nothing as it
    // writes — opens the turn now, its sources dispatched at once (task-17.9 decision 11).
    const document = outcome.document;
    if (!opened) {
      open({
        dispatch: document.dispatch,
        ...(document.title !== undefined ? {title: document.title} : {}),
        toolCalls: outcome.toolCalls,
      });
    }
    // The layout as checked (task-17.9 decisions 3, 7): what streamed painted whole once more; a
    // retry's replacing the half-drawn one in one step; a plan that arrived whole painted at once.
    const streamed =
      created &&
      sameJson(state.layout.tree.components, document.tree.components) &&
      sameJson(state.layout.dataModel, document.dataModel);
    state.layout = document;
    // The title as emitted, clipped to the contract's cap (task-9.3 decision 4).
    const title = document.title === undefined ? undefined : clipPaintMetaTitle(document.title);
    if (title !== undefined) state.title = title;
    else delete state.title;
    state.adding.clear();
    for (const component of document.tree.components) this.#addingTile(state, component);
    if (!created) create();
    else if (streamed) {
      paintShell([
        ...(state.title !== shownTitle ? shellTitleParts(state) : []),
        ...shellRepaintParts(state),
      ]);
    } else paintShell([...shellTakeDownParts(), ...shellCreateParts(state)]);
    painted(true);
    delete state.layoutPainted;
    // The journal carries the title as emitted, and whether the Planner's was clipped to the cap.
    const titleClipped = state.title !== undefined && state.title !== document.title;
    if (titleClipped)
      logLine(`plan task=${ctx.taskId} title clipped to ${JSON.stringify(state.title)}`);
    turn.plan({
      outcome: outcome.kind,
      layoutSurface: document,
      ...(state.title !== undefined ? {title: state.title} : {}),
      ...(titleClipped ? {titleClipped: true} : {}),
      ...(parent !== undefined ? {parent} : {}),
      attempts: outcome.attempts,
      toolCalls: outcome.toolCalls,
      planMs,
      ...(firstPieceMs !== undefined ? {firstPieceMs} : {}),
      ...planMeasure(outcome, shortlistMs),
      ...(outcome.cache ? {cache: outcome.cache} : {}),
    });

    // The trigger weighs what settled before the layout was painted: a slot needing sign-in.
    if (settled.size > 0) evaluate();
    // The final waits for every dispatch to arrive, fail or reach the hard cap (task-8.3
    // decision 4), a source retried before the merge was decided among them, and for the
    // synthesis the last of them released.
    const outcomes = await Promise.all(runs.map(run => run.settled));
    while (
      merge &&
      !state.mergeDecided &&
      !signal.aborted &&
      vendorSources.some(source => !settled.has(source))
    ) {
      await new Promise<void>(resolve => {
        const woken = () => {
          wakers.delete(woken);
          signal.removeEventListener('abort', woken);
          resolve();
        };
        wakers.add(woken);
        signal.addEventListener('abort', woken, {once: true});
      });
    }
    disarm();
    if (released) await released;
    state.reevaluate = undefined;
    state.trigger = undefined;

    // One agent failing never fails the turn; only an all-cancelled turn — or one the close
    // ended — is cancelled. A turn that dispatched nothing completed at first paint.
    const cancelled =
      signal.aborted || (outcomes.length > 0 && outcomes.every(o => o === 'cancelled'));
    state.answeredAt = Date.now();
    bus.publish(finalStatus(ctx, cancelled ? CANCELED : COMPLETED));
    if (!cancelled) turn.answered(state.answeredAt);
    // The journal line closes when the last dispatch ends: an answer held past the cap is on it.
    void Promise.all(runs.map(run => run.drained)).then(async () => {
      done();
      await turn.close(cancelled ? 'cancelled' : 'completed');
    });
  }

  /**
   * The add-account tile a `Slot` places (task-12.13 decision 27): the app's name and accounts
   * from the vault, and the scopes a new account's first sign-in asks, in the card's words.
   */
  #addingTile(state: CompositionState, component: A2uiComponent): void {
    const appId = addAccountOf(component);
    if (appId === undefined || state.adding.has(appId)) return;
    const adding = addingFor(this.#deps.sources, appId);
    const standing = this.#deps.gate?.standing(appId);
    if (standing?.kind === 'need' && standing.need.cause === 'signIn') {
      adding.scopes = standing.need.words;
    }
    state.adding.set(appId, adding);
  }

  async #actionTurn(
    ctx: RequestContext,
    bus: ExecutionEventBus,
    turn: JournalTurn,
    action: Turn & {kind: 'action'},
  ): Promise<void> {
    const parsed = parseSurfaceId(action.surfaceId);
    if (!parsed) throw new Error(`action on un-namespaced surface: ${action.surfaceId}`);
    // The fragment's owner — the app and the account that painted it (phase-12 decision 19) —
    // installed or not: a dispatch to an app no longer installed fails in the pool with its own
    // cause, painted on the slot (task-11.4 decision 6).
    const owner = parsed.source;
    const composition = this.#compositions.get(ctx.contextId);
    // Two-way edits reach the partitions through the returning client data model.
    composition?.partitions.applyRendererDataModel(rendererSurfaces(ctx.userMessage.metadata));
    const sink: Sink = {ctx, bus, turn};
    // One press at a time into a fragment (task-12.13 decision 46): a second press while the
    // first — Allow's resume of it, or a Retry — still runs would send the same write twice.
    if (composition?.presses.running(owner) || composition?.redispatching.has(owner)) {
      const name = composition.slots.get(owner)?.plan.name ?? owner;
      const reason = `${name} is still working on that. Try again once it has finished.`;
      turn.refused(reason);
      throw new Error(reason);
    }
    // A request for more access holds the press that needed it, for Allow to send again: a later
    // press in the fragment has moved on from it, so the request goes (task-12.13 decision 39).
    const asking = composition?.slots.get(owner);
    if (composition && asking?.escalation) {
      await this.#deps.journal.signIn({
        event: 'superseded',
        appId: parseSourceId(owner)?.appId ?? owner,
        source: owner,
        scopes: asking.escalation.keys,
      });
      delete asking.escalation;
      delete asking.keptPress;
      this.#repaint([sink], composition);
    }

    // The press as the platform writes it to an agent: one A2UI message in the part, marked
    // (task-20.4 decision 5).
    const message: Message = {
      ...ctx.userMessage,
      parts: ctx.userMessage.parts.map(part =>
        dataOf(part) === action.part
          ? a2uiPart(unnamespaceAction(action.part, parsed.surfaceId))
          : part,
      ),
      metadata: vendorMetadata(ctx.userMessage.metadata, owner),
    };
    const handle = this.#deps.pool.dispatch(owner, {
      clientContextId: ctx.contextId,
      clientTaskId: ctx.taskId,
      message,
    });
    // An action that repaints nothing must not collapse a filled slot.
    const run = this.#pump(sink, undefined, handle, owner, {collapse: false});
    // The press is in flight until its dispatch settles: the merge that would read this source
    // waits for it (task-8.10 decision 1).
    composition?.presses.begin(owner);
    const outcome = await run.settled.finally(() => composition?.presses.end(owner));
    // A press that failed is what its slot's Retry sends again (task-11.8 decision 23); one
    // that asked for more access is what Allow sends again (phase-12 decision 16).
    const pressed = composition?.slots.get(owner);
    const escalated =
      handle.record.authority?.escalation === true && pressed?.escalation !== undefined;
    if (pressed && escalated) pressed.keptPress = message;
    else if (pressed && outcome !== 'cancelled') {
      if (outcome === 'completed') delete pressed.failedPress;
      else pressed.failedPress = message;
    }
    // The re-synthesis its answer calls for, on this turn — unless a merge is in the making,
    // which covers the press (task-8.10 decision 3): the walk runs once it is done.
    if (composition) await this.#owe(composition, {}, 'walk', sink);
    const state: TaskState =
      outcome === 'cancelled'
        ? CANCELED
        : outcome === 'completed' || escalated
          ? COMPLETED
          : FAILED;
    // A press that failed says so on its slot; the shell adds no words of its own (task-15.11
    // decision 31).
    bus.publish(finalStatus(ctx, state));
    // A press that asked for more access closes as the client was told, completed; its dispatch
    // stays failed with the request on it.
    void run.drained.then(() => turn.close(escalated ? 'completed' : outcome));
  }

  /**
   * A renderer function's answer — a `rendererFunctionResponse`, or an `error` naming the call —
   * delivered to the agent that called it (task-21.13 decisions 8 to 10): the call's id given back
   * as the agent wrote it, a new message in that agent's own conversation naming no task, with the
   * source's credential, capabilities and data model partition, through the AgentsPool as a press
   * is; what the agent replies relayed as that source's fragment and judged as any paint is. It
   * goes whatever else runs on the source, and is in flight for the merge until its dispatch
   * settles. An answer that cannot be delivered is journaled with its cause and draws nothing: the
   * fragment stays, no Retry keeps it, no sign-in is asked.
   */
  async #functionAnswerTurn(
    ctx: RequestContext,
    bus: ExecutionEventBus,
    turn: JournalTurn,
    answer: Turn & {kind: 'functionAnswer'},
  ): Promise<void> {
    const parsed = parseSurfaceId(answer.callId);
    if (!parsed) throw new Error(`a function's answer names no source: ${answer.callId}`);
    const owner = parsed.source;
    const composition = this.#compositions.get(ctx.contextId);
    composition?.partitions.applyRendererDataModel(rendererSurfaces(ctx.userMessage.metadata));
    const sink: Sink = {ctx, bus, turn};
    const message: Message = {
      ...ctx.userMessage,
      parts: ctx.userMessage.parts.map(part =>
        dataOf(part) === answer.part
          ? a2uiPart(unnamespaceAnswer(answer.part, parsed.surfaceId))
          : part,
      ),
      metadata: vendorMetadata(ctx.userMessage.metadata, owner),
    };
    const handle = this.#deps.pool.dispatch(owner, {
      clientContextId: ctx.contextId,
      clientTaskId: ctx.taskId,
      message,
    });
    const run = this.#pump(sink, undefined, handle, owner, {collapse: false, delivery: true});
    composition?.presses.begin(owner, 'answer');
    const outcome = await run.settled.finally(() => composition?.presses.end(owner, 'answer'));
    if (composition) await this.#owe(composition, {}, 'walk', sink);
    bus.publish(
      finalStatus(
        ctx,
        outcome === 'completed' ? COMPLETED : outcome === 'cancelled' ? CANCELED : FAILED,
      ),
    );
    void run.drained.then(() => turn.close(outcome));
  }

  /**
   * The reader's press on the composition (task 8.4), a task of its own beside the turn: Retry
   * re-dispatches one failed source, Include folds the late sources into the merge, Try again
   * makes a merge whose call failed; the close ends the composition (task 9.3); a step puts a
   * fragment's paint back on its partition and restores or walks the merged view's wiring
   * (task 9.4). Its stream carries
   * what the press causes and ends when that is done; the final is `completed` whenever the press
   * was handled, the outcome on the composition. A press the composition cannot take — no composition here,
   * a source not failed, nothing late, nothing to try again — is refused.
   */
  async #operationTurn(
    ctx: RequestContext,
    bus: ExecutionEventBus,
    turn: JournalTurn,
    operation: CompositionOperation,
  ): Promise<void> {
    const refuse = (reason: string): never => {
      turn.refused(reason);
      throw new Error(reason);
    };
    if (operation.kind === 'close') {
      const planned = this.#compositions.get(ctx.contextId);
      if (planned) turn.composition(planned.turnId);
      if (!this.#closeComposition(ctx.contextId)) return refuse('No such context.');
      bus.publish(finalStatus(ctx, COMPLETED));
      await turn.close('completed');
      return;
    }
    // A press on a composition whose layout is still written waits for the layout to be painted,
    // as what its sources send does (task-17.9 decision 5).
    const layout = this.#compositions.get(ctx.contextId)?.layoutPainted;
    if (layout) await layout;
    const state = this.#compositions.get(ctx.contextId);
    if (!state) return refuse('No such context.');
    if (state.retired.signal.aborted) return refuse('This context is closed.');
    turn.composition(state.turnId);
    const sink: Sink = {ctx, bus, turn, drains: [], pressed: ctx.userMessage.metadata};
    const merge = synthesisSlot(state);
    let work: (signal: AbortSignal) => Promise<unknown>;
    switch (operation.kind) {
      case 'retry': {
        // Retry, and the resume press after a sign-in (task-12.2 decision 9): a failed slot, one
        // needing sign-in or an update — Update ends in it (task-15.5 decision 9) — or one that
        // answered in words alone — the merge's line offers Retry to every source that did not
        // arrive (task-12.13 decision 35) — goes again; a request for more access sends its press
        // again.
        const source = operation.sources[0]!;
        const adding = state.adding.get(source);
        if (adding) {
          // An account added from the add-account tile: the tile lists it (task-12.13 decision 27).
          work = async () => {
            adding.accounts = addedAccounts(this.#deps.sources, source);
            this.#repaint([sink], state);
          };
          break;
        }
        const slot = state.slots.get(source);
        if (slot && source !== SHELL_SOURCE_ID && slot.escalation) {
          work = signal => this.#resumePress(sink, state, source, signal);
          break;
        }
        if (
          !slot ||
          source === SHELL_SOURCE_ID ||
          (slot.state !== 'failed' &&
            slot.state !== 'authority' &&
            slot.state !== 'update' &&
            slot.state !== 'collapsed')
        ) {
          return refuse(`${slot?.plan.name ?? source} has not failed.`);
        }
        work = signal => this.#retry(sink, state, source, signal);
        break;
      }
      case 'include': {
        const late = new Set(lateSources(state));
        const sources = operation.sources.filter(source => late.has(source));
        if (sources.length === 0) return refuse('No source is waiting to be included.');
        work = () => this.#owe(state, {joining: sources}, 'include', sink);
        break;
      }
      case 'tryAgain': {
        if (merge?.state === 'collapsed' && merge.collapse?.cause === 'unmade') {
          work = () => this.#owe(state, {make: true}, 'tryAgain', sink);
        } else if (state.synthesis && state.callFailed?.kind === 'update') {
          work = () => this.#owe(state, {walk: true}, 'tryAgain', sink);
        } else {
          return refuse('There is nothing to try again.');
        }
        break;
      }
      case 'step': {
        // The fragment stepped in its history (task-9.4 decision 6, task-10.9 decision 6):
        // refused when the source has not painted here, when it made no such paint, or when the
        // message carries no surface of the source — the partition would be left stale.
        const source = operation.sources[0]!;
        const slot = state.slots.get(source);
        const name = slot?.plan.name ?? source;
        const paints = state.history.paintsOf(source);
        if (!slot || source === SHELL_SOURCE_ID || !paints)
          return refuse(`${name} has not painted.`);
        const index = operation.step ?? 0;
        if (index >= paints.count) return refuse(`${name} has no paint ${index}.`);
        const surfaces = Object.fromEntries(
          Object.entries(rendererSurfaces(ctx.userMessage.metadata)).filter(
            ([surface]) => parseSurfaceId(surface)?.source === source,
          ),
        );
        if (Object.keys(surfaces).length === 0) return refuse('The step carries no paint.');
        work = () => this.#step(sink, state, source, index, surfaces);
        break;
      }
      case 'useAccount': {
        // An account pressed on the account choice (task-12.6 decision 6): the choice becomes
        // that account's slot, and the plan's request goes to it — no second plan.
        const source = operation.sources[0]!;
        if (!chooseAccount(state, this.#deps.sources, source)) {
          return refuse(`No account choice here offers ${source}.`);
        }
        work = signal => this.#useAccount(sink, state, source, signal);
        break;
      }
      case 'useApp': {
        // An app pressed on a gap's offer — Install, Show it here, or an install on the Store
        // page opened from the slot (task-15.4 decisions 9, 10): the gap becomes what the app
        // takes there, the offer's request going to it — no second plan.
        const appId = operation.sources[0]!;
        const words = operation.gap!;
        const gap = state.gaps.get(words);
        if (!gap) return refuse(`No gap here is '${words}'.`);
        if (gap.filled) return refuse(`'${words}' already shows an app.`);
        if (!gap.offers.some(offer => offer.appId === appId)) {
          return refuse(`'${words}' does not offer ${appId}.`);
        }
        const card = this.#deps.sources.installedCard(appId);
        if (!card) return refuse(`${appId} is not installed.`);
        const example = card.skills?.[0]?.examples?.[0];
        const fill = fillGap(state, this.#deps.sources, words, appId, {
          name: card.name,
          ...(example !== undefined ? {example} : {}),
        });
        if (!fill) return refuse(`${appId} already holds a slot here.`);
        work = signal => this.#useApp(sink, state, fill, signal);
        break;
      }
      case 'dismiss': {
        // Not now on a request for more access (task-12.2 decision 10): the press it held is
        // dropped, the fragment stays as it was, the chip goes.
        const source = operation.sources[0]!;
        const slot = state.slots.get(source);
        if (!slot?.escalation) return refuse('There is no request for more access to dismiss.');
        work = async () => {
          await this.#deps.journal.signIn({
            event: 'notNow',
            appId: parseSourceId(source)?.appId ?? source,
            source,
            scopes: slot.escalation?.keys ?? [],
          });
          delete slot.escalation;
          delete slot.keptPress;
          this.#repaint([sink], state);
        };
        break;
      }
    }
    const running: Operation = {
      taskId: ctx.taskId,
      controller: new AbortController(),
      journal: turn,
    };
    state.operations.add(running);
    try {
      await work(running.controller.signal);
    } finally {
      state.operations.delete(running);
    }
    const superseded = running.controller.signal.aborted;
    bus.publish(finalStatus(ctx, superseded ? CANCELED : COMPLETED));
    // The journal line closes when its dispatches end: an answer held past the cap is on it.
    void Promise.all(sink.drains ?? []).then(() =>
      turn.close(superseded ? 'cancelled' : 'completed'),
    );
  }

  /**
   * A fragment stepped back or forward in its history (SPEC §6.5, task-9.4 decisions 2–5): the
   * source's partition becomes the paint the client now shows; when the combination of paints
   * it landed on was seen, the wiring accepted over it is restored — the live synthesis and the
   * merge's set, less a source failed since — with no call; a combination never seen is covered
   * by a wiring remembered over fewer sources, restored the same way, the sources that painted
   * since left late for Include (task-9.9 decision 16), the merge slot repainted when what waits
   * changed or a merge the Synthesizer declined comes back with the view (task-16.11); then,
   * once no further step has come for the quiet (task-10.9 decision 7), the IntegrityChecker's
   * walk runs over the restored state, free, and the Synthesizer is called
   * only if it fires, the outcome filed under the combination. A step inside the quiet abandons
   * the walk before it starts, as one arriving while it runs abandons it there: the combination
   * it would walk is no longer on screen (task-9.9 decision 17). Nothing is painted on a silent
   * walk: the client restored its own paint and wiring. The paint the fragment already shows is
   * a no-op past the partition write.
   */
  async #step(
    sink: Sink,
    state: CompositionState,
    source: string,
    index: number,
    surfaces: Record<string, unknown>,
  ): Promise<void> {
    state.stepQuiet?.abort();
    state.stepWalk?.abort();
    state.history.stepTo(source, index);
    state.partitions.replace(source, surfaces);
    // Read as the step made it: a later step may move the combination while this one waits.
    const combination = state.history.combination();
    const seen = state.history.recall();
    const covering = seen ? undefined : state.history.recallCovering();
    const remembered = seen ?? covering?.remembered;
    const lateBefore = lateSources(state).join();
    if (remembered) {
      state.synthesis = remembered.synthesis;
      state.merged = new Set(
        [...remembered.merged].filter(id => !outOfTheMerge(state.slots.get(id)?.state)),
      );
      // The failure said beside the view was the last call's; the restored view is not it.
      const failed = state.callFailed !== undefined;
      delete state.callFailed;
      // A merge the Synthesizer declined or couldn't make over another combination comes back
      // with the view restored, as an accept brings it back; a collapse the sources' state made
      // stands (task-16.11).
      const merge = synthesisSlot(state);
      const back =
        merge?.state === 'collapsed' &&
        (merge.declined !== undefined || merge.collapse?.cause === 'unmade');
      if (back) {
        merge.state = 'pending';
        delete merge.declined;
        delete merge.collapse;
        state.mergedView = {outcome: 'synthesized'};
      }
      if (back || failed || lateSources(state).join() !== lateBefore) this.#repaint([sink], state);
    }
    const late = covering ? lateSources(state).filter(id => covering.since.includes(id)) : [];
    const quiet = new AbortController();
    state.stepQuiet = quiet;
    const quietEnded = await this.#quiet(AbortSignal.any([quiet.signal, state.retired.signal]));
    if (state.stepQuiet === quiet) delete state.stepQuiet;
    const end = quietEnded ? await this.#owe(state, {}, 'step', sink) : 'abandoned';
    const walk = end === 'none' ? 'silent' : end;
    const how = seen ? 'seen' : covering ? `covered, ${late.join(', ') || 'none'} late` : 'unseen';
    logLine(`↶ ${source} task=${sink.ctx.taskId} paint ${index} (${how}, walk ${walk})`);
    sink.turn.step({
      combination,
      seen: seen !== undefined,
      ...(late.length > 0 ? {late} : {}),
      walk,
    });
  }

  /** Waits out the step quiet: true when it ran its length, false when `signal` cut it short. */
  #quiet(signal: AbortSignal): Promise<boolean> {
    if (signal.aborted) return Promise.resolve(false);
    return new Promise(resolve => {
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', cut);
        resolve(true);
      }, this.#deps.stepQuietMs);
      const cut = () => {
        clearTimeout(timer);
        resolve(false);
      };
      signal.addEventListener('abort', cut, {once: true});
    });
  }

  /**
   * Retry (task-8.4 decisions 4–8): the failure tile gives way to the pending slot at once; an
   * answer held past the hard cap is drawn, otherwise the press that failed goes again (task-11.8
   * decision 23), or else the plan's request — racing a dispatch still running past its cap.
   * Before the merge is decided the source rejoins the pack and the first merge takes it; after,
   * its arrival is folded in with no second press, or brings a collapsed merge back.
   */
  async #retry(
    sink: Sink,
    state: CompositionState,
    source: string,
    signal: AbortSignal,
  ): Promise<void> {
    const slot = state.slots.get(source)!;
    const merge = synthesisSlot(state);
    const pack = !state.mergeDecided && state.trigger !== undefined;
    const fromUpdate = slot.state === 'update';
    // A Retry from the tile of an app the platform could not reach, or whose live card was signed
    // and refused (task-20.7 decision 10), judges the app as it is now.
    const fromCard =
      slot.state === 'failed' &&
      (slot.failure?.cause === 'interface' || slot.failure?.cause === 'unconfirmed');
    // Resent from the update tile, the slot keeps its line until the answer lands; filled from an
    // offer by `useApp`, the offer it came from; from any other state, nothing (task-15.8 decision
    // 2).
    if (slot.state === 'update' && slot.update) slot.keeps = {update: slot.update};
    else if (!(slot.state === 'pending' && slot.keeps && 'gap' in slot.keeps)) delete slot.keeps;
    slot.state = 'pending';
    delete slot.failure;
    delete slot.authority;
    delete slot.update;
    if (pack) state.trigger!.unsettle(source);
    // A collapsed merge this arrival can bring back waits on it, in the client's words.
    const bringsBack =
      merge?.state === 'collapsed' &&
      (merge.collapse?.cause !== 'home' || merge.plan.join?.home === source);
    if (bringsBack) state.retrying.add(source);
    this.#repaint([sink], state);

    // Judged afresh: the app's live card as it is now, not the one the run last fetched — an agent
    // moved back to what the Store holds is called (task-16.11), and so is one that lists an
    // interface the platform speaks again (task-20.3 decision 13) and one whose card passes again.
    if (fromUpdate || fromCard) {
      await this.#deps.updates?.refetched(parseSourceId(source)?.appId ?? source);
    }
    state.redispatching.add(source);
    const arrived = await this.#redispatch(sink, state, source, signal).finally(() =>
      state.redispatching.delete(source),
    );
    const wasRetrying = state.retrying.delete(source);
    if (pack) state.trigger?.settle(source);
    if (signal.aborted) return;
    if (!arrived) {
      if (wasRetrying) this.#repaint([sink], state);
      return;
    }
    if (!merge || !state.mergeDecided) return;
    await this.#owe(state, {joining: [source]}, 'retry', sink);
  }

  /**
   * The retried source's answer: the one held past the hard cap, drawn at once; else the press
   * that failed, sent again (task-11.8 decision 23), or the plan's request, dispatched again
   * under its own cap. While a dispatch past its cap still runs, the
   * two race (task-8.4 decision 5): the first to arrive holding a surface is drawn whole and the
   * other cancelled; the slot follows the re-dispatch, so its failure brings the tile back while
   * the original runs on, an answer from it held for the next Retry. True when the source arrived.
   */
  async #redispatch(
    sink: Sink,
    state: CompositionState,
    source: string,
    signal: AbortSignal,
  ): Promise<boolean> {
    const slot = state.slots.get(source)!;
    if (slot.held) return this.#draw(sink, state, source, slot.held);
    const original = slot.running;
    // A press made on a surface drawn in a catalog its app no longer paints in — an update
    // dropped it — is not sent again: the plan's request goes, painted afresh (task-15.11 decision
    // 41).
    const pressedOn = slot.failedPress && pressedSurface(slot.failedPress);
    if (
      pressedOn !== undefined &&
      this.#deps.pool.drawnInDropped(sink.ctx.contextId, source, pressedOn)
    ) {
      delete slot.failedPress;
    }
    const message: Message = slot.failedPress
      ? {...slot.failedPress, messageId: randomUUID()}
      : textRequest(
          requestWords(slot.plan.request, sink.pressed, state.requestMetadata),
          vendorMetadata(state.requestMetadata, source),
        );
    const handle = this.#deps.pool.dispatch(source, {
      clientContextId: sink.ctx.contextId,
      clientTaskId: sink.ctx.taskId,
      message,
    });
    const lost = new AbortController();
    const abort = () => lost.abort();
    signal.addEventListener('abort', abort, {once: true});
    const run = this.#pump(sink, state, handle, source, {
      collapse: true,
      signal: lost.signal,
      buffer: original !== undefined,
      folding: true,
    });
    sink.drains?.push(run.drained);
    type Winner = {retry: DispatchOutcome} | {original: HeldAnswer};
    const contenders: Promise<Winner>[] = [run.settled.then(outcome => ({retry: outcome}))];
    let race: ((held: HeldAnswer) => void) | undefined;
    if (original) {
      contenders.push(
        new Promise<HeldAnswer>(resolve => {
          race = resolve;
          slot.race = resolve;
        }).then(held => ({original: held})),
      );
    }
    const winner = await Promise.race(contenders);
    if (race && slot.race === race) delete slot.race;
    // The re-dispatch may listen past its cap after the race is decided: it stays the
    // composition's to end until it drains, so the close cancels it too (task 8.7).
    void run.drained.finally(() => signal.removeEventListener('abort', abort));
    if ('original' in winner) {
      handle.record.race = 'lost';
      lost.abort();
      handle.cancel();
      return this.#draw(sink, state, source, winner.original, 'won');
    }
    const arrived = winner.retry === 'completed' && state.arrived.has(source);
    if (winner.retry === 'completed') delete slot.failedPress;
    if (arrived && original && slot.running === original) {
      handle.record.race = 'won';
      original.record.race = 'lost';
      original.cancel();
    }
    return arrived;
  }

  /** An answer held past the hard cap drawn on the Retry's stream (task-8.4 decision 4). */
  #draw(
    sink: Sink,
    state: CompositionState,
    source: string,
    held: HeldAnswer,
    race?: 'won',
  ): boolean {
    const slot = state.slots.get(source);
    if (slot?.held === held) delete slot.held;
    let touches = emptyTouches();
    for (const event of held.events) {
      const moved = retask(event, sink.ctx.taskId);
      touches = mergeTouches(touches, touchesOf(moved));
      state.partitions.apply(moved);
      state.history.observe(moved);
      sink.bus.publish(moved);
    }
    sink.turn.surfaces(touches);
    held.record.drawnAt = new Date().toISOString();
    if (race) held.record.race = race;
    sink.turn.dispatched({...held.record});
    logLine(`▶ ${source} task=${sink.ctx.taskId} held answer drawn`);
    if (!state.partitions.holdsSurfaceOf(source)) return false;
    if (state.mergeDecided && synthesisSlot(state)) state.folding.add(source);
    state.arrived.add(source);
    return true;
  }

  /**
   * Owes the merge a call (task-8.4 decision 7): the sources a press folds in, a merge made
   * afresh, or a walk. Made at once when no merge is in the making; otherwise everything owed
   * when it lands is made as one call. A press's work paints the working sentence from here.
   * Settles when the call it was made in is done.
   */
  #owe(
    state: CompositionState,
    what: {joining?: readonly string[]; make?: boolean; walk?: boolean},
    kind: OwedPress['kind'],
    sink: Sink,
  ): Promise<SynthesisEnd> {
    if (state.retired.signal.aborted) return Promise.resolve('none');
    const owed = (state.owed ??= {joining: new Set(), make: false, walk: false, presses: []});
    for (const source of what.joining ?? []) {
      owed.joining.add(source);
      state.folding.add(source);
    }
    owed.make ||= what.make === true;
    owed.walk ||= what.walk === true;
    // A step's call is on its own stream, as an action's walk is: no working sentence for it.
    const pressed = kind !== 'walk' && kind !== 'step';
    if (pressed) state.pressWork++;
    const done = new Promise<SynthesisEnd>(resolve => owed.presses.push({kind, sink, resolve}));
    if (pressed) this.#repaint([sink], state);
    this.#kick(state);
    return done;
  }

  /** Starts the call for what is owed, unless a merge is in the making. */
  #kick(state: CompositionState): void {
    if (state.making || !state.owed) return;
    const owed = state.owed;
    state.owed = undefined;
    const settle = (end: SynthesisEnd) => {
      for (const press of owed.presses) press.resolve(end);
    };
    if (state.retired.signal.aborted) return settle('none');
    void this.#making(state, () => this.#runOwed(state, owed)).then(settle, () => settle('none'));
  }

  /** Runs `make` as the composition's one merge in the making; then what is owed. */
  #making<T>(state: CompositionState, make: () => Promise<T>): Promise<T> {
    const held: {making?: Promise<void>} = {};
    const result = make().finally(() => {
      if (state.making === held.making) state.making = undefined;
      this.#kick(state);
    });
    held.making = result.then(
      () => undefined,
      () => undefined,
    );
    state.making = held.making;
    return result;
  }

  /**
   * One call for everything owed (task-8.4 decisions 7–9, 12): over a landed view, the sources
   * joining it and the walk — a re-synthesis; over a collapsed merge, the merge made afresh over
   * every arrived source, once it can be. Its outcome goes to every stream that owed it.
   */
  async #runOwed(state: CompositionState, owed: Owed): Promise<SynthesisEnd> {
    const sinks = [...new Map(owed.presses.map(({sink}) => [sink.ctx.taskId, sink])).values()];
    // A step names the release like a press does, but its call is no press work (task 9.4).
    const named = owed.presses.filter(({kind}) => kind !== 'walk');
    const pressed = named.filter(({kind}) => kind !== 'step');
    const by: SynthesisRelease = named[0]?.kind ?? 'walk';
    // A walk only steps owe is for the combination on screen: the next step abandons it.
    const stepped =
      named.length > 0 && named.every(({kind}) => kind === 'step') && !owed.walk
        ? new AbortController()
        : undefined;
    if (stepped) state.stepWalk = stepped;
    const signal = stepped
      ? AbortSignal.any([state.retired.signal, stepped.signal])
      : state.retired.signal;
    let end: SynthesisEnd = 'none';
    try {
      const slot = synthesisSlot(state);
      if (!slot || signal.aborted) return end;
      const joining = inSlotOrder(state, owed.joining).filter(
        source => state.arrived.has(source) && !state.merged.has(source),
      );
      if (state.synthesis) {
        const at = named.length > 0 ? Date.now() : (state.lastSettledAt ?? Date.now());
        end = await this.#synthesize(sinks, state, {kind: 'again', by, at, joining, signal});
        if (end === 'none' && owed.walk) delete state.callFailed;
        // A walk that found nothing: the live wiring holds over this combination of steps
        // too, so it is remembered there without a call (task-9.4 decision 4).
        if (end === 'none' && !signal.aborted && state.synthesis) {
          state.history.remember({synthesis: state.synthesis, merged: state.merged});
        }
      } else if (slot.state === 'collapsed' && (owed.make || joining.length > 0)) {
        if (!mergePossible(state.arrived, slot.plan.join?.home ?? undefined)) {
          // Still too few: the line names who answered now (task-12.13 decision 34).
          if (slot.collapse?.cause === 'few')
            slot.collapse = this.#fewCollapse(state, state.arrived);
          return end;
        }
        end = await this.#synthesize(sinks, state, {kind: 'make', by, at: Date.now(), signal});
      }
    } finally {
      for (const source of owed.joining) state.folding.delete(source);
      state.pressWork -= pressed.length;
      if (state.stepWalk === stepped) delete state.stepWalk;
      if (!signal.aborted && (pressed.length > 0 || end === 'kept' || owed.walk)) {
        this.#repaint(sinks, state);
      }
    }
    return stepped?.signal.aborted && !state.retired.signal.aborted ? 'abandoned' : end;
  }

  /**
   * SPEC §5 t6–t7: the second model call, over the sources the run names — what arrived by the
   * time it is made, or the merge's own set and the sources joining it on a re-synthesis — each
   * other dispatched source named as missing with its state, its columns kept. Fewer than two ⇒
   * no call, the slot collapses (§5.1). A decline collapses it too; a malformed output or a
   * model failure collapses a merge made afresh, each with its line (task-8.3 decision 9), and
   * leaves a landed view as it was, the failure said beside it (task-8.4 decision 3). Otherwise
   * the accepted document's derived model and sorts are sent to the client, the partitions it
   * ran over snapshotted, the merge's set made those sources, and the model's tree painted into
   * the synthesis slot (nothing else moves). A re-synthesis is the same call handed the live
   * document, the sources joining it and the account of what broke, walked afresh each time it
   * is made; the journal records the whole conversation (task-5.4 decision 7). Quiescence
   * (task-8.10 decisions 1–2): it is made only once no source it would read has a press in
   * flight, and lands only once none it read has; a press whose answer changed what a source it
   * read holds throws it away — the call aborted — and it is made again. A composition closed
   * meanwhile, or a merge collapsed under it, paints nothing.
   *
   * The turn's first synthesis is drawn into its reserved slot as the model writes it (task
   * 17.10): its tree painted once the tree and the sorts have passed, the payload beside it marked
   * partial, then each row and each member that passes on an event of its own; the document as
   * accepted lands whole after them — the payload alone over the tree that streamed, a retry's
   * tree in one step over the half-drawn one (decisions 1, 6). Every re-synthesis, and a first
   * synthesis made again after being thrown away, lands whole (decisions 7, 8). A half-drawn view
   * that lands nothing — a second failure, a model error, a collapse under it — is taken down with
   * the collapse (decisions 6, 8).
   */
  async #synthesize(
    sinks: readonly Sink[],
    state: CompositionState,
    run: SynthesisRun,
  ): Promise<SynthesisEnd> {
    const slot = synthesisSlot(state);
    if (!slot) return 'none';
    const fresh = run.kind !== 'again';
    const {signal} = run;
    const collapses = state.collapses;
    const gone = () => signal.aborted || state.collapses !== collapses;
    const deadAir = () => Date.now() - run.at;
    const waited: PressWait[] = [];
    const thrownAway: {changed: string[]; at: string}[] = [];
    /** The tree on the client while the first synthesis streams (task 17.10), until it lands. */
    let streamed: {tree: Synthesis['tree']} | undefined;
    let firstRowMs: number | undefined;
    const firstRow = (): Partial<SynthesisRecord> => (firstRowMs !== undefined ? {firstRowMs} : {});
    /** The half-drawn view taken down (decisions 6, 8); nothing when the composition is closed. */
    const takeDown = () => {
      if (!streamed || signal.aborted) return;
      streamed = undefined;
      logLine(`merge task=${sinks[0]?.ctx.taskId} half-drawn view taken down`);
      for (const sink of sinks) {
        const event = synthesisTakeDown(sink.ctx);
        sink.bus.publish(event);
        sink.turn.surfaces(touchesOf(event));
      }
    };
    const leave = (): SynthesisEnd => {
      takeDown();
      return 'none';
    };
    const joiningNow = () =>
      run.kind === 'again'
        ? run.joining.filter(source => state.arrived.has(source) && !state.merged.has(source))
        : [];
    const within = (): ReadonlySet<string> =>
      fresh ? state.arrived : new Set([...state.merged, ...joiningNow()]);
    const journal = (record: SynthesisRecord) => {
      for (const sink of sinks) sink.turn.synthesis(record);
    };

    for (;;) {
      waited.push(...(await state.presses.quiet(within, signal)));
      if (gone()) return leave();
      const joined = joiningNow();
      const again = fresh ? undefined : this.#walk(state);
      if (!fresh && !again && joined.length === 0) {
        if (thrownAway.length > 0) journal({outcome: 'thrown-away', attempts: [], ...quiescence()});
        return 'none';
      }
      const over = new Set(within());
      const missing = this.#missing(state, over);
      const installed = this.#installedFromOffers(state, over);
      const context: Partial<SynthesisRecord> = {
        release: {by: run.by, at: new Date(run.at).toISOString()},
        sources: [...over],
        ...(joined.length > 0 ? {joined} : {}),
        ...(missing.length > 0
          ? {missing: missing.map(({source, state: at}) => ({source, state: at}))}
          : {}),
        ...(again ? {changes: again.changes} : {}),
      };
      const collapse = (
        outcome: 'declined' | 'malformed' | 'skipped' | 'failed',
        reason: string | undefined,
        attempts: {text: string; errors: string[]}[],
        measure: SynthesisMeasure = {},
      ): SynthesisEnd => {
        // A decline is the Synthesizer's own judgment in its own words, said once: on the
        // collapsed slot the repaint carries (task 8.5).
        this.#collapseMerge(
          sinks,
          state,
          outcome === 'declined'
            ? {declined: reason ?? ''}
            : {
                collapse:
                  outcome === 'skipped' ? this.#fewCollapse(state, over) : {cause: 'unmade'},
              },
          {
            outcome,
            ...(reason ? {reason} : {}),
            collapse:
              outcome === 'declined' ? 'declined' : outcome === 'skipped' ? 'few' : 'unmade',
            attempts,
            ...context,
            ...quiescence(),
            deadAirMs: deadAir(),
            ...firstRow(),
            ...synthesisMeasure(measure),
          },
          over,
        );
        // The line first, then the half-drawn view goes: nothing of the skeleton shows between.
        takeDown();
        return 'collapsed';
      };
      // A re-synthesis that failed leaves the landed view as it was, the failure said beside it
      // (task-8.4 decision 3): the sources it folded in stay out, late again.
      const keep = (
        outcome: 'malformed' | 'failed',
        reason: string | undefined,
        attempts: {text: string; errors: string[]}[],
        measure: SynthesisMeasure = {},
      ): SynthesisEnd => {
        state.callFailed = {kind: joined.length > 0 ? 'include' : 'update', sources: joined};
        logLine(`merge task=${sinks[0]?.ctx.taskId} kept (${outcome})`);
        journal({
          outcome,
          ...(reason ? {reason} : {}),
          kept: true,
          attempts,
          ...context,
          ...quiescence(),
          deadAirMs: deadAir(),
          ...synthesisMeasure(measure),
        });
        return 'kept';
      };

      if (over.size < 2) return collapse('skipped', `${over.size} source(s) arrived`, []);

      const view = state.partitions.view(over);
      const sources = view.entries().flatMap(([surface, data]) => {
        const source = parseSurfaceId(surface)?.source;
        if (!source) return [];
        return [{surface, source, name: this.#deps.sources.name(source), data}];
      });

      // What the sources it reads hold as the call starts: a press answered with other data
      // throws this one away, the call aborted at once (task-8.10 decision 2).
      const snapshot = state.partitions.snapshot(over);
      const call = new AbortController();
      const endCall = () => call.abort();
      signal.addEventListener('abort', endCall, {once: true});
      let changed: string[] = [];
      const stopWatching = state.presses.onEnd(source => {
        if (!over.has(source) || changed.length > 0) return;
        changed = state.partitions.changedSince(snapshot, over);
        if (changed.length > 0) call.abort();
      });
      // A source this call reads, reported undrawable meanwhile, has left the set: the call is
      // thrown away and made again without it (task-8.7 decision 25, amending 8.10 decision 5).
      let left: string[] = [];
      state.left = source => {
        if (!over.has(source) || left.length > 0) return;
        left = [source];
        call.abort();
      };
      // Only the turn's first synthesis streams, and only the first time it is made (task-17.10
      // decisions 7, 8): each piece painted into the reserved slot as it passes, the tree with the
      // first, the payload alone after it; a piece after the call was thrown away paints nothing.
      const stream: SynthesisStream | undefined =
        run.kind === 'first' && thrownAway.length === 0
          ? {
              piece: piece => {
                if (gone() || call.signal.aborted) return;
                const first = streamed === undefined;
                streamed = {tree: piece.tree};
                if (piece.kind === 'row' && firstRowMs === undefined) {
                  firstRowMs = deadAir();
                  logLine(`merge task=${sinks[0]?.ctx.taskId} first row painted ${firstRowMs} ms`);
                }
                for (const sink of sinks) {
                  const paint = synthesisEnvelope(
                    sink.ctx,
                    first ? synthesisParts(piece.tree) : [],
                    piece.payload,
                  );
                  sink.bus.publish(paint);
                  if (first) sink.turn.surfaces(touchesOf(paint));
                }
              },
            }
          : undefined;
      let outcome;
      let error: unknown;
      try {
        outcome = await this.#deps.synthesizer.synthesize(
          {
            utterance: state.utterance,
            request: slot.plan.request,
            ...(slot.plan.columns ? {columns: slot.plan.columns} : {}),
            ...(slot.plan.columnSources ? {columnSources: slot.plan.columnSources} : {}),
            sources,
            ...(missing.length > 0 ? {missing} : {}),
            ...(!fresh && state.synthesis ? {previous: state.synthesis.document} : {}),
            ...(again ? {changes: again.changes} : {}),
            ...(joined.length > 0
              ? {
                  joined: joined.map(source => ({source, name: this.#deps.sources.name(source)})),
                }
              : {}),
            ...(installed.length > 0 ? {installed} : {}),
          },
          view,
          call.signal,
          {origin: run.at, task: sinks[0]?.ctx.taskId},
          stream,
        );
      } catch (err) {
        error = err;
      }
      // Never lands before a press on a source it read is answered (task-8.10 decision 2).
      waited.push(...(await state.presses.quiet(() => over, signal)));
      stopWatching();
      state.left = undefined;
      signal.removeEventListener('abort', endCall);
      if (gone()) return leave();
      if (left.length === 0) left = [...over].filter(source => !within().has(source));
      if (left.length > 0) {
        thrownAway.push({changed: left, at: new Date().toISOString()});
        logLine(`merge task=${sinks[0]?.ctx.taskId} thrown away (${left.join(', ')} left)`);
        continue;
      }
      if (changed.length === 0) changed = state.partitions.changedSince(snapshot, over);
      if (changed.length > 0) {
        thrownAway.push({changed, at: new Date().toISOString()});
        logLine(`merge task=${sinks[0]?.ctx.taskId} thrown away (${changed.join(', ')} changed)`);
        continue;
      }
      if (!outcome) {
        const reason = error instanceof Error ? error.message : String(error);
        return fresh ? collapse('failed', reason, []) : keep('failed', reason, []);
      }
      if (outcome.kind === 'declined') {
        return collapse('declined', outcome.reason, outcome.attempts, outcome);
      }
      if (outcome.kind === 'malformed') {
        const last = outcome.attempts.at(-1);
        const reason = last?.errors.join('; ');
        return fresh
          ? collapse('malformed', reason, outcome.attempts, outcome)
          : keep('malformed', reason, outcome.attempts, outcome);
      }

      const {document} = outcome;
      const payload: SynthesisPayload = {dataModel: document.dataModel, sorts: document.sorts};
      // The key sets at accept: every array this document or an earlier one of the composition
      // selects into by key (task-7.6 decision 14).
      const watch = watchOf(payload, view, state.synthesis?.watch);
      // What every surface of the set holds now: a source this document reads nothing from
      // fires the next re-synthesis by holding something else (task-7.9).
      state.synthesis = {document, payload, watch, seen: seenOf(view)};
      // A source that failed while it was made leaves the merge as it would once landed
      // (task-8.10 decision 5).
      state.merged = new Set(
        [...over].filter(source => !outOfTheMerge(state.slots.get(source)?.state)),
      );
      // Remembered under the combination of steps it was accepted over (task-9.4 decision 4).
      state.history.remember({synthesis: state.synthesis, merged: state.merged});
      state.mergedView = {outcome: 'synthesized'};
      delete state.callFailed;
      // A collapsed merge brought back takes its place only now (task-8.4 decision 8).
      if (slot.state === 'collapsed') {
        slot.state = 'pending';
        delete slot.declined;
        delete slot.collapse;
      }
      state.retrying.clear();
      // The document as accepted lands whole (task-17.10 decisions 1, 6): over the tree that
      // streamed, the payload alone; otherwise the tree painted, replacing what is there.
      const overStreamed = streamed !== undefined && sameJson(streamed.tree, document.tree);
      streamed = undefined;
      for (const sink of sinks) {
        const paint = synthesisEnvelope(
          sink.ctx,
          overStreamed ? [] : synthesisParts(document.tree),
          payload,
        );
        sink.bus.publish(paint);
        if (!overStreamed) sink.turn.surfaces(touchesOf(paint));
      }
      // The merge's own set and the late sources, painted for the client's lines; a press's
      // call repaints once its work is done.
      if (run.kind === 'first') this.#repaint(sinks, state);
      journal({
        outcome: 'synthesized',
        synthesizeDataModel: document,
        note: document.note,
        attempts: outcome.attempts,
        ...context,
        ...quiescence(),
        deadAirMs: deadAir(),
        ...firstRow(),
        ...synthesisMeasure(outcome),
      });
      return 'landed';
    }

    function quiescence(): Partial<SynthesisRecord> {
      return {
        ...(waited.length > 0 ? {waited} : {}),
        ...(thrownAway.length > 0 ? {thrownAway} : {}),
      };
    }
  }

  /**
   * Tier 2, the IntegrityChecker's walk over the merge's own source set (task-8.3 decision 11):
   * a ref that stopped resolving, a key that appeared in a watched array or a source of the set
   * painting again reopens the merged view — what broke, or nothing when nothing did; a fact that
   * stopped holding rides along. A source that arrived after the merge is not in the set: only
   * Include or Retry brings it in.
   */
  #walk(state: CompositionState): {previous: Synthesis; changes: ChangeAccount} | undefined {
    if (!state.synthesis) return undefined;
    const {payload, document, watch, seen} = state.synthesis;
    const changes = changeAccount(payload, state.partitions.view(state.merged), watch, seen);
    return firesResynthesis(changes) ? {previous: document, changes} : undefined;
  }

  /**
   * The apps a synthesis over `over` takes in that were installed from this question's offers
   * (task 23.10), each with the gap it filled: no planned column names them (task-15.4 decision 7).
   */
  #installedFromOffers(state: CompositionState, over: ReadonlySet<string>): InstalledSource[] {
    return [...state.gaps.values()].flatMap(({words, filled}) =>
      filled?.kind === 'source' && over.has(filled.source)
        ? [{source: filled.source, name: this.#deps.sources.name(filled.source), gap: words}]
        : [],
    );
  }

  /** The dispatched sources a synthesis over `over` runs without, each with where it stands. */
  #missing(state: CompositionState, over: ReadonlySet<string>): MissingSource[] {
    return [...state.slots.values()]
      .filter(({plan}) => plan.source !== SHELL_SOURCE_ID && !over.has(plan.source))
      .map(({plan, state: slotState}) => ({
        source: plan.source,
        name: plan.name,
        state:
          slotState === 'failed'
            ? 'failed'
            : slotState === 'authority'
              ? 'signedOut'
              : slotState === 'update'
                ? 'needsUpdate'
                : state.arrived.has(plan.source)
                  ? 'arrived'
                  : 'loading',
      }));
  }

  /**
   * Too few arrived: the ones that did, by name, and the ones that did not, by id — the
   * line's Retry all covers them (task-8.7 decision 24) — each in slot order.
   */
  #fewCollapse(state: CompositionState, arrived: ReadonlySet<string>): SlotCollapse {
    const vendors = [...state.slots.values()].filter(({plan}) => plan.source !== SHELL_SOURCE_ID);
    return {
      cause: 'few',
      answered: vendors.filter(({plan}) => arrived.has(plan.source)).map(({plan}) => plan.name),
      failed: vendors.filter(({plan}) => !arrived.has(plan.source)).map(({plan}) => plan.source),
    };
  }

  /**
   * A source leaves what arrived under a merge already too few: the line names who answered now
   * (task-15.11 decision 34).
   */
  #recountFew(state: CompositionState): void {
    const merge = synthesisSlot(state);
    if (merge?.state === 'collapsed' && merge.collapse?.cause === 'few') {
      merge.collapse = this.#fewCollapse(state, state.arrived);
    }
  }

  /**
   * The merge slot collapses (task-8.3 decisions 8, 9): its one line — the decline's reason, or
   * the cause the shell words — painted on it, the journal told why. A declined merge, or one
   * that couldn't be made, keeps the sources it was made over: a source arriving after it waits
   * for Include (task-8.4 decision 9). Any other collapse empties the merge's set.
   */
  #collapseMerge(
    sinks: readonly Sink[],
    state: CompositionState,
    why: {declined: string} | {collapse: SlotCollapse},
    record: SynthesisRecord,
    over?: ReadonlySet<string>,
  ): void {
    const slot = synthesisSlot(state);
    if (!slot) return;
    state.mergeDecided = true;
    state.collapses++;
    state.synthesis = undefined;
    const kept = 'declined' in why || why.collapse.cause === 'unmade';
    state.merged = new Set(kept ? (over ?? []) : []);
    delete state.callFailed;
    state.mergedView = {outcome: record.outcome, ...(record.reason ? {reason: record.reason} : {})};
    if ('declined' in why) {
      slot.declined = why.declined;
      delete slot.collapse;
    } else {
      slot.collapse = why.collapse;
      delete slot.declined;
    }
    slot.state = 'collapsed';
    logLine(`merge task=${sinks[0]?.ctx.taskId} collapsed (${record.collapse ?? record.outcome})`);
    this.#repaint(sinks, state);
    for (const sink of sinks) sink.turn.synthesis(record);
  }

  /** The shell surface repainted from the composition's state, on each stream. */
  #repaint(sinks: readonly Sink[], state: CompositionState): void {
    for (const sink of sinks) sink.bus.publish(shellEnvelope(sink.ctx, shellRepaintParts(state)));
  }

  /**
   * A shell action reported by the client (task-6.5 decisions 5–6): the client already opened
   * the page; the hub's part is the journal entry, which `open` wrote from the message. Only the
   * closed set is an intent worth recording — any other name on a shell surface is a client
   * bug, and the turn fails saying so.
   */
  #shellActionTurn(action: Turn & {kind: 'action'}): void {
    const name = (action.part.action as {name?: unknown}).name;
    if (!SHELL_ACTIONS.includes(name as (typeof SHELL_ACTIONS)[number])) {
      throw new Error(`unknown shell action: ${String(name)}`);
    }
  }

  /**
   * A paint the client could not draw (task-8.3 decision 7): the source's slot fails `invalid`
   * and its data leaves the merge, with no model call — a home source takes the merge down with
   * it. A paint whose catalog the client could not load fails it `load`, carrying the catalog id
   * (task-11.5 decision 4). The merged view's own payload failing leaves the shell slot's quiet
   * line.
   */
  #clientErrorTurn(sink: Sink, error: Turn & {kind: 'clientError'}): void {
    const parsed = parseSurfaceId(error.surfaceId);
    const state = this.#compositions.get(sink.ctx.contextId);
    const slot = parsed && state?.slots.get(parsed.source);
    if (!state || !slot || slot.state === 'failed') return;
    if (parsed.source === SHELL_SOURCE_ID) {
      slot.state = 'failed';
      this.#repaint([sink], state);
      return;
    }
    this.#failSlot(
      sink,
      state,
      parsed.source,
      error.catalogId !== undefined
        ? {cause: 'load', catalogId: error.catalogId}
        : {cause: 'invalid'},
    );
    state.left?.(parsed.source);
    state.reevaluate?.();
  }

  /**
   * A vendor slot fails (task-8.3 decisions 5, 7, 8): its cause and the vendor's words painted
   * on it, its data out of the merge — not arrived, out of the merge's set — and, under a join,
   * the merge collapsed at once when it was the home source.
   */
  #failSlot(sink: Sink, state: CompositionState, source: string, failure: SlotFailure): void {
    state.arrived.delete(source);
    state.merged.delete(source);
    const slot = state.slots.get(source);
    if (!slot) return;
    slot.state = 'failed';
    slot.failure = failure;
    this.#recountFew(state);
    this.#repaint([sink], state);
    const merge = synthesisSlot(state);
    if (merge && merge.state !== 'collapsed' && merge.plan.join?.home === source) {
      this.#collapseMerge(
        [sink],
        state,
        {collapse: homeCollapse(state, source)},
        {outcome: 'home', collapse: 'home', attempts: []},
      );
    }
  }

  /**
   * A dispatch that needed authority (task 12.5): a request for more access on a slot showing its
   * fragment waits on the attribution row, the fragment kept (phase-12 decision 16); otherwise —
   * before any paint, a 401 the vault could not answer, a card it cannot meet — the slot takes the
   * authority tile, out of the merge like a failed source (decision 18).
   */
  #settleAuthority(
    sink: Sink,
    state: CompositionState,
    source: string,
    authority: AuthorityNeed & {escalation?: boolean},
  ): void {
    const slot = state.slots.get(source);
    if (!slot) return;
    if (
      authority.escalation &&
      authority.cause === 'signIn' &&
      authority.words.length > 0 &&
      state.partitions.holdsSurfaceOf(source)
    ) {
      slot.escalation = {scheme: authority.scheme, keys: authority.keys, words: authority.words};
      this.#repaint([sink], state);
      return;
    }
    state.arrived.delete(source);
    state.merged.delete(source);
    // A request for more access before any paint: the tile asks for it (task-12.13 decision 50).
    this.#takeAuthority(
      state,
      source,
      authority.escalation && authority.cause === 'signIn' ? {...authority, more: true} : authority,
    );
    this.#recountFew(state);
    this.#repaint([sink], state);
    const merge = synthesisSlot(state);
    if (merge && merge.state !== 'collapsed' && merge.plan.join?.home === source) {
      this.#collapseMerge(
        [sink],
        state,
        {collapse: homeCollapse(state, source)},
        {outcome: 'home', collapse: 'home', attempts: []},
      );
    }
  }

  /**
   * A dispatch that needs an update (task-15.5 decisions 8, 10): the slot takes the update tile,
   * drawn from the finding, out of the merge like a slot waiting on sign-in — the merge collapsed
   * at once when it was the home source — Update, then its Retry, bringing it back.
   */
  #settleUpdate(sink: Sink, state: CompositionState, source: string, update: UpdateFinding): void {
    const slot = state.slots.get(source);
    if (!slot) return;
    state.arrived.delete(source);
    state.merged.delete(source);
    slot.state = 'update';
    slot.update = update;
    delete slot.failure;
    delete slot.authority;
    delete slot.escalation;
    delete slot.keptPress;
    this.#recountFew(state);
    this.#repaint([sink], state);
    const merge = synthesisSlot(state);
    if (merge && merge.state !== 'collapsed' && merge.plan.join?.home === source) {
      this.#collapseMerge(
        [sink],
        state,
        {collapse: homeCollapse(state, source)},
        {outcome: 'home', collapse: 'home', attempts: []},
      );
    }
  }

  /**
   * The slot takes its authority (phase-12 decisions 13, 17): asking to sign in, the full tile
   * once per app per session, the quiet line after it.
   */
  #takeAuthority(state: CompositionState, source: string, need: AuthorityNeed): void {
    const slot = state.slots.get(source);
    if (!slot) return;
    slot.state = 'authority';
    delete slot.failure;
    delete slot.escalation;
    delete slot.keptPress;
    if (need.cause !== 'signIn') {
      slot.authority = {cause: need.cause};
      return;
    }
    const appId = parseSourceId(source)?.appId ?? source;
    const quiet = this.#deps.gate?.quietFor(state.session, appId) ?? false;
    slot.authority = {
      cause: 'signIn',
      ...(quiet ? {quiet: true} : {}),
      ...(need.connect ? {connect: true} : {}),
      ...(need.more ? {more: true} : {}),
      scheme: need.scheme,
      keys: need.keys,
      words: need.words,
    };
  }

  /**
   * The account chosen on the account choice (task-12.6 decision 6): its slot, pending in the
   * choice's place, and the plan's request dispatched to that account, painting in the slot — the
   * pool's own check taking the slot to the authority tile when the account's sign-in ran out, as
   * on a Retry. Its arrival is any source's: beside a merged view it waits for Include.
   */
  async #useAccount(
    sink: Sink,
    state: CompositionState,
    source: string,
    signal: AbortSignal,
  ): Promise<void> {
    const slot = state.slots.get(source)!;
    this.#repaint([sink], state);
    const handle = this.#deps.pool.dispatch(source, {
      clientContextId: sink.ctx.contextId,
      clientTaskId: sink.ctx.taskId,
      message: textRequest(
        requestWords(slot.plan.request, sink.pressed, state.requestMetadata),
        vendorMetadata(state.requestMetadata, source),
      ),
      fromPlan: true,
    });
    const abort = () => handle.cancel();
    signal.addEventListener('abort', abort, {once: true});
    const run = this.#pump(sink, state, handle, source, {collapse: true, signal});
    sink.drains?.push(run.drained);
    await run.settled.finally(() => signal.removeEventListener('abort', abort));
  }

  /**
   * A gap filled with an app it offered (task-15.4 decisions 6, 11, 12): the installed line or the
   * account choice painted in its place; otherwise the app's slot, pending, sent the offer's
   * request as a Retry sends it — the press's own clock, a Retry's deadline and hard cap, the
   * pool's check taking the slot to its sign-in when the app needs one — its first answer
   * included in the merge on arrival, the Install press its Retry.
   */
  async #useApp(
    sink: Sink,
    state: CompositionState,
    fill: GapFill,
    signal: AbortSignal,
  ): Promise<void> {
    if (fill.kind !== 'source') {
      this.#repaint([sink], state);
      return;
    }
    await this.#retry(sink, state, fill.source, signal);
  }

  /**
   * Allow, once signed in (task-12.2 decision 9): the press the request held goes again — the
   * plan's request when none was held — the fragment staying where it is, its answer folding in
   * as any press's does.
   */
  async #resumePress(
    sink: Sink,
    state: CompositionState,
    source: string,
    signal: AbortSignal,
  ): Promise<void> {
    const slot = state.slots.get(source)!;
    const message: Message = slot.keptPress
      ? {...slot.keptPress, messageId: randomUUID()}
      : textRequest(
          requestWords(slot.plan.request, sink.pressed, state.requestMetadata),
          vendorMetadata(state.requestMetadata, source),
        );
    delete slot.escalation;
    delete slot.keptPress;
    this.#repaint([sink], state);
    const handle = this.#deps.pool.dispatch(source, {
      clientContextId: sink.ctx.contextId,
      clientTaskId: sink.ctx.taskId,
      message,
    });
    const abort = () => handle.cancel();
    signal.addEventListener('abort', abort, {once: true});
    const run = this.#pump(sink, state, handle, source, {collapse: false, signal});
    sink.drains?.push(run.drained);
    state.presses.begin(source);
    const outcome = await run.settled.finally(() => {
      state.presses.end(source);
      signal.removeEventListener('abort', abort);
    });
    if (handle.record.authority?.escalation && slot.escalation) slot.keptPress = message;
    else if (outcome === 'completed') delete slot.failedPress;
    else if (outcome !== 'cancelled') slot.failedPress = message;
    await this.#owe(state, {}, 'walk', sink);
  }

  /** A dispatch that ended: the slot state it ends in, and whether its source arrived. */
  #settleSlot(
    sink: Sink,
    state: CompositionState,
    source: string,
    record: DispatchRecord,
    options: PumpOptions,
  ): void {
    if (undelivered(options, record)) {
      logLine(
        `✗ ${source} task=${sink.ctx.taskId} a function's answer was not delivered (${record.error ?? record.outcome})`,
      );
      return;
    }
    if (record.update) return this.#settleUpdate(sink, state, source, record.update);
    if (record.authority) return this.#settleAuthority(sink, state, source, record.authority);
    const next = outcomeToSlotState(record.outcome, state.partitions.holdsSurfaceOf(source));
    if (next === 'failed') {
      return this.#failSlot(sink, state, source, {
        cause: record.cause ?? 'unreachable',
        ...(record.cause === 'vendor' && record.vendorMessage
          ? {message: record.vendorMessage}
          : {}),
        ...(record.cause === 'catalog' && record.catalogId ? {catalogId: record.catalogId} : {}),
        ...(record.cause === 'credential' && record.continueUrl
          ? {continueUrl: record.continueUrl}
          : {}),
      });
    }
    // Left to the client means it holds a surface: this source has arrived.
    if (next === undefined) {
      if (record.outcome !== 'completed' || state.arrived.has(source)) return;
      if (options.folding && state.mergeDecided && synthesisSlot(state)) {
        state.folding.add(source);
      }
      state.arrived.add(source);
      // A source arriving after the merge waits for Include, said on the merge slot
      // (task-8.4 decision 1).
      if (lateSources(state).includes(source)) this.#repaint([sink], state);
      return;
    }
    state.arrived.delete(source);
    const slot = state.slots.get(source);
    if (slot && options.collapse && slot.state !== next) {
      slot.state = next;
      this.#repaint([sink], state);
    }
  }

  /**
   * Streams one dispatch's composed events onto the bus. It settles when the dispatch ends — the
   * slot flipped per outcome — or when it reaches the hard cap: the slot fails `timeout` and the
   * stream runs on, whatever arrives after held on the slot, undrawn, until Retry (task-8.3
   * decision 2) — or handed to the Retry racing it (task-8.4 decision 5). A buffered dispatch is
   * drawn whole when it ends, or not at all. `drained` resolves when the dispatch has ended either
   * way. A turn the close ended flips nothing.
   */
  #pump(
    sink: Sink,
    state: CompositionState | undefined,
    handle: DispatchHandle,
    source: string,
    options: PumpOptions,
  ): {settled: Promise<DispatchOutcome>; drained: Promise<void>} {
    const composition = state ?? this.#compositions.get(sink.ctx.contextId);
    const record = handle.record;
    let capped = false;
    let isSettled = false;
    let resolveSettled!: (outcome: DispatchOutcome) => void;
    const settled = new Promise<DispatchOutcome>(resolve => (resolveSettled = resolve));
    const settle = (outcome: DispatchOutcome) => {
      isSettled = true;
      record.settledAt = new Date().toISOString();
      sink.turn.dispatched(record);
      if (composition) composition.lastSettledAt = Date.now();
      options.onSettled?.();
      resolveSettled(outcome);
    };
    void handle.capped.then(async () => {
      if (options.layout) await options.layout;
      if (isSettled || options.signal?.aborted) return;
      capped = true;
      const slot = composition?.slots.get(source);
      if (slot) slot.running = handle;
      if (composition && !undelivered(options, record)) {
        this.#failSlot(sink, composition, source, {cause: 'timeout'});
      }
      settle('timeout');
    });
    const drained = (async () => {
      let touches: SurfaceTouches = emptyTouches();
      const held: WireEvent[] = [];
      const buffered: WireEvent[] = [];
      const relay = (composed: WireEvent) => {
        const touched = touchesOf(composed);
        if (!record.firstPaintAt && touchedAny(touched)) {
          record.firstPaintAt = new Date().toISOString();
        }
        touches = mergeTouches(touches, touched);
        composition?.partitions.apply(composed);
        composition?.history.observe(composed);
        sink.bus.publish(composed);
      };
      /** What arrived before the layout was painted, relayed once it is (task-17.9 decision 5). */
      let early: WireEvent[] | undefined = options.layout ? [] : undefined;
      const route = (composed: WireEvent) => {
        if (early) early.push(composed);
        else if (capped) held.push(composed);
        else if (options.buffer) buffered.push(composed);
        else relay(composed);
      };
      void options.layout?.then(checked => {
        const waiting = early ?? [];
        early = undefined;
        if (checked) for (const composed of waiting) route(composed);
      });
      for await (const event of handle.events) {
        const builds = this.#deps.builds?.(parseSourceId(source)?.appId ?? source);
        route(
          composeFragment(withoutFailureWords(event), {
            source,
            taskId: sink.ctx.taskId,
            ...(builds ? {builds} : {}),
          }),
        );
      }
      const ended = await handle.done;
      // The end is taken in once the layout is painted, as what came before it is.
      if (options.layout) await options.layout;
      const slot = composition?.slots.get(source);
      if (slot?.running === handle) delete slot.running;
      if (capped) {
        if (
          ended.outcome === 'completed' &&
          held.some(e => touchedAny(touchesOf(e))) &&
          slot &&
          !composition?.retired.signal.aborted
        ) {
          record.heldAt = new Date().toISOString();
          const answer: HeldAnswer = {events: held, record};
          logLine(`⏸ ${source} task=${sink.ctx.taskId} answered past the hard cap — held`);
          if (slot.race) slot.race(answer);
          else slot.held = answer;
        }
        return;
      }
      if (options.buffer && ended.outcome === 'completed' && !options.signal?.aborted) {
        for (const composed of buffered) relay(composed);
      }
      // The source's stream has ended: one event with no parts says so on its stamp, so the
      // client judges this source's fragments now, before any merge over them (task 8.7).
      if (ended.outcome === 'completed' && !options.signal?.aborted) {
        sink.bus.publish(settledMarker(sink.ctx, source));
      }
      sink.turn.surfaces(touches);
      if (composition && !options.signal?.aborted) {
        this.#settleSlot(sink, composition, source, ended, options);
      }
      settle(ended.outcome);
    })();
    return {settled, drained};
  }
}

/**
 * A slot whose data is out of the merge: failed, needing sign-in (phase-12 decision 18), or an
 * update (task-15.5 decision 10).
 */
function outOfTheMerge(state: string | undefined): boolean {
  return state === 'failed' || state === 'authority' || state === 'update';
}

/** The home source failed: the line names its entries as the join calls them. */
function homeCollapse(state: CompositionState, home: string): SlotCollapse {
  const plan = state.slots.get(home)?.plan;
  return {cause: 'home', home: plan?.noun ?? plan?.name ?? home};
}

/**
 * A function's answer the agent never answered (task-21.13 decision 10): no event of its own
 * arrived, whatever ended the dispatch — the agent unreached, a sign-in or an update stopping it
 * before the call, the hard cap.
 */
function undelivered(options: PumpOptions, record: DispatchRecord): boolean {
  return (
    options.delivery === true &&
    record.outcome !== 'completed' &&
    record.vendorTaskId === undefined &&
    record.vendorContextId === undefined
  );
}

/** Two values written alike. */
function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function touchedAny(touches: SurfaceTouches): boolean {
  return touches.created.length + touches.updated.length + touches.deleted.length > 0;
}

/** The client's returned data model, keyed by namespaced surface id; empty when absent. */
function rendererSurfaces(metadata: Message['metadata']): Record<string, unknown> {
  const model = metadata?.[A2UI_RENDERER_DATA_MODEL_KEY];
  const surfaces = (model as {surfaces?: unknown} | undefined)?.surfaces;
  return typeof surfaces === 'object' && surfaces !== null
    ? (surfaces as Record<string, unknown>)
    : {};
}

/** The vendor's surface a kept press was made on, from its action; none for any other message. */
function pressedSurface(message: Message): string | undefined {
  for (const part of message.parts) {
    const action = (dataOf(part) as {action?: {surfaceId?: unknown}} | undefined)?.action;
    if (typeof action?.surfaceId === 'string') return action.surfaceId;
  }
  return undefined;
}

/** A request to an agent in the orchestrator's words: one text part, the vendor-bound metadata. */
function textRequest(words: string, metadata: Message['metadata']): Message {
  return userMessage([textPart(words)], {metadata});
}

const {
  TASK_STATE_WORKING: WORKING,
  TASK_STATE_COMPLETED: COMPLETED,
  TASK_STATE_FAILED: FAILED,
  TASK_STATE_CANCELED: CANCELED,
} = TaskState;

/** The orchestrator's one task for a turn, working: the first event of its stream. */
function syntheticTask(ctx: RequestContext): Task {
  return {
    id: ctx.taskId,
    contextId: ctx.contextId,
    status: {state: WORKING, message: undefined, timestamp: new Date().toISOString()},
    artifacts: [],
    history: [],
    metadata: {[STAMP_KEY]: {source: SHELL_SOURCE_ID, role: 'shell'}},
  };
}

/** How many received message ids are remembered for refusing a repeat. */
const RECEIVED_IDS_KEPT = 256;

/** The final of a turn whose plan could not be asked for: a call that threw, in the person's words. */
const PLAN_FAILED_WORDS = 'A2UIVerse couldn’t answer that just now. Ask again in a moment.';

/** A fragment source's stream has ended (task-8.7 decision 25): the stamp says so, nothing else rides it. */
function settledMarker(ctx: WireContext, source: string): WireStatusUpdate {
  return workingUpdate(ctx, {
    metadata: {[STAMP_KEY]: {source: source, role: 'fragment', settled: true}},
  });
}

/** The plan's measurement as its record carries it (task-17.5 decisions 1–3). */
function planMeasure(measure: PlanMeasure, shortlistMs: number | undefined): Partial<PlanRecord> {
  return {
    ...(shortlistMs !== undefined ? {shortlistMs} : {}),
    ...(measure.effort ? {effort: measure.effort} : {}),
    ...(measure.requests ? {requests: measure.requests} : {}),
  };
}

/** The synthesis's measurement as its record carries it (task-17.5 decisions 1–3). */
function synthesisMeasure(measure: SynthesisMeasure): Partial<SynthesisRecord> {
  return {
    ...(measure.effort ? {effort: measure.effort} : {}),
    ...(measure.requests && measure.requests.length > 0 ? {requests: measure.requests} : {}),
  };
}

/** The turn's one terminal update (task-20.1 decision 6): its state, and the words of a failure. */
function finalStatus(ctx: WireContext, state: TaskState, error?: string): WireStatusUpdate {
  return statusUpdate(ctx, state, {
    ...(error ? {parts: [textPart(error)]} : {}),
    metadata: {[STAMP_KEY]: {source: SHELL_SOURCE_ID, role: 'shell'}},
  });
}
