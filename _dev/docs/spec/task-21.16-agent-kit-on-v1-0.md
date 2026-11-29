# 21.16 — The agent kit on v1.0

The agent kit and the scaffolder (`create-a2ui-agent`) of `a2uiverse-apps` moved to A2UI v1.0 alone: the per-app version setting gone, the card's one v1.0 entry, the renderer's capabilities read by upstream's reader, the stamp, the prompt and the checks at v1.0, Direct JSON kept, and the scaffolder producing a v1.0 app. Sub-task 21.16 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), `[apps]`, on the flip branch of each repo.

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-25, the commit the catalogs sub-task 21.18 read, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 on npm, `a2ui-core` at 0.7.1 and `a2ui-agent-sdk` at 0.12.1 on PyPI, upstream pull requests 4171, 4170 and 3930 are open, pull request 4418 is merged and in no release, and `a2ui-a2a` 0.4.0 requires `a2a-sdk` below 0.4.0.

## Scope

- The apps repo's flip branch, worked in its own worktree (task 21.18's decision 9).
- The agent kit: its version setting, the choice of a version per request, the card's A2UI entry, its reading of the renderer's capabilities and data model, its reading of a press, the stamp and the mark, the prompt, its checks, the version a catalog document is read at, its two test catalogs, its test payloads, and its version.
- The scaffolder: the generated app's version setting, the agent templates, their tests, the five payload files that paint in a template catalog (task 21.18's decision 5), and its test snapshot.
- The agent kit's README, the sentences about the kit in the apps repo's root README and CLAUDE.md, and, on the platform repo's flip branch, the agent kit's design record (`docs/design/agent-kit.md`).
- One finding in `_dev/a2ui-findings.md` and notes on other sub-tasks' lines in `_dev/TODO.md`.
- Out: the seven agents, their configs, test helpers, tests, prose, examples, goldens, fixtures and recorded beats, and the apps repo's root README lines on each agent's own versions — the agents sub-task 21.17; Shop C — sub-task 21.19; a kit agent on the canvas — the dev-harness sub-task 21.20 and the integration and acceptance sub-task 21.21; SPEC and the platform's root README — the records sub-task 21.22; `a2ui-a2a` (phase scope).

## Locked decisions

### 1. The kit and the scaffolder alone are green

21.16 is proven by the agent kit's own tests and the scaffolder's own tests, the scaffolder's generate-and-run test among them, red on the apps repo's flip branch since 21.18. The seven agents stay red on that branch until the agents sub-task 21.17, which owns their configs, helpers and tests whole.

### 2. Every request is answered in v1.0

The per-app version setting, `a2ui_versions`, and the choice of a version per request are deleted. Every request is answered in v1.0, whatever it names, and no extension header is read. A press is read only when stamped `"1.0"`; a message stamped anything else falls where a message with no action falls today.

### 3. The renderer's capabilities are read by upstream's reader

The kit reads the catalog ids a renderer advertises with `read_renderer_capabilities` of `a2ui-agent-sdk`, for `"1.0"`, and its own reading is deleted.

### 4. A malformed capabilities object is read as none sent

Where upstream's reader refuses the capabilities a request carries, the kit logs a warning naming what the reader said and paints in the app's current catalog, as for a request that carries none.

### 5. The model is shown four messages and allowed four

The prompt shows the model `createSurface`, `updateComponents`, `updateDataModel` and `deleteSurface`, and the kit's end-of-attempt check refuses a payload carrying any other message, as a correction to the model.

### 6. The kit is 0.3.0, the scaffolder stays 0.1.0

`a2ui-agent-kit` becomes 0.3.0. `create-a2ui-agent` keeps its version, 0.1.0.

### 7. The kit says what `convertedFrom` is

Where the kit writes a beat file's envelope, one sentence says a converted beat also carries `convertedFrom`, which the converter writes and a fresh recording never does (task 21.11's decision 15). No code reads the field.

### 8. The two test catalogs keep their ids, and their payloads cross by hand

