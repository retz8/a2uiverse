# Agent kit: how an app's agent is built

This guide explains **`a2ui-agent-kit`**, the Python kit every app's agent in [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps) is built on, and **`create-a2ui-agent`**, the scaffolder that starts a new app on it. It's written for a frontend engineer meeting the agent side for the first time. It starts with the ideas, walks one question through an agent, then opens up the techniques inside, and ends with the design decisions and where the code lives.

One example runs through the whole guide: the **Linear agent** (`linear/agent/` in the apps repo) answering the request _"Show my in-progress and assigned issues as a compact list…"_. That's the request A2UIVerse's Planner wrote for Linear when you asked "what's the status of what I'm working on?", and the agent's answer is the Linear slot in the [synthesis guide](synthesis.md)'s screenshot. It's recorded, so every number below is real.

The kit speaks **A2UI and A2A and nothing else**. It knows nothing about A2UIVerse; any A2A client can talk to an agent built on it. The one place A2UIVerse shows up is optional, and it's covered in [Paint titles and question marks](#5-paint-titles-and-question-marks-are-tags-in-the-prose).

## Problem it solves

Every app built on the kit has the same shape: **App = MCP server + Agentic BFF + A2UI catalog**. The agent is the Agentic BFF: an A2A server that takes a question, calls its vendor's MCP server, and answers with UI it generates in A2UI, drawn from its own catalog. There are five vendor apps (GitHub, Gmail, Google Calendar, CircleCI, Linear) and two mock stores on it. A third mock store, Shop C, is written by hand in Go, with no kit and no catalog of its own.

Without a kit, every one of those agents would carry its own copy of the same hard parts:

- an A2A server and an agent card;
- streaming the model's A2UI to the client as it's written, so the UI assembles on screen instead of appearing all at once;
- checking the finished UI against the app's catalog, and asking the model to fix it when it's wrong;
- three ways to run: with no model at all, with a model over canned data, and with a model over the real service;
- recording live runs, so the canned data is real-shaped rather than invented.

The kit carries all of that. **An app keeps only what is its own**: its agent card, its prompt prose, its tools, its canned data, and what the model should know about the product.

```mermaid
flowchart LR
    subgraph app["The Linear app keeps"]
        CFG["config.py<br/>one AgentAppConfig"]
        PR["prose.py<br/>role and workflow"]
        TL["tools.py and mcp.py<br/>stub tools, live toolset"]
        FX["fixtures/<br/>canned data"]
        KN["knowledge/<br/>domain doc, brand guide, examples"]
    end
    subgraph kit["a2ui-agent-kit carries"]
        SRV["A2A server and card"]
        MD["three run modes"]
        EX["streaming executor<br/>validate and retry"]
        CAT["catalog loading<br/>and validation"]
        REC["recording"]
    end
    CFG --> kit
    PR --> CFG
    TL --> CFG
    FX --> CFG
    KN --> CFG
```

## Five ideas to hold on to

### 1. An app is one config object

Everything the kit needs from an app is on **one frozen dataclass**, `AgentAppConfig`. The app builds it once, in `app/config.py`, and hands it to the kit. The kit never goes looking for anything; it is handed a config. Here's the Linear agent's, trimmed:

```python
# linear/agent/app/config.py (trimmed)
CONFIG = AgentAppConfig(
    name=APP_NAME,                       # the agent card
    skills=SKILLS,
    default_port=11005,                  # JSON-RPC and HTTP+JSON
    default_grpc_port=11105,             # gRPC
    interfaces=[("HTTP+JSON", "0.3"), *(i for i in DEFAULT_INTERFACES if i != ("HTTP+JSON", "0.3"))],  # the card's paths, HTTP+JSON at A2A 0.3 first
    catalog_path=_AGENT_DIR.parent / "linear-catalog" / "catalogs" / "v1.0" / "catalog.json",
    catalog_kind="custom",               # Linear's own catalog, in its design language
    role_description=prose.ROLE_DESCRIPTION,
    workflow_descriptions=(prose.WORKFLOW_DESCRIPTION, prose.SHELL_DESCRIPTION, prose.SCOPE_DESCRIPTION),
    domain_knowledge_path=_APP_PKG / "knowledge" / "linear-domain.md",
    build_response=build_response,       # deterministic mode: an action to canned A2UI
    build_text_response=build_text_response,  # deterministic mode: a question to canned A2UI
    question_policy=require_carries_action,
    stub_tools=STUB_TOOLS,               # stub mode: tools over canned data
    live_toolset_factory=_live_toolset,  # live mode: Linear's MCP server
    provider=AgentProvider(organization="Linear", url="https://linear.app"),  # the card: whose service it fronts
    documentation_url="https://github.com/retz8/a2uiverse-apps/blob/main/linear/agent/README.md",  # the card: its help page
)
```

`provider` and `documentation_url` go on the agent card as `provider` and `documentationUrl`: where a person finishes on the app's own side. Each vendor app names as its provider the vendor whose service it fronts, at the vendor's own site, and the mock stores a storefront of their own; each names its README in the apps repo as its help page. A client that can't draw something here links to them: A2UIVerse's "Continue on Linear" when it refused a paint, and the help link on the page where a key is pasted.

And the whole entrypoint:

```python
# linear/agent/app/__main__.py
from a2ui_agent_kit.cli import run
from app.config import CONFIG

run(CONFIG)
```

The config carries two kinds of thing: **data** (names, ports, paths, prose) and **callables** (the canned-response pair, the tools, the question policy). Passing behavior in as functions, instead of subclassing a base agent, keeps every app's differences in one readable place.

### 2. Three run modes on the same ports, with one agent card

Every agent runs in one of three modes, chosen by `--mode`:

| Mode            | Who answers                             | Needs                                    |
| --------------- | --------------------------------------- | ---------------------------------------- |
| `deterministic` | canned A2UI, no model                   | nothing                                  |
| `stub`          | the model, over canned tool data        | the model's key                          |
| `live`          | the model, over the vendor's MCP server | the model's key and the vendor's credential |

The modes differ in exactly one place. `deterministic` uses a different executor (no model at all). `stub` and `live` use the same model executor and differ only in **which tools** the model is handed: the config's `stub_tools`, or what `live_toolset_factory()` returns. Everything else, the server, the card, the ports, the catalog, is identical.

That includes the **agent card**. One card describes the agent in every mode, because the mode is a launch detail. A card describing "the no-model demo harness" would describe something no user asks for, and A2UIVerse's Router, which ranks agents by their cards, would rank it against nothing.

