# 22.1 — The LangGraph agent

Sub-task 22.1 of [Phase 22](phase-22-agents-beyond-the-kit.md) in [`_dev/TODO.md`](../../TODO.md), an `[apps]` sub-task: its code lands in `a2uiverse-apps`. One small weather agent is built there in Python on LangGraph, running Claude, from public documentation alone and without the agent kit. It works under decisions 4 to 7 and 14 of the phase spec (both are long-tail agents; Claude on the LangGraph agent; built by upstream's book; the latest release at each agent's start; a notes file for the guide) and settles open items 1 to 5 of that spec.

The upstream check (phase decision 8) read `upstream/main` at `780bb6f08` of 2026-11-30 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.16.1 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.7.1, `a2ui-agent-sdk` at 0.12.1 and `a2ui-a2a` at 0.4.0 on PyPI, upstream pull requests 4170, 4171, 4347 and 3930 are open, and pull request 4418 is merged and in no release. Beside them it read `a2a-sdk` on PyPI, which released 1.3.1 on 2026-11-17 and 1.4.0 on 2026-11-30; decision 18 says what is done with that.

These words are used throughout.

1. Weathervane is the agent this sub-task builds.
2. The kit is `a2ui-agent-kit`, the vendor-agent SDK the seven apps of `a2uiverse-apps` are built on.
3. Upstream's guide is upstream A2UI's [agent integration guide](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/docs/site/src/content/docs/guides/agent-integration.mdx), read at the pinned commit `7a776e7a4`.
4. `a2ui-a2a` is upstream's Python package for A2UI on A2A: it builds the A2UI parts, reads a renderer's message from an A2A message and writes the card's A2UI entry.
5. A press is the A2UI `action` message a client sends when the person presses something inside a fragment.
6. A mark is the MIME type a data part carries in its part metadata, as `mimeType`.
7. The public basic catalog is the standard A2UI basic catalog, held by the platform for every app.
8. The credit is the line "Weather data by Open-Meteo.com" with its link to `https://open-meteo.com/`.
9. Stellify is the platform's pack and publish tool. The launcher is the set of scripts in `scripts/` of `a2uiverse` that starts the apps, and its roster is the list of apps it starts.
10. The notes file is the file decision 14 of the phase spec asks for: what joining A2UIVerse took that upstream's documentation does not cover.

Read on 2026-12-01, the facts these decisions rest on. An item marked run was run; the rest was read from source or from the page named.