The kit's two test catalogs, `https://example.test/a2uiverse-kit/basic/catalog.json` and `https://example.test/a2uiverse-kit/custom/catalog.json`, are rewritten in place in v1.0's layout under the same ids. The kit's test payloads are migrated by hand, by the converter's rules, as the scaffolder's five payload files are.

### 9. The kit's documents move here, on each repo's flip branch

On the apps repo's flip branch: the agent kit's README and the sentences about the kit in the root README and CLAUDE.md. On the platform repo's flip branch: the agent kit's design record, `docs/design/agent-kit.md`.

### 10. The stamp writes `"1.0"` and refuses any other

The stamp writes `"1.0"` on a message that carries no version and raises on a message stamped anything else, naming the stamp.

### 11. A catalog document says its own version, and it says `"1.0"`

The kit asks for no version when it loads a catalog document. A catalog line whose document declares anything other than `protocolVersion: "1.0"` stops the app before it serves, naming the path and the version, the current line and an old line alike; a document declaring none is refused by `a2ui-agent-sdk` in its own words.

### 12. No targeted correction for v0.9's forms

The kit's check that names the valid move for a binding on a property that takes none is rewritten for `@path`, and no check is added for a binding written `path` or a call written `call`: the correction is the `a2ui-agent-sdk` validator's own. If a turn of decision 15 shows a model writing v0.9's forms and failing to correct itself, that comes back to the owner before anything is built.

### 13. What earlier decisions fix

1. The card lists one A2UI entry, under `https://a2ui.org/a2a-extension/a2ui/v1.0`, its params flat, holding `supportedCatalogIds` and nothing else (task 21.10's decision 5).
2. An A2UI part is one message, marked `application/a2ui+json` in `metadata.mimeType` and in `media_type` (task 21.10's decision 4); the older mark is deleted.
3. The data model is read from `a2uiRendererDataModel` alone (task 21.13's decision 2).
4. A `rendererFunctionResponse`, a `callAgentFunction` and an `error` fall where a message with no action falls today.
5. The old catalog line, `catalog_kind`, Direct JSON and the kit's own part-building in place of `a2ui-a2a` stay as they are.
6. The scaffolder's generated config loses the version setting, and its agent templates, their tests, the five payload files and the snapshot are in v1.0.

### 14. A fresh scaffold passes the platform's publish gate

A freshly scaffolded app of each template, made from the commit pushed to the apps repo's flip branch, is packed with Stellify 0.14.0 and published to a marketplace run from the platform repo's flip branch, passing the whole gate, the hello-fragment smoke test among it. The push waits for the owner's word.

### 15. One `stub` turn per template on a real model

On a freshly scaffolded app of each template, one turn in `stub` mode is asked of the agent directly, with no canvas, on the kit's default model, and ends in a paint the kit's checks accept. The number of attempts each took is recorded.

### 16. One finding

`read_renderer_capabilities` of `a2ui-agent-sdk` 0.12.1 refuses a `"1.0"` capabilities entry that carries a key beside `supportedCatalogIds` and `inlineCatalogs`, where the v1.0 `renderer_capabilities.json` does not close the object to other keys. It is finding 43 in `_dev/a2ui-findings.md`.

### 17. Notes from 21.16 go on other sub-tasks' lines

1. The agents sub-task 21.17: each agent's `a2ui_versions` line, the `versions` argument of its test helpers and the tests reading the setting go; a fixture stamped anything other than `"1.0"` stops in the kit (decision 10); the prompt shows four messages (decision 5), which moves every prompt golden; the kit is 0.3.0; the note on `convertedFrom` leaves the line (decision 7).
2. The records sub-task 21.22: finding 43, and one lead beside task 21.10's on `Catalog.fromJson`: `a2ui-agent-sdk` 0.12.1 loads a v0.9 catalog document as a v1.0 catalog when v1.0 is asked for, and accepts a v1.0 paint against it.

No Backlog line is added.

### 18. What proves it

1. The agent kit's tests and the scaffolder's tests green, the generate-and-run test over both templates among them.
2. Decision 14's publish, for each template.
3. Decision 15's two turns.

## Invariants

- No file of the seven agents changes in 21.16.
- The kit takes none of v1.0's additions (phase decision 5).
