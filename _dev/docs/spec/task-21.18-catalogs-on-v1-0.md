# 21.18 — The catalogs on v1.0

The nine catalog packages of `a2uiverse-apps`, the seven app catalogs and the scaffolder's two catalog templates, moved to A2UI v1.0 alone: each on the v1.0 entry points of the pinned release, under a new catalog id, its document in v1.0's layout at `catalogs/v1.0/catalog.json`, packed by Stellify 0.14.0, with a map for the converter for each of the seven. Sub-task 21.18 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), `[apps]`, on the flip branch of each repo.

The upstream check (phase decision 17) read `upstream/main` at `36725eee0`, the commit the marketplace and Stellify sub-task 21.15 read, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 on npm, `a2ui-core` at 0.7.1 and `a2ui-agent-sdk` at 0.12.1 on PyPI, upstream pull requests 4171, 4170, 3930 and 4347 are open, and pull request 4418 is merged and in no release.

## Scope

- The apps repo's flip branch, created here.
- The nine packages: Google Calendar, Gmail, GitHub, Linear, CircleCI, Shop A, Shop B, and the scaffolder's `basic` and `custom` catalog templates. Each one's catalog id, its document, its imports, its tests, its Stellify pin and its README; the seven app catalogs' versions.
- In the GitHub catalog: the component names and property names v1.0's identifier rule refuses, `ActionBar.Menu`'s `trailingVisual` and `overflowIcon`, and the 42 components that declare `accessibility`.
- In the scaffolder: the spelling of a generated catalog id and the path a generated agent reads its catalog document from.
- In the seven agents: the path their config reads the catalog document from, and the path and id their catalog tests name.
- The 19 agent files that Calendar's, Gmail's and Linear's `surfaces.test.tsx` read, converted.
- On the platform repo's flip branch: the seven app catalogs' maps for the converter.
- The `build-catalog-component` skill, in both repos.
- One finding in `_dev/a2ui-findings.md`, notes on other sub-tasks' lines in `_dev/TODO.md`, and four Backlog lines.
- Out: the agent kit, the scaffolder's version setting, its agent templates and their payload files — the agent kit sub-task 21.16; the agents' prose, examples, fixtures and recorded beats beyond the 19 files — the agents sub-task 21.17; the client's 28 recorded beats that paint in an app catalog, its code-written beats and the registry snapshot's pin — part two of the client sub-task 21.14; Shop C — sub-task 21.19; publishing the fleet again and any live paint from a model — the integration and acceptance sub-task 21.21; SPEC and the apps repo's CLAUDE.md §2 — the records sub-task 21.22.

## Locked decisions

### 1. The GitHub catalog's dotted component names lose the dot

The 58 component names of the GitHub catalog that hold a dot are respelled with the dot dropped: `ActionList.Item` is `ActionListItem`, `PageHeader.TitleArea` is `PageHeaderTitleArea`. No two of the catalog's 146 names collide after it. Each rename is in the GitHub catalog's map.

### 2. The GitHub catalog's three hyphenated property names are camelCase

`aria-label`, `aria-labelledby` and `aria-current` are `ariaLabel`, `ariaLabelledBy` and `ariaCurrent`, on the ten declarations the document holds across eight components: `NavList`, `NavListItem`, `PageHeader`, `PageHeaderParentLink`, `PageHeaderNavigation`, `UnderlineNav`, `UnderlineNavItem` and `RadioGroup`. Each rename is in the GitHub catalog's map.

### 3. `trailingVisual` and `overflowIcon` are carried over as they are

On `ActionBarMenu`, a menu entry's `trailingVisual`, a submenu entry's `trailingVisual` and `overflowIcon` stay as task 21.7's decision 4 left them: the v1.0 document declares each as a union of a component id and other text, and the Zod model declares each as a plain string. The wire, the component and what the GitHub agent may write are unchanged.

### 4. In the scaffolder, the template catalogs and the two lines that spell the document's place move here

21.18 moves the two template catalog folders, the spelling of a generated catalog id (`src/answers.ts`) and the path a generated agent reads its catalog document from (`src/generate.ts`), with the tests that assert them. The generated agent's version setting, the agent templates, their fixtures and their examples stay with the agent kit sub-task 21.16. The scaffolder's test that generates both templates and runs each is red on the apps repo's flip branch until 21.16 lands.

### 5. Seven maps, none for a template

21.18 writes one converter map for each of the seven app catalogs. Neither template catalog has a map. The five payload files of the scaffolder's agent templates that paint in a template catalog are migrated by hand in the agent kit sub-task 21.16, by the converter's rules.

### 6. Each app catalog at its next minor version

Calendar and Gmail move from 0.5.0 to 0.6.0. GitHub, Linear, CircleCI, Shop A and Shop B move from 0.3.0 to 0.4.0. The two templates stay at 0.1.0.

