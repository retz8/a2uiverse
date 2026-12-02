# Phase 22: joining A2UIVerse, notes for the guide

What joining A2UIVerse took for the agents of [Phase 22](spec/phase-22-agents-beyond-the-kit.md), each built without the agent kit, that upstream's documentation does not cover. Facts only. The guide itself is Phase 24's.

## Weathervane, the LangGraph agent (22.1)

Weathervane is a weather agent over Open-Meteo, in Python on LangGraph, running Claude, in `a2uiverse-apps/long-tail/weather/agent/` ([task spec](spec/task-22.1-the-langgraph-agent.md)).

### What was read before building

1. The public documentation pairing LangGraph with A2UI leads to AG-UI. Upstream's [agent integration guide](https://github.com/a2ui-project/a2ui/blob/7a776e7a476b61215ec68c6511f3b8f1921d6e24/docs/site/src/content/docs/guides/agent-integration.mdx) names LangGraph only under "AG-UI and CopilotKit", and CopilotKit's [page on A2UI from LangGraph](https://docs.copilotkit.ai/langgraph/generative-ui/a2ui) carries A2UI v0.9 over AG-UI, with no A2A endpoint. No published example of a LangGraph agent sending A2UI from an A2A server of its own was found.
2. LangGraph's own [A2A endpoint](https://docs.langchain.com/langsmith/server-a2a), in its Agent Server, carries A2UI v0.9 alone.
3. `a2ui-a2a` 0.4.0 requires `a2a-sdk` below 0.4.0, so a Python agent using it answers A2A 0.3. The `a2a-sdk` 1.x wheels lack the `DataPart` and `TextPart` classes and the request context's `add_activated_extension` it uses. Upstream's main branch allows `a2a-sdk` below 2 (pull request 4418), in no release on 2026-12-01.
4. The guide's A2A snippet leaves two helpers undefined, the one that prepares a session and the one that sends parts. It returns nothing at all to a caller that activates no A2UI extension.
5. Nothing upstream says whether an A2UI part rides a message or an artifact. Upstream's Node restaurant finder sends its parts in the message of a status update, and the A2A project's LangGraph sample sends its answer as an artifact. A2UIVerse reads A2UI from messages alone, never from an artifact.
6. `a2ui-a2a` takes an incoming part as A2UI only by its mark, the MIME type in the part's metadata. At A2A 0.3 the mark reaches an agent over JSON-RPC alone: over HTTP+JSON and gRPC, the platform's A2A SDK drops every part's metadata (finding 9 of `_dev/a2a-findings.md`).
7. The Python SDK's agent development guide reads a renderer's capabilities under v0.9's key, `a2uiClientCapabilities`, where a v1.0 renderer, A2UIVerse among them, sends `a2uiRendererCapabilities` (finding 53 of `_dev/a2ui-findings.md`). `a2ui-a2a`'s `renderer_capabilities_from_message` reads the right key for the version.

### What building it took

1. The card says three things A2UIVerse reads: the A2UI v1.0 extension entry, written by `a2ui-a2a`'s `get_a2ui_agent_extension` with the basic catalog's id, `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`; one interface the platform speaks, here JSON-RPC at A2A 0.3, as `url` and `preferredTransport`; and a first skill whose first example is a whole request, since the publish step and Stellify's preview send it to the agent as the test question.
2. A2UI is turned on per request only when the caller names the v1.0 extension in the `X-A2A-Extensions` header and sends `a2uiRendererCapabilities` for v1.0 in the message's metadata. A2UIVerse sends both. Every other caller gets plain text.
3. A press arrives as an A2UI `action` message in a data part, read by `get_a2ui_messages` and the SDK's `RendererToAgentMessageProcessor`, and goes to the model as the next turn, as step 4 of the guide has it.
4. The SDK's renderer state refuses a surface created twice: the second `createSurface` for an id in one conversation is a rejected block. The prompt asks for a new surface id each time, as the guide's own prompt line does.
5. The basic catalog's `Text` takes Markdown without links. A link, here Open-Meteo's credit, is a borderless `Button` whose action is the catalog's `openUrl`.
6. The SDK's stream parser yields text a chunk at a time and each A2UI message as soon as it is ready. A text property still being written arrives as one `updateComponents` per chunk.
7. On `claude-sonnet-5-5`, a request that replays a thinking block after the system prompt, the tools or an earlier message changed is a 400 for accounts created from 2026-08-31. Weathervane's two system prompts, one for a caller drawing A2UI and one for any other, are fixed for the life of the process, and LangChain's dynamic-prompt middleware picks one per turn. `temperature` is left unset, since the model refuses any value but its default.

### The first live runs

Run on 2026-12-01 on `claude-sonnet-5-5` at effort `medium`, against an orchestrator on scratch state, through the tunnel.

1. Weathervane installed from its card URL alone, with nothing packed: "installed weather · card 0.1.0", in the basic catalog.
2. Stellify's preview passed from the card URL alone in 12.7 s, one surface painted. The card asks no sign-in, so the marketplace takes the preview itself at publish.
3. "What's the weather in Seoul this week?" painted the forecast live in its slot: the place in full, a headline, the conditions now and seven days, with the credit last. Weathervane answered in 13.5 s, over three model calls.
4. A press on Thursday 3 December painted that day's hours in place, eight rows, with the credit. Weathervane answered in 7.0 s, over two model calls: the action's own place and coordinates went straight to `get_forecast`.
5. None of the three answers had a block rejected, and every surface carried the credit's address.
6. The orchestrator reads each installed app's card at its start. Started before Weathervane answered, it held the app unroutable for that run ("no card from weather — unroutable this run"), and a question about the weather went to the Store instead. Restarted after Weathervane was up, it routed the question to it.

### The move to A2A 1.0 (22.2)

Weathervane moved to `a2ui-a2a` 0.5.0 on `a2a-sdk` 1.4.0, with `a2ui-agent-sdk` 0.13.0 and `a2ui-core` 0.8.0, and answers A2A 1.0 over JSON-RPC alone ([task spec](spec/task-22.2-the-pin-move.md)).

1. The A2A project's own LangGraph sample, in [`a2aproject/a2a-samples`](https://github.com/a2aproject/a2a-samples/tree/main/samples/python/agents/langgraph), requires `a2a-sdk` from 0.3.0 and uses the 0.3 server, `A2AStarletteApplication`, which `a2a-sdk` 1.x does not have. On 1.x the server is assembled from route factories: `create_agent_card_routes` and `create_jsonrpc_routes` in a Starlette app, the request handler given the card.
2. On 1.x a card lists its interfaces in `supported_interfaces`, each a URL, a binding and an A2A version, in place of `url`, `preferredTransport` and `protocolVersion`.
3. A part is a protobuf message: text in `text`, data in `data`, no `root`. `a2ui-a2a`'s helpers build and read both generations; `get_a2ui_data` reads a data part's A2UI message as a dict.
4. The task is opened from the request context's own task and context ids, with `new_task` from `a2a.helpers`, and its states are `TASK_STATE_*`.
5. The caller names the extension in the `A2A-Extensions` header, no longer `X-A2A-Extensions`. `a2a-sdk` 1.x keeps no record of an activated extension, so `try_activate_a2ui_extension` returns the version it would activate and records nothing; the version it returns is the activation.
6. The compatibility mode for A2A 0.3 is off unless switched on: a request on A2A 0.3 is answered with the JSON-RPC error -32601.
7. The card changed only in how the agent is reached; its version is 0.2.0.

Run on 2026-12-02 on `claude-sonnet-5-5`, against an orchestrator and a marketplace on scratch state, started by the launcher with `--publish`, through the tunnel:

1. Published through the marketplace at card 0.2.0 with nothing packed, its publish check answered live, and installed from the marketplace by its id.
2. Stellify's preview passed from the card URL alone in 12 s, one surface painted.
3. "What's the weather in Seoul this week?" painted the forecast live in its slot: the place, a headline, the conditions now, seven days and the credit. Weathervane answered in 9.7 s.
4. A press on Thursday 3 December painted that day's hours in place, eight rows, with the credit, in 4.7 s.
