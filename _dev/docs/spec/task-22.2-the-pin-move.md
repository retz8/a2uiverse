# 22.2 — The pin moves to upstream's releases of 2026-12-01

Sub-task 22.2 of [Phase 22](phase-22-agents-beyond-the-kit.md) in [`_dev/TODO.md`](../../TODO.md). The pin moves to upstream's releases of 2026-12-01 in both repos, and 22.2 takes what those releases unblock: Weathervane on A2A 1.0, the kit returned to `a2ui-a2a`, and the kit relocked on `a2a-sdk` 1.4.0. It works under decision 8 of the phase spec (the upstream check keeps going until we release), answers the question decision 18 of the [task 22.1 spec](task-22.1-the-langgraph-agent.md) left for the user (whether Weathervane moves to `a2a-sdk` 1.x and A2A 1.0), and closes two Backlog lines of `_dev/TODO.md`.

The upstream check (phase decision 8) read `upstream/main` at `9319cedd4` of 2026-12-02 and found no event beyond the one this sub-task is for: upstream's releases of 2026-12-01, prepared by its commit `f30d0c1bf` ([pull request 4485](https://github.com/a2ui-project/a2ui/pull/4485)). `@a2ui/web_core` and `@a2ui/react` are at 0.17.0 and `@a2ui/agent` at 0.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0 and `a2ui-a2a` at 0.5.0 on PyPI. `@a2a-js/sdk` is at 1.3.0 and `a2a-sdk` at 1.4.0. Upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open.

These words are used throughout.

1. The pin is the set of upstream releases A2UIVerse depends on at exact versions, and the commit of `../A2UI` they were released from, which section 2 of `CLAUDE.md` names in both repos.
2. The kit is `a2ui-agent-kit`, the vendor-agent SDK the seven apps of `a2uiverse-apps` are built on. A kit agent is an agent built on it.
3. Weathervane is the weather agent in Python on LangGraph, in `long-tail/weather/` of `a2uiverse-apps` ([its spec](task-22.1-the-langgraph-agent.md)).
4. Shop C is the mock store written by hand in Go, in `mocks/shop-c/` of `a2uiverse-apps`.
5. Stellify is the platform's pack and publish tool.
6. The launcher is the set of scripts in [`scripts/`](../../../scripts/README.md) of `a2uiverse` that starts the apps.
7. The host-module interface is the versioned set of modules the client lends a catalog artifact at load (section 9.1 of [`SPEC.md`](../../../SPEC.md)).
8. The fragment boundary is the element a vendor's surface mounts inside, in the client.
9. The basic `Modal` is the `Modal` of the A2UI basic catalog as `@a2ui/web_core` implements it, which the public basic catalog and every themed basic catalog draw.
10. The kit's six paths are A2A 1.0 and A2A 0.3, each over JSON-RPC, HTTP+JSON and gRPC.

Read on 2026-12-02, the facts these decisions rest on. An item marked measured was run, in a scratch harness of two fragment boundaries with the client's own boundary rules, each holding a basic `Modal`, in Chromium 151 with real mouse and keyboard input, on 0.16.1 and on 0.17.0.

