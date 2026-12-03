# 22.4 — The Genkit agent

Sub-task 22.4 of [Phase 22](phase-22-agents-beyond-the-kit.md) in [`_dev/TODO.md`](../../TODO.md), an `[apps]` sub-task: its code lands in `a2uiverse-apps`. One small agent that finds books is built there in TypeScript on Genkit, from public documentation alone and without the agent kit, with a themed basic catalog of its own. It works under decisions 4 to 7 and 14 of the phase spec (both are long-tail agents; a catalog of its own on the Genkit agent; built by upstream's book; the latest release at each agent's start; a notes file for the guide), settles open items 1, 3 and 4 of that spec for this agent, and amends its decisions 2 and 5: the Genkit agent runs Claude.

The upstream check (phase decision 8) read `upstream/main` at `9c3b32bc9` of 2026-12-03 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.0 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Beside them it read `genkit` at 1.44.0 and `@genkit-ai/anthropic` at 0.7.0 on npm, each of 2026-11-03.

These words are used throughout.

1. Shelfmark is the agent this sub-task builds.
2. Weathervane is the weather agent in Python on LangGraph, in `long-tail/weather/` of `a2uiverse-apps` ([its spec](task-22.1-the-langgraph-agent.md)).
3. The kit is `a2ui-agent-kit`, the vendor-agent SDK the seven apps of `a2uiverse-apps` are built on.
4. Upstream's guide is upstream A2UI's [agent integration guide](https://github.com/a2ui-project/a2ui/blob/f30d0c1bf36cdb69e6ed3ed412c17737b7b8575f/docs/site/src/content/docs/guides/agent-integration.mdx), read at the pinned commit `f30d0c1bf`.
5. A press is the A2UI `action` message a client sends when the person presses something inside a fragment.
6. The public basic catalog is the standard A2UI basic catalog, held by the platform for every app. A themed basic catalog is that catalog under an id and a theme of its own, as Shop A's is (section 9.2 of [`SPEC.md`](../../../SPEC.md)).
7. The credit is the line "Books and covers from Open Library" with its link to `https://openlibrary.org/`.
8. The contact is the email address of whoever runs the agent, which Open Library asks a client to send.
9. Stellify is the platform's pack and publish tool. The launcher is the set of scripts in `scripts/` of `a2uiverse` that starts the apps, and its roster is the list of apps it starts.
10. The scaffolder is `create-a2ui-agent`, the tool in `a2uiverse-apps` that generates a new app.
11. The notes file is [`_dev/docs/phase-22-joining-a2uiverse-notes.md`](../phase-22-joining-a2uiverse-notes.md): what joining A2UIVerse took that upstream's documentation does not cover.

Read on 2026-12-03, the facts these decisions rest on. An item marked run was run; the rest was read from source or from the page named.

1. Upstream's guide takes a TypeScript agent through five steps: install `@a2ui/agent` and `@a2ui/web_core`, build a generator over the basic catalog, append its prompt snippet to the system prompt and feed the model's text stream through its stream parser, handle a renderer's message, and serve a transport. The one TypeScript transport it shows is a bare Server-Sent Events endpoint. Of the model it says "substitute any streaming LLM SDK". Its section on A2A is Python only.
2. Upstream ships no TypeScript counterpart of `a2ui-a2a`. [`@a2ui/agent`](https://github.com/a2ui-project/a2ui/tree/f30d0c1bf36cdb69e6ed3ed412c17737b7b8575f/typescript/agents/a2ui_agent) 0.3.0 builds no A2UI part, writes no card entry and activates no extension; of a transport it has only a function that reads a renderer's capabilities from a message's metadata. Run: npm has no package under `@a2ui/a2a`, `@a2ui/agent-a2a`, `@a2ui/a2ui-a2a` or `a2ui-a2a`.
3. `@a2ui/agent` 0.3.0 bundles no catalogs: its README says "The SDK bundles no catalogs." It is given the catalogs an agent holds and a renderer's capabilities, and chooses among them. Run: capabilities naming none of the held catalogs throw; a surface created twice on one renderer state is refused; after a rejected block the stream throws and reads nothing more, unless told to continue.
4. Upstream's two TypeScript agents, the [Node restaurant finder](https://github.com/a2ui-project/a2ui/tree/f30d0c1bf36cdb69e6ed3ed412c17737b7b8575f/samples/agent/node/restaurant_finder) and the [end-to-end test agent](https://github.com/a2ui-project/a2ui/tree/f30d0c1bf36cdb69e6ed3ed412c17737b7b8575f/e2e/agents/typescript), are on `@a2a-js/sdk` 0.3 and answer A2A 0.3 over JSON-RPC. Each sends one A2UI message per data part, marked `application/a2ui+json`, in the message of a status update. The test agent writes its card's A2UI entries by hand; the Node restaurant finder's card has none (finding 48 of [`_dev/a2ui-findings.md`](../../a2ui-findings.md)).
5. Genkit's documentation builds an agent's turn from `generate` or `generateStream` with a system prompt, a list of messages and tools. It marks its older chat API deprecated ("The `ai.chat()` API is deprecated.") and its [Agents API](https://genkit.dev/docs/js/agents/overview/) beta ("It can introduce breaking changes in minor version releases."). It asks for Node.js 20 or newer. Run, with Genkit's Gemini plugin and no key set: Genkit starts, and the first model call fails.
6. Genkit has an A2UI plugin of its own, [`@genkit-ai/a2ui`](https://genkit.dev/docs/agents/a2ui/) 0.7.0. Its type file declares A2UI v0.9 and v0.9.1 alone, and its documentation carries A2UI over Genkit's own HTTP protocol. Genkit has no released A2A integration: a [draft pull request](https://github.com/genkit-ai/genkit/pull/5607) adds one on `@a2a-js/sdk` 0.3. No published example of a Genkit agent sending A2UI over A2A was found.
7. [`@genkit-ai/anthropic`](https://www.npmjs.com/package/@genkit-ai/anthropic) 0.7.0 is Genkit's plugin for Claude, on `@anthropic-ai/sdk`. The model ids it lists end at `claude-sonnet-5`, `claude-opus-4-8` and `claude-fable-5`; its source gives an id it does not list a generic entry. It limits a reply to 4,096 tokens unless configured. `claude-sonnet-5-5` through it was read, not run.
8. `@a2a-js/sdk` 1.3.0, of 2026-09-29, is the latest on npm. Run: its minimal server serves the card and A2A 1.0 over JSON-RPC, and nothing else; its compatibility layer for A2A 0.3 is off unless switched on, and a request on A2A 0.3 is answered with a JSON-RPC error saying the version is not supported. A caller names an extension in the `A2A-Extensions` header, and the executor reads the requested extensions the card declares from its request context.
9. The A2A JavaScript SDK's own [Genkit sample](https://github.com/a2aproject/a2a-js/tree/v1.3.0/src/samples/agents/movie-agent) sends its reply as an artifact. The three Genkit agents of the A2A project's [JavaScript samples](https://github.com/a2aproject/a2a-samples/tree/main/samples/js) are on `@a2a-js/sdk` 0.3 and on `@genkit-ai/googleai`, which npm marks deprecated. The protocol delta register in section 14 of `SPEC.md` has the platform read A2UI "from a bare message and from the status message of a task or a status update, never from an artifact".
10. Open Library's [developers page](https://openlibrary.org/developers/api): "Default (non-identified requests): 1 request per second"; "Identified requests (with `User-Agent` and `email`): 3 requests per second"; "Identify your application with a `User-Agent` header and `email`"; a form to "register your use-case or application"; its APIs "are **not** intended to serve as a bulk data backend or high-traffic commercial infrastructure". Its [covers page](https://openlibrary.org/dev/docs/api/covers): "A courtesy link back to Open Library is appreciated"; a limit of 100 requests per 5 minutes that does not apply to a cover fetched by its cover id. Its [licensing page](https://openlibrary.org/developers/licensing): "The Internet Archive does not assert any new copyright or other proprietary rights over any of the material in the Open Library database." It has a search, a book by its id, and covers by cover id.
11. Shop A's and Shop B's catalogs are the 18 components and 14 functions of the basic catalog under an id of their own, each held equal to the pinned basic catalog by a parity test, and they differ from each other in six colour values. A theme is 32 `--a2ui-*` tokens, 13 of them colours with a dark set under the same names, a font stack on the catalog's own wrapper, and a scoped stylesheet for what no token reaches (finding 21 of `_dev/a2ui-findings.md`).
12. Section 9.1 of `SPEC.md` has the hub advertise to each app "the public basic catalog, and each catalog id on its install record whose artifact is packed", and has publish take a card whose catalog ids are each "handed now, public, or already held".
13. The scaffolder's `basic` template is a themed basic catalog package. The scaffolder always writes a kit agent beside the catalog and has no option to leave the agent out.
14. The pnpm workspace of `a2uiverse-apps` lists `*/*-catalog`, `mocks/*/*-catalog` and the scaffolder. The launcher builds a catalog by its package name through the checkout's turbo. The root lint and formatting gates reach a TypeScript file under `long-tail/`. The script that runs the agents' tests under `pnpm verify` scans the top-level and `mocks/` agent folders and knows Python and Go; Weathervane's tests are run by hand (decision 14 of its spec).
15. A roster entry for an agent that is not a kit agent can name a catalog package. No roster entry does so today; one made-up entry in the launcher's tests covers the combination. The launcher's tests name the apps of the `long-tail` tier.
16. The client sets no policy on where a picture loads from, and neither the orchestrator nor its validators check an `Image`'s address.
17. No runtime source of the client, the orchestrator or the shell catalog holds `books` in a form the platform's test against naming an app ([`scripts/no-app-named.test.mjs`](../../../scripts/no-app-named.test.mjs)) would catch.

## Scope

1. Shelfmark, in `a2uiverse-apps`: the agent, its card, its catalog package, its tests and its gates.
2. Its roster entry in the launcher, which sub-task 22.3 landed without (phase decision 15).
3. One live run of it against the platform, started by the launcher.
4. Its READMEs, the notes file carried on, the findings it produces, the amendment of the phase spec and two Backlog lines in `_dev/TODO.md`.
5. Out: the publish through the marketplace, the offer in a slot and the canvas beside an existing app, which are acceptance's (22.5); the apps repo's root README, section 9.4 of `SPEC.md` and the tunnel environment document, which are acceptance's too; any change to the scaffolder, to the kit or to Weathervane; sign-in; a product component.

## Locked decisions

### 1. A book finder over Open Library

Shelfmark answers questions about books, from Open Library's search, its book by id and its covers, with no key.

### 2. Live only

The agent has one mode: the model over Open Library answers every request. The model is replaced by a scripted one inside the tests and nowhere else.

### 3. `long-tail/books/`, on port 13002

The app sits at `long-tail/books/`, with its agent at `long-tail/books/agent/` and its catalog package at `long-tail/books/books-catalog/`. Its app id is `books`. Its port is 13002, the next of the long-tail tier, and it takes no tunnel port.

### 4. Claude, through Genkit's Anthropic plugin

Shelfmark runs Claude, through `@genkit-ai/anthropic`. This amends decisions 2 and 5 of the phase spec, which had the Genkit agent run Gemini. It runs `claude-sonnet-5-5` by default, and the model id is read from an environment variable, `SHELFMARK_MODEL`, so another model runs without a code change.

### 5. Genkit, `@a2ui/agent` and `@a2a-js/sdk`

Genkit does the model and the tools, `@a2ui/agent` does A2UI, and `@a2a-js/sdk` does the wire (phase decision 6). The agent uses nothing of Genkit's A2UI plugin. What upstream has no TypeScript helper for, the agent writes itself: its A2UI parts, its card's A2UI entry and its reading of a caller's capabilities.

### 6. The latest release of each package, pinned exactly

The agent installs the latest release of each package on 2026-12-03, pinned at its exact version (phase decision 7): `genkit` 1.44.0, `@genkit-ai/anthropic` 0.7.0, `@a2ui/agent` 0.3.0, `@a2ui/web_core` 0.17.0 and `@a2a-js/sdk` 1.3.0 among them.

### 7. A2A 1.0 over JSON-RPC alone

The agent serves what `@a2a-js/sdk` 1.3.0 gives with nothing switched on: A2A 1.0 over JSON-RPC, one interface on its card. The compatibility layer for A2A 0.3 stays off, and no other binding is added.

### 8. A2UI rides in the message of a status update

The agent sends its A2UI parts in the message of a status update, as upstream's two TypeScript agents do, and never in an artifact.

### 9. What Shelfmark can be asked, and what can be pressed inside it

Shelfmark answers a question that finds books by title, author or subject with a short list of books: each with its cover, its title, its author and its first year of publication. Pressing a book opens that book: a larger cover, its description and its subjects where Open Library holds them, and the link to its page on Open Library. It has two tools, one that searches and one that fetches a book, and the tools are for data alone.

1. Every book on a surface comes from a tool's result, never from the model's memory. A question that asks what to read is answered as a search the model chooses.
2. A question that names nothing to look for is answered in words, asking what to look for, with no surface.
3. Borrowing and reading online, the editions of a book, ratings and reading lists, author pages and anything that needs an Open Library account are out.

### 10. The model answers a press, and memory is in-process

A press is read as step 4 of upstream's guide has it and handed to the model as the next turn of that context's conversation, so the model answers it. The conversation is kept in memory, keyed by the A2A `contextId`, and is gone when the agent restarts; the agent has no state directory. Each book's action carries the book's own Open Library id in the action's context, so a press can be answered when the conversation before it is gone.

### 11. The basic components alone, under Shelfmark's theme

Shelfmark's catalog is a themed basic catalog: the components and functions of the basic catalog under an id of its own, with no product component. Its id is its v1.0 document's path in its repo, `https://github.com/retz8/a2uiverse-apps/blob/main/long-tail/books/books-catalog/catalogs/v1.0/catalog.json`.

### 12. The theme is a printed page

The theme is a printed page: a serif typeface for headings and text, ink-dark text on a warm paper tone, and one deep accent. The serif is a stack of fonts already on the person's machine, so the artifact ships no font file. It has a light and a dark set. The direction is locked here; the exact values are settled when the user sees it painted in the live run.

### 13. The card names both catalogs, its own first

The card names Shelfmark's catalog first and the public basic catalog second. The agent paints in its own catalog when the caller offers it, and in the public basic catalog when the caller offers that alone.

### 14. The card

The card names the agent "Shelfmark". It has one skill, "Find books", described as "Books by title, author or subject, with their covers, and the details of any book you pick.", with three examples in this order:

1. "Find books by Ursula K. Le Guin"
2. "What are some good books about the history of mathematics?"
3. "Show me The Left Hand of Darkness"

The first example is a whole request, since it is the request the publish step and Stellify's preview send. The card carries the A2UI v1.0 entry with the two catalog ids of decision 13, has streaming on, lists one JSON-RPC interface at A2A 1.0 and declares no sign-in scheme. Its version starts at `0.1.0`.

### 15. The contact comes from the environment

The contact is read from an environment variable with no default. When it is set, the agent's requests to Open Library carry it beside the agent's name. When it is not, they carry the agent's name alone. No email address is written in the repo. The README says that Open Library asks a client for the contact and asks whoever runs the agent to register its use.

### 16. The Open Library credit

The credit is on every surface that shows books. On a surface it is the model's to draw: the system prompt requires it, and the tools' results carry its text and address. On the plain-text path the agent appends the credit in code. After each surface the agent checks what it sent for the Open Library address and writes a warning to its log when it is missing. On a surface the credit depends on the model following its prompt, and the README says so.

### 17. What the agent does when something fails

The answer is streamed, and nothing is retried. Every sentence the agent says in a failure is plain to a person outside tech.

1. A block the SDK's parser rejects ends the A2UI: the agent stops and ends the task as failed, with one plain sentence.
2. A search that finds nothing is answered in words.
3. When Open Library cannot be reached or refuses, the tool reports it and the agent says so in words. It does not retry on its own.
4. When the model call fails, the task ends as failed with one plain sentence.
5. To a caller that offers no A2UI, the agent answers in plain text, with the credit, and sends no A2UI part.

How often the model's A2UI is rejected on the first live runs is recorded in the notes file. If it is high, the choice of no retry goes back to the user.

### 18. The agent is a package of the apps repo's workspace

The agent is a package of the pnpm workspace of `a2uiverse-apps`, beside its catalog package, and is tested with vitest, so `pnpm verify` builds, typechecks and tests it. Its tests call no model and reach no network: the model is a scripted one, and Open Library is answered from canned responses. Each test drives the agent over A2A JSON-RPC, as a caller would, and together they hold eight things.

1. The card: the A2UI v1.0 entry naming both catalogs, and one JSON-RPC interface.
2. A question: the answer arrives painted in Shelfmark's catalog.
3. A caller offering the public basic catalog alone: the answer arrives painted in that catalog.
4. A caller offering no A2UI: the answer arrives in plain text with the credit, and no A2UI part is sent.
5. A press: a book's action reaches the model and gets an answer.
6. A rejected block: the task ends as failed with the plain sentence.
7. A search that finds nothing, and Open Library unreachable: each is answered in words.
8. A request on A2A 0.3: refused.

### 19. The catalog package comes from the scaffolder

The catalog package is generated by the scaffolder's `basic` template, and the kit agent the scaffolder writes beside it is deleted. The notes file records that the scaffolder cannot generate a catalog alone.

### 20. How the agent is started and configured

The agent is started by one command from its folder, taking a host, `localhost` by default, and a port, 13002 by default. It reads `ANTHROPIC_API_KEY` from the environment or from an untracked `.env` beside a tracked `.env.example`. With no key it exits at start with one plain line saying what to set.

### 21. The launcher's roster entry

22.4 adds Shelfmark to the launcher's roster as `books`, in the `long-tail` tier on port 13002, an agent that is not a kit agent, with its catalog package.

### 22. What proves 22.4

1. The gates: the agent's tests, its typecheck, its lint and its formatting pass, and `pnpm verify` is green in both repos.
2. The catalog: its own tests pass, the parity test that holds it equal to the pinned basic catalog among them, and Stellify's check passes.
3. One live run, started by the launcher, with a real Anthropic key: one launch of the `long-tail` tier on scratch state starts Shelfmark from its roster entry, builds and packs its catalog and installs the app with it. Stellify's preview passes with the catalog. In the browser through the tunnel ([tunnel environment](../tunnel-environment.md)), one question paints the list in the printed-page theme, one press on a book paints that book, and the credit is on screen. The user looks at the theme there.
4. Every finding is recorded. A platform finding opens a sub-task of its own under decision 9 of the phase spec (the platform gives way).

22.4 stays open while a platform finding blocks its live run, and closes once that finding's sub-task has landed and the live run passes.

### 23. The documents 22.4 changes

In `a2uiverse-apps`:

1. Shelfmark's three READMEs: the app's, the agent's and the catalog's.
2. The workspace file, for the packages under `long-tail/`.

In `a2uiverse`:

3. The launcher: Shelfmark's roster entry, the launcher's tests that name the apps of the `long-tail` tier, and the rows of the launcher's README ([`scripts/README.md`](../../../scripts/README.md)) for it.
4. The notes file: a section for Shelfmark. It records, among what building takes, that Genkit's documentation leads to an A2UI plugin on v0.9, that Genkit has no released A2A integration and no published example pairs Genkit with A2UI over A2A, that upstream has no TypeScript counterpart of `a2ui-a2a`, that the A2A JavaScript SDK's own Genkit sample sends its reply as an artifact, and that the scaffolder cannot generate a catalog alone.
5. [`_dev/a2ui-findings.md`](../../a2ui-findings.md) and [`_dev/a2a-findings.md`](../../a2a-findings.md), as findings arise. Three candidates are in hand, each checked against the findings already recorded before it is added: `@a2ui/agent`'s own comments say a v1.0 message states `v1.0`, where its code accepts `1.0` alone; the TypeScript snippets of upstream's guide leave several pieces undefined; and the A2A JavaScript SDK's compatibility guide says it tells a request on A2A 0.3 by its method name, where its code goes by the version header.
6. The [phase spec](phase-22-agents-beyond-the-kit.md): its decisions 2 and 5, amended for decision 4.
7. `_dev/TODO.md`: its own line, reworded for decision 4, and two Backlog lines. One says Weathervane's tests are run by hand and not by `pnpm verify`. The other asks for a scaffolder that generates a catalog alone.

## Invariants

1. The agent's prompt says nothing about A2UIVerse, and the agent sends nothing written for A2UIVerse alone, so it sends no `paintMeta` (phase decision 6).
2. The agent depends on nothing of the kit and copies nothing from it (phase invariant 2).
3. The agent is never changed to suit the platform (phase decision 9).
4. The agent's tests call no model and reach no network.

## Open items

Left to the plan:

1. Which Genkit API holds a turn: `generateStream` with the agent keeping the conversation, or the Agents API, which Genkit marks beta.
2. Which of the SDK's two formats the model writes A2UI in.
3. How the agent hands its catalog's document to the SDK.
4. How many books a list shows, and how a book's details are laid out.
5. The theme's exact values.
6. The scripted model the tests use.
7. A first run of `claude-sonnet-5-5` through `@genkit-ai/anthropic`, which was read and not run.
