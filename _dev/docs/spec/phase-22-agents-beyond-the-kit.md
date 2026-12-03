# Phase 22 — Agents beyond the kit

Phase 22 of [`_dev/TODO.md`](../../TODO.md). Two small agents are built in `a2uiverse-apps` without the agent kit, each on an agent framework of its own, and the launcher learns to start an agent that is not a kit agent. With the two agents that already compose without the kit, they are the examples that the guide of Phase 24 (the community proposal) points at. Amends section 9.4 of [`SPEC.md`](../../../SPEC.md) and closes one Backlog line of `_dev/TODO.md`.

These words are used throughout.

1. The kit is `a2ui-agent-kit`, the vendor-agent SDK that the seven apps of `a2uiverse-apps` are built on, in Python on Google ADK. A kit agent is an agent built on it.
2. Shop C is the mock store written by hand in Go on the Go A2A SDK, with no A2UI library, built in task 20.10 ([its spec](task-20.10-the-hand-written-a2a-1-0-agent.md)).
3. The Node restaurant finder is upstream A2UI's sample agent in [`samples/agent/node/restaurant_finder`](https://github.com/a2ui-project/a2ui/tree/7a776e7a476b61215ec68c6511f3b8f1921d6e24/samples/agent/node/restaurant_finder), written in TypeScript with no agent framework.
4. A long-tail agent is an agent for the long-tail scenario of section 3 of `SPEC.md`: "small agents nobody would ever aggregate".
5. A themed basic catalog is the A2UI basic catalog under a theme of its own, as Shop A's is (section 9.2 of `SPEC.md`).
6. Stellify is the platform's pack and publish tool.
7. The launcher is the set of scripts in `scripts/` of `a2uiverse` that starts the apps, and its roster is the list of apps it starts.
8. `paintMeta` is the kit's per-paint shell object, the one thing a kit agent sends for A2UIVerse alone.
9. The upstream check is decision 17 of the [Phase 21 spec](phase-21-v1-0-migration.md): each sub-task starts by reading the releases on npm and PyPI of the packages A2UIVerse uses beside the versions it pins, and the upstream pull requests it waits on; its spec opens with what the check read; a new release moves the pin, and the sub-task that starts absorbs the move in both repos.

Read on 2026-12-01, the facts these decisions rest on.

1. Upstream A2UI's architecture overview, at the pinned commit `7a776e7a4` ([`ArchitecturePipelineOverview.astro`](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/docs/site/src/components/docs/overview/ArchitecturePipelineOverview.astro)), says that an agent "calls your tools and the model (GenAI SDK, ADK, A2A, Anthropic, OpenAI, LangChain)".
2. Upstream's [agent integration guide](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/docs/site/src/content/docs/guides/agent-integration.mdx), at the same commit, says that Agent SDKs are available for TypeScript, Python and Dart. Its section "AG-UI and CopilotKit" has CopilotKit stream A2UI surfaces over AG-UI, with Google ADK, LangGraph and AWS Strands among its integrations.
3. Every sample agent upstream ships at that commit is built on ADK, except the Node restaurant finder.
4. The A2A project's sample repository, [`a2aproject/a2a-samples`](https://github.com/a2aproject/a2a-samples), last pushed on 2026-11-30, has a Python agent on LangGraph ([`samples/python/agents/langgraph`](https://github.com/a2aproject/a2a-samples/tree/main/samples/python/agents/langgraph)), and its [JavaScript samples](https://github.com/a2aproject/a2a-samples/tree/main/samples/js) depend on Genkit.
5. The acceptance list of the Phase 21 spec (decision 15, item 4) has the Node restaurant finder, unmodified, installed from its URL alone and painting in v1.0.
6. The latest releases of upstream's agent-side packages are the versions the platform pins: `a2ui-agent-sdk` 0.12.1, `a2ui-core` 0.7.1 and `@a2ui/agent` 0.2.1, each of 2026-11-23. `a2ui-a2a` 0.4.0 requires `a2a-sdk` below 0.4.0.
7. The launcher starts every roster entry as a kit agent, and Shop C is started, installed and published by hand (decision 18 of the task 20.10 spec, and a Backlog line of `_dev/TODO.md`).

