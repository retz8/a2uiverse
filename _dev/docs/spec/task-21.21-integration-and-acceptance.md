# 21.21 — Integration and acceptance

The fleet published again on v1.0 cards, a registry left from before the flip crossing to v1.0 by the update path with its accounts kept, and phase decision 15's proof of the phase run through the tunnel. Sub-task 21.21 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), run from the platform's `phase-21/flip` checkout at `.claude/worktrees/flip` and the apps repo's `phase-21/flip`.

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-26 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 and `@a2ui/markdown-it` at 0.2.4 on npm, `a2ui-core` at 0.7.1, `a2ui-agent-sdk` at 0.12.1 and `a2ui-a2a` at 0.4.0 on PyPI, upstream pull requests 4171, 4170, 3930 and 4347 are open, and pull request 4418 is merged and in no release.

## Scope

- A copy of the `main` checkout's dev state, crossed to v1.0.
- The seven apps published again at card 0.3.0, and the sign-in apps' preview files captured again.
- The crossing of phase decision 12: the seven apps from the Store, and Shop C, installed from the computer.
- Upstream's Node restaurant finder published and installed through the store loop, and upstream's ADK restaurant finder refused.
- One live pass through the tunnel.
- Both repos' gates and end-to-end suites, run fresh at the end.
- A fix for a defect of A2UIVerse's own that the runs find, in either repo (decision 15).
- Shop A's values in `docs/design/marketplace.md`, `_dev/a2ui-findings.md` where a run adds to it, one Backlog line, and notes on the lines of sub-tasks 21.22 and 21.23.
- Out: SPEC, the protocol delta register, the findings files checked again against v1.0, CLAUDE.md §2, the root README, and the design records and READMEs beyond decision 18 — the records sub-task 21.22; the merge of the flip into `main` and what becomes of the `main` checkout's dev state — sub-task 21.23; an agent's beats recorded fresh and a corpus derived from them.

## Locked decisions

### 1. The crossing runs on a copy of the `main` checkout's dev state

The `main` checkout's orchestrator registry, vault, dev marketplace and dev publisher file are copied byte for byte into the git-ignored state folders of the flip checkout at `.claude/worktrees/flip`, readable by the owner alone. Everything this sub-task runs uses the copy. The `main` checkout's own state is not written.

### 2. The fleet is published again by a launch whose registry is thrown away

One launch through the launcher under `--publish`, both tiers, the agents in `live`, publishes the seven apps to the copied dev marketplace as the dev publisher of the copied publisher file, each at card 0.3.0, and captures the sign-in apps' preview files again. The orchestrator of that launch runs on a scratch registry, which takes the launcher's installs and is thrown away. The orchestrator then boots on the copied registry, and the fleet runs again under `--no-install`.

### 3. The boot leaves the registry unchanged

The copied `registry.json` is the same file, byte for byte, before and after the orchestrator boots on it.

### 4. Each app crosses by one Update press, on the list and on the tile

The App Library is read once first, with nothing pressed: all seven apps need an update. The temporal merge's question is then asked, and Gmail, Google Calendar and GitHub cross through the update tiles in their slots, each Update installing the update and sending that slot's request again. Linear, CircleCI, Shop A and Shop B cross by Update in the App Library.

### 5. The accounts are kept, as the screen shows them

Each app's account list in the App Library, labels included, is read before the crossing and after it, and the two agree. A slot that crosses on the canvas paints after its Update with no sign-in asked. A sign-in asked because the vendor's token endpoint refuses the vault's refresh, the account still listed, is no failure of the crossing: the owner signs in again in the window the slot opens, and the done-notes name it with its cause.

### 6. Shop C crosses as an app installed from the computer

Shop C, started by hand beside the mock tier, is first asked as the copied registry holds it, and what its slot shows is recorded; the expected line is "Shop C has changed, and the Store has no update for it." It is then installed over from its card URL, and asked again, and paints in v1.0. Anything else on the first ask than that line or a v1.0 paint is traced under decision 15.

### 7. The one sign-in is Shop C's device-code sign-in