1. `@a2ui/react` 0.17.0 changes no source, only its dependency on `@a2ui/web_core`. The v1.0 specification's schemas and the basic catalog document are the same at `7a776e7a4` and at `f30d0c1bf`; two documentation files of the specification changed.
2. `@a2ui/web_core` 0.17.0 has three breaking changes. A call nested inside the arguments of an agent's `callRendererFunction` is judged under the agent's caller boundary ([pull request 4336](https://github.com/a2ui-project/a2ui/pull/4336)). The limit of 5 on nested function calls is removed, and so is the `MAX_FUNC_CALL_DEPTH` export, which the sdk's generated list of lent exports names ([pull request 4296](https://github.com/a2ui-project/a2ui/pull/4296)). A payload whose batches and wrappers nest past the global depth limit is refused (the same pull request). `a2ui-core` 0.8.0 and `a2ui-agent-sdk` 0.13.0 carry the Python side of the same changes.
3. `@a2ui/web_core` 0.17.0 opens the basic `Modal` in a native `<dialog>` through `showModal()` ([issue 3807](https://github.com/a2ui-project/a2ui/issues/3807), [pull request 3808](https://github.com/a2ui-project/a2ui/pull/3808)). The issue reports a host's side drawer painted over an open modal, and asks that the open modal appear "above everything else in the page, whatever the host's layout". Neither the issue nor the pull request mentions a host that shows several surfaces. The basic catalog's implementation guide has a `Modal` render "over the main content".
4. The HTML standard defines the blocking of a modal dialog per document (its section 6.3.1): "A Document document is blocked by a modal dialog subject if subject is the topmost dialog element in document's top layer." CSS Positioned Layout Level 4 (its section 3) says "Documents have a top layer", and that the containing block of a fixed element in it is the viewport.
5. Decision 42 of the [task 12.13 spec](task-12.13-integration-acceptance.md) (an app's dialog opens over its own slot) makes the fragment boundary the containing block of what an app positions fixed, so that an app's backdrop and dialog cover its slot alone and several apps may hold one open at once. Its acceptance notes say the decision was not seen live. [`docs/design/client.md`](../../../docs/design/client.md) lists as a known limit that a vendor's dialog can still declare `aria-modal`.
6. Measured, on 0.16.1: the basic `Modal`'s overlay is a box the size of the viewport anchored at its slot's corner, so it covers the neighbouring slot and what lies below; the first click on the other app's button is swallowed; focus stays on the trigger and Tab leaves the modal; Escape does nothing; a host overlay positioned fixed draws over the modal.
7. Measured, on 0.17.0: the overlay covers the viewport exactly; a click outside the modal closes it and reaches nothing; two apps never hold a modal open at once; focus moves into the modal and stays; Escape closes; the browser's accessibility tree exposes the dialog alone; a host overlay positioned fixed draws under the modal; a host `<dialog>` opened with `showModal()` after it sits above it and makes it inert.
8. No recording and no guidance in `a2uiverse-apps` paints a basic `Modal`.
9. `a2ui-a2a` 0.5.0 requires `a2a-sdk` from 0.3.0 below 2 ([pull request 4418](https://github.com/a2ui-project/a2ui/pull/4418)), where 0.4.0 required it below 0.4.0. Its helpers work on both generations of `a2a-sdk`. On 1.x, the helper that activates the A2UI extension returns the version without recording it. Upstream tested on `a2a-sdk` 1.3.1. What the helpers write on the A2A 1.0 wire was read, not run.
10. `a2a-sdk` 1.x, read in the 1.3.0 the kit has installed, implements A2A 1.0 with a compatibility mode for A2A 0.3 that is off by default. Its server is assembled from route factories, and the `A2AStarletteApplication` Weathervane uses is not in it. The A2A project's own LangGraph sample, in [`a2aproject/a2a-samples`](https://github.com/a2aproject/a2a-samples/tree/main/samples/python/agents/langgraph), requires `a2a-sdk` from 0.3.0 and uses that 0.3 server.
11. Weathervane is the only project in either repo that uses `a2ui-a2a`. It is locked at `a2ui-a2a` 0.4.0, `a2ui-agent-sdk` 0.12.1, `a2ui-core` 0.7.1 and `a2a-sdk` 0.3.26, and serves A2A 0.3 over JSON-RPC alone. The seven kit agents serve the kit's six paths, and Shop C serves A2A 1.0 alone.
12. The kit writes its own A2UI part, its card's A2UI entry and its reading of a press, in place of `a2ui-a2a` (decision 13 of the [Phase 20 spec](phase-20-a2a-1-0.md)). Decision 1 of the [task 20.9 spec](task-20.9-the-agent-kit-on-a2a-1-0.md) has the part be upstream's helper carried over, and decision 4 has a press read by content, from one object or a bare list. Decision 2 of the [task 21.16 spec](task-21.16-agent-kit-on-v1-0.md) has every request answered in v1.0, with no version chosen per request.
13. No project in either repo declares `@a2ui/agent`.
14. The upstream check's script reads the platform's npm manifests alone. Every PyPI package is read by hand at a sub-task's start.
15. [`_dev/a2ui-findings.md`](../../a2ui-findings.md) holds 53 findings. Two name a pull request the releases carry: the one resolved by pull request 3135, and the one citing pull request 3162, which pull request 4418 superseded.
16. Every catalog package of `a2uiverse-apps` takes Stellify as a dependency on a commit of `a2uiverse` on GitHub, and Stellify's committed build carries the name of the host-module interface. `a2uiverse` names two commits of `a2uiverse-apps`, in its registry snapshot and in its recorded verdicts.
17. The Python release tags of 2026-12-01 point at `f30d0c1bf`. npm does not publish the commit a package was released from.

## Scope

1. The platform runtime and the nine catalog packages on `@a2ui/web_core` and `@a2ui/react` 0.17.0, with the host-module interface at a new version and every first-party catalog re-packed.
2. The kit and its seven agents on `a2ui-agent-sdk` 0.13.0, `a2ui-core` 0.8.0 and `a2a-sdk` 1.4.0, and the kit returned to `a2ui-a2a` 0.5.0.
3. Weathervane on A2A 1.0.
4. The findings file and the protocol delta register brought to the new pin.
5. The basic `Modal` on 0.17.0: a finding, the records corrected, and a look in the real client.
6. The proof of decision 13, and the documents of decision 15.
7. Out: any patch or override of the basic `Modal`; the modal-scope design and its upstream issue; any change to Shop C; `@a2ui/agent`, which no project declares and the Genkit agent (22.4) takes at its own start; the upstream check's script; upstream's unreleased changes.

## Locked decisions

### 1. The target versions, pinned exactly

`@a2ui/web_core` and `@a2ui/react` 0.17.0, `a2ui-core` 0.8.0, `a2ui-agent-sdk` 0.13.0, `a2ui-a2a` 0.5.0 and `a2a-sdk` 1.4.0, each pinned at its exact version where a project declares it.

### 2. The pinned commit is `f30d0c1bf`

The commit that section 2 of `CLAUDE.md` names becomes `f30d0c1bf` in both repos, and the sdk's vendored specification copy is synced to it. The Python release tags point at that commit; the npm side rests on it being the commit that bumped the versions.

### 3. The host-module interface is `0.17.0-v1.0`

The interface is named by the runtime release it lends, as section 9.1 of `SPEC.md` has it. The nine catalog packages are re-packed for it, and Stellify takes a new version and a new pinned commit. An artifact packed for `0.16.1-v1.0` is refused by name.

### 4. The breaking changes are taken as the release speaks them

The three breaking changes of `@a2ui/web_core` 0.17.0 are absorbed as released, under section 14 of `SPEC.md` (the wire is what the pinned releases speak).

### 5. A dialog modal to its app is the target

The target for a dialog an app opens on a shared canvas is a dialog modal to its app: upstream's dialog behaviour kept, its scope narrowed to the fragment through a seam the host supplies, proposed upstream, with the host deciding what draws over what. The design of that seam is not part of 22.2.

### 6. The basic `Modal` is taken as 0.17.0 releases it

22.2 carries no patch and no override of the basic `Modal`. It records a new finding in `_dev/a2ui-findings.md`, with the measurement on both releases: the basic `Modal` is modal to the page, and a host that shows several surfaces has no way to scope it. It corrects `docs/design/client.md` and decision 42 of the task 12.13 spec, which hold for a dialog sized to its containing block and not for the basic `Modal`. It looks at an open basic `Modal` in the real client on 0.17.0. What is fixed is decided when it is seen live, not now. The modal-scope design and its upstream issue become one Backlog line, picked up after the live look.

Amended after the live look of 2026-12-02: the basic `Modal`, open beside Shop A in the real client, covering the whole page and closing on a click outside, was accepted as 0.17.0 releases it. Nothing is fixed, the target of decision 5 is not pursued, and the Backlog line is dropped. Finding 54 stays in `_dev/a2ui-findings.md`.

### 7. Weathervane moves to A2A 1.0 in this sub-task

Weathervane moves to `a2a-sdk` 1.4.0 and A2A 1.0 on `a2ui-a2a` 0.5.0, with `a2ui-agent-sdk` 0.13.0 and `a2ui-core` 0.8.0, inside 22.2. A LangGraph agent on A2A 1.0 is the better proof at release.

### 8. Weathervane serves A2A 1.0 over JSON-RPC alone

Weathervane serves what `a2a-sdk` 1.x gives with nothing switched on: A2A 1.0 over JSON-RPC, one interface on its card. The compatibility mode for A2A 0.3 stays off, and no other binding is added.

### 9. The kit returns to `a2ui-a2a` after Weathervane's move

The kit returns to `a2ui-a2a` 0.5.0 inside 22.2, after Weathervane's move has shown the helpers on `a2a-sdk` 1.x. The return stops only if an agent on one of the kit's six paths no longer composes, or a helper cannot carry something the kit needs. The kit then keeps its own code for that part, and the Backlog line stays with the reason. A form that is valid by upstream's extension specification and does not compose is a platform finding under decision 9 of the phase spec (the platform gives way).

### 10. What the kit's return covers

`a2ui-a2a`'s helpers write the A2UI part and the card's A2UI entry, in upstream's form as it is on each path, even where it differs from the kit's form today. The reading of a press moves to a helper only where the helper reads what decision 4 of the task 20.9 spec reads. The choice of A2UI version does not return: decision 2 of the task 21.16 spec stands, and the kit speaks v1.0 alone. `paintMeta` stays the kit's own.

### 11. The `a2a-sdk` Backlog line closes

The kit and its seven agents relock on `a2a-sdk` 1.4.0. `a2a-sdk` joins the packages the upstream check reads by hand, written where the check is defined. The check's script is not changed.

### 12. The whole findings file is brought to the new pin

Every finding about a released package has its reproduction run again on the new release. Every finding about the specification, the samples or the documentation has the files it cites compared between `7a776e7a4` and `f30d0c1bf`; where they are unchanged, the finding stands and its reference moves. A finding upstream has fixed leaves, with any workaround in the code and any row of the protocol delta register that existed only for it, as decision 4 of the [Phase 16 spec](phase-16-upstream-upgrade.md) (no record of what was patched before) has it.

### 13. What proves 22.2

1. The gates: `pnpm verify` is green in both repos, the client's replay suites are green on 0.17.0, and Weathervane's own tests and lint pass.
2. An artifact packed for `0.16.1-v1.0` is refused by name.
3. One launcher run on scratch state, in deterministic mode: the nine catalogs packed for the new host-module interface, published and installed.
4. In the browser through the tunnel ([tunnel environment](../tunnel-environment.md)), each of the seven kit agents answers through the orchestrator. Between them they cover the kit's six paths.
5. One merged view in that run.
6. The basic `Modal` in the real client: two apps side by side, and the trusted page, the consent card and the request for more access each checked against an open modal.
7. Weathervane's live run again, on A2A 1.0, as decision 16 of the task 22.1 spec has it: Stellify's preview from the card URL, the agent installed from its card URL, one question painting live and one press, with a real Anthropic key.

### 14. The crossing between the repos is one sitting on `main`

The work is on `main` in both repos. The platform's runtime move lands with `pnpm verify` green and is pushed; the catalogs of `a2uiverse-apps` repoint to that commit, are re-packed and are pushed; the platform's two pins of an `a2uiverse-apps` commit move. The commits and pushes at those handoffs are made without asking again at each, and the user is told before the first push. The Python work does not depend on the crossing, and is pushed when green.

### 15. The specs and records 22.2 amends

1. The phase spec: its scope, its invariant 3 (Shop C and the kit are not changed by this phase), which names the kit's return and relock as the exception, and its list of sub-tasks.
2. The task 22.1 spec: its decisions on the A2A version, the binding, the card and the tests.
3. `_dev/TODO.md`: the 22.2 line, the two Backlog lines that close (the kit's return to `a2ui-a2a`, and the relock on `a2a-sdk` 1.4.0), and the new Backlog line of decision 6.
4. The notes file for Phase 24's guide ([`_dev/docs/phase-22-joining-a2uiverse-notes.md`](../phase-22-joining-a2uiverse-notes.md)): what Weathervane's move took, and that the A2A project's own LangGraph sample is on the 0.3 server.

## Invariants

1. The host lends one runtime at a time (decision 5 of the Phase 16 spec).
2. Shop C is not changed.

## Open items

Left to the implementation plan:

1. The order of the tracks.
2. Weathervane's card version.
3. How Weathervane handles the activation of the A2UI extension on `a2a-sdk` 1.x.
4. How a basic `Modal` gets onto the canvas for the live look.
5. The full list of documents that change.