## Scope

1. Two new agents in `a2uiverse-apps`, neither built on the kit: one in Python on LangGraph, one in TypeScript on Genkit.
2. The launcher taking an agent that is not a kit agent, with Shop C and the two new agents in its roster.
3. The platform fixes that the two new agents force.
4. A notes file of what joining A2UIVerse took beyond upstream's documentation.
5. The proof: one live sitting.
6. The writing: the READMEs, section 9.4 of `SPEC.md`, the launcher's README, the tunnel environment document, the two findings files and `_dev/TODO.md`.
7. The pin moved to upstream's releases of 2026-12-01, in both repos, with what they unblock: Weathervane on A2A 1.0, and the kit returned to `a2ui-a2a` and relocked on `a2a-sdk` 1.4.0.
8. Out: AG-UI and CopilotKit; an agent on the JVM or on .NET; sign-in on the two new agents; a merged view; a recording; the guide of Phase 24 itself; any change to Shop C, or to the kit beyond the pin move's; the Node restaurant finder in the launcher or in the sitting; covering A2A versions or bindings.

## Locked decisions

### 1. The agents are the examples the guide of Phase 24 points at

The agents of this phase are the worked examples that Phase 24's guide to bringing your own agent points at. Each differs from the kit, and from every other example, on a named axis.

### 2. Two new agents beside two that already count

Shop C and the Node restaurant finder already compose without the kit and count as examples as they are. The phase builds two more.

| Example                    | Language   | Agent framework | Model  | Catalog                      |
| -------------------------- | ---------- | --------------- | ------ | ---------------------------- |
| Shop C                     | Go         | none            | none   | the public basic catalog     |
| The Node restaurant finder | TypeScript | none            | Gemini | the public basic catalog     |
| New in this phase          | Python     | LangGraph       | Claude | the public basic catalog     |
| New in this phase          | TypeScript | Genkit          | Gemini | a themed basic catalog of its own |

Amended by task 22.4 decision 4: the Genkit agent runs Claude.

### 3. LangGraph in Python, Genkit in TypeScript

The Python agent is built on LangGraph and the TypeScript agent on Genkit.

### 4. Both are long-tail agents

Each new agent is a long-tail agent: small, with a real purpose, over a public source, and asking no sign-in.

### 5. Claude on the LangGraph agent, a catalog of its own on the Genkit agent

The LangGraph agent runs Claude and paints in the public basic catalog, with nothing packed. The Genkit agent runs Gemini and brings a themed basic catalog of its own, packed by Stellify.

Amended by task 22.4 decision 4: the Genkit agent runs Claude, through Genkit's Anthropic plugin.

### 6. Built by upstream's book

Each new agent is written from public documentation alone: upstream A2UI's agent integration guide, its framework's own documentation and the documentation of the A2A project's SDK. It uses its framework for the model and the tools, upstream's Agent SDK for A2UI (`a2ui-agent-sdk` in Python, `@a2ui/agent` in TypeScript) and the A2A project's SDK for the wire, from released packages only.

It copies nothing from the kit and sends nothing written for A2UIVerse alone, so it sends no `paintMeta`. It serves the A2A version and the bindings its packages give, and nothing is added to cover more.

A released package that blocks the agent is a finding, recorded in [`_dev/a2ui-findings.md`](../../a2ui-findings.md) or [`_dev/a2a-findings.md`](../../a2a-findings.md) and worked around inside the agent in the smallest way. A fault in a framework or an SDK goes upstream on its own track.

### 7. The latest release at each agent's start

Each new agent installs the latest release of each package on the day its sub-task starts, locked at exact versions.

### 8. The upstream check keeps going until we release

The upstream check runs at the start of every sub-task of this phase, and keeps going after the phase until we release. A release that moves the pin is absorbed by the sub-task that starts. The releases of 2026-12-01, found by the check of 2026-12-02 at the start of the launcher's sub-task, are absorbed by a sub-task of their own.

### 9. The platform gives way

A new agent that is built by upstream's book and does not compose is a platform finding. It is fixed as a sub-task of this phase, before the acceptance sitting, and the agent is never changed to suit the platform. A fix that would overturn a decision locked in `SPEC.md` or in an earlier phase spec goes back to the user as a question.