After Shop C's reinstall, an account the App Library lists for it is signed out there first. Shop C's slot then asks, the device-code sign-in is made in its window, and the slot resumes and paints in v1.0. This is phase decision 15.3's sign-in. A sign-in decision 5 asks for is made as well and does not stand in for it.

### 8. The store loop installs upstream's Node restaurant finder

Upstream's Node restaurant finder, `samples/agent/node/restaurant_finder` in `a2ui-upstream` at `7a776e7a4`, runs unmodified on its own default model. It is published to the copied dev marketplace from its card URL alone, no artifact handed, as the app `restaurant-finder` by a publisher of its own, `a2ui-samples`, claimed on that marketplace. A question asking for a restaurant meets a capability gap, the offer names the app, Install puts it in, and its slot paints in v1.0.

### 9. Upstream's ADK restaurant finder is refused at three doors

Upstream's ADK restaurant finder, `samples/agent/adk/restaurant_finder` at `7a776e7a4`, its card declaring v0.8 and v0.9, is refused at Stellify's preview, at publish to the copied dev marketplace as `a2ui-samples`, and at install from its card URL: each with its one finding, in plain words, saying the app is built for an older version, nothing sent to the agent and nothing published or installed.

### 10. Five questions

The pass asks, after the crossing:

1. "What needs my attention today across my inbox, my calendar and GitHub?", the temporal merge over Gmail, Google Calendar and GitHub, asked again fresh after its first ask in decision 4.
2. "What's the status of what I'm working on: my Linear issues, their GitHub pull requests and their CircleCI runs?", the entity join over Linear, GitHub and CircleCI.
3. "Compare camera prices at Shop A and Shop B.", the two shops' merge.
4. The restaurant finder's card's first skill example, for decision 8.
5. Shop C's card's first skill example, for decisions 6 and 7.

### 11. When the pass passes

Questions 1 to 3 each pass when the merge lands, every planned source painting in its own slot and the merged view accepted; a merge declined or collapsed fails the question. Questions 4 and 5 pass when the slot paints in v1.0. Each of the seven catalogs paints from a model at least once across the pass.

### 12. The modes and the models

The seven agents run in `live`, on gemini-3.8-flash, the Planner on claude-sonnet-5-5 and the Synthesizer on gemini-3.8-flash. CircleCI runs in `stub`, from a launcher of its own, only if its held account does not refresh.

### 13. Who does what

Claude copies the state, runs both launches, the registry command and Stellify's preview and publish for the two restaurant finders, runs the gates, and drives the canvas, the App Library and the Store through the tunnel with Claude in Chrome, reading the screen and the orchestrator's journal. Claude makes every Update and Install press and Shop C's device-code sign-in. The owner makes every sign-in to a real vendor (Google, GitHub, Linear, CircleCI), connects Shop B's key on the orchestrator's own page if it is asked for, and presses any consent card that names a new permission; Claude stops at such a card and at a vendor's sign-in window, and types and reads no credential of a real vendor.

### 14. Phase decision 15.7 rests on the existing tests

The mixed-catalog surface and the `callRendererFunction` carried in and answered are proven by the tests on the platform's flip branch, run in decision 17's gates and named in the done-notes: `apps/client/e2e/mixed-catalogs.spec.ts`, with its expected failure for finding 42; the entitlement rule's tests in the sdk and the orchestrator; the hub's renderer function call tests in `apps/orchestrator/test/orchestrator.test.ts`, against a scripted agent; and the client's in `apps/client/src/canvas/rendererFunctions.test.ts`. No test joining the two halves is written.

### 15. A failure, once traced

Each failure is traced to its cause before anything is done about it.

