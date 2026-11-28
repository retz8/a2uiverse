# Handoff — 21.18 the catalogs on v1.0

## Where it stands

21.18 landed on the apps repo's `phase-21/flip`, created off `main` at `cde22ed` and checked out as the worktree `a2uiverse-apps/.claude/worktrees/flip`, in four commits: `59c5eba` (the Stellify pin and the versions), `418ba08` (the nine packages on v1.0 and the scaffolder), `4d82f86` (the agents' paths and the 26 converted files), `6f810ff` (READMEs and the skill). `6f810ff` is the commit the client's registry snapshot pins.

On the platform repo, `phase-21/flip` took two merges: `fix/converter-allof-properties` (`b78f5639`, the converter reading a component's own `properties` beside its `allOf`, an off-task chore), then `phase-21/18-catalogs-on-v1-0` (`6b71abf3`, the seven maps and the skill).

Neither flip branch is pushed: this session's permissions refused `git push`.

Two changes beyond the spec:

1. Calendar's and Gmail's `Surface` is `SurfaceContainer`, as v1.0 reserves `Surface`; their maps rename it.
2. The three render tests read 26 files, not 19 (Calendar 9, Gmail 12, Linear 5); all 26 are converted.

Proofs, spec decision 27:

1. Done: build, typecheck, tests and `stellify check` green for the seven app catalogs (28 turbo tasks); ESLint no errors, Prettier clean.
2. Done: each of the seven packed once, its descriptor naming `0.16.1-v1.0` and Stellify 0.14.0, its schema the `catalogs/v1.0/catalog.json` document.
3. Done: both templates scaffolded, the generated catalog's install, typecheck, tests and `stellify check` green, its id spelled with `v1.0`.
4. Done: the three-block test green for Shop A, Shop B and the `basic` template.
5. Done: `github-catalog/src/catalog.v1.test.ts`.
6. Done: every file painting in the seven catalogs keeps its verdict, beat 31's shell surface and Linear's `beat-1-my-issues.json` the named exceptions (the second on 21.17's line). The 12 files with a stop paint in the template catalogs or the agent kit's own test catalogs.
7. Done: the 26 files written by the converter, the three `surfaces.test.tsx` green.
8. Done: the search returns only clearValue's and setBoolean's argument named `path`.
9. Done: the two copies of `build-catalog-component` identical.
10. To do: part two of 21.14 on `6f810ff`, the 36 pictures holding.
11. To do: a Shop heading watched through the tunnel as it first draws.

## What's next

1. Push both flip branches.
2. Part two of the client sub-task 21.14 (its handoff, "What's next"); tick 21.18 with it (decision 12).
