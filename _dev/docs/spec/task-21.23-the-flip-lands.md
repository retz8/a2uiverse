# 21.23 — The flip lands

The flip branches of both repos merged into `main`, the last v0.9 commit of each `main` tagged, the gates green on `main`. Sub-task 21.23 of Phase 21 (`_dev/docs/spec/phase-21-v1-0-migration.md`), the landing of phase decision 10, "step 2 lands through one flip branch in each repo".

The upstream check (phase decision 17) read `upstream/main` at `36725eee0` of 2026-11-26 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 and `@a2ui/markdown-it` at 0.2.4 on npm, `a2ui-core` at 0.7.1, `a2ui-agent-sdk` at 0.12.1 and `a2ui-a2a` at 0.4.0 on PyPI, upstream pull requests 4171, 4170, 4347 and 3930 are open, and pull request 4418 is merged and in no release.

## Scope

- The converter, `packages/converter`, removed from the platform's `phase-21/flip`.
- The tag `last-v0.9` on each repo's `main`, and one merge of `phase-21/flip` into `main` in each repo.
- The git-ignored working state of each flip checkout carried into its repo's `main` checkout.
- The gates and one launch on `main`, then `main` pushed in both repos.
- The worktrees and branches of Phase 21 removed.
- Out: the live suite run again; any change to a README, a design record or CLAUDE.md, none naming the converter or the flip branch outside the converter's own lines.

## Locked decisions

### 1. The converter leaves in one commit on the platform's flip branch

One commit on `phase-21/flip`, made in the flip checkout at `.claude/worktrees/flip`, removes `packages/converter`, its two lines in `.prettierignore` and its entry in the lockfile, `pnpm verify` green before it is committed. The comments in `apps/client/src/beats/beatFixtures.ts` and the agent kit's `beats.py`, and the sentence in `docs/design/agent-kit.md`, that say the converter wrote a recording's `convertedFrom` stay as written.

### 2. `last-v0.9` tags each repo's `main` before its merge

A lightweight tag `last-v0.9` on each repo's `main` tip just before its merge. The tags are kept local.

### 3. One `--no-ff` merge in each repo

Each repo's `main` takes `phase-21/flip` by one merge commit, `last-v0.9` its first parent, the apps repo's included although its `main` could fast-forward. The Stellify commit the nine catalog packages pin, `f63463c4`, and the apps commit the registry snapshot pins, `6f810ff`, are reachable from `main`.

### 4. The `main` checkouts take the flip checkouts' working state

The flip checkouts' git-ignored working state moves into the `main` checkouts byte for byte: in the platform repo, `apps/orchestrator/.state`, `apps/marketplace/.state`, `scripts/.state` and the sixteen screen-baseline folders under `apps/client/e2e/`; in the apps repo, each agent's `.state`. The `main` checkouts' own copies of those folders are kept in the scratchpad until the gates and the launch of decision 5 pass, then deleted. The stale `.recordings/` captures in the apps repo's `main` checkout are deleted.

### 5. What proves the landing

On the `main` checkouts after the merge: `pnpm verify` green uncached in both repos; the client's replay suite green against the baselines decision 4 carried in; one launch of the three processes from the platform's `main` checkout through the tunnel, the boot leaving `registry.json` byte for byte unchanged and one question answered by an installed app's paint, nothing published and no Update pressed. The live suite is not run again.

### 6. `main` is pushed in both repos

Once decision 5 passes, `main` is pushed to `origin` in both repos. The `last-v0.9` tags are not pushed.

### 7. Phase 21's worktrees and branches go

After the push and the launch, the flip checkout of each repo and `.claude/worktrees/22-records` are removed; the nine local `phase-21/*` branches of the platform repo, the apps repo's `phase-21/flip` and `fix/converter-allof-properties` are deleted, each contained in `main`; `origin/phase-21/flip` is deleted in both repos. The other branches are left as they are.

### 8. The order

The converter's removal and the flip branch pushed; the `last-v0.9` tags; the apps repo's merge, then the platform's; the working state carried in; the gates and the launch; `main` pushed; the worktrees, the branches and the scratchpad copies removed.
