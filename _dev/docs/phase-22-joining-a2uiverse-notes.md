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

## Shelfmark, the Genkit agent (22.4)

Shelfmark is a book finder over Open Library, in TypeScript on Genkit, running Claude through Genkit's Anthropic plugin, with a themed basic catalog of its own, in `a2uiverse-apps/long-tail/books/` ([task spec](spec/task-22.4-the-genkit-agent.md)).

### What was read before building

1. Genkit's documentation leads to an A2UI plugin of its own, [`@genkit-ai/a2ui`](https://genkit.dev/docs/agents/a2ui/) 0.7.0, whose type file declares A2UI v0.9 and v0.9.1 alone and which carries A2UI over Genkit's own HTTP protocol.
2. Genkit has no released A2A integration: a [draft pull request](https://github.com/genkit-ai/genkit/pull/5607) adds one on `@a2a-js/sdk` 0.3. No published example of a Genkit agent sending A2UI over A2A was found.
3. Upstream has no TypeScript counterpart of `a2ui-a2a`. `@a2ui/agent` 0.3.0 builds no A2UI part, writes no card entry and activates no extension; its only transport helper, `readRendererCapabilities`, reads a renderer's capabilities from a message's metadata. npm has no package under `@a2ui/a2a`, `@a2ui/agent-a2a`, `@a2ui/a2ui-a2a` or `a2ui-a2a`.
4. Upstream's guide shows one TypeScript transport, a bare Server-Sent Events endpoint, and its section on A2A is Python only.
5. The A2A JavaScript SDK's own Genkit sample, [`movie-agent`](https://github.com/a2aproject/a2a-js/tree/v1.3.0/src/samples/agents/movie-agent), sends its reply as an artifact. A2UIVerse reads A2UI from messages alone, never from an artifact.
6. `@a2ui/agent`'s comments spell a v1.0 message's version and a capabilities key `v1.0`, where its code takes `1.0` alone (finding 55 of `_dev/a2ui-findings.md`).

### What building it took

1. The scaffolder cannot generate a catalog alone. The catalog package came from `create-a2ui-agent long-tail/books --id books --catalog basic`, and the kit agent and app README it wrote beside the catalog were deleted. The pnpm workspace of `a2uiverse-apps` took `long-tail/*/*-catalog` and `long-tail/*/agent`, so the launcher builds the catalog by its package name and `pnpm verify` builds, typechecks and tests the agent.
2. The card is written by hand on `@a2a-js/sdk`'s A2A 1.0 types, every field present. Its A2UI entry is the v1.0 extension's URI with `supportedCatalogIds` naming Shelfmark's catalog first and the public basic catalog second, in the description `a2ui-a2a`'s helper writes in Python. One interface, JSON-RPC at A2A 1.0, and a first skill whose first example is a whole request.
3. `@a2ui/agent` activates every catalog the caller names, in the caller's order, so the model would read about whichever the caller lists first. To paint in its own catalog whenever the caller offers it, Shelfmark hands the generator capabilities naming the one catalog it chose. The SDK's prompt snippet is the same for both catalogs, since they hold the same components and the snippet names no catalog id.
4. Activating the A2UI extension is optional in the v1.0 extension specification: the capabilities in the message's metadata are the negotiation. Shelfmark draws A2UI on the capabilities alone, and activates the extension when the caller names it in `A2A-Extensions`. `@a2a-js/sdk` 1.3.0 writes a streamed answer's headers before the executor runs, so the activation is never named on `SendStreamingMessage` (finding 29 of `_dev/a2a-findings.md`); the fix, in no release yet, counts what the executor activates before its first event, and Shelfmark activates first.
5. A part on `@a2a-js/sdk` 1.x is a ts-proto message: `{content: {$case: 'data', value}, metadata, filename: '', mediaType}`, written on the wire as `{"data": ..., "mediaType": ..., "metadata": {...}}`. Each A2UI message goes in a part of its own, marked `application/a2ui+json` in `metadata.mimeType` and in `mediaType`, in the message of a status update. The executor publishes the task before any status update, as the SDK requires.
6. Each answer paints a new surface, so Shelfmark checks the model's A2UI against an empty renderer state each turn, as the guide's chat case has it ("If each chat turn creates an independent surface instead, omit the session state"), and the SDK never refuses a surface id from an earlier turn.
7. Through `@genkit-ai/anthropic` 0.7.0 nothing is sent that Claude Sonnet 5.5 refuses: no `temperature`, no `thinking`, no forced tool choice. Its default `max_tokens` is 4,096, which adaptive thinking shares with the screen, so Shelfmark sets `maxOutputTokens` to 16,000; `output_config: {effort: 'medium'}` passes through its config. It makes its own Anthropic client for each call, with the client's default of two retries, and has no setting for it. A refusal arrives as Genkit's finish reason `other`. Thinking blocks come back as `reasoning` parts holding their signature in `metadata.thoughtSignature`, and go back unchanged in the next turn's history, which is kept as Genkit's `response.messages` under the system prompt the conversation started with.
8. Genkit's stream tells one model call from the next by each chunk's `index`; the text either side of a tool call is not one run for the SDK's parser.
9. Genkit 1.44.0 installs `firebase-admin` and Google Cloud's OpenTelemetry exporters through `@genkit-ai/core`. pnpm 11 held the install until `@firebase/util`'s install script was denied, and reports unmet peers of `@opentelemetry/api` inside Genkit's own tree.
10. A request on A2A 0.3 is refused with the JSON-RPC error -32009, `VERSION_NOT_SUPPORTED`; Weathervane's Python SDK answers -32601. A2UIVerse's walk over a card's interfaces takes both as the interface not being there.
11. The tests use Genkit's own `mockModel` from `genkit/testing` as the scripted model; it warns that it does not support tools unless its `info.supports.tools` is set.
12. Open Library's books with no cover get Open Library's own no-cover picture, so every row of a list drawn from one template has an image. Its subjects carry machine tags such as `award:hugo_award=1970`, and its descriptions Markdown links and quotes, which the basic `Text` does not draw; the tool leaves the tags out and turns the links to their words.

### The first live runs

Run on 2026-12-03 on `claude-sonnet-5-5` at effort `medium`, against an orchestrator on scratch state, started by the launcher with `--tier long-tail`, through the tunnel.

1. The launcher started Shelfmark with `pnpm start` from its roster entry, built and packed `books-catalog` and installed the app with it: "installed books · card 0.1.0 · catalog sha256-5yfvp-5L…".
2. Stellify's preview passed with the catalog's artifact in 9 s, one surface painted in Shelfmark's catalog: eight books by Ursula K. Le Guin and the credit.
3. "What are some good books about the history of mathematics?" painted a list of eight books in Shelfmark's catalog; Shelfmark answered in 7.6 s. A press on a book painted it in place in 3.7 s: its cover, its author and year, its subjects, its page on Open Library and the credit.
4. On that first look the borderless buttons drew their text in the browser's own button font, which no token reaches, and nothing drew the paper tone, since no component of the screen paints a surface. The catalog's scoped sheet took the button's font from the page, its text from the start, and the prompt asked for each screen in one Card: "updated books · card 0.1.0 · catalog sha256-5yfvp-5L… → sha256-Uy9z7jCR…". Asked again, the list painted in 8.5 s and a press in 5.7 s, the whole screen on the paper tone in the serif.
5. None of the five answers, the preview's among them, had a block rejected, and every surface carried the credit's address.
6. Open Library lists one author twice on one of its records, and the tool keeps a name once.
7. The client's development server drew a blank page through the tunnel, its module requests stalling, and was served as a production build on 5173, as the tunnel environment document has it.

## Acceptance (22.5)

Both agents published, found in the Store from a question and installed in the slot that offered them, each beside Shop A ([task spec](spec/task-22.5-acceptance.md)). Run on 2026-12-04 against an orchestrator and a marketplace on scratch state, started by the launcher with `--publish`, through the tunnel; the Planner, Weathervane and Shelfmark on `claude-sonnet-5-5`, Shop A on `gemini-3.8-flash`.

### What being published, offered and installed took

1. Publishing took the card and nothing else written for A2UIVerse. The launcher published both as its dev publisher and left them uninstalled: Weathervane at card 0.2.0 with nothing packed, Shelfmark at card 0.1.0 with its catalog's build `sha256-Uy9z7jCR…`. Neither card asks sign-in, so the marketplace's publish check sent each agent its first skill's first example itself.
2. Stellify's preview, run by hand on each card as it stood, passed: Weathervane's from its card URL alone in 12.9 s, Shelfmark's with its packed catalog in 8.1 s, one surface each, Shelfmark's in its own catalog.
3. The offer is drawn from the card. Each question named Shop A and not the new agent; the Planner searched the Store, "weather forecast" and "books history of photography", and the slot offered the agent by the card's name, the publisher's name and the card's description: "Weathervane by a2uiverse-apps. The weather for any place you name, now and for the week ahead." and "Shelfmark by a2uiverse-apps. Books by title, author or subject, from Open Library.", with Install.
4. Installing took Install, then Install on a consent card saying the app doesn't ask you to sign in. The slot then filled with the agent's answer to the request the Planner had written, with no second plan: "Show the weather in Seoul for this week: the forecast for each day with temperatures and conditions." in 10.6 s, and "Find books about the history of photography, with their covers, titles and authors." in 6.8 s. Shelfmark's catalog came from the Store with the app, and its list was drawn in that build, in its printed-page theme, beside Shop A's own.
5. A press inside each answered in place: Saturday 5 December in Weathervane, its eight hours in 5.4 s; a book in Shelfmark, "The Power of Photography" with its cover, description and subjects, in 6.7 s. Each source's credit was on screen.

### What failed first

Nothing. Both questions passed on the first ask, no answer was refused and no block was rejected. Shop A, beside them, took 50.4 s and 37.3 s to answer.
