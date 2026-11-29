# 21.17 — The agents on v1.0

The seven agents of `a2uiverse-apps` built on the agent kit, Google Calendar, Gmail, GitHub, Linear, CircleCI, Shop A and Shop B, moved to A2UI v1.0 alone: their configs, test helpers and tests, their prose, examples and prompt goldens in v1.0's shapes, their fixtures and recorded beats converted, and the payloads they write by code migrated by hand. Sub-task 21.17 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), `[apps]`, on the flip branch of each repo.

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-25, the commit the agent kit sub-task 21.16 read, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 on npm, `a2ui-core` at 0.7.1 and `a2ui-agent-sdk` at 0.12.1 on PyPI, upstream pull requests 4171, 4170, 3930 and 4347 are open, pull request 4418 is merged and in no release, and `a2ui-a2a` 0.4.0 requires `a2a-sdk` below 0.4.0.

## Scope

- The apps repo's flip branch, worked in its own worktree (task 21.18's decision 9).
- In each of the seven agents: its config and its card's version, its test helpers and tests, its prose, brand guidance and domain document, its knowledge examples, its prompt golden, its deterministic fixtures, its recorded beats, the payloads it writes by code, and the payload its corpus script authors.
- The 80 files of the seven agents still stamped `v0.9` or `v0.9.1`, 31 recorded beats, 35 deterministic fixtures and 14 knowledge examples, converted by the converter.
- The root README's table of what each agent is built with.
- On the platform repo's flip branch: one entry in the converter's list of exceptions to verdict parity.
- Notes on other sub-tasks' lines in `_dev/TODO.md`, and one Backlog line.
- Out: the agent kit, the scaffolder and the nine catalog packages — the agent kit sub-task 21.16 and the catalogs sub-task 21.18, both landed; Shop C and its cell in the root README's table — sub-task 21.19; the launcher and the client's suites on the v1.0 fleet — the dev harness sub-task 21.20; publishing the fleet, any paint on the canvas and any agent beat recorded fresh — the integration and acceptance sub-task 21.21; SPEC and the apps repo's CLAUDE.md §2 — the records sub-task 21.22.

## Locked decisions

### 1. The prose is respelled, and nothing is added

Each v0.9 form in an agent's prose, brand guidance and domain document takes its v1.0 spelling: a binding written `@path`, a call written `@call` with no `returnType`, the GitHub catalog's names as task 21.18's decisions 1 and 2 respell them, and `SurfaceContainer` in Calendar's and Gmail's. No sentence on v1.0's identifier rule for a component id is added to any agent or to the agent kit: the correction of a hyphenated id is the `a2ui-agent-sdk` validator's own, as task 21.16's decision 12 has it for v0.9's forms.

### 2. Each card is 0.3.0

Each of the seven agents' cards moves from 0.2.0 to 0.3.0. Each agent's package version stays 0.1.0.

### 3. No agent beat is recorded fresh

The agents' corpus is the converted one. The payload that four corpus scripts author, the answer to a declined proposal in Calendar's, Gmail's, Linear's and CircleCI's, is migrated by hand. No agent is run live and no corpus is derived in 21.17. An agent's beats recorded fresh on v1.0, and a corpus derived from them, are the integration and acceptance sub-task 21.21's to decide.

### 4. One `stub` turn per agent on a real model

Each of the seven agents is run in `stub` mode and asked one turn directly, with no canvas, on the kit's default model: the prompt of its first recorded beat. Each turn ends in a paint the kit's checks accept, and the number of attempts each took is recorded. Two outcomes come back to the owner before anything is changed: a turn not accepted within the kit's two attempts, and a turn accepted on its second attempt after a hyphenated component id or a v0.9 form on its first. A paint the checks accept and a reader should see on screen is reported, and judged in 21.21.

### 5. The root README's column stays

The "A2UI versions" column of the root README's table of what each agent is built with stays, the seven agents' cells reading `1.0`. Shop C's cell is sub-task 21.19's. No agent's README changes.

### 6. The paints written by code are judged once by the sdk's validator