1. A defect of A2UIVerse's own is fixed where it is found. A fix in the platform lands on the platform's `phase-21/flip` through a sub-task worktree, `phase-21/21-integration-acceptance`, off it. A fix in an agent or a catalog lands on the apps repo's `phase-21/flip`, the card or the catalog at a patch version, and is published again to the copied dev marketplace; a catalog fix also moves the registry snapshot's pin and records the Store captures again, as task-21.20 decision 10 has it. A fix that forces the catalog packages to be re-packed, or that changes a decision of an earlier sub-task's spec or of SPEC, comes back to the owner first.
2. An upstream cause is a finding in `_dev/a2ui-findings.md`, and the pass goes on around it where it can.
3. For a cause outside both, a vendor's server not answering or a model writing one bad paint, the question is asked again. A question that passes unchanged on the second ask passes, and the done-notes name it with what the first ask showed. A third failure comes back to the owner.
4. A paint the hub refuses under v1.0, a hyphenated component id, a v0.9 form or an `updateDataModel` with no `value` among them, is traced to whether the agent's own prose or examples led the model to write it. If they did, point 1 applies; if the model wrote it once on its own, point 3.

### 16. No agent beat is recorded fresh

The agents' corpus stays the converted one. The `.recordings/` captures in the apps repo's main checkout, from before the flip, are left as they are, and the Backlog takes one line: a corpus derived from them writes v0.9 beats, and the recording path has not run on v1.0.

### 17. The gates run fresh at the end

On both repos' flip branches at this sub-task's final commits, after every fix has merged: `pnpm verify` uncached in each repo, then the client's replay suite and its live suite.

### 18. What this sub-task writes

1. Shop A's values that `docs/design/marketplace.md` quotes, its catalog id, its artifact hashes, its card, its captured paint and its journal lines, captured from the copied dev marketplace and the orchestrator's journal after the republish and written into that record on the platform's `phase-21/flip`, checked against the code.
2. A README or design-record sentence that a fix of this sub-task makes false, fixed with the fix.
3. A finding added under decision 15.
4. Decision 16's Backlog line.
5. A note, "From 21.21", on each of two lines, stating facts and nothing of what that sub-task does with them: on 21.22's, each finding added and each README or design-record sentence the pass showed false that this sub-task did not fix; on 21.23's, where the crossed copy of decision 19 is and what it holds, and that the `main` checkout's dev state is still from before the flip.

`prettier --check` runs on every document this sub-task changes.

### 19. The crossed copy is kept

The copied state, crossed, stays in the flip checkout's git-ignored state folders, readable by the owner alone, when this sub-task is done.

### 20. Where the work runs

The launches, the pass and the gates run from the flip checkout at `.claude/worktrees/flip`, and decision 18's design-record edit is a commit on the platform's `phase-21/flip` there. A sub-task worktree opens only for a platform code fix under decision 15.

### 21. The record is the done-notes

The crossing and the pass are recorded in the message of this sub-task's done commit, and no sitting log is written: the two repos' commits; the modes and the models; each app's card version and new build; the App Library's reading and each app's accounts before and after the crossing; each Update press and where it was made; Shop C's first ask, its reinstall and its sign-in; each question with its time, the catalogs that painted and how its merge came out; each question asked twice, with what its first ask showed; the three refusals' findings; the restaurant finder's publish, offer and paint; each sign-in made; the gates' results.

### 22. What proves it

1. `registry.json` unchanged by the boot (decision 3).
2. All seven apps crossed by one Update press each, four in the App Library and three on their update tiles, and the accounts agreeing before and after (decisions 4 and 5).
3. Shop C's first ask recorded, its reinstall, its device-code sign-in, and its paint in v1.0 (decisions 6 and 7).
4. The restaurant finder published by `a2ui-samples`, offered on a gap, installed and painting in v1.0 (decision 8).
5. The ADK restaurant finder refused at preview, publish and install, each with its one finding (decision 9).
6. The five questions passing under decision 11, each of the seven catalogs painted from a model.
7. Decision 14's tests and decision 17's gates green.
8. `docs/design/marketplace.md` holding Shop A's values as captured, and `prettier --check` green on every document changed.
9. The `main` checkout's dev registry, dev marketplace and dev publisher file reading as before this sub-task.

## Invariants

- Nothing the person sees changes, apart from an agent on an older version being turned away (phase invariant).
- The copied registry is written only by the orchestrator's operations the crossing and the pass make.