### 7. Six catalogs keep their own heading vocabulary

Calendar, Gmail, Linear, CircleCI, GitHub and the `custom` template keep the heading variants and heading components they have. Shop A, Shop B and the `basic` template take upstream's v1 `Text`, a heading written with its `#` marks. Only Shop A's and Shop B's maps name `Text` as the component whose `variant` follows the heading rule.

### 8. The agents' lines that spell the document's path and id move here

21.18 moves, in each of the seven agents, the path its config builds for the catalog document and the path and id literals of its catalog tests. Nothing else on the agent side changes here.

### 9. The apps repo's flip branch is a worktree of its own

21.18 creates `phase-21/flip` in the apps repo off its `main` at `cde22ed`, as task 21.10's decision 22 has the first `[apps]` sub-task of step 2 do. The branch is checked out as a git worktree of the apps repo with its own installs, and the apps repo's main checkout stays on `main`. The flip branch is pushed to `origin` once 21.18 lands on it.

### 10. None of v1.0's catalog additions on what the catalogs own

No component of the catalogs' own declares `allowedParents` or `allowedChildren`. No document carries `instructions`. The GitHub catalog's five own functions, `consoleLog`, `windowAlert`, `clearValue`, `countSelected` and `setBoolean`, declare neither `allowedCallers` nor `requiresUserActivation`. The fourteen basic function entries of each document follow upstream's v1 entries: the five checks return `validationResult`, and `openUrl` declares `requiresUserActivation: true`.

### 11. The `build-catalog-component` skill moves to v1.0 here

The skill's `SKILL.md` and its worked example are rewritten to the v1.0 entry points, the v1.0 document layout and the catalog id rule, on each repo's flip branch, the two copies kept identical.

### 12. 21.18 is ticked with the client sub-task, once the pictures hold

21.18 lands on the apps repo's flip branch and its commit is pinned. Part two of the client sub-task 21.14 then runs, and both sub-tasks are ticked once the 36 pictures of `apps/client/e2e/recorded-beats.spec.ts` hold. A picture that moves for a catalog's cause is fixed on the apps repo's flip branch, and the registry snapshot's pin moves to the new commit.

### 13. The 19 files the three render tests read are converted here

The knowledge examples and deterministic fixtures that the `surfaces.test.tsx` of Calendar, Gmail and Linear read, six of Calendar's, eight of Gmail's and five of Linear's, are converted by the converter's write with the three catalogs' maps and committed on the apps repo's flip branch. The agents sub-task 21.17 converts every other file of the agents.

### 14. Each document test keeps the strength it has

