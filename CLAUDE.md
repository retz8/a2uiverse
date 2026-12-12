# CLAUDE.md — a2uiverse

## How to Use these Guides

> **INSTRUCTION FOR ALL AGENTS — do this before any task:**
>
> 1. **Read [SPEC.md](SPEC.md) in full.** It is the authoritative design for this project.
> 2. **For authoring, refactoring or reviewing TypeScript — the client, the orchestrator, the marketplace, the sdk, the shell catalog, a vendor catalog:** read [.claude/skills/coding-principles/SKILL.md](.claude/skills/coding-principles/SKILL.md) and follow its routing.
> 3. **For moving code to a newer A2UI SDK or protocol version:** read [.claude/skills/a2ui-migration/SKILL.md](.claude/skills/a2ui-migration/SKILL.md) in full.
> 4. **For writing a README, a design record, a doc or a PR description:** read [.claude/skills/natural-writing/SKILL.md](.claude/skills/natural-writing/SKILL.md) in full.

This file (`CLAUDE.md`) holds only the **operational rules** not covered elsewhere. It does **not** restate the project design (that lives in SPEC.md) or the coding and writing standards (those live in the skills under `.claude/skills/`).

`a2uiverse` is the **platform** of A2UIVerse — `apps/` client (canvas shell) · orchestrator · marketplace, and `packages/` sdk (the app contract vendors depend on) · shell-catalog. It is a **downstream consumer** of the A2UI and A2A protocols — not the protocol repo. The protocol, schemas, and standard catalogs live in the sibling fork at `../A2UI/`, which tracks `a2ui-project/a2ui` via its `upstream` remote. Read the spec at the commit §2 names, not the fork's working tree.

Apps are never built in this repo. Vendor apps — all external apps; there are no internal agents — live in the sibling `../a2uiverse-apps/`; `../a2ui-github/` is the origin of the GitHub app, copied there at the end of Phase 1. Neither may depend on this repo — see SPEC.md §13.

---

## 1. What is A2UI?

**A2UI (Agent-to-User Interface)** is a platform-agnostic, streaming-first UI protocol designed to let LLMs and autonomous agents generate user interfaces.

Key capabilities:

- **Streaming UI:** Progressive rendering of components and values on the fly to minimize latency.
- **Two-Way Data Binding:** Seamless state synchronization between client and agent.
- **Local Function Evaluation:** Execution of validation/logic functions registered in Component Catalogs.

---

## 2. Protocol Versioning & Authority

This project targets a single protocol version at a time.

