# 22.2 — The pin moves to upstream's releases of 2026-12-01: plan

The plan for the [22.2 task spec](../spec/task-22.2-the-pin-move.md). The work lands on `main` in both repos.

## Found before the steps

Read on 2026-12-02 from the released wheels and the npm registry.

1. `a2ui-a2a` 0.5.0's `create_a2ui_part` writes, on `a2a-sdk` 1.x, a data part marked `application/a2ui+json` in `metadata.mimeType` and in `media_type`, the message stamped with the version passed when it carries none: the kit's form today. `get_a2ui_agent_extension` writes the URI `https://a2ui.org/a2a-extension/a2ui/v1.0`, the kit's description, and `supportedCatalogIds` flat in `params`, no params when the list is empty: the kit's entry today.
2. `get_a2ui_messages` reads a part only when it is marked, in `metadata.mimeType` or `media_type`, and only when its `data` is one object. The press reading of decision 4 of the task 20.9 spec reads a part by content, marked or not, from one object or a bare list.
3. `a2a-sdk` 1.4.0 has no record of an activated extension: `RequestContext.requested_extensions` holds what the caller asked for, and `try_activate_a2ui_extension` returns the version it would activate and records nothing.
4. `@a2ui/web_core` 0.17.0 removes the `MAX_FUNC_CALL_DEPTH` export, which `packages/sdk/js/src/hostExports.generated.ts` lists. The list is written from the modules the client lends by `pnpm --filter @a2uiverse/client write:host-exports`.
5. `scripts/recorded-verdicts.json` names `a2uiverse-apps` `cde22ed` as the commit its verdicts were read at, over the v0.9.1 catalogs of that commit; nothing reads the field.

## The open items

1. The order of the tracks, below.
2. Weathervane's card goes to 0.2.0, and its package with it.
3. Weathervane takes the version `try_activate_a2ui_extension` returns as the extension's activation and records nothing, `a2a-sdk` 1.x having nothing to record it in.
4. The basic `Modal` reaches the canvas from a scratch agent outside both repos, in Python on `a2a-sdk` 1.4.0 and `a2ui-a2a` 0.5.0, answering every question with the `Modal` of upstream's `catalogs/basic/v1/examples/modal.json` at `f30d0c1bf`, installed from its card URL on the basic catalog beside a kit agent.
5. The documents are found by searching both repos for the old versions, the old commit, the host-module interface, Stellify's version and `a2ui-a2a`, every hit read.

## Choices the spec leaves to the code

1. The kit's `stamped_part` builds its part with `create_a2ui_part`, after its own check that a message is stamped `"1.0"` or carries none; `a2ui_extension` is `get_a2ui_agent_extension`. `extract_action` and `a2ui_messages` stay the kit's own (found 2).
2. Stellify goes to 0.15.0 and the sdk to 0.13.0.
3. The pin of `scripts/recorded-verdicts.json` is left at `cde22ed`, where its verdicts were read (found 5); the registry snapshot's pin moves.

## Tracks

Each step's gates pass before the next.

1. **Weathervane on A2A 1.0.** `a2a-sdk` 1.4.0, `a2ui-a2a` 0.5.0, `a2ui-agent-sdk` 0.13.0, `a2ui-core` 0.8.0; the server from `a2a-sdk` 1.x's route factories, JSON-RPC alone; the card at A2A 1.0 with one interface; the executor on protobuf parts; its tests over A2A 1.0 JSON-RPC; ruff. Pushed when green.
2. **The kit and its seven agents.** `a2ui-agent-sdk` 0.13.0, `a2ui-core` 0.8.0, `a2a-sdk` 1.4.0 exactly, `a2ui-a2a` 0.5.0; the part and the card entry through the helpers; the scaffolder's generated pins; every agent relocked; each project's tests. Pushed when green.
3. **The platform runtime.** `@a2ui/web_core` and `@a2ui/react` 0.17.0 in every package that declares them; the host exports written again; the interface `0.17.0-v1.0`; the spec copy synced to `f30d0c1bf`; Stellify 0.15.0 with its build; the tests that name the interface; `pnpm verify`. Committed and pushed.
4. **The nine catalog packages.** 0.17.0 and Stellify at track 3's commit; each re-packed; the apps repo's `pnpm verify`. Committed and pushed.
5. **The registry snapshot.** Pinned to track 4's commit; the replay suites, a baseline moved only by a build hash taken again. Committed and pushed.
6. **The findings file and the delta register**, by decision 12.
7. **The basic `Modal`'s records**: the finding, `docs/design/client.md`, decision 42 of the task 12.13 spec, the Backlog line.
8. **The proof** of decision 13, the live looks through the tunnel.
9. **The documents** of decision 15 and open item 5.