For the six catalogs with models of their own, Calendar, Gmail, Linear, CircleCI, GitHub and the `custom` template, the test that holds the document to the Zod models is repointed at the v1.0 document and compares what it compares today. Each of the nine documents passes the catalog gate `stellify check` runs (task 21.10's decision 14).

### 15. The GitHub catalog's `accessibility` stays a property of the 42 components

The 42 GitHub components that declare `accessibility` keep declaring it as a property of their own, required on the seven icon-only controls: `ActionBar`, `ActionBarIconButton`, `ActionBarMenu`, `IconButton`, `ToggleSwitch`, `SegmentedControlIconButton` and `NavListTrailingAction`. The wire keeps the bare key on those components, and the GitHub catalog's map says nothing of it.

### 16. A themed basic catalog's document equals upstream's in three blocks

In Shop A, Shop B and the `basic` template, the document's `components`, `functions` and `$defs` equal those of the v1 basic catalog document the pinned release ships, and a test compares the three blocks whole. The document's own fields are `$id`, `catalogId`, `title`, `description` and `protocolVersion`.

### 17. The themed basic catalogs take upstream's `Text` as it is

Shop A, Shop B and the `basic` template draw a heading with upstream's v1 `Text`, through the host's Markdown renderer. A Shop heading is watched once through the tunnel as it first draws. If its `#` marks are visible to the eye, or the settled heading differs from `main`'s, it comes back to the owner before another way is chosen.

### 18. No schema-form check in the apps repo's tests

The payloads written inline in the catalogs' tests are migrated by hand by the converter's rules, as task 21.14's decision 17 has them: a binding is `@path`, a call is `@call`, a template's `path` stays plain, and a hyphen in a component id becomes an underscore. The apps repo takes no dependency on `@a2uiverse/sdk`.

### 19. A catalog's new id is its v1.0 document's path in the apps repo

Each app catalog's id is `https://github.com/retz8/a2uiverse-apps/blob/main/<package path>/catalogs/v1.0/catalog.json`, by task 21.12's decision 1. A template's id stays the placeholder `__CATALOG_ID__`. Each `catalogs/v0.9.1/catalog.json` is deleted from the flip branch; the converter reads it from git.

### 20. The documents are in v1.0's layout

Each document declares `protocolVersion: "1.0"` and refers to the standard types as `common_types.json#/$defs/…`. No component keeps a root `unevaluatedProperties: false`, and Linear's and CircleCI's components drop their root `allOf` over `ComponentCommon`. The packages import from `@a2ui/react`, `@a2ui/web_core/v1_0` and `@a2ui/web_core/catalogs/basic/v1`, and the GitHub catalog's five check implementations take their v1.0 names.

### 21. One Stellify pin, at 21.15's commit

The nine packages pin Stellify at `f63463c4`, the commit of the platform repo's `phase-21/flip` where 21.15 landed, Stellify 0.14.0. A pack that fails for a reason on Stellify's side comes back to Stellify and moves the pin, as task 21.15's decision 10 has it.

### 22. The platform side lands on the platform's flip branch

The seven maps and the platform repo's copy of the skill are worked in a worktree off the platform repo's `phase-21/flip`, merged back into it, and the flip branch is pushed.

### 23. The READMEs change here, SPEC waits

The nine packages' READMEs change with the code. SPEC and the apps repo's CLAUDE.md §2 wait for the records sub-task 21.22.

### 24. One finding

On `@a2ui/web_core` 0.16.1, a catalog built in code whose model requires `@accessibility` enforces it and `Catalog.toJson()` writes it as a property of that name; `Catalog.fromJson` refuses that document, the name failing the identifier rule; and a document that lists `@accessibility` under `required` alone loads with the requirement not enforced. It is a new finding in `_dev/a2ui-findings.md`, written once the behaviour is read in the release's source and on `upstream/main` and upstream's issues are searched for prior art, with its reproduction on the pinned release. A second finding is written only if decision 17's check shows a heading's marks to the eye.

### 25. Notes from 21.18 go on other sub-tasks' lines

1. The client sub-task 21.14: the commit to pin, the seven maps in place, decision 12's tick, decision 9's worktree and decision 17's check.
2. The agent kit sub-task 21.16: decision 4's line in the scaffolder, the five template payload files of decision 5, and the generate-and-run test waiting on it.
3. The agents sub-task 21.17: decision 8's lines already moved, decision 13's 19 files already converted, the GitHub catalog's names of decisions 1 and 2, its `accessibility` of decision 15, and decision 7's headings.
4. The records sub-task 21.22: what SPEC and the design records owe to this sub-task.

### 26. Four Backlog lines

1. Composition constraints, `allowedParents` and `allowedChildren`, on the GitHub catalog's compound families.
2. The app catalogs' document tests raised to the shell catalog's rule (task 21.12's decision 2).
3. The app catalogs' tests held to the sdk's schema-form check, once the sdk can be consumed from the apps repo.
4. The GitHub catalog moved to the `@accessibility` envelope key, once a release lets a catalog document require it.

### 27. What proves it

1. Build, typecheck, tests and `stellify check` green for the seven app catalog packages in the flip worktree, with ESLint and Prettier on what changed.
2. Each of the seven packed once by Stellify 0.14.0 with no configuration: its document read from `catalogs/v1.0/catalog.json`, its descriptor naming host-module interface `0.16.1-v1.0`.
3. Each of the two templates scaffolded once: the generated catalog's install, typecheck, tests and `stellify check` green, its id spelled with `v1.0`.
4. Decision 16's test green for Shop A, Shop B and the `basic` template.
5. The GitHub document loading at `1.0` with no name refused, the names of decisions 1 and 2 respelled, and each of decision 15's seven controls refused without `accessibility` and accepted with it.
6. The converter's dry run with the seven maps over every recording of both repos, nothing written: no stop, and every surface keeping its verdict from `scripts/recorded-verdicts.json`, beat 31's shell surface the one named exception.
7. Decision 13's 19 files converted by the converter's write, and the three `surfaces.test.tsx` green on them.
8. A search of the nine packages for `v0.9`, `v0_9`, `v0.9.1` and the old spellings of a binding and a call returning only listed exceptions.
9. The two copies of `build-catalog-component` identical and naming no v0.9 shape.
10. Part two of the client sub-task 21.14 run on the pinned commit, the 36 pictures of `recorded-beats.spec.ts` holding.
11. A Shop heading watched once through the tunnel as it first draws, on a converted client beat replayed in the flip client.

`pnpm verify` is not green as a whole on the apps repo's flip branch after 21.18: the agents and the scaffolder's generate-and-run test wait on sub-tasks 21.16 and 21.17. No live paint from a model is run in 21.18.

## Invariants

- Nothing the person sees on an app's surface changes.
- A recorded surface keeps the verdict `main` gave it.
