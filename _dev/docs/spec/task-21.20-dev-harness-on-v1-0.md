# 21.20 — The dev harness on v1.0

The client's replay suite and live suite green on the converted recordings, the Store captures recorded again from the v1.0 fleet, three beats recorded fresh on v1.0, the launcher checked by a launch, and the registry snapshot's pin checked. Sub-task 21.20 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), on the platform's `phase-21/flip`, worked in a sub-task worktree off it.

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-26 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 and `@a2ui/markdown-it` at 0.2.4 on npm, `a2ui-core` at 0.7.1, `a2ui-agent-sdk` at 0.12.1 and `a2ui-a2a` at 0.4.0 on PyPI, upstream pull requests 4171, 4170, 3930 and 4347 are open, and pull request 4418 is merged and in no release.

## Scope

- The client's replay suite (`apps/client/e2e`, 23 specs) and its baselines, and the client's live suite (`apps/client/e2e-live`, 7 tests).
- The seven Store captures (`apps/client/recordings/store`), recorded again.
- Beats 37, 38 and 39, recorded fresh on v1.0.
- One hand launch through the launcher.
- The registry snapshot's pin on `a2uiverse-apps`.
- A fix for a defect of A2UIVerse's own that the runs find, in either repo (decisions 2 and 10).
- `_dev/a2ui-findings.md`, where decision 2 adds to it.
- The client README's table of beats, the recorder's header, and any README or design-record sentence this sub-task makes false.
- Notes on the lines of sub-tasks 21.21 and 21.22 (decision 11).
- Out: the fleet republished to the dev marketplace, the live pass through the tunnel, the agents' beats recorded fresh and their `.recordings/` captures, and Shop C painting on the canvas — the integration and acceptance sub-task 21.21; the design records and READMEs checked again against v1.0 — the records sub-task 21.22.

## Locked decisions

### 1. Three beats are recorded fresh

Beats 37, 38 and 39 are recorded live on v1.0 through the orchestrator on gemini-3.8-flash, beside the converted beats: beat 1's question (one GitHub paint), beat 5's (the temporal merge over Calendar, Gmail and GitHub) and beat 9's (the entity join over Linear, GitHub and CircleCI).

### 2. A baseline that moves

Each screenshot difference is traced to its cause before anything is done about it. A defect of A2UIVerse's own, in the converter's output, a hand migration, the client, the shell catalog or a vendor catalog, is fixed where it is found, and its baseline stays. An upstream cause is a finding in `_dev/a2ui-findings.md` and comes back to the phase's owner before any baseline is taken again. A difference caused only by a missing input is not a finding: the input is supplied and the spec runs again.

### 3. The fleet and the snapshot's pin

The v1.0 fleet runs from the apps repo's `phase-21/flip` at `b596c53`, where 21.19 landed. The registry snapshot's pin stays at `6f810ff`; no catalog package changed between the two commits. If a catalog package changes on the apps repo's flip branch before this sub-task is done, the pin moves to that commit and the snapshot is rebuilt.

### 4. A fresh beat is accepted

A fresh beat is accepted when it shows its case and the take is clean: every fragment accepted by the hub's v1.0 validator, no slot failed. Its picture is taken on the flip branch and is its baseline from then on, kept on the machine like the other pictures. It is not compared with its converted twin. A take that shows its case with a failed fragment is taken again, and a third failed take comes back to the phase's owner.

### 5. A picture moved by a value the flip changed

A picture whose only difference is a value the flip changed on purpose, a card version, a build hash, a catalog id or a version word the screen shows, is taken again once the difference is confirmed to be only those values. The cause is named in the done-notes and on 21.22's line. Any other difference in the same picture follows decision 2.

### 6. The live suite

All 7 tests of the live suite are green. A failure is traced under decision 2. A test that fails and then passes unchanged on a rerun passes, and the done-notes name it with what its first failure showed; one that matches the Backlog's line on the first question lost after a page reload adds its sighting there, and any other gets a Backlog line of its own.

### 7. The launcher's launch

One hand launch of all seven apps, both tiers, in `deterministic` mode, from the apps repo's flip branch at `b596c53`, each app packed and installed from disk with no marketplace. It passes when the launcher's listing names nothing that would stop it, all seven apps come up, each is packed for host-module interface `0.16.1-v1.0` and installed, each card is read as v1.0, and no app is turned away as built for an older version. No question is asked on the canvas.

### 8. The code-written beats' `shop-c` slot

The code-written beats that name a `shop-c` slot, the store "Fieldstone" of `lateFailureBeats.ts` and `durableBeats.ts`, stay as they are and are judged by the replay suite like every other beat.

### 9. The Store captures first, then one replay run

The Store captures are recorded again with `record:store` against a marketplace the launcher published the fleet to under `--publish`, both tiers. A capture is accepted when its card holds one A2UI entry, for v1.0, naming the app's new catalog id, its build is the snapshot's build for that id, its sample is stamped `"1.0"`, and `preview:snapshot` starts on the seven. Then the whole replay suite runs once on the flip branch, and its differences are traced as one list.

### 10. A fix outside the client

A fix in a vendor catalog lands on the apps repo's `phase-21/flip`, the catalog at a patch version; the snapshot's pin moves to that commit under decision 3, the Store captures are recorded again and the replay suite runs again. A fix in an agent lands on the apps repo's flip branch, its card at a patch version, and the captures are recorded again if a card they hold changed. A fix in the sdk, Stellify, the orchestrator or the shell catalog lands on the platform's `phase-21/flip` through this sub-task's worktree. A fix that forces the catalog packages to be re-packed comes back to the phase's owner first, with its cause and what it would move, before any of it is done.

### 11. The writing and the notes

The client README's table of beats and the recorder's header take beats 37 to 39, and any README or design-record sentence this sub-task makes false is fixed, on the flip branch. The lines of sub-tasks 21.21 and 21.22 each take a note, "From 21.20", stating facts and nothing of what those sub-tasks do with them. Sub-task 21.21's: the seven captures' card versions and builds, and what the live suite showed, reruns named. Sub-task 21.22's: each picture taken again with its cause, each README or design-record image it makes stale, and each finding added.

### 12. The state the runs use

Every run uses scratch state: the sub-task worktree's own state folders or a scratch directory. The orchestrator's registry, the marketplace's state and the dev publisher's file of the `main` checkout, which 21.21 crosses from, are not written.

### 13. What proves it

1. The seven Store captures recorded again and accepted under decision 9.
2. Beats 37 to 39 recorded and accepted under decision 4.
3. The registry snapshot's pin at `6f810ff`, no catalog package changed after it on the apps repo's flip branch, or moved under decision 10.
4. `pnpm verify` green, uncached, on the platform's `phase-21/flip`.
5. The replay suite green, all 23 specs, the done-notes holding decision 9's one list: each difference, its cause, and whether it was fixed, taken again under decision 5, or brought back to the phase's owner.
6. The live suite green, all 7 tests, reruns named as decision 6 has it.
7. The hand launch of decision 7.
8. The apps repo's `pnpm verify` green on its flip branch, only if a fix landed there under decision 10.
9. The `main` checkout's dev registry and dev marketplace reading as before this sub-task: the seven apps at card 0.2.0, at the builds 21.9 recorded.

## Invariants

- Nothing the person sees changes (phase invariant: step 2 changes nothing the person sees, apart from an agent on an older version being turned away).
- The converted recordings are kept as converted; the fresh beats sit beside them.
- No baseline is taken again outside decisions 2, 4 and 5.
