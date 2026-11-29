# 21.22 — Records

SPEC, the protocol delta register, the findings files, CLAUDE.md §2, the root READMEs, the design records and the READMEs of both repos made true on A2UI v1.0 and the pinned releases. Sub-task 21.22 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), the records of phase decision 16, "the records say what is true on v1.0".

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-26 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 and `@a2ui/markdown-it` at 0.2.4 on npm, `a2ui-core` at 0.7.1, `a2ui-agent-sdk` at 0.12.1 and `a2ui-a2a` at 0.4.0 on PyPI, upstream pull requests 4171, 4170, 4347 and 3930 are open, and pull request 4418 is merged and in no release.

## Scope

- SPEC wherever the phase's decisions change it, and SPEC §14's protocol delta register, an A2UI line among it.
- `_dev/a2ui-findings.md`, `_dev/a2ui-contributions.md` and `_dev/a2a-findings.md`.
- CLAUDE.md §2 in both repos.
- The root README in both repos.
- The design records, the READMEs and A2UIVerse's own skills in both repos.
- `_dev/TODO.md`: a note on the line of sub-task 21.23, and Backlog lines.
- A fix for a disagreement between the code and a decision, only as decision 13 has it.
- Out: the skills copied from upstream; the specs and plans of earlier phases and `_dev/TODO-done.md`, which stay as written (phase decision 16); a finding filed upstream; the tag on each repo's last v0.9 commit and the merge of the flip into `main` — sub-task 21.23.

## Locked decisions

### 1. Where the records land

SPEC.md, CLAUDE.md, the root README, the design records and the platform's READMEs are commits on the platform's `phase-21/flip`, made in the flip checkout at `.claude/worktrees/flip`. The apps repo's CLAUDE.md, root README and READMEs are commits on the apps repo's `phase-21/flip`. `_dev/a2ui-findings.md`, `_dev/a2a-findings.md`, `_dev/a2ui-contributions.md` and `_dev/TODO.md` stay on the platform's `main`. No sub-task worktree opens, except under decision 13.

### 2. Which findings are checked, and how

Every finding of `_dev/a2ui-findings.md` numbered below 38 is checked on v1.0: its Reproduction run once on a v1.0 surface at the pinned release, and not kept as a test; where a finding has nothing to run, the source or specification text it names read at `7a776e7a4`, the commit the pinned releases were released from, on the v1.0 path. Each gets a verdict: holds, changed or gone, under sub-task 21.9's rule (task-21.9 decision 9): a finding that holds stays, its Component line and its citations restated at the pinned release; one that changed is rewritten to what is true there; one that is gone leaves `_dev/a2ui-findings.md`, and `_dev/a2ui-contributions.md` keeps its line, under Merged where the fix was A2UIVerse's own pull request and under Closed, with the reason and the upstream pull request, where upstream answered it another way. Findings 38 to 43, written during the flip at the pinned releases, stay as written. In `_dev/a2a-findings.md` no Reproduction is run again, as Phase 21 moved no A2A package; each finding's sentences on what A2UIVerse does around it are held against the flip's code and corrected where false.

### 3. A finding that holds upstream only on a version A2UIVerse retired

A finding that still holds upstream, but only on v0.9, v0.9.1 or an older version, holds and stays. Its Component line is restated at the pinned releases, and its sentence on what A2UIVerse does around it says that A2UIVerse, on v1.0 alone, no longer meets it.

### 4. The nine leads

The nine leads the notes on this sub-task's line carry, read in upstream's source and not reproduced, are each reproduced once on the pinned release, or on upstream's sample at `7a776e7a4`, and not kept as a test:

1. an `@accessibility` object with an unknown key passing;
2. ten surfaces of `validator_v1_0.yaml` naming a catalog id that is not the catalog file's;
3. no agent SDK reading `a2uiRendererDataModel`;
4. the Node restaurant finder painting v0.9 on a message that carries no capabilities, and the Kanban sample painting on activation alone;
5. the Node restaurant finder's card declaring no A2UI extension;
6. `Catalog.fromJson` at `1.0` loading a catalog written with v0.9's absolute references;
7. `catalog_definition.json` defaulting `protocolVersion` to `"0.9"`;
8. the Lit sample client at `7a776e7a4` still sending its capabilities as `a2uiClientCapabilities`;
9. `a2ui-agent-sdk` 0.12.1 loading a v0.9 catalog document as a v1.0 catalog when v1.0 is asked for, and accepting a v1.0 paint against it.

A lead that reproduces becomes a finding in `_dev/a2ui-findings.md`, numbered from 44, with its Reproduction, Fix and Prior art as every finding has them. A lead that does not is dropped, and the done-notes say what the run showed.

### 5. The dangling reference on Linear's beat 1

On Linear's recorded beat 1, `recordings/beats/beat-1-my-issues.json`, `a2ui-agent-sdk` 0.12.1 refuses on v1.0, as a dangling reference, a paint the sdk's validator accepts: `issue_row` names children that are never sent, and the sdk leaves them out of the tree. The v1.0 protocol document at `7a776e7a4` has renderers "handle missing references gracefully by rendering placeholders" and render the tree "skipping invalid references". `sdks_spec.md` and the v1.0 schemas at `7a776e7a4` are read for any rule on references an agent may leave unresolved. With none that requires every reference to resolve, `a2ui-agent-sdk`'s refusal is a finding, numbered with decision 4's, reproduced on beat 1. With one, the sdk's acceptance is a row in SPEC §14 naming that passage, the sdk is left as it is, and the Backlog takes one line on changing it.

### 6. What the records owe, and the search

Every change the notes on this sub-task's line name is made. Every record of both repos — SPEC.md, both CLAUDE.md files, both root READMEs, the design records, every README and A2UIVerse's own skills — is searched for:

