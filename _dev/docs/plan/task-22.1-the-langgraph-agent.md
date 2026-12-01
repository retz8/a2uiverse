# 22.1 — The LangGraph agent: plan

The plan for the [22.1 task spec](../spec/task-22.1-the-langgraph-agent.md). The code lands on `main` of `a2uiverse-apps`, under `long-tail/weather/`. The documents under `_dev/` land on `main` here.

## Found before the steps

Read and run on 2026-12-01 against the pinned set installed together: `a2ui-agent-sdk` 0.12.1, `a2ui-core` 0.7.1, `a2ui-a2a` 0.4.0, `a2a-sdk` 0.3.26, `langgraph` 1.2.24, `langchain` 1.5.2, `langchain-anthropic` 1.7.13.

1. The SDK's stream parser yields text a chunk at a time, as a `TextPart` per fed chunk, and each A2UI message as soon as it is ready. A `Text` property still being written arrives as one `updateComponents` per chunk, its text growing.
2. A renderer state rejects a `createSurface` for a surface it already holds (`A2uiIntegrityError`, "Surface forecast already exists."), so the same surface id written twice in one conversation is a rejected block.
3. The basic catalog's `Text` takes Markdown "without HTML, images, or links". The credit is drawn as a borderless `Button` whose label is the credit's line and whose action is the catalog's `openUrl` on `https://open-meteo.com/`.
4. LangChain's `create_agent` streams each model call's text through LangGraph's `messages` stream mode, each call's chunks under one message id, and each tool's result as a `ToolMessage` under the tool's name.
5. `GenericFakeChatModel` of `langchain-core` binds no tools and streams no tool calls.
6. On `claude-sonnet-5-5`, by the Claude API reference: thinking is adaptive when the request names none; a `temperature` other than the default is a 400; and replaying a thinking block after the system prompt, the tools or an earlier message changed is a 400 for accounts created from 2026-08-31. The reference's starting effort for multistep tool use is `medium`.
7. Open-Meteo's place search answers a name it does not know with no `results` key. Its forecast takes `forecast_days`, 7 by default, and one day's hours by `start_date` and `end_date`.

## The open items

1. The graph is LangChain's ready-made agent, `create_agent`, as the A2A project's LangGraph sample builds it, with LangGraph's in-memory checkpointer keyed by the `contextId`. A dynamic-prompt middleware picks one of two fixed system prompts per turn, one for a caller offering A2UI and one for a caller offering none. Neither prompt changes between turns.
2. A forecast shows 7 days, Open-Meteo's own default. A day's hours are every third hour from midnight, eight rows, each with the time, the condition, the temperature and the chance of rain.
3. The scripted model is a `BaseChatModel` subclass in the tests. It replays a script of replies, streams their text in small chunks and their tool calls as tool-call chunks, binds tools to itself, and keeps what each call was handed.
4. The tests run on Python 3.14 day to day, named in `.python-version`, with `requires-python` at 3.11.

## Choices the spec leaves to the code

1. The model runs `claude-sonnet-5-5` at effort `medium`, thinking at its default, no `temperature`, `max_tokens` at 16000, streaming on, and the Anthropic SDK's retries off, since nothing is retried.
2. A surface id is the model's, unique within the conversation, as the guide's prompt has it.
3. An answer ends the task `completed`, a failure `failed`.
4. Each batch of parts the parser makes ready goes in one status update's message, as the Node restaurant finder publishes them.
5. A model reply that stops for a refusal is a failed model call.

## Steps

Each step's tests pass before the next.

1. **The project.** `long-tail/weather/agent/` as a `uv` project, every direct dependency at an exact version, the lockfile, `.python-version`, `.env.example`, `ruff` and `pytest` configured.
2. **Open-Meteo.** The place search and the forecast, the condition words for each WMO code, the credit, the two failures.
3. **The tools and the graph.** `find_place` and `get_forecast`, the two prompts, `create_agent`.
4. **The card and the executor.** The card of decision 12; the negotiation; the press read by the SDK's renderer-message processor; the stream through the parser into status updates; the failures of decision 13; the plain-text path with the credit appended; the credit check after each surface.
5. **The server.** One command, `uv run weathervane`, `--host` and `--port`, the key read from the environment or `.env`, the exit with one plain line when it is missing.
6. **The tests.** The six of decision 14, over JSON-RPC through the server's own app.
7. **The documents.** The two READMEs, the notes file, the findings, the Backlog line.
8. **The proof.** The gates, then the live run of decision 16.2.
