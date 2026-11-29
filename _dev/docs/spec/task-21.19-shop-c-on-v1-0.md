# 21.19 — Shop C on v1.0

Shop C, Halide Supply's agent written by hand in Go on `a2a-go` with no A2UI library, migrated by hand to A2UI v1.0 alone: its card, its paints, its reading of a press, its tests and its READMEs. Sub-task 21.19 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), `[apps]`, on the apps repo's flip branch.

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-26 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 on npm, `a2ui-core` at 0.7.1, `a2ui-agent-sdk` at 0.12.1 and `a2ui-a2a` at 0.4.0 on PyPI, upstream pull requests 4171, 4170, 3930 and 4347 are open, and pull request 4418 is merged and in no release.

## Scope

- The apps repo's `phase-21/flip`, worked in its own worktree.
- Shop C's card, the messages it writes, its reading of a press, its tests and the schemas they hold.
- Shop C's two READMEs, and its cell in the "A2UI versions" column of the apps repo's root README, the table of what each agent is built with.
- One install of Shop C into an orchestrator run from the platform repo's `phase-21/flip`.
- A note on the integration and acceptance sub-task's line in `_dev/TODO.md`.
- Out: painting Shop C on the canvas — the integration and acceptance sub-task 21.21; the platform's own beats that name a `shop-c` slot — the dev harness sub-task 21.20.

## Locked decisions

### 1. The wire carries v1.0's names

Every message is stamped `"1.0"`. The card lists one A2UI entry, under `https://a2ui.org/a2a-extension/a2ui/v1.0`, its params flat, naming the basic catalog at `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json` (task 21.10's decisions 3 and 5). A binding is written `@path`; a child is a bare id and an action an object, as the pinned release reads them (phase decision 4).

### 2. What is already v1.0's stays

An answer stays one data part whose data is the list of its messages, marked `application/a2ui+json`. A press is read by its content, from one message or from a list, as today. The agent test sends the renderer's capabilities on `a2uiRendererCapabilities` under `1.0`.

### 3. A hyphen in a component id becomes an underscore

Every component id takes the converter's rule: a hyphen becomes an underscore (task 21.18's decision 18). The press names, the surface ids and the data model's keys are not component ids and stay.

### 4. Headings are Markdown

The listing's title and the policy's title are written with `### ` at the start of their text, their variant dropped. The opened camera's name, bound to `/detail/name`, is a `formatString` call whose value is `### ${/detail/name}`.

### 5. Shop C takes none of v1.0's additions

Shop C paints what it paints today, in v1.0's spelling: no components or data model inline in `createSurface`, no `@index`, no `userMessage`, and no reading of the renderer's capabilities. Phase decision 5 holds for Shop C.

### 6. The schemas come from the sdk's commit

The v1.0 schemas and the v1 basic catalog Shop C's tests validate against are copied unchanged from upstream at `7a776e7a4` of 2026-11-23, the commit the sdk's vendored spec is read at (task 21.10's decision 2). The v0.9.1 copies go.

### 7. Shop C's own suite checks the identifier rule

A test in Shop C's suite holds every component id of every answer Shop C writes to the v1.0 identifier rule (UAX #31), which the v1.0 schemas do not check.

### 8. The paints are judged once by the sdk's validator

Every answer Shop C's schema test covers is dumped once and judged by the sdk's v1.0 validator and its schema-form check, from the platform repo's checkout. The dump is not kept, and the apps repo gains no dependency.

### 9. Shop C is installed from its card URL on the flipped platform

Shop C, run from the apps repo's flip branch, is installed from its card URL alone into an orchestrator run from the platform repo's `phase-21/flip`: its card passes the door that turns older cards away, and its entitlement reads as the v1 basic catalog. Nothing is painted on the canvas.

### 10. The card is 0.2.0

The card's version moves from 0.1.0 to 0.2.0.

### 11. The READMEs say v1.0

Shop C's two READMEs are written for v1.0, and its cell in the root README's "A2UI versions" column reads `1.0`.

### 12. A note from 21.19 goes on 21.21's line

The integration and acceptance sub-task 21.21: Shop C's card is 0.2.0 and was installed from its URL into the flipped orchestrator; its painting on the canvas is 21.21's.

### 13. What proves it

1. Shop C's formatting, vet and tests green on the apps repo's flip branch, the schema test on decision 6's copies and decision 7's test among them.
2. Decision 8's run.
3. Decision 9's install.

## Invariants

- Nothing the person sees on Shop C's surfaces changes.
- Shop C takes no A2UI library and no dependency on the platform repo.