1. `v0.9`, `v0.9.1`, `v0_9` and `v0_9_1`;
2. each name the v1.0 evolution guide, `specification/v1_0/docs/evolution_guide.md` at `7a776e7a4`, lists as renamed or removed;
3. a protocol role written as client or server (phase decision 11);
4. the old catalog ids.

Each hit is read in its paragraph and held against the flip's code; a sentence that is false is corrected, and one that is true on v1.0 stays. SPEC is also read whole once against the phase spec's decisions.

### 7. CLAUDE.md §2

In both repos the Authority Rule moves to v1.0, read at `7a776e7a4`, which §2 names as the commit the pinned releases were released from; every way of reading the specification it gives reads that commit. Its list of sources moves to v1.0's files: under `specification/v1_0/`, the JSON schemas — `agent_to_renderer.json` and `renderer_to_agent.json` with their list forms, `common_types.json`, `renderer_capabilities.json`, `renderer_data_model.json`, `agent_capabilities.json` and `catalog_definition.json` — the protocol document, the SDK architecture, the custom functions, the evolution guide and the A2A extension specification, and the basic catalog under `catalogs/basic/v1/`. `upstream/main` stays as what the upstream check reads, never the authority. When a pin moves under phase decision 17, the commit named in §2 moves with it.

### 8. The platform's root README

The sentence on older agents says that an agent on A2UI v1.0 joins the same way, from its card's address alone, and that an agent built only for an older version is turned away at the door in plain words, nothing installed, as upstream's Python restaurant finder, on v0.8 and v0.9, is. "Built on" says A2UIVerse speaks the A2UI protocol at v1.0. The A2UI v1.0 entry leaves "Where it's headed", and nothing takes its place.

### 9. The apps repo's root README

The "A2UI versions" column leaves the table of what each agent is, and one sentence above the table says every app speaks A2UI v1.0 alone, Shop C, written by hand, among them (task-21.17 decision 5).

### 10. An A2UI line in SPEC §14

SPEC §14 takes an A2UI line beside its A2A line, one paragraph naming protocol versions and no package versions: A2UIVerse speaks v1.0 alone, v0.9 and v0.9.1 retired; an agent whose card declares A2UI only for versions before v1.0 is turned away at the door, a card with no A2UI entry installs on the basic catalog, and a paint in an older version from an installed agent fails its slot; the wire is what the pinned releases speak, A2UIVerse writing the v1.0 schema's form where it is stricter than the release, and upstream's unreleased changes taken when a release carries them; everything a v1.0 agent may send is accepted and none of v1.0's additions used in A2UIVerse's own parts, an agent's `callRendererFunction` carried to the canvas and its answer carried back, `callAgentFunction` not routed. The line points to the sections that carry each detail, §9.1, §9.3 and §10 among them.

### 11. The skills

The skills copied from upstream, `a2ui-migration`, `coding-principles` and its subskills, stay as copied: their refresh is CLAUDE.md §4's. A2UIVerse's own skills are in decision 6's search.

### 12. A value a record quotes is captured again

A value a design record or a README quotes as captured — a catalog id, an artifact hash, a card, a descriptor, a journal line, a search score — is captured again, never written by hand: read from the crossed copy in the flip checkout's git-ignored state folders (task-21.21 decision 19), which is read and never written, or, for a descriptor, from a fresh pack of the catalog on the apps repo's `phase-21/flip`, and checked against the code. A line that is plainly an illustration, a command's printed line or a package version, stays as written unless decision 6's search shows it false.

### 13. A disagreement no decision settles

A sentence that is stale against code following a Phase 21 decision is corrected. Code that contradicts a decision of the phase, of a sub-task's spec or of SPEC, and code doing something no decision names, come back to the phase's owner, one case at a time, with the code's line and the decision or the silence it meets, before any sentence on it is written. The owner chooses: a fix in this sub-task, through a sub-task worktree off the platform's flip, `phase-21/22-records`, `pnpm verify` run in the repo it lands in; a Backlog line; or SPEC written to what the code does. The done-notes name each case and its outcome.

### 14. What proves it, and the record

1. Every change the notes on this sub-task's line name, made.
2. Decision 6's search run again at the end over both repos' flip branches, every remaining hit true on v1.0, and SPEC read whole once against the phase's decisions.
3. Each finding of `_dev/a2ui-findings.md` below 38 with a verdict, by its Reproduction or by reading what it names; each of the nine leads become a finding or dropped; the dangling reference on Linear's beat 1 settled under decision 5.
4. `_dev/a2ui-findings.md`, `_dev/a2ui-contributions.md` and SPEC §14 agreeing with every verdict.
5. `_dev/a2a-findings.md`'s sentences on what A2UIVerse does held against the flip's code.
6. Both CLAUDE.md §2s on v1.0 at `7a776e7a4`, the platform's root README under decision 8 and the apps repo's under decision 9.
7. `prettier --check` green on every document changed, in both repos.

The record is the message of this sub-task's done commit, and no sitting log is written: the two repos' flip commits; each finding's verdict and how it was reached; each lead's outcome; each case brought back under decision 13 and its outcome; each value captured again and where it came from.

### 15. The line of sub-task 21.23

The line of sub-task 21.23 takes a note, "From 21.22", stating facts and nothing of what that sub-task does with them, only if there is a fact 21.23 acts on: a sub-task worktree opened under decision 13 and what it merged into the flip, or a record that is true only after the merge. A Backlog line from decision 5 or decision 13 goes under the Backlog.

## Invariants

- Nothing the person sees changes, apart from an agent on an older version being turned away (phase invariant).
- The crossed copy in the flip checkout's state folders is not written.