The model defaults to `gemini-3.8-flash`, at the thinking tier `low`. The `MODEL_NAME` environment variable wins over the config's `model`, which wins over that default, and `MODEL_EFFORT` over the config's `effort` the same way; a Claude model is named `anthropic/<model>` ([Model and thinking tier](#model-and-thinking-tier)).

### 3. Model writes A2UI as text, streamed, then checked

In the model modes, the model answers in text: some prose, and A2UI messages inside `<a2ui-json>` blocks. The kit does three things with that text:

1. **Streams it.** As tokens arrive, a streaming parser pulls A2UI messages out of the partial text as they're written, and what's new of each is sent to the client right away, as an A2A working status update. The client paints the surface as it's written.
2. **Checks it at the end.** Once the model stops, the whole answer is validated against the app's own catalog: known components, correct props, a `root`, everything reachable, every binding pointing at real data.
3. **Retries once.** If the check fails, the model is called again in the same conversation, with the error message as a correction.

In the recorded Linear turn, the first output arrived about 29 seconds in, after the model had read what it needed from Linear. The surface then streamed in 36 A2A updates over the next 7 seconds: one title, one `createSurface`, 14 data model updates and 20 component updates. The whole turn took 36.3 seconds.

### 4. One live run feeds all three modes

The canned data in `deterministic` and `stub` isn't written by hand. It's **derived from a recorded live run**, which is what keeps it real-shaped:

```mermaid
flowchart LR
    LIVE["A live run<br/>A2UI_RECORD_DIR set"] --> PAY["What the model READ<br/>MCP payloads, one file per tool"]
    LIVE --> BEATS["What the model PAINTED<br/>the A2UI stream, per conversation"]
    PAY --> DER["scripts/derive_corpus.py"]
    BEATS --> DER
    DER --> STUB["fixtures/stub/<br/>stub mode's tool data"]
    DER --> DET["fixtures/deterministic/<br/>deterministic mode's answers"]
```

Setting `A2UI_RECORD_DIR` arms two recorders at once: one keeps every MCP result the model read, the other keeps every A2UI batch the agent streamed, each turn held by its task, so turns running at once, two accounts of one app answering together, each keep only what they streamed. The app's `scripts/record_beats.py` drives a fixed script of questions (the **beats**) against the running agent, and `scripts/derive_corpus.py` turns the recordings into both fixture folders. For Linear:

```bash
A2UI_RECORD_DIR=.recordings uv run python -m app --mode live --host localhost
uv run python scripts/record_beats.py --model gemini-3.8-flash
uv run python scripts/derive_corpus.py
```

Values stay real, with one exception each app decides for itself. Linear, for example, replaces the key owner's email with `me@example.com` in every tool result **before the model reads it**, so both the recorded payloads and the painted streams are clean.

### 5. Paint titles and question marks are tags in the prose

A2UI messages are sealed: the protocol's schema allows no extra fields, so an agent can't attach "this surface is called _Assigned Issues_" to a `createSurface`. The kit carries that kind of information **beside** the A2UI instead. The model writes a tag in its prose, right before the surface's A2UI block:

```text
<paint-title surface="assigned-issues">Assigned Issues</paint-title>
<a2ui-json>[{"version": "1.0", "createSurface": {"surfaceId": "assigned-issues", …}}, …]</a2ui-json>
```

The kit strips the tag out of the prose and sends it as its own A2A data part, **`paintMeta`**, marked with the MIME type `application/a2ui-shell+json`, just ahead of the `createSurface` it names. A2UIVerse reads the part by its `paintMeta` key, whatever it is marked with, and marks its own with the same string ([`a2ui-on-a2a.md`](a2ui-on-a2a.md)):

```json
{"paintMeta": {"surfaceId": "assigned-issues", "title": "Assigned Issues"}}
```

A surface that asks the user something the app can't go on without, such as which of two issues they mean, carries `kind="question"`: `{"surfaceId": "which-issue", "title": "Which issue?", "kind": "question"}`. A write the app drafts for the user to confirm, like Linear's proposal to move an issue to In Progress, is a **proposal**, not a question, and carries no kind: `{"surfaceId": "status-proposal", "title": "Move to In Progress"}`. And a turn that deliberately paints nothing (a change whose result is already on screen, a request outside the app, an action whose tool the agent doesn't hold) says so with `<no-surface/>`.

**This is optional and degrades cleanly.** A renderer that doesn't know `paintMeta` ignores the part. A2UIVerse's canvas is the one that reads it: the title names the app's back and forward arrows, and a question is said on the progress line as the app needing an answer, its paint drawn like any other (see [client.md](client.md#questions)). An app opts in by adding the prose block that teaches the model the tags (`SHELL_DESCRIPTION`) and choosing a question policy; `create-a2ui-agent --ecosystem` does both.

## One question, end to end

Here's the Linear agent in `live` mode, answering the Planner's request:

```mermaid
flowchart TD
    IN["A streaming A2A request arrives<br/>on any of the six paths"] --> P["Resolve the prompt<br/>text, or an action framed as text,<br/>plus the client's data model"]
    P --> M["Model streams tokens<br/>calling Linear's MCP tools on the way"]
    M --> PARSE["Streaming parser<br/>pulls out A2UI messages"]
    M --> TAGS["Tag filter<br/>pulls out paint titles"]
    PARSE --> OUT["Each message sent as<br/>a working update"]
    TAGS --> OUT
    M -->|"model stops"| V{"Validate the whole answer<br/>against Linear's catalog,<br/>then the question policy"}
    V -->|"valid"| DONE["completed"]
    V -->|"invalid, first try"| RETRY["Same conversation,<br/>error as the correction"]
    RETRY --> M
    V -->|"invalid again"| TD["Delete what was painted,<br/>apologize in text"]
```

**1. The request arrives.** The kit's server is the Python A2A SDK's request handler with the kit's executor behind it, served on six paths: JSON-RPC, HTTP+JSON and gRPC, each at A2A 1.0 and 0.3 ([Six paths, one handler](#six-paths-one-handler)). A2UIVerse sends a streaming request on the first path Linear's card lists that it speaks, HTTP+JSON at A2A 0.3, the path Linear's config puts first. It reaches `LlmAgentExecutor.execute`, which opens an A2A task for the answer.

**2. The prompt is resolved.** Usually the message carries text: the Planner's request. When it carries a click instead (an A2UI action, like opening an issue), there's no text, so the kit frames one: _"The user activated the "open-issue" action on the current surface. Compose the next surface…"_, with the action's values listed. Either way, if the renderer sent its current data model (surfaces created with `sendDataModel: true` report it with every message, under `a2uiRendererDataModel`), that's appended too, so the model sees edits the user made locally, like a checked box.

**3. The model runs.** The responder wraps Google's Agent Development Kit (ADK): an `LlmAgent` with the assembled system prompt and the mode's tools. Conversations are kept **per A2A context**, so a follow-up ("Move it to In Progress.") continues the same model session. In `live` mode the tools are Linear's MCP server, with the inventory pinned to 10 of the server's tools: the issue, comment, team, status, label and user reads, plus the two writes.

**4. Tokens stream out as UI.** Every token goes to the streaming parser. Whenever it reads a new A2UI message, or more of one, what the client doesn't hold yet is sent immediately. Prose goes through the tag filter first, so a `<paint-title>` becomes a `paintMeta` part, sent ahead of its `createSurface`. In the recording, `paintMeta` left at 28.7 seconds and `createSurface` at 29.0.

**5. The answer is checked.** When the model stops, the kit collects every A2UI message from the full text and validates them. A turn that creates a surface is checked as a whole surface; a turn that only updates a surface the client already has (a detail opened in place, a list re-sorted) is checked as an update. Then the app's **question policy** runs: Linear's requires that a surface declared a question carries at least one action, so the user can actually answer it.

**6. Done, retried, or apologized.** A valid answer ends the task as completed. An invalid one sends the model the error and tries once more. If that fails too, the kit deletes every surface the attempts created, so the client isn't left with half a UI, and ends with a plain-text apology.

**In `deterministic` mode** there's no model: the executor hands the question to the app's canned-response pair and sends the whole answer in one completed update. **In `stub` mode** everything above is the same except step 3's tools, which read fixtures instead of calling Linear.

## Inside the machinery

### Prompt: the app's prose, and three rules every app gets

`prompt.py`'s `build_system_prompt` assembles the system prompt once, section by section, around three pieces the A2UI SDK writes: the base rules and the catalog's schema block from the prompt generator of its Direct JSON format, the base rules ending with the protocol's own schema block, and the examples its `load_examples` reads, each example file whole. The protocol's schema block holds four messages, `createSurface`, `updateComponents`, `updateDataModel` and `deleteSurface`, and none of v1.0's others, the generator's `allowed_messages`:

| Section | What goes in |
| --- | --- |
| role | the config's `role_description` |
| workflow | the SDK's base rules and the protocol's schema block, then the kit's three rules, then the config's `workflow_descriptions`, then the domain doc |
| UI description | the brand guide |
| schema | the app's catalog, as the SDK's schema block |
| examples | the examples' header, the config's `examples_framing`, then the app's curated example surfaces |

The three rules follow the SDK's base rules in the workflow section, ahead of anything the app wrote, because they hold for every app:

1. **A failure is worded for the person.** A failure the model reports in prose is read on the screen by someone who may not work in tech: what didn't work, and what they can do about it when there's something, in their words. Never a status code or error name, an exception, a tool or API name, a URL, or a sign-in or protocol term like token or scope. "The connection to GitHub encountered a 403 Forbidden error" is what it rules out.
2. **A proposal is not a question.** A write the app drafts for the person to confirm (an event, a reply, an issue, a rerun) is never declared `kind="question"`; a question is for a choice the app can't go on without. A proposal dismissed outright, with Discard or Not now, is repainted as the same surface settled: its buttons gone, one plain line saying what didn't happen, like "Discarded — not added to your calendar". Backing out of a confirm step to edit returns to the draft.
3. **A time is the person's, never converted by the model.** The model passes the person's time zone, which the request states, on every call to a tool that takes one, a wider second search included; where a tool takes none, it shows the time as the tool gave it, its zone named. It never converts a time from one zone to another itself. A time is written for a person to read, never a raw timestamp, with its date and year where the request asks for the full date and time; today and tomorrow are the person's, by the date the request states; and no code value like `None` or `null` is shown.

These are guidance the model reads, not checks: an app whose model does otherwise still works on a renderer. What must hold every time is code, below: the catalog check and the question policy. (A2UIVerse's requests end with the person's local time and zone, which is what rule 3 reads; see [orchestrator.md](orchestrator.md#one-question-end-to-end), step 5.)

### Model and thinking tier

ADK runs the model, and an app names it by its provider in `MODEL_NAME`:

| `MODEL_NAME` | What the kit hands ADK | Key |
| --- | --- | --- |
| `gemini-3.8-flash`, or any Gemini name | the name, as it is | `GOOGLE_API_KEY` |
| `anthropic/claude-haiku-5-5`, any Claude model after `anthropic/` | ADK's direct-API Anthropic class, `AnthropicLlm`, for the rest of the name | `ANTHROPIC_API_KEY` |

ADK's own registry sends a bare `claude-…` to its Vertex class and an `anthropic/…` to LiteLLM, and neither reaches the Anthropic API with an Anthropic key, so the kit builds that class itself for the prefixed name (`modes.py`'s `build_model`). The `anthropic` package is a plain dependency of the kit, as `google-adk` is. Every other name reaches ADK untouched.

Beside the model sits the **thinking tier**, `MODEL_EFFORT`, resolved as the model is: the environment, then the config's `effort`, then the kit's default. `default` configures nothing, and each provider thinks as it does on its own. `low` asks for the least thinking the provider offers, in the generation config ADK hands through:

- **On Gemini, the `low` thinking level.** A thinking budget of zero isn't honoured on Gemini 3: called directly on 2026-10-27, `gemini-3.8-flash` with the budget at zero thought for 47k tokens and took 380 s to its first token, against 18k and 123 s with nothing set, where the `low` level left no thinking and took 1.6 s. `minimal` is refused.
- **On Claude, a thinking budget of zero**, which ADK's Anthropic class reads as thinking disabled; see [the limits below](#claude-on-the-kit-three-limits).

A model that streams its reasoning hands it over as thought parts, and the kit's text stream passes none of them on, so no reasoning reaches the answer.

**The default: `gemini-3.8-flash` at `low`.** The tier was measured end to end and agent alone ([the latency and token experiment results](../../_dev/docs/latency-and-token-experiment-results.md)):

| When | The run | `default` | `low` |
| --- | --- | --- | --- |
| 2026-10-29 | six questions through A2UIVerse, three runs | an answer's first token at a median 48.5 s (8.3–118.9 s over 41), after a median 6,470 thinking tokens | — |
| 2026-10-30 | GitHub's two recorded questions and Linear's four, agent alone, one run on each tier | Linear's answers' first token 11.2–56.9 s, its first screen 20.4–73.3 s; GitHub's answers thinking 9,269 and 6,964 tokens | Linear thinking no token, its answers' first token 1.6–2.7 s, its first screen 4.2–14.1 s; GitHub still thinking on every request, 3,783 and 6,619 tokens on its answers |
| 2026-10-31 | the same six questions, one run | — | an answer's first token at a median 3.2 s (1.8–42.7 s over 13) |

- **What it buys.** Most of an answer's wait for its first token. On 2026-10-29 the apps' runs, 42.6–184.3 s at the median, were the longest wait on every question.
- **What it costs.** Less thought behind each answer. On 2026-10-30 each tier passed its catalog on the first try 5 times in 6, and the six answers at `low` held up beside `default`'s, but GitHub's read plainer: a plain heading in place of its page header, one "Review requested" badge on the header in place of one a row. Gemini's `low` level isn't none: GitHub still thought on every request, and Linear 2,873 tokens before one answer on 2026-10-31.
- **Gemini, not Claude.** Claude wasn't run on the apps over the questions: it waits on the three limits below.

### Claude on the kit: three limits

A Claude model runs on the kit by name, but three things in the kit's code and in ADK's (`google-adk` 2.8.0, the version the kit locks) keep it from serving an app as Gemini does:

1. **The kit's `low` turns thinking off.** A budget of zero is ADK's thinking `disabled`, which Haiku 5.5 accepts and Sonnet 5.5, Opus 5.5 and Fable 5.1 refuse with a 400 ([Thinking — Claude](https://platform.claude.com/docs/en/build-with-claude/thinking)). Those three run with `MODEL_EFFORT=default`.
2. **An answer is capped at 8,192 output tokens**, the default `max_tokens` of ADK's Anthropic class, where the Claude models allow 128K ([Models overview — Claude](https://platform.claude.com/docs/en/about-claude/models/overview)). A longer paint is cut off.
3. **Nothing is cached.** ADK's Anthropic class marks Claude's cache, from ADK 2.8, only under an app-level context cache config, and the kit builds ADK's `Runner` with no `App`; GitHub, Gmail and Calendar lock ADK 2.5.0, whose class marks none. Every tool round sends the whole prompt again at the full price: a GitHub round carried a median 145,944 prompt tokens on 2026-10-29, when Gemini's own cache served 43–85% of the apps' prompt tokens.

### Measuring each model request

A turn is several requests to the model: one per tool round, one for the paint, more on a retry. The kit measures each at the one place they all pass, ADK's before- and after-model callbacks on the agent `modes.py` builds (`measurement.py`):

- **Before the model**, the request is leaving for the provider: its start, and the request before it closed.
- **After the model** sees every response, the partial chunks and the aggregate the closed stream produces. The first content that isn't a thought, text or a tool call, is the first token, so thinking counts toward the time to first token on Gemini and Claude alike. An aggregate is the end, and carries the usage. A request is closed by the next one or by the turn's end, never by one response: Gemini's stream yields a function call and then its closing aggregate as two responses, neither marked partial.

The executor opens a `TurnMeasurement` for each turn, on the instant the recorder's batches are timed from, so a request lines up with the parts that left during it. Outside a turn nothing is measured, and a failure in measuring never reaches the turn. A record:

```jsonc
{"attempt": 1, "index": 3,                                       // the attempt, and the request's place in it
 "startMs": "…", "firstTokenMs": "…", "endMs": "…",              // on the turn's clock
 "timeToFirstTokenMs": "…", "generationMs": "…",
 "ended": "toolCall", "tools": ["list_issues"],                   // or "text", or "error" with no content
 "usage": {"promptTokens": "…", "outputTokens": "…", "thoughtsTokens": "…", "cachedTokens": "…"}}  // each absent when the provider gave none
```

Where it's written:

- **The agent's log**, one line per request, recording or not: `request 1.3: first token <ms> ms, generation <ms> ms, ended in text, <n> prompt / <n> output / <n> thoughts / <n> cached tokens`.
- **The recorded turn.** With `A2UI_RECORD_DIR` set, the recorder's turn keeps the records as `requests`, beside its batches and its outcome, with the model and the tier the agent resolved at startup, in `session-<context id>.json`. The beat driver copies the turn whole into the beat fixture, so a recorded beat carries its own timing and usage; replay reads only the batches.
- **The beat driver's line** for each beat adds the turn's totals: the requests made, the painting request's first token and generation, the prompt and output tokens. When its `--model` disagrees with the agent's, it says so and keeps the agent's word.

### Streaming first, validating at the end

`agent-kit/src/a2ui_agent_kit/executor_llm.py` is the heart of the kit. Its rule is **stream first, validate at the end, retry**. Streaming first means the user watches the UI assemble rather than waiting for the whole answer. Validating at the end is necessary because half a surface can't be judged: a `root` that hasn't arrived yet isn't missing.

The streaming parser is the A2UI SDK's own `DirectJsonParser`, one for the turn over every catalog line's catalog, and each attempt reads the answer through a stream of its own, checked against an empty renderer state. It heals the partial JSON to read a message early, hands a message out again each time it grows, and holds a `createSurface` back until its object closes. A block that isn't JSON at all, or that the answer never closes, fails the attempt, and the stream's verdict is the correction. A block the stream refuses as a renderer would is left to the kit's own check at the end, in the kit's words, and the stream reads on past it. An update to a surface an earlier turn painted is one: the stream holds no earlier turn's surfaces.

**A retry patches in place.** Between the parser and the client sits the kit's **stream filter** (`_StreamFilter` in `executor_llm.py`), kept across both attempts with its memory of what the turn has sent. A retry's `createSurface` for a surface the turn already created is dropped; a component goes out only when it's new or changed since it was last sent, and a data model value only when it changed. So a growing `updateComponents` streams only what it added, a retry that repeats most of the first attempt sends only the components that changed, and the surface on screen is patched rather than wiped and redrawn. Nothing is torn down between attempts; only when every attempt has failed does the kit delete what it painted.

**What the stream held back goes at the end.** The filter holds back every message for a surface the turn didn't create: an update or a delete to a surface an earlier turn painted, like Calendar repainting its proposal settled after Discard. At the end of a valid turn, the filter's `flush` sends whatever of the validated answer the client still lacks, in order: each held-back message whole, and whatever of the turn's own surfaces the stream didn't reach.

**Data the app writes itself.** An app may set `fill_data` on its config: a function from one A2UI message to that message with data the app holds written in, over what the model wrote there. The stream filter applies it to each message before comparing it with what was sent, and the executor applies it to the whole answer before the check, so what streams and what is validated hold the same data. It is for a list the model would otherwise copy whole from a tool's answer: Redletter's country select and Florin's currency selects, where the model, copying, wrote one or two entries of the dozens the tool returned. Each app's tool records the list it last returned, and its fill writes that list over the select's options.

The kit also tells failures apart, because each needs a different retry:

| Failure                                             | Retry                                                      | Final words if it fails again            |
| --------------------------------------------------- | ---------------------------------------------------------- | ---------------------------------------- |
| The answer fails validation                         | the validator's message, as a correction                   | "couldn't compose a valid interface"     |
| The model made a malformed tool call, and wrote nothing | a correction naming that mistake and the way out       | the same                                 |
| The provider failed (quota, a 5xx, the network)     | the same prompt, unchanged: it wasn't the model's mistake | "the language model is temporarily unavailable" |

`MAX_ATTEMPTS` is 2: one try and one retry.

### Streaming tag filter

`paint_meta.py`'s `PaintTitleTagFilter` pulls `<paint-title …>…</paint-title>` and `<no-surface/>` out of prose that arrives in arbitrary chunks. A chunk can end anywhere, including in the middle of a tag:

```text
chunk 1: "Here are your issues.\n<paint-ti"
chunk 2: "tle surface=\"assigned-issues\">Assigned Issues</paint-title>\n"
```

The filter keeps a small **buffer** and works like a lexer with lookahead:

1. Pull out every complete tag in the buffer: a `paint-title` becomes a `paintMeta` dict; a `no-surface` raises a flag.
2. Find the earliest point where the rest of the buffer **could still become a tag**: a lone `<`, a prefix like `<paint-ti`, or an open tag whose closing tag hasn't arrived.
3. Release everything before that point as prose, and hold the rest back for the next chunk.

A `<` that turns out not to start a tag is released as soon as the next characters rule a tag out, so ordinary prose is never held for long. When the stream ends, `flush()` releases whatever is still held, so a cut-off stream loses no prose. A fresh filter is made for each attempt, so a half tag from a failed attempt can't leak into the retry.

### Checking a surface: four passes

`catalog.py`'s `CatalogContext.validate_surface` checks a finished surface in four passes, each aimed at a mistake models really make, with an error message that tells the model how to fix it, because the retry reads that message:

0. **A binding on a literal prop.** Some props can only hold a fixed value, like an icon's name, which is an enum. A model that binds one to data (`{"@path": "/status"}`) gets a message naming the prop, its allowed values, and the fix, before the generic schema error could bury it.
1. **Completeness.** There's a `createSurface`, it carries components, and one of them has id `root`.
2. **Conformance and topology**, the A2UI SDK's `validate_payload`, which judges the answer as a renderer holding the catalog would: every component matches its catalog schema (known components, each declared prop of its type; a v1.0 catalog leaves a component open to keys it doesn't declare, as upstream's v1 basic catalog does), and every component is reachable from the root, with no dangling children, no cycles and no orphans.
3. **Bindings resolve.** The kit rebuilds the data model from the answer's own `updateDataModel` messages, then walks the tree from `root` and checks that every binding points at a value. Inside a list template it resolves against each list item, and when a model wrote an absolute path where a relative one was meant, the message says exactly that: use `'title'`, not `'/title'`.

The catalog's **kind** changes how pass 0 reads a component's declared props. A **custom** catalog (GitHub's, built on Primer) declares them at the top of each component's schema. A **basic** catalog (the themed A2UI basic catalog, like the mock stores') composes each checkable component's props from `allOf` branches, `Checkable` and its own, so they're flattened before pass 0 can read them.

Before the four passes, the model executor refuses a payload carrying any message but the four the prompt shows, naming what it carried, and the retry reads that as its correction. No check of the kit's names v0.9's forms: a binding written `{"path": …}`, a call written `call` or a message stamped `v0.9` is refused by the SDK's validator in its own words, which is the correction.

An update-only turn goes through `validate_update` instead: passes 0 and 2, and 3 when the turn repaints components, but not pass 1. The `createSurface`, the `root` and reachability live on the client, so the agent can't check them for an update: the SDK's check judges a surface the answer doesn't create without its root or reachability.

### Question policies

Which surfaces count as questions, and what a question must look like, differs by app, so the config picks a **policy**, a plain function `(payload, paint_metas) -> None` that raises when something's wrong. The kit ships two:

| Policy                         | Rule                                                                                         | Used by                          |
| ------------------------------ | -------------------------------------------------------------------------------------------- | -------------------------------- |
| `require_carries_action`       | a surface declared a question must carry at least one action, or the user can't answer it   | the basic-catalog apps, like Linear |
| `require_root_component(name)` | a surface declared a question must have a `name` root; a `name`-rooted surface needn't be one, since a `ConfirmationDialog` confirming a write GitHub proposed is a proposal | GitHub, with `ConfirmationDialog` |

The second is a small **factory**: it takes the component name and returns the policy function, so one rule serves any catalog that has a purpose-built dialog component.

### Deterministic mode: the fixture responder

`responses.py`'s `fixture_responder` builds the canned-response pair most apps use. Linear's:

```python
build_response, build_text_response = fixture_responder(
    _FIXTURES_DIR,
    {"open-issue": "open-issue.json", "confirm-change": "confirm-change.json", "decline-change": "decline-change.json"},
    text_fixture="my-issues.json",
    surface_prefix="linear",
)
```

- **Any question** answers with the same fixture, `my-issues.json`: 15 A2UI messages (one `createSurface`, 13 data model updates, one component update) and the paint's `paintMeta`. The text path doesn't try to understand the question. Guessing intent from words is the model modes' job, and a second, worse router here would only hide that.
- **An action** looks up its fixture by name. An unknown action gets a visible `Unhandled event: <name>` text, never a silent no-op.
- **Surface ids.** A renderer can't be asked to create a surface id that already exists, and the executor keeps no state between requests. So every answer that creates a surface gets a **fresh id** from a counter: `linear-1`, `linear-2`, and so on. That includes an action whose fixture carries a `createSurface`, like opening an issue: it's a new screen, as the live agent paints it. An action without one updates the surface the click came from.
- **Titles and question marks.** A fixture keeps the `paintMeta` its recording carried, after the A2UI messages: the paint's title (`"A2U-5"` on Linear's issue) and, on a question, its kind. It's stamped with the same surface id as the rest, and the executor sends it as the shell part ahead of them, so a deterministic screen is named on its back arrow and a question is marked, as in the model modes. `corpus.py`'s `settled_messages` keeps one per surface when a fixture is derived; the derive scripts leave it out of an answer that replays a question's own paint, like Gmail's `confirm-draft`.

### Tool hooks at the lowest boundary

`toolset.py` gives every MCP tool two hooks: `shape_args` on the arguments going out, `shape_result` on the result coming back. Every vendor app's live toolset is a `PolicyMcpToolset` or a subclass of it, whether or not it uses the hooks, so the seam is always there. (The mock stores have no MCP server; their live tools are plain functions.)

The hooks sit inside `McpTool._run_async_impl`, the lowest point ADK offers, instead of in ADK's tool callbacks. The reason is specific: an MCP `CallToolResult` carries the same payload **twice**, as text `content` and as `structuredContent`. A callback that rewrites one leaves the other for the model to read. At the lowest boundary there's only one dict each way.

Not every server sends the payload twice. MCP has a tool that returns structured content "also return the serialized JSON in a TextContent block", but CircleCI's `list_runs` leaves `content` as a summary, "Found 5 run(s)", with the runs in `structuredContent` alone. ADK's Anthropic model class builds Claude's tool result from the text in `content` whenever there is any, so Claude read the summary and had no run to open. Before the result hook, the base copies the structured half into `content` as one text part of its JSON, after the server's own parts, unless a text part already reads as it (`carry_structured_content`). The hook then sees the one dict the model reads. On Gemini, which reads the whole dict, such a result carries the payload twice.

ADK builds its tool objects internally, so the kit can't construct them itself. Instead it **re-classes them in place** after listing: `tool.__class__ = PolicyMcpTool`. The tool keeps everything ADK set up (auth, filtering, retries, the session) and gains the hooks. Linear's subclass uses the result hook when recording, to replace the key owner's email before the model reads it and to capture the payload for the stub data. `accepted_args()` reads a tool's own MCP schema, so an app that pins an argument onto every call can skip tools that don't declare it; the server would reject the call otherwise.

**The person's time zone.** A2UIVerse states the person's clock in the words of a question, "The person's local time is Friday 9 October 2026, 14:20 (Asia/Seoul).". `local_time.py` reads the zone named there and binds it for the run, as the signed-in account is bound, and the model executor keeps the last zone each conversation stated, because a press carries no words. An app's tool code reads it with `current_time_zone()`. Calendar's tool hook moves every event time a tool returns into it before the model reads it, so the model shows the person's own clock and never converts a time; Google's `get_event` takes no zone, and `list_events`'s resolves only dates written without one.

Beside it, `tool_shaping.py` gives apps a walker for annotating results with notes for the model (like "this payload is a projection; a field that isn't here wasn't fetched"). It builds a new dict rather than changing the old one, and **never raises**: a bug in shaping must not cost a live turn, and an unshaped payload is just the plain result.

### Cancel, and a task store that holds the line

When a client cancels (A2A's Cancel Task), the SDK calls the executor's `cancel`, which answers with a bare canceled status, and then cancels the running `execute`. The `CancelledError` lands wherever the attempt was waiting, usually on the model stream. The attempt's `finally` closes the stream, which stops ADK's run, and no further attempt starts. An MCP call already sent is abandoned: the server finishes it, and the reply goes nowhere.

A2A says a task that reached a terminal state (completed, canceled, rejected, failed) can't be restarted. Nothing in the A2A SDK's in-memory store holds that line: after a client closes its stream the SDK can keep reading the task in the background while the cancel reads it again, and a working update still queued could land after the canceled one, leaving the task reading working. On its 0.3 line the store also handed every reader the same object to update in place; the 1.x store keeps and hands out copies. The kit's `TerminalGuardedTaskStore` is the SDK's in-memory store that **refuses to overwrite** a task that already ended.

### Sign-in: the agent's own front door

Sign-in is explained end to end in [`authority.md`](authority.md). The kit's part in brief: an app that needs its user signed in puts a `SignIn` on its config, its scopes in its customer's words, the scopes the first sign-in asks, which actions and tools need which scopes, its made-up accounts, and its live **upstream**, the vendor's own sign-in. The agent then becomes its own sign-in front door:

- the card declares one OAuth scheme, `signIn`, with its `scopes` map and no `pkceRequired`, and `securityRequirements` asks for the first sign-in's scopes;
- `sign_in_server.py` serves an OAuth authorization server beside A2A, on Authlib: metadata, `/oauth/authorize` with S256 PKCE, a token endpoint whose refresh tokens rotate, registration by a client ID metadata document or dynamically, revocation, and an ID token signed ES256 with the account's `sub` and display claims;
- an A2A call on any of the six paths without a live token the agent issued is refused for sign-in, and inside a request `current_account()` is the signed-in account ([One check over every call](#one-check-over-every-call));
- an action or tool needing a scope the token lacks raises `AuthRequired`, which ends the run in A2A's `TASK_STATE_AUTH_REQUIRED`, `auth-required` to a caller on A2A 0.3, naming the missing scope keys, in A2A 1.0's requirement shape, `{"securityRequirements": [{"schemes": {"signIn": {"list": [...]}}}]}`, to a caller on either A2A version. The answer ends there, on all six paths.

The account comes from the upstream. In deterministic and stub mode that's a chooser over the made-up accounts, and `fake_account=<id>` on the sign-in address skips it, for recordings and tests. In live mode it's `VendorOAuth`, the vendor's OAuth: the agent keeps the vendor's token, refreshes it, and hands each MCP connection its account's token; the client only ever holds the token the agent issued. An app signed in with a key uses `ApiKeySignIn` instead. Each agent keeps its accounts, tokens and ID-token signing key in an owner-only store, `<app>/agent/.state/sign-in.json`, or under `--state-dir`. The kit's own sign-in offers the authorization-code flow alone; the device-code flow A2UIVerse signs in by is the hand-written A2A 1.0 agent's.

### One card, every mode: the server

`server.py` builds the agent card from the config. It lists one A2UI entry, under `https://a2ui.org/a2a-extension/a2ui/v1.0`, its params flat, holding `supportedCatalogIds` and nothing else: the catalog ids the app paints in, its current one and an old one beside it ([below](#an-old-catalog-line-beside-the-new-one)).

The card is served by the Python A2A SDK's own card route, at `/.well-known/agent-card.json`: in A2A 1.0's shape, with A2A 0.3's fields merged in, since the card lists paths at A2A 0.3. Before the move to A2A 1.0 and after it, every app's card reads as the same card, how the agent is reached set aside: the platform's card package's `sameCard` says so of all seven.

`cli.py` runs the app with uvicorn. Two details come from running agents through a dev tunnel:

- **CORS** allows `localhost` on any port and `*.devtunnels.ms`.
- **Keep-alive is 300 seconds**, not uvicorn's 5. With 5, an idle connection between turns was closed by the server while a tunnel kept reusing it, and the next request hung.

`--base-url` sets the address the card advertises for JSON-RPC and HTTP+JSON, for when the client reaches the agent through a tunnel or proxy. With sign-in on, `--public-url` sets where the browser reaches the sign-in pages (the sign-in page, the account chooser's form and the finish address a vendor returns to) while the card's endpoints, the metadata and the token endpoint stay on `--base-url`.

### Six paths, one handler

A path is one binding at one A2A version. A kit agent answers all six, from one request handler of the Python A2A SDK:

| Binding | Where it answers | A2A versions |
| --- | --- | --- |
| JSON-RPC | the base URL itself, `http://localhost:11005` for Linear | 1.0 and 0.3, one route |
| HTTP+JSON | under the base URL's `/rest`, `http://localhost:11005/rest` | 1.0 and 0.3, one route set |
| gRPC | the gRPC port, `localhost:11105` | 1.0 and 0.3, the two services side by side on one server |

The four HTTP paths share the app's HTTP port, and gRPC has a port of its own, from `default_grpc_port` on the config and `--grpc-port` at launch, as the HTTP port comes from `default_port` and `--port`. The gRPC server starts and stops with the HTTP app, in its lifespan, with gRPC's port reuse turned off, so a gRPC port another process holds stops the app as a taken HTTP port does. The card lists each gRPC interface as a bare `host:port`, the launch host and the gRPC port. HTTP+JSON's routes come last among the app's routes, since they end with a catch-all for a tenant prefix.

The card lists the six in the order `interfaces` on the config gives, A2A 1.0's three first by default (`bindings.py`). A client takes the first one it speaks, so the order is the publisher's way to put an app on one path. The list names all six, each once: a list that repeats a path, names another or leaves one out stops the app at startup.

What rides each path is the same. An A2UI part is one A2UI message, marked `application/a2ui+json` in the part's metadata `mimeType` and in its `media_type`, as upstream's pull request 3162 writes it on `a2a-sdk` 1.x. `paintMeta` is marked `application/a2ui-shell+json` in both fields, the string A2UIVerse writes for its own. The auth-required request is unmarked. On A2A 0.3 the SDK's 0.3 layer writes `media_type` nowhere, and toward an agent on A2A 0.3 over HTTP+JSON and gRPC the A2A SDK A2UIVerse dispatches with drops a part's metadata altogether (finding 9 in the [A2A findings file](../../_dev/a2a-findings.md)): a press from A2UIVerse reaches Shop B on gRPC at A2A 0.3 with no mark at all. So the kit reads a press by what its `data` holds and reads no mark ([A2UI v1.0 alone](#a2ui-v10-alone)).

`wire.py` holds the kit's reading and writing of A2A parts and messages on the SDK's protobuf types. A part's `data` is a protobuf `Value`, which holds every number as a double; the kit reads a whole double back as an `int`, so an app's answer code and the model see a press's values as the client sent them.

### One check over every call

An app with sign-in has every A2A call carry its credential, the bearer token the kit's sign-in issued or one of the app's keys (`gates.py`). The SDK checks none itself: not on gRPC, and not for the extended card's call on any path.

| Path | Where the credential is read | A refusal |
| --- | --- | --- |
| JSON-RPC, HTTP+JSON | the HTTP header the card's scheme names: `Authorization`, or the key's header | HTTP 401 |
| gRPC | the metadata entry under that header's name in lowercase: `authorization`, `x-northlight-key` for Shop B | `UNAUTHENTICATED` |

The check covers JSON-RPC's `POST` at the base URL and every route under `/rest` on the HTTP side, as an ASGI middleware, and every method of both gRPC services, as a gRPC server interceptor. The card, the sign-in routes and the card's key set stay open. The signed-in account rides the call context the executor reads, under `auth`, and names the call's owner, so a task is the same account's on every path. A key whose header name gRPC can't carry as a plain metadata entry (a name of `0-9`, `a-z`, `_`, `-` and `.` once lowercased, not starting `grpc-` or ending `-bin`) stops the app at startup.

### Signing the card

`sign_card=True` on the config signs the card (`card_signing.py`). At its first run the kit makes a P-256 key and keeps it in `card-signing-key.json`, an owner-only file in the state directory, apart from the sign-in store's ID-token key, which an app with no sign-in or a key sign-in doesn't have. The kit signs every card it serves with it, the public card and each account's own, under ES256, with the Python A2A SDK's own signer, and serves the key set at `/.well-known/jwks.json` under the base URL. Each signature's protected header names `alg`, `typ` (`JOSE`), `kid` and the key set's URL as `jku`, on the card URL's own origin, where A2UIVerse looks for it. A signed Shop B card passes the card package's own check, the one the orchestrator, the marketplace and Stellify run. Off by default.

The SDK serves the card with A2A 0.3's fields merged into the 1.0 form the signature covers, and A2UIVerse's check passes it. An account's card on the three A2A 0.3 paths comes back in A2A 0.3's shape with the signature over its 1.0 form still on it, which no verifier passes; A2UIVerse takes a card in A2A 0.3's shape as an unsigned card is.

### An account's own card

`account_skills` on the config is a function from the signed-in account to that account's skills. Set, the card says it serves an extended card, `capabilities.extendedAgentCard`, and A2A's Get Extended Agent Card brings the account its own: the public card with those skills in place of the card's own, signed when signing is on. The call is an A2A call like any other, refused without the account's credential, on all six paths. An app that sets the function and has no sign-in stops at startup. Off by default.

### A2UI v1.0 alone

The kit speaks A2UI v1.0 and no other version (`versions.py`), and an app names none. Every request is answered in v1.0, whatever A2A extensions it names in the extensions header or on the message: the kit reads neither, and chooses nothing.

```mermaid
flowchart LR
    REQ["A request<br/>whatever extensions it names"] --> ACT["The action taken<br/>one stamped 1.0"]
    REQ --> ENT["The catalog ids<br/>a2uiRendererCapabilities under 1.0,<br/>by upstream's reader"]
    REQ --> DM["The data model<br/>a2uiRendererDataModel"]
    ANS["Each A2UI message sent"] --> ST["The stamp<br/>1.0, application/a2ui+json"]
```

1. **The actions.** One extractor takes an action stamped `"1.0"`. It reads a part by what its `data` holds, one message or a bare list of messages, each entry judged on its own, and reads no mark. A list still wrapped as `{value: [...]}` isn't read. A part stamped anything else isn't an action, nor is a `rendererFunctionResponse`, a `callAgentFunction` or an `error`, and the message falls through as one carrying nothing: the "Unhandled event" paint in deterministic mode, the apology with no model call in the model modes.
2. **The catalog ids.** The ids the renderer renders are read from its `a2uiRendererCapabilities` by `a2ui-agent-sdk`'s own reader, `read_renderer_capabilities`, for `"1.0"`. Where the reader refuses what a request carries, the kit logs a warning with the reader's words and paints in the app's current catalog, as for a request carrying none. The reader refuses a `"1.0"` entry that carries a key beside `supportedCatalogIds` and `inlineCatalogs`, which v1.0's `renderer_capabilities.json` leaves open (finding 43 in the [A2UI findings file](../../_dev/a2ui-findings.md)). The catalog line a turn is painted in is chosen from the ids ([below](#an-old-catalog-line-beside-the-new-one)).
3. **The data model.** A surface created with `sendDataModel: true` has the renderer report its data model on every message, read from `a2uiRendererDataModel` alone.
4. **The stamp.** `stamped_part` is the one place a message becomes an A2A part. It writes `"1.0"` on a message that carries no version, the kit's own deletes and unhandled-event paint among them, keeps one stamped `"1.0"`, and raises on any other stamp, naming it, so a fixture stamped `v0.9` stops the turn in the kit. The part is marked `application/a2ui+json`, in its metadata's `mimeType` and in its `media_type`. `paintMeta` parts are left as they are. The model writes its own stamp, and one it writes otherwise is refused by the check at the end of the attempt ([Checking a surface](#checking-a-surface-four-passes)).

**A catalog document says its own version.** The kit asks for no version when it loads a catalog document (`catalog.py`): one declaring anything other than `"protocolVersion": "1.0"` stops the app before it serves, naming the document's path and the version it declared, for the current line and an old one alike. A document declaring none is refused by `a2ui-agent-sdk`, in its own words.

Fixtures and recordings are written in `"1.0"`, and the recorder keeps a part stamped `"1.0"` as it went out. A converted beat also carries `convertedFrom`, the versions the converter carried it from; a fresh recording never does, and no code reads it.

The kit takes none of v1.0's additions: the model is shown four messages and allowed four ([Prompt](#prompt-the-apps-prose-and-three-rules-every-app-gets)), and the kit sends no `callRendererFunction` and answers no `callAgentFunction`.

### An old catalog line beside the new one

A catalog id is a catalog's version: removing a component or changing a type needs a new id, and an install still on the old id can't draw the new one. So the config can carry an **old catalog line**, `old_catalog_line=CatalogLine(...)`, beside its own catalog fields: the old catalog as published, its examples, brand doc, question policy and deterministic answers (`config.py`, `catalog_lines.py`). Prose, tools and sign-in stay shared. A breaking catalog change then ships as a suggested update rather than a forced one.

- **The card names both ids, newest first**, and the kit won't start if both are the same id.
- **A turn is painted in the newest id the renderer supports.** The hub advertises the ids the app is installed with, so an install still on the old line is answered in it, each line's own prompt in the one conversation; a renderer sending no capabilities gets the newest.
- **An action is answered in the id of the surface it came from**, while a line holds it and the renderer supports it; otherwise as a fresh surface in the newest id the renderer supports. The kit knows a surface's id from the `createSurface` it sent, held in memory, so an action on a surface painted before the agent last started takes the newest line.
- **A renderer that supports neither id** gets no UI, only "Shop A has changed and can't show this here.", and no model call.

Retiring the old line is deleting `old_catalog_line` and publishing. [`store-loop.md`](store-loop.md) follows one through: Shop A's 0.2.0 naming both ids, its 0.3.0 the new one alone, and the update on the canvas.

### Caching per config

The config is a frozen dataclass declared with `eq=False`. That keeps **identity** hashing: two configs are the same only if they're the same object. It means the config can be a cache key directly, and `catalog_context(config)` is wrapped in `functools.lru_cache`, so each app loads and parses its catalog once, however many places ask for it.

## Scaffolder: create-a2ui-agent

`create-a2ui-agent` (a TypeScript CLI in the apps repo) writes a whole new app that runs before you edit anything:

```bash
pnpm exec create-a2ui-agent path/to/app --id acme-mail --catalog basic --yes
```

```
acme-mail/
  README.md             the app: its MCP server, agent and catalog
  agent/                the agent on the kit: deterministic, stub or live
  acme-mail-catalog/    the A2UI catalog: schema, React implementation, Provider
```

```mermaid
flowchart LR
    F["Flags, or a guided<br/>walkthrough for what's missing"] --> PIN["Pick the kit commit to pin"]
    PIN --> SC["Copy templates,<br/>generate three files"]
    SC --> INST["Optionally uv sync<br/>and pnpm install"]
```

The techniques inside:

- **Templates with tokens.** Template files are copied as they are, with `__TOKEN__` placeholders (`__DISPLAY_NAME__`, `__PORT__`) filled in, in file contents and file names alike. A token the scaffolder doesn't define is an error, not a silent blank. `_gitignore` becomes `.gitignore` on the way, since npm won't publish a real `.gitignore`.
- **Overlays.** The agent is built in layers: the common `templates/agent`, then `templates/agent-kind/basic` or `custom` over it. The later layer overwrites the files beneath it.
- **Three files generated in code**, where a template would be too rigid: `pyproject.toml` (with the kit pin), `app/config.py` (the `AgentAppConfig`, with or without the paint-title prose and a question policy), and `app/mcp.py`.
- **A port suggestion.** One above the highest `default_port` any sibling app's agent config declares, or 11001 when there are none, so a new app beside the five lands on 11006.
- **Pinning the kit.** The new agent takes the kit as a git dependency pinned to one commit, so an app scaffolded today keeps working when the kit changes. The pin is the commit the CLI runs from. If that commit isn't pushed, nobody could fetch it, so the scaffolder pins the newest commit a remote carries instead, and says whether the kit changed in between.
- **Stellify in the catalog.** The new catalog package takes Stellify as a dev dependency pinned to one commit of the `a2uiverse` repo, the same commit every catalog in the apps repo pins, and carries a `check` script, so it is born passing the gate install runs.
- **A drift gate.** The scaffolder's tests scaffold both catalog kinds into a temporary folder, point the new agent at the working tree's kit, and run the new agent's and catalog's own tests and the catalog's `check`. A kit change that would break new apps fails there first.

The apps in the repo don't pin: they take the kit as an **editable path dependency** (`path = "../../agent-kit"`), so they always run on the kit as it is.

## How an app meets A2UIVerse

The kit knows nothing about A2UIVerse. The connection is made from A2UIVerse's side:

- **The launcher** in the `a2uiverse` repo names each app in its roster — its folder, its tier and its port — and starts its agent through the kit's own entrypoint on that port: `uv run python -m app --mode <mode> --host localhost --port <port>`. gRPC answers on the config's `default_grpc_port`; under `--mode live --publish` the deterministic copy a sign-in app is previewed from takes a free HTTP port and a free `--grpc-port`, apart from the live agent's. It packs the app's catalog package with Stellify and installs the app into the orchestrator from the agent's card URL; [app-install.md](app-install.md) follows an install from the pack to the first paint.
- **The orchestrator's AuthVault** signs in to the agent through its front door, as the card declares, and sends the token it issued on every request, as a header or, on gRPC, as metadata; see [authority.md](authority.md).
- **The orchestrator** talks A2A to the agent like any client, on the first path the card lists that it speaks, and asks for each account's own card when the card says the agent serves one; see [card.md](card.md). It renames the agent's surfaces (`assigned-issues` becomes `linear:assigned-issues`) and places them in the app's slot; see [orchestrator.md](orchestrator.md).
- **The canvas** reads `paintMeta`, and draws the answer with the app's catalog; see [client.md](client.md).
- **The Store** reads the card as published: the Planner's search shows a published app's name, publisher, description and skills, and the slot that needs it offers the app; an app whose card names no catalog id it's installed with takes the update tile; see [store-loop.md](store-loop.md). When the answer is joined with other apps' answers, [synthesis.md](synthesis.md) takes over.

## Design decisions

| Decision | What it buys | What it costs |
| --- | --- | --- |
| **An app is one config object** | Every app's differences in one place; the kit never guesses | Adding a new kind of per-app behavior means a new config field |
| **Three modes, the same ports, one card** | Any mode drops in for any other; the card always describes the product | The card says nothing about which mode is running; the log does |
| **A model named by its provider, Claude through ADK's own Anthropic class** | Any Gemini model as ADK takes it, and a Claude model by one variable, with no generic road to keep | A third provider is a road the kit doesn't have; Claude on the kit has three limits |
| **`gemini-3.8-flash` at `low` by default** | An answer's first token at a median 3.2 s, against 48.5 s when the model thought as long as it liked | Less thought behind each answer, and Gemini's `low` still thinks on GitHub |
| **Each model request measured at ADK's model hooks** | Every request's first token, generation and usage, in the log and the recorded turn, with the responder protocol and every test's fake untouched | It leans on ADK's callbacks and usage shape; a request is closed by the next, not by its own last response |
| **Stream first, validate at the end** | The UI assembles on screen as the model writes it | An invalid answer is visible until the retry patches it, or the teardown removes it |
| **A retry patches in place** | No wipe and redraw between attempts | A filter of the kit's own beside the SDK's parser, holding a copy of every component the turn sent to compare the next one against |
| **What the stream held back sent at the end** | An update or a delete to an earlier turn's surface reaches the client | It shows when the turn ends, not as it's written |
| **A list the app holds written in by the app** | A select offers every entry the tool returned, however few the model copied | The app's tool keeps what it last returned, and its fill finds the list in each message by its path |
| **Three rules every app gets, ahead of its own prose** | Failures, proposals and times read the same in every app, without each app writing them | Guidance, not a check: a model can still do otherwise |
| **Error messages that name the fix** | The retry has what it needs to succeed | Each common mistake needs its own targeted check |
| **Canned data derived from one live run** | Stub and deterministic data are real-shaped, never invented | Refreshing them means a new live run, with real credentials |
| **Titles and questions as tags beside A2UI** | A2UI stays standard; any renderer ignores what it doesn't know | The model must write the tags; the prose teaches it, and the question policy checks it |
| **Tool hooks at the lowest boundary** | One payload each way, never a second copy for the model to read | Re-classing ADK's tool objects relies on ADK's internals |
| **Terminal tasks can't move** | A cancelled task stays cancelled | A store of the kit's own over the SDK's, refusing a write the SDK would make |
| **An old catalog line beside the new one** | A breaking catalog change ships as a suggested update; installs on the old id keep getting answers in it | Two lines to keep until the old one retires: its catalog, examples, brand doc and deterministic answers |
| **A2UI v1.0 alone, whatever a request names** | No version to set, choose or write over: one stamp, one mark, one capabilities key | An agent on the kit draws only on a renderer that reads v1.0; a request naming an older version is answered in v1.0 all the same |
| **The renderer's capabilities read by upstream's reader** | The kit reads them as `a2ui-agent-sdk` does, with no reading of its own to keep | The reader's refusals are the kit's: a `"1.0"` entry carrying a key the schema leaves open is read as none sent (finding 43) |
| **Four messages shown and allowed** | The model writes what the kit paints today, in v1.0's shapes; a `callRendererFunction` it writes is corrected, never sent | v1.0's renderer function call is out of the model's reach |
| **The kit's own part-building in place of `a2ui-a2a`** | The kit on `a2a-sdk` 1.x ahead of upstream, writing what upstream's helper writes there | A few dozen lines of the kit's own to keep in step with upstream's mapping, until `a2ui-a2a` allows `a2a-sdk` 1.x |
| **Six paths, in an order the publisher sets** | Any client of either A2A version reaches the agent on any standard binding, and the roster puts each path first on a real agent, as the [apps README's roster table](https://github.com/retz8/a2uiverse-apps#apps) shows | Two ports per app, and a gRPC server beside the HTTP app |
| **One credential check over every call** | A credential means the same on every path, the extended card's call among them | The kit's own middleware and gRPC interceptor, since the SDK checks none |
| **A press read by its content** | A press reaches the agent whatever mark survives the path, one message or a list | A part holding an A2UI-shaped object is read whatever its mark says |
| **The card signed with a key the kit makes** | One field turns signing on, with nothing to provision | One key per state directory; rotating it means deleting the file, and the next run makes a new one |
| **An account's card from one function** | An app says what each account can do in code it already has | The account's card differs from the public one in its skills alone |
| **Apps pin the kit by commit when outside the repo** | A scaffolded app keeps working as the kit moves | Taking a kit change means re-pinning |

## Trying it without a model

Every agent runs with nothing set up in `deterministic` mode:

```bash
cd linear/agent
uv sync
uv run python -m app --mode deterministic   # port 11005, canned answers
```

`stub` mode needs only the model's key, Gemini's by default, and never touches the vendor. The kit's tests and every app's tests run with **no model calls and no credentials** (`uv run pytest`). The model executor sits behind a one-method responder protocol (`stream(prompt, correction, context_id)` yields text), so its streaming, validation and retry logic is tested with a fake responder, and `testing.py`'s `run_executor` drives any executor in-process.

## Where the code is

In `a2uiverse-apps/agent-kit/src/a2ui_agent_kit/`:

| Module                         | What it does                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------------- |
| `config.py`                    | `AgentAppConfig`, `CatalogLine`, and the default model and thinking tier; the startup refusals  |
| `bindings.py`                  | The six paths and their default order; the metadata key a credential rides under on gRPC        |
| `catalog_lines.py`             | The current and the old catalog line: the ids the card names, the line a turn is painted in     |
| `cli.py`                       | The entrypoint: flags, `.env` loading, logging, uvicorn                                         |
| `server.py`, `task_store.py`   | The six paths, the one agent card, the gRPC server in the HTTP app's lifespan, an account's card, CORS; the terminal-guarded task store |
| `gates.py`                     | The one credential check over every A2A call, on the HTTP paths and on gRPC                     |
| `card_signing.py`              | The card's signing key, its signer and its key set                                              |
| `wire.py`                      | The A2A parts and messages the kit reads and writes, on the SDK's protobuf types               |
| `modes.py`                     | Mode to executor; the ADK agent with the mode's tools, its model and its thinking tier          |
| `measurement.py`               | Each model request's time to first token, generation and usage, at ADK's model hooks           |
| `executor_llm.py`              | Streaming through the SDK's parser and the stream filter, validation at the end, the retry, cancel |
| `executor_deterministic.py`, `responses.py` | The no-model executor; the fixture responder and stub fixture loader                |
| `responder.py`                 | The responder protocol, and the ADK-backed implementation with a session per context          |
| `catalog.py`, `versions.py`    | Catalog loading through the SDK's `CatalogConfig`, at the version the document declares, `validate_surface` and `validate_update` around its `validate_payload`; the version the kit speaks and its extension URI, the card's A2UI entry, the A2UI part and its mark, a press read by content, the stamp at send, and the four messages a model may send |
| `prompt.py`, `knowledge.py`    | System prompt assembly around the SDK's base rules, schema blocks and examples: the three rules every app gets, the config's prose, domain doc and brand guide |
| `paint_meta.py`                | The tag filter, the `paintMeta` part, the two question policies                                 |
| `toolset.py`, `tool_shaping.py`| The MCP tool hooks; the annotation walker                                                       |
| `recorder.py`, `corpus.py`, `beats.py` | Recording what was painted and what was read; the beat driver                           |
| `sign_in.py`, `sign_in_server.py`, `sign_in_store.py`, `sign_in_fake.py`, `sign_in_vendor.py` | Sign-in: the config, the authorization server, the store, the made-up accounts' chooser, the vendor's OAuth |
| `preview_credential.py`        | A token from the running agent for Stellify's preview, signed in as one of its made-up accounts |
| `testing.py`                   | Run an executor in-process, or the agent on its ports signed in as a vault would, for tests     |

The kit pins upstream's packages exactly, in `pyproject.toml`: `a2ui-agent-sdk` 0.14.0 and `a2ui-core` 0.9.0 beneath it, upstream's A2A toolkit `a2ui-a2a` 0.5.0, and the Python A2A SDK at `a2a-sdk[http-server,grpc,signing]` 1.4.1. `a2ui-a2a` writes the kit's A2UI part and its card's A2UI entry (`versions.py`); the kit reads a press itself, by the part's content, since `a2ui-a2a` reads only a part marked as A2UI and holding one message. The kit's tests drive an agent over real sockets on each of the six paths with the Python A2A SDK's own client (`tests/test_six_paths.py`).

The scaffolder is `a2uiverse-apps/create-a2ui-agent/`: `src/cli.ts` (flags and the flow), `src/prompts.ts` (the walkthrough), `src/scaffold.ts` (composing templates), `src/generate.ts` (the three generated files), `src/kit.ts` (the pin), `src/ports.ts`, and `templates/`. Its drift gate is `test/scaffold-run.test.ts`.

## Words used in this guide

| Word | Meaning |
| --- | --- |
| **Agentic BFF** | The agent: takes a question, calls the vendor's MCP server, answers with UI |
| **A2A** | The agent-to-agent protocol the agent serves: messages, tasks, streaming updates, agent cards |
| **A2UI** | The protocol for agents to generate UI: surfaces, components, data models |
| **Surface** | One A2UI screen: a component tree and its data model |
| **Catalog** | The components an app's UI is built from: a schema the model writes against, and a React implementation |
| **Basic / custom catalog** | The themed A2UI basic catalog (the mock stores'), or a catalog of its own (every vendor app's, like GitHub's on Primer) |
| **MCP server** | The vendor's server the agent calls for data and actions |
| **ADK** | Google's Agent Development Kit, which runs the model and its tool calls |
| **Thinking tier** | `MODEL_EFFORT`: `low`, the least thinking the model's provider offers, or `default`, the provider's own |
| **Request record** | One model request's instants, how it ended and its usage, kept in the recorded turn |
| **Mode** | `deterministic`, `stub` or `live`: who answers |
| **Path** | One binding at one A2A version: JSON-RPC, HTTP+JSON or gRPC, at A2A 1.0 or 0.3; an agent answers six |
| **gRPC port** | The port gRPC answers on, beside the HTTP port JSON-RPC and HTTP+JSON share; 100 above it in this repo |
| **Press** | The A2UI `action` message a renderer sends when the person presses something inside a fragment |
| **Mark** | The MIME type a data part carries, in its metadata's `mimeType` or its own `media_type` |
| **Key set** | The public half of the card's signing key, served at `/.well-known/jwks.json` |
| **Account's card** | The extended card an agent serves one signed-in account: the public card with that account's skills |
| **Stamp** | The `version` an A2UI message carries: `"1.0"` on every message the kit sends |
| **Executor** | The A2A SDK's name for the object that answers a request |
| **Responder** | The kit's wrapper that streams the model's text |
| **Stream filter** | The kit's memory of what a turn has sent, so only what's new reaches the client and a retry patches in place |
| **Fixture** | Canned data: tool results for `stub`, A2UI answers for `deterministic` |
| **Beat** | One scripted question in a recording session |
| **paintMeta** | A surface's title and question mark, sent beside the A2UI |
| **Question policy** | The app's rule for what a question surface must look like |
| **Proposal** | A write the app drafts for the user to confirm: ordinary UI, never declared a question |
| **Kit pin** | The commit of the kit a scaffolded app depends on |