Every answer built by GitHub's `app/responses.py` and by Shop A's and Shop B's `app/surfaces.py`, and the payload each of the four corpus scripts authors, is dumped once and judged by the sdk's v1.0 validator and its schema-form check against the agent's v1.0 catalog document, from the platform repo's checkout. The dump is not kept, and the apps repo gains no dependency. A paint the sdk refuses and the kit accepts comes back to the owner.

### 7. The converter gains one exception and nothing else

The converter's list of exceptions to verdict parity gains Linear's `recordings/beats/beat-1-my-issues.json`, on its surface `assigned-in-progress`: refused on `main`, accepted on v1.0 (task 21.10, `topologyOf` in `packages/sdk/js/src/a2ui/validator.ts`). Nothing else in the converter changes. It is pointed at the 80 files by path, and its run over a whole repo, which stops on a file already converted, stays as it is.

### 8. What earlier decisions fix

1. Each agent's `a2ui_versions` line, the `versions` argument of its test helpers and the tests reading the setting go, and each card test holds the one entry under `https://a2ui.org/a2a-extension/a2ui/v1.0`, its params flat (task 21.16's decisions 2 and 13).
2. A payload migrated by hand follows the converter's rules: a binding is `@path`, a call is `@call`, a template's `path` stays plain, and a hyphen in a component id becomes an underscore (task 21.18's decision 18).
3. The GitHub catalog's 58 dotted component names lose the dot, its three hyphenated property names are camelCase, and its `accessibility` stays a bare property (task 21.18's decisions 1, 2 and 15).
4. Calendar's and Gmail's `Surface` is `SurfaceContainer`.
5. Only Shop A's and Shop B's headings are written as Markdown (task 21.18's decision 7).
6. Each prompt golden is taken again on the four messages the kit shows the model (task 21.16's decision 5).
7. A converted surface keeps the verdict `main` gave it, the 22 refused paints of `scripts/recorded-verdicts.json` refused for the same components (task 21.11's decision 9), decision 7's surface the one exception among the agents' files.

### 9. Where it lands

The agents' work lands on the apps repo's `phase-21/flip`. The converter's entry is worked in a worktree off the platform repo's `phase-21/flip` and merged back into it. Both pushes wait for the owner's word.

### 10. Notes from 21.17 go on other sub-tasks' lines

1. Shop C, sub-task 21.19: its cell in the root README's "A2UI versions" column.
2. The dev harness sub-task 21.20: the commit of the apps repo's flip branch where the agents landed, `pnpm verify` green there as a whole, and the registry snapshot's pin unmoved.
3. The integration and acceptance sub-task 21.21: the seven cards at 0.3.0; decision 3's fresh beats, and the `.recordings/` captures from before the flip being stale; what decision 4's seven turns showed.
4. The records sub-task 21.22: whether the README's column is kept once all eight rows read `1.0`; and one lead, not written as a finding: on Linear's recorded beat 1, `a2ui-agent-sdk` 0.12.1 refuses on v1.0 a paint the sdk's validator accepts, `issue_row` naming children that are never sent.

No finding is planned.

### 11. One Backlog line

A test in each agent that holds its recorded beats to its catalog, the 22 refused paints listed by name.

### 12. What proves it

1. Each of the seven agents' tests green, and `pnpm verify` green as a whole on the apps repo's flip branch.
2. The 80 files written by the converter, every surface keeping its verdict from `scripts/recorded-verdicts.json`, decision 7's the one exception.
3. A search of the seven agents for `v0.9`, `v0_9`, `v0.9.1` and the old spellings of a binding and a call returning only listed exceptions.
4. Decision 4's seven turns.
5. Decision 6's run.
6. The converter's own build, typecheck and tests green on the platform repo's flip branch with decision 7's entry.

## Invariants

- No catalog package and no file of the agent kit or the scaffolder changes in 21.17. A defect found in one of them comes back to the owner.
- A recorded surface keeps the verdict `main` gave it.
- Nothing the person sees on an app's surface changes.
- The agents take none of v1.0's additions (phase decision 5).