1. Upstream's guide takes a Python agent through five steps, none of which uses Google ADK: install `a2ui-agent-sdk`, build a generator over the basic catalog at v1.0, append its prompt snippet to the system prompt and feed the model's text stream through its stream parser, handle a renderer's message, and serve a transport. Of the model it says "substitute any streaming LLM SDK".
2. `a2ui-agent-sdk` 0.12.1 depends on neither `a2a-sdk` nor `google-adk`. The basic catalog is bundled in `a2ui-core` as code, and its v1.0 id is `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`.
3. The guide's section on A2A uses `a2ui-a2a` inside a plain A2A `AgentExecutor`. Its snippet leaves two helpers undefined, the one that prepares a session and the one that sends parts, and returns nothing at all when the caller activated no A2UI extension.
4. [`a2ui-a2a` 0.4.0](https://pypi.org/project/a2ui-a2a/0.4.0/), of 2026-11-17, requires `a2a-sdk` from 0.3.0 below 0.4.0. The `a2a-sdk` 1.4.0 wheel lacks three things `a2ui-a2a` uses: the `DataPart` and `TextPart` classes and the request context's `add_activated_extension`. Run: a resolve of `a2ui-agent-sdk`, `a2ui-core`, `a2ui-a2a`, `langgraph`, `langchain-anthropic` and `a2a-sdk` holds `a2a-sdk` at 0.3.26, of 2026-04-09, the last of its line. Upstream's main branch allows `a2a-sdk` below 2 ([pull request 4418](https://github.com/a2ui-project/a2ui/pull/4418)), in no release.
5. `a2ui-a2a` turns A2UI on for a request only when the caller names an A2UI extension in the A2A extensions header ([`extension.py`](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/python/a2ui_a2a/src/a2ui/a2a/extension.py)). The platform's [design record for A2UI on A2A](../../../docs/design/a2ui-on-a2a.md) has the orchestrator name the v1.0 extension in that header, spelled `X-A2A-Extensions` to an agent on A2A 0.3.
6. `a2ui-a2a` takes an incoming part as A2UI only when its part metadata carries the mark ([`parts.py`](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/python/a2ui_a2a/src/a2ui/a2a/parts.py)), and writes one A2UI message per part. The protocol delta register in section 14 of [`SPEC.md`](../../../SPEC.md) records that toward an agent on A2A 0.3 over HTTP+JSON and gRPC `@a2a-js/sdk` drops every part's metadata, so the mark arrives on JSON-RPC alone (finding 9 of [`_dev/a2a-findings.md`](../../a2a-findings.md)).
7. No upstream Python document says whether an A2UI part rides the message of a status update or an artifact. Upstream's Node restaurant finder puts its parts in the message of a status update ([`src/a2a.ts`](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/samples/agent/node/restaurant_finder/src/a2a.ts)). The A2A project's [LangGraph sample](https://github.com/a2aproject/a2a-samples/tree/main/samples/python/agents/langgraph) sends its final answer as an artifact. The same register row of `SPEC.md` has the platform read A2UI "from a bare message and from the status message of a task or a status update, never from an artifact".
8. In a stream, the SDK's parser stops reading at the first block that fails validation ([`processor.py`](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/python/a2ui_agent/src/a2ui/processor/processor.py), `after_rejected_block`, `"end"` by default). The guide shows a retry, the model asked again with the validation failure, only for a buffered call.
9. Upstream's [v1.0 extension specification](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md) says an agent "MUST NOT send `application/a2ui+json` DataParts" to a caller whose message carries no `a2uiRendererCapabilities` entry for its version. It also says a part's `data` "MUST be an array of messages", where `a2ui-a2a` writes one message object.
10. The latest releases on PyPI: `langgraph` 1.2.24, `langchain` 1.5.2, `langchain-anthropic` 1.7.13 and `anthropic` 2.15.0. The three LangChain packages require Python 3.11 or newer.
11. The A2A project's LangGraph sample is a currency converter over Frankfurter, running Gemini, on `a2a-sdk` 0.3 over JSON-RPC alone. It keeps the conversation in LangGraph's in-memory checkpointer, keyed by the A2A `contextId`.
12. LangGraph's own [A2A endpoint](https://docs.langchain.com/langsmith/server-a2a), in its Agent Server, speaks A2A 1.0 over JSON-RPC, carries A2UI v0.9 alone and generates its card.
13. CopilotKit's [page on A2UI from LangGraph](https://docs.copilotkit.ai/langgraph/generative-ui/a2ui) carries A2UI over AG-UI, at v0.9, and shows no A2A endpoint beside the agent. No published example of a LangGraph agent emitting A2UI over an A2A server of its own was found.
14. Open-Meteo's [terms](https://open-meteo.com/en/terms) and [licence](https://open-meteo.com/en/licence): "No API key, no sign-up, no credit card."; "Less than 10'000 API calls per day, 5'000 per hour and 600 per minute."; "You may only use the free API services for non-commercial purposes.", its examples of non-commercial use including "Use in educational content"; the data under CC BY 4.0; "You must include a link next to any location Open-Meteo data are displayed". Run: its place search and its forecast endpoint each answered in about a second.
15. Upstream's Node restaurant finder, by its [README](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/samples/agent/node/restaurant_finder/README.md), reads its model key from the environment or a `.env` file and, when the key is missing, "prints an error message and exits with status 1".
16. The kit and its seven agents require `a2a-sdk` from 1.3.0 below 2.0.0, and their eight lockfiles hold 1.3.0. The upstream check of Phase 21 never read that package (the opening of the [21.23 task spec](task-21.23-the-flip-lands.md)).

## Scope

1. Weathervane, in `a2uiverse-apps`: the agent, its card, its tests and its gates.
2. One live run of it against the platform, by hand.
3. Its two READMEs, the notes file started, the findings it produces, and a Backlog line in `_dev/TODO.md`.
4. Out: the launcher's roster entry, which the launcher's sub-task (22.3) adds unless it lands first (phase decision 15); the publish through the marketplace, the offer in a slot and the canvas beside an existing app, which are acceptance's (22.5); the apps repo's root README, section 9.4 of `SPEC.md`, the launcher's README and the tunnel environment document, which are acceptance's too; any change to the kit; sign-in; a catalog of its own; a recording.

## Locked decisions

### 1. A weather agent over Open-Meteo

Weathervane answers questions about the weather, from Open-Meteo's place search and forecast endpoints, with no key. Open-Meteo's free service is for non-commercial use and asks for the credit beside its data.

### 2. Live only

The agent has one mode: Claude over Open-Meteo answers every request. The model is replaced by a scripted one inside the tests and nowhere else.

### 3. `long-tail/weather/agent/`, on port 13001

The agent sits at `long-tail/weather/agent/`, in a new group folder `long-tail/` beside `mocks/`. Its port is 13001, the first of a third tier, `13001+`, for the long-tail agents. It takes no tunnel port.

### 4. `a2ui-a2a` 0.4.0 on `a2a-sdk` 0.3.26, an agent on A2A 0.3

The agent uses `a2ui-a2a` 0.4.0 for A2UI on A2A, with `a2a-sdk` 0.3.26, and so answers A2A 0.3. Decision 7 of the phase spec (the latest release at each agent's start) is read as the latest release of each package that installs together: `a2a-sdk` is held at 0.3.26 by `a2ui-a2a` 0.4.0's own requirement.

Amended by task 22.2 decisions 7 and 8: the agent is on `a2ui-a2a` 0.5.0 and `a2a-sdk` 1.4.0, with `a2ui-agent-sdk` 0.13.0 and `a2ui-core` 0.8.0, and answers A2A 1.0, the compatibility mode for A2A 0.3 off.

### 5. JSON-RPC alone

The agent serves one binding, JSON-RPC, on its port. It has no gRPC port and serves no HTTP+JSON.

Amended by task 22.2 decision 8: that binding is JSON-RPC at A2A 1.0.

### 6. Nothing of CopilotKit's

The agent is not built the way CopilotKit's documentation builds a LangGraph agent, and uses none of CopilotKit's packages. LangGraph does the model and the tools, `a2ui-agent-sdk` does A2UI, and `a2ui-a2a` on `a2a-sdk` does the wire.

### 7. A2UI rides in the message of a status update

The agent sends its A2UI parts in the message of a status update, as upstream's Node restaurant finder does, and never in an artifact.

### 8. `claude-sonnet-5-5` by default

The agent runs `claude-sonnet-5-5` by default. The model id is read from an environment variable, `WEATHERVANE_MODEL`, so another model runs without a code change.

### 9. The model writes A2UI as text, and the SDK parses the stream

The agent follows steps 2 and 3 of upstream's guide. The SDK's prompt snippet is appended to the system prompt, the model writes the A2UI messages inside its answer, and the answer's text stream is fed through the SDK's stream parser, which validates each message against the public basic catalog and yields the parts as they complete. LangGraph's tools are for data alone: finding the place and fetching the forecast.

### 10. What Weathervane can be asked, and what can be pressed inside it

Weathervane answers a question about the weather in one named place: the conditions now, and one row per day ahead with the day's condition, its high and low and its chance of rain. Pressing a day opens that day's hours. It has two tools, one that finds the place and one that fetches the forecast.

1. The place is the first match of the place search, named in full with its region and country.
2. A question that names no place is answered in words, asking which place, with no surface.
3. Units are metric unless the person's words ask otherwise.
4. Past weather, alerts, maps, air quality and comparing places are out.

### 11. The model answers a press, and memory is in-process

A press is read as step 4 of upstream's guide has it and handed to the graph as the next turn of that context's conversation, so the model answers it. The conversation and the SDK's renderer state are kept in memory, keyed by the A2A `contextId`, and are gone when the agent restarts. The prompt has each day's action carry its place and date in the action's own context, so a press can be answered when the conversation before it is gone.

### 12. The card

The card names the agent "Weathervane", and its app id is `weather`. It has one skill, "Weather forecast", described as "The weather right now and the forecast for the days ahead, for any place you name.", with three examples in this order:

1. "What's the weather in Seoul this week?"
2. "Will it rain in Lisbon on Saturday?"
3. "How warm is it in Nairobi right now?"

The first example names a place, since it is the request the publish step and Stellify's preview send. The card carries the A2UI v1.0 entry written by `a2ui-a2a`'s own helper, naming the public basic catalog's id, has streaming on, lists one JSON-RPC interface at A2A 0.3 and declares no sign-in scheme. Its version starts at `0.1.0`.

Amended by task 22.2 decision 7: the card lists one JSON-RPC interface at A2A 1.0, and its version is `0.2.0`.

### 13. What the agent does when something fails

The answer is streamed, and nothing is retried. Every sentence the agent says in a failure is plain to a person outside tech.

1. A block the SDK's parser rejects ends the A2UI: the agent stops and ends the task as failed, with one plain sentence.
2. A place that is not found is answered in words: the agent could not find that place, and asks for another.
3. When Open-Meteo cannot be reached or refuses, the tool reports it and the agent says the weather service could not be reached. It does not retry on its own.
4. When the model call fails, the task ends as failed with one plain sentence.
5. To a caller that offers no A2UI, the agent answers the forecast in plain text and sends no A2UI part.

How often the model's A2UI is rejected on the first live runs is recorded in the notes file. If it is high, the choice of no retry goes back to the user.

### 14. The toolchain and the tests

The agent's environment is managed by `uv`, every direct dependency pinned at an exact version and the full set in its lockfile. It requires Python 3.11 or newer. Its gates are `pytest` for the tests and `ruff` for formatting and lint, run by hand and written in the agent's README. The tests call no model and reach no network: the model is a scripted one, and Open-Meteo's two endpoints are answered from canned responses. Each test drives the agent over A2A JSON-RPC, as a caller would, and together they hold six things.

1. The card: the A2UI v1.0 entry naming the public basic catalog, one JSON-RPC interface, and a first example that names a place.
2. A question: the answer arrives in a status update's message as A2UI parts that validate against the basic catalog.
3. A press: a day's action reaches the graph and gets an answer.
4. A caller offering no A2UI: the forecast arrives in plain text with the credit, and no A2UI part is sent.
5. A rejected block: the task ends as failed with the plain sentence.
6. A place not found, and Open-Meteo unreachable: each is answered in words.

Amended by task 22.2 decision 8: the tests speak A2A 1.0 over JSON-RPC, and a seventh holds a request on A2A 0.3 refused.

### 15. The Open-Meteo credit

On a surface, the credit is the model's to draw: the system prompt requires it on every surface that shows weather, and the forecast tool's result carries its text and address. On the plain-text path the agent appends the credit in code. After each surface the agent checks what it sent for the Open-Meteo address and writes a warning to its log when it is missing. On a surface the credit depends on the model following its prompt, and the README says so.

### 16. What proves 22.1

1. The gates: the agent's tests, its formatting and its lint pass, and `pnpm verify` is green in `a2uiverse-apps`.
2. One live run against the platform, by hand, with a real Anthropic key. The agent is started by hand. Stellify's preview passes from its card URL alone, with nothing packed. The agent is installed from its card URL into an orchestrator on scratch state. In the browser through the tunnel ([tunnel environment](../tunnel-environment.md)), one question paints its fragment live and one press on a day paints that day's hours, with the credit on screen.
3. Every finding is recorded. A platform finding opens a sub-task of its own under decision 9 of the phase spec (the platform gives way).

22.1 stays open while a platform finding blocks its live run, and closes once that finding's sub-task has landed and the live run passes.

### 17. The documents 22.1 changes

In `a2uiverse-apps`:

1. The app's README at `long-tail/weather/` and the agent's README at `long-tail/weather/agent/`: what it is, a quick start, its gates, how it connects to A2UIVerse, that Open-Meteo's free service is for non-commercial use, and that the credit on a surface depends on the model.

In `a2uiverse`:

2. The notes file, started at `_dev/docs/phase-22-joining-a2uiverse-notes.md`, opening with what was read for this spec: that the public documentation pairing LangGraph with A2UI leads to AG-UI and no published example pairs them over A2A; that LangGraph's own A2A endpoint carries A2UI v0.9 alone; that `a2ui-a2a` 0.4.0 holds a Python agent on A2A 0.3; that the guide's A2A snippet leaves two helpers undefined and returns nothing to a caller that offers no A2UI; that nothing upstream says whether a part rides a message or an artifact; and that a press is read by its mark, which arrives on JSON-RPC alone at A2A 0.3.
3. [`_dev/a2ui-findings.md`](../../a2ui-findings.md) and [`_dev/a2a-findings.md`](../../a2a-findings.md), as findings arise. One candidate is in hand, checked against the findings already recorded before it is added: the Python SDK's [agent development guide](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/python/a2ui_agent/agent_development.md) reads the v0.9 metadata key, `a2uiClientCapabilities`, where v1.0's is `a2uiRendererCapabilities`.
4. `_dev/TODO.md`: its own line, and the Backlog line of decision 18.

### 18. The upstream check: `a2a-sdk` recorded, and what is followed for this agent

The two `a2a-sdk` releases the check read, 1.3.1 and 1.4.0, are no event: the kit's requirement is a range that both satisfy, and the kit is not changed by this phase (phase invariant 3). A Backlog line in `_dev/TODO.md` carries the rest: the kit and its seven agents relocked on `a2a-sdk` 1.4.0, and `a2a-sdk` added to what the upstream check reads.

For Weathervane's own packages the check follows one thing, the `a2ui-a2a` release that carries pull request 4418. That release lets the agent move to `a2a-sdk` 1.x and A2A 1.0, and whether it moves is then a question for the user. LangGraph's and LangChain's releases are not followed.

Amended by task 22.2: `a2ui-a2a` 0.5.0 of 2026-12-01 carries pull request 4418, and the agent moved to `a2a-sdk` 1.4.0 and A2A 1.0 inside 22.2 (its decision 7); the relock of the kit and its agents on `a2a-sdk` 1.4.0 closed with it (its decision 11).

### 19. How the agent is started and configured

The agent is started by one command from its folder, through `uv`, taking a host, `localhost` by default, and a port, 13001 by default. Its card advertises the address it listens on. It reads `ANTHROPIC_API_KEY` from the environment or from an untracked `.env` beside a tracked `.env.example`, and the model id from `WEATHERVANE_MODEL`. With no key it exits at start with one plain line saying what to set. It has no mode option, no state directory and no option for a public address.

## Invariants

1. The agent's prompt says nothing about A2UIVerse, and the agent sends nothing written for A2UIVerse alone, so it sends no `paintMeta` (phase decision 6).
2. The agent serves no picture from its own address.
3. The agent depends on nothing of the kit and copies nothing from it (phase invariant 2).
4. The agent is never changed to suit the platform (phase decision 9).
5. The agent's tests call no model and reach no network.

## Open items

Left to the plan:

1. How the graph is constructed: LangChain's ready-made agent, as the A2A project's sample uses, or nodes drawn by hand.
2. How many days ahead a forecast shows, and how the hours of a day are laid out.
3. The class of the scripted model the tests use.
4. Which Python the tests are run on day to day.
