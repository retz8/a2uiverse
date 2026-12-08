# Handoff: task 23.2, the exchange rates app (Florin)

`[WIP]`, built as far as decision 18 allows: Florin is packed and drawn, and the browser test of its look fails as the finding predicts. What remains waits on sub-task 23.8, the fix to the client's stylesheet loader. Worked on `main` in both repos, no worktree.

Spec: `_dev/docs/spec/task-23.2-the-exchange-rates-app.md`. Notes file: `_dev/docs/phase-23-universal-catalogs-notes.md`.

## Commits

- `a2uiverse-apps`: `8bc125e` (Florin's agent and catalog, the lint block, the Node floor), `3fe64be` (READMEs, `CLAUDE.md`). **Not pushed.**
- `a2uiverse`: `10dd914b` (the snapshot pin, the `florin` beat, `e2e/florin.spec.ts`, the collision detector's known-violations list, the test harness, the launcher's `travel` tier), `c8596494` (finding 58, `SPEC.md` sections 9.2, 9.4 and 16, the notes file, the READMEs, the tunnel environment). Not pushed.
- Gates at the last commits: `pnpm verify` green in both repos; the client's 182 browser tests pass, the look test among them as an expected failure.

## Blocker before anything else

The registry snapshot pins `a2uiverse-apps` `8bc125e3`, which exists only on this machine. Local builds reuse the cached checkout in `packages/registry-snapshot/.checkout/`; a fresh clone or the nightly run cannot build the snapshot until the apps repo is pushed. The push was asked and not yet answered.

## Next, after 23.8 lands

1. The look test in `apps/client/e2e/florin.spec.ts` (the card's padding 16px, its text 14px) passes; take its `test.fail` off. Florin's lines in the collision detector's known-violations list come out as the fix removes them; the list's own test fails on any line no longer matched.
2. Florin's first live runs through the tunnel (decision 20, item 3): published by Stellify, installed, started with `pnpm dev:all --tier travel`, one question, an amount typed, a currency chosen through the select, the wait for the press measured.
3. Into the notes file's "The first live runs": the runs and the measured wait (decision 10). A wait that is poor for a converter goes back to the user as a question.
4. Then wrap up: tick 23.2.

## Open threads, for 23.8's spec

- Spartan UI's dark theme is written on `:root.dark`; Florin's elements mark themselves `dark`, which nothing maps onto `:root.dark`.
- Two of Florin's collision findings are the detector's reading: `--brn-select-width`, set on the select's list at run time, and a `focus-visible` class read from Tailwind's `focus-visible:` prefix as Primer's class.

## Choices made in implementation, open to change

- The dated rows cover 7 days; `deterministic` opens on 100 US dollars to euros; `live` converts from US dollars when a question names no currency, and to a named place's currency.
- A snapshot pair off the euro is the ratio of its two euro rates, rounded as Frankfurter rounds (five significant figures, at least two decimals), so it can differ from Frankfurter's in the last figure.
- `@ng-icons` is at 33.4.0, the highest Spartan UI's tool allows, not the latest 36.2.0.
- The launcher's rule of task-22.3 decision 4 is narrowed: an app at the top of the checkout is in `default` or `travel`.