### 10. The launcher takes an agent that is not a kit agent

One sub-task in `a2uiverse` has the launcher start, install and publish an agent that is not a kit agent. Shop C and the two new agents join its roster, and the Backlog line for it closes.

### 11. AG-UI and CopilotKit are Phase 25's

An agent that carries A2UI over AG-UI, CopilotKit's among them, is out of this phase and belongs to Phase 25 (More transports).

### 12. What proves the phase

1. The gates: each new agent's own tests, formatting and lint pass in its own toolchain, its tests calling no model, and `pnpm verify` is green in both repos.
2. Stellify previews and publishes each new agent: the LangGraph agent from its card URL with nothing packed, the Genkit agent with its catalog artifact.
3. One live sitting through the tunnel in the browser ([tunnel environment](../tunnel-environment.md)), on scratch state, started by the launcher. Each new agent is published, discovered from a question that needs it through the offer in its slot, and installed there. Each answers live on its own model and its public source, takes a press inside its fragment, and stands on a canvas beside at least one existing app. The Genkit agent is drawn in its own catalog. The compositions are layout only.
4. Shop C is started by the launcher in the same sitting.
5. Every finding is closed or filed: a platform finding fixed under decision 9, a framework's or an SDK's recorded in the findings files.

No recording is made. No canvas is asked to hold all four examples at once.

### 13. The documents the phase changes

In `a2uiverse-apps`:

1. Each new agent's README: what it is, a quick start and how it connects to A2UIVerse.
2. The root README: its tables, and every sentence the new agents make false.

In `a2uiverse`:

3. [`SPEC.md`](../../../SPEC.md), section 9.4: a line for the long-tail agents beside the vendor agents and the mock stores.
4. The launcher's README ([`scripts/README.md`](../../../scripts/README.md)).
5. The [tunnel environment](../tunnel-environment.md): the new agents' ports.
6. The two findings files.
7. `_dev/TODO.md`.
8. A design record, only where platform code changes.

### 14. A notes file for the guide

A notes file in `_dev/docs/` is kept while the two agents are built. It records every step that joining A2UIVerse took and that upstream's documentation does not cover: what the card had to say, how the catalog was packed and published, what failed first and why. It holds facts only, and the guide itself stays Phase 24's.

### 15. The sub-tasks and their order

1. The LangGraph agent, in `a2uiverse-apps`.
2. The pin moved to upstream's releases of 2026-12-01, in both repos, after the LangGraph agent, with Weathervane moved to A2A 1.0 and the kit returned to `a2ui-a2a` and relocked.
3. The launcher taking an agent that is not a kit agent, in `a2uiverse`, in parallel with the pin move and with the Genkit agent. It starts against Shop C, and each new agent's roster entry is added by whichever lands second, the agent's sub-task or the launcher's.
4. The Genkit agent with its catalog, in `a2uiverse-apps`, after the pin move.
5. Acceptance, after the other four.

A platform finding becomes a sub-task of its own when it is found, and lands before the acceptance sitting.

## Invariants

1. An existing A2UI agent composes with zero changes (section 14 of `SPEC.md`). The two new agents compose knowing nothing of A2UIVerse.
2. Neither new agent depends on the kit or copies from it.
3. Shop C and the kit are not changed by this phase, except the kit's return to `a2ui-a2a` and its relock on `a2a-sdk` 1.4.0 in the pin move (task-22.2 decisions 9 to 11).
4. Every run of the sitting is live.

## Open items

Left to each agent's own spec:

1. What the agent is about, and which public source it reads.
2. The exact Claude model of the LangGraph agent.
3. Whether the agent has a mode that calls no model.
4. Its folder and its ports.
5. Whether the LangGraph agent is built the way CopilotKit's documentation builds one, with an A2A endpoint beside it. CopilotKit's A2UI documentation has not been read.

Left to the launcher's own spec:

6. How a roster entry describes an agent that is not a kit agent.
7. Which tier Shop C and the two new agents sit in.

Left to Phase 24's spec:

8. Whether Phase 25 (More transports) moves ahead of Phase 24.