- **Authority Rule:** Default to version **v1.0**, read at `242488183`, as the primary authority, unless the user specifies otherwise. `242488183` (2026-12-12) is the commit of `../A2UI` that `@a2ui/web_core` 0.18.0 and `@a2ui/react` 0.17.1 were released from; `a2ui-agent-sdk` 0.14.1 was released from `a56ea1b4f` (2026-12-11), 12 commits earlier, `a2ui-core` 0.9.0 from `09ef3e628` (2026-12-09), 23 commits earlier, and `a2ui-a2a` 0.5.0 from `f30d0c1bf` (2026-12-01), 123 commits earlier, and between the four nothing changes in the JSON schemas of `specification/v1_0/`, in the basic catalog or in the A2A extension specification. When a pin moves under the upstream check (Phase 21's decision 17: a new release of a package A2UIVerse uses, or a release carrying a fix it waits on), the commit named here moves with it.
- **Refresh the spec:** Include the phrase **"sync spec"** in your prompt. A `UserPromptSubmit` hook (`.claude/hooks/sync-spec-hook.sh`, wired in `.claude/settings.json`) runs a non-destructive `git fetch upstream` that updates the `upstream/main` ref without touching the fork's working tree or branch. `upstream/main` is what the upstream check reads, never the authority.
- Do not hardcode schema contents; read them from `242488183` dynamically.
- **Protocol deviations** are recorded in the protocol delta register in SPEC.md §14, tagged *local convention* or *upstream candidate*. Add every new deviation there.
- **How to read the spec.** At `242488183` in `../A2UI`, never its working tree, which is usually on a feature branch:
  - list a tree: `git -C ../A2UI ls-tree -r --name-only 242488183 specification/v1_0/ catalogs/basic/v1/`
  - read a file in full: `git -C ../A2UI show 242488183:specification/v1_0/json/agent_to_renderer.json`
  - search: `git -C ../A2UI grep <pattern> 242488183 -- specification/v1_0/ catalogs/basic/v1/`
- **Critical sources of truth**, each read in full. Under `specification/v1_0/`: the JSON schemas in `json/` — `agent_to_renderer.json` for the messages an agent sends and `renderer_to_agent.json` for the ones a renderer sends, each with its list forms (`agent_to_renderer_list.json`, `agent_to_renderer_list_wrapper.json`, `renderer_to_agent_list.json`, `renderer_to_agent_list_wrapper.json`), `common_types.json` for the dynamic binding primitives and the other `$defs`, `renderer_capabilities.json`, `renderer_data_model.json`, `agent_capabilities.json` and `catalog_definition.json`; the protocol semantics (`docs/a2ui_protocol.md`); the SDK architecture (`docs/sdks_spec.md`: the core SDK, the inference SDK, the framework adapters); custom functions (`docs/a2ui_custom_functions.md`); the changes from v0.9 (`docs/evolution_guide.md`); and the A2A extension specification (`extensions/a2a/docs/a2ui_extension_specification.md`). Under `catalogs/basic/v1/`: the basic catalog (`catalog.json`, the structural reference when authoring a catalog) and its implementation guide (`basic_catalog_implementation_guide.md`).

---

## 3. Conventions

- **No guessed run commands:** Consult the local `README.md` of each package for build/run/test steps rather than assuming a sequence.
- **No disposition popups — always plain chat.** Never use the `AskUserQuestion` tool to present dispositions, decisions, or choices. Lay out the options, tradeoffs, and a recommendation as plain chat text so the user keeps full flexibility to respond however they want.
- **Local only.** Everything runs as local processes in separate terminals. Nothing in this project is deployed.

Vocabulary: a **catalog** is the package pairing a `catalog.json` with its framework implementation, named `<vendor>-catalog` (the shell's own is `shell-catalog`); the **catalog schema** is the `catalog.json` and the **catalog implementation** the framework code that renders it, upstream's terms; an **adapter** is upstream's word for the framework layer only (`@a2ui/react` is the React adapter), never a catalog package here.

Catalog-authoring and renderer conventions live in the `coding-principles` skill's TypeScript subskills — A2UIVerse's own in `.claude/skills/coding-principles/subskills/typescript/a2uiverse-catalog-conventions.md` — and the component design flow in `design-catalog-component` and `build-catalog-component`.

### Setup and gates

- **Fresh clone:** `pnpm install` at the root (Node ≥ 22; Corepack resolves the pinned pnpm).
- **Gates:** `pnpm verify` — `turbo run build typecheck test`, then `eslint .` and `prettier --check .`. Must be green before any commit that touches code lands on `main`. A commit that touches only documents — `docs/`, READMEs, `SPEC.md`, this file — needs only `prettier --check` on the files it changes.
- **Run:** `pnpm dev` starts all three processes; `pnpm --filter @a2uiverse/<app> dev` runs one. Ports and tunnel URLs: `_dev/docs/tunnel-environment.md`.

### Daily-work harness

The dev workflow (phases → sub-tasks, dispatch, branching, wrap-up) lives in the **`daily-work-harness` plugin** — its skills (`daily-work-harness:pick-up-task` / `:wrap-up` / `:rebase-with-main` / `:grill-to-spec`) and the `daily-workflow.md` reference doc they read. Operational rules it relies on:

- **`_dev/` is local.** `_dev/` is ignored by git: its TODO, specs, plans, handoffs and notes are edited in the working copy on `main` and never committed. Its earlier versions stay in the history. Worktree branches carry implementation code only.
- **Implementation plans go to `_dev/docs/plan/`** as `task-<N.M>-<short>.md`.
- **Design records go to `docs/design/`** as `<area>.md` (e.g. `orchestrator.md`): a really friendly guide to the implemented system for a junior frontend engineer — the problem the area solves, its new concepts explained over one real running example with diagrams where they help, one flow end to end, the algorithms, data structures and engineering structures inside it, the engineering decisions with what each buys and costs, trying it without a model, where the code is, and a glossary. `docs/design/synthesis.md` is the model. States what is, checked against the code. Headings carry no leading "The". Updated in the same session as the change that alters the design.
- **READMEs are a DX product.** A README is a doc for a human — concise but understandable and easy to read, not a complex dev doc. Its shape: what the package is, in one line; a quick start that works in a minute; the commands or the API, one line each; the details below in short sections or collapsed; the _why_ pointed at the design record, never restated.
- **Nightly routine.** `a2uiverse nightly producing routine` (Claude cloud Routine, 01:30 KST, Opus) drains `autonomous-ready` issues into labelled PRs per the harness's autonomous contract; triage with `daily-work-harness:review-nightly`. Labels are provisioned on the repo.
- **Commit convention:** conventional commits — `<type>(phase-<N>): …` for phase/sub-task work, bare `<type>: …` off-phase.
- **`[apps]` sub-tasks.** A sub-task whose code lands in `../a2uiverse-apps/` carries an `[apps]` tag in `_dev/TODO.md`. It is worked directly on that repo's `main` — no worktree, no sub-task branch — with `../a2uiverse-apps/` as an additional working directory. Its spec, plan, and handoff stay in this repo's `_dev/docs/`.

---

## 4. Maintenance & Update Policy

- **SPEC.md is the source of truth for design.** When a design decision changes, update SPEC.md — not this file.
- Keep this file synchronized with the targeted protocol version as the project evolves. The skills copied from upstream (`a2ui-migration`, `coding-principles`, `natural-writing`) each open with a provenance line naming the upstream path and commit; refresh one by re-copying it from upstream, keeping A2UIVerse's own additions apart from the copy.
- When the targeted A2UI version changes, update the Authority Rule in this file.
- Suggest documentation updates to the user at the end of a task if any change affects documented files.
