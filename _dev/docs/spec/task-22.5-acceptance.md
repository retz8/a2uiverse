# 22.5 — Acceptance

Sub-task 22.5 of [Phase 22](phase-22-agents-beyond-the-kit.md) in [`_dev/TODO.md`](../../TODO.md), the phase's last. It proves the phase under decision 12 of the phase spec (what proves the phase) and writes the documents of its decision 13 (the documents the phase changes) that no earlier sub-task wrote.

The upstream check (phase decision 8) read `upstream/main` at `53a931343` of 2026-12-04 and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.0 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Beside them it read `genkit` at 1.44.0 and `@genkit-ai/anthropic` at 0.7.0 on npm, `langgraph` at 1.2.25 and `langchain-anthropic` at 1.8.0 on PyPI, the last of 2026-12-03; LangGraph's and LangChain's releases are not followed (decision 18 of the [22.1 spec](task-22.1-the-langgraph-agent.md)).

These words are used throughout.

1. Weathervane is the weather agent in Python on LangGraph, in `long-tail/weather/` of `a2uiverse-apps` ([its spec](task-22.1-the-langgraph-agent.md)). Shelfmark is the book finder in TypeScript on Genkit, in `long-tail/books/` ([its spec](task-22.4-the-genkit-agent.md)). The two new agents are these two.
2. Shop A and Shop B are the two mock stores built on the agent kit. Shop C is the mock store written by hand in Go. A kit agent is an agent built on `a2ui-agent-kit`.
3. Stellify is the platform's pack and publish tool. The launcher is the set of scripts in `scripts/` of `a2uiverse` that starts the apps ([its README](../../../scripts/README.md)), and the dev publisher is the publisher it publishes as, `a2uiverse-apps`.
4. The sitting is the one live run in the browser through the tunnel ([tunnel environment](../tunnel-environment.md)) that decision 12 of the phase spec asks for.
5. The offer is what the shell draws in a slot for a capability the Planner wants and no installed app serves: each app the Planner chose from the Store, with Install (section 8 of [`SPEC.md`](../../../SPEC.md)).
6. A press is the A2UI `action` message a client sends when the person presses something inside a fragment.
7. The notes file is [`_dev/docs/phase-22-joining-a2uiverse-notes.md`](../phase-22-joining-a2uiverse-notes.md): what joining A2UIVerse took that upstream's documentation does not cover.
8. The findings files are [`_dev/a2ui-findings.md`](../../a2ui-findings.md) and [`_dev/a2a-findings.md`](../../a2a-findings.md).

Read on 2026-12-04, the facts these decisions rest on.

1. Shelfmark has never been published through the marketplace. Neither new agent has been offered in a slot from a question and installed there, and neither has stood on a canvas beside another app.
2. Stellify's preview last ran for Weathervane on its card at 0.1.0, on A2A 0.3. Since the pin move (sub-task 22.2) its card is 0.2.0 on A2A 1.0; the launcher published it then, the marketplace taking its preview itself, and it was painted and pressed through the tunnel.
3. Under its publish flag the launcher publishes each app through Stellify as the dev publisher, and one of its flags publishes named apps and leaves them uninstalled, "in the Store for a slot to offer". It previews only an app whose card asks sign-in. Another of its flags keeps each agent's sign-in store in a folder it is given, outside the apps checkout. Shop C's preview as its trade member leaves a registered client and a token in Shop C's store.
4. A launch of the `mocks` tier installs Shop A, Shop B and Shop C. Section 7 of `SPEC.md` has a question about the state of one kind of thing gather "from every installed app that holds part of it", and an utterance that names its app go "to that app alone".
5. Shop A asks no sign-in, and its card's second example is "Show me your camera stock". Weathervane's first card example is "What's the weather in Seoul this week?". Shelfmark's skill covers books "by title, author or subject", and its second card example is "What are some good books about the history of mathematics?". Neither new agent's card declares a sign-in scheme.
6. `pnpm verify` in `a2uiverse` runs the build, the typecheck and the tests, the launcher's script tests, lint and formatting. In `a2uiverse-apps` it covers Shelfmark, a package of that workspace, and not Weathervane, whose tests, formatting check and lint run under no command of either repo (a Backlog line of `_dev/TODO.md`).
7. The client's replay suite and its live suite are not part of `pnpm verify`. They last ran in the pin move, 175 of 175 and 7 of 7. Since that sub-task's done commit, `4f617505`, the only platform files changed are the launcher's roster, its test and its README.
8. By default the Planner runs on `claude-sonnet-5-5`, a kit agent on `gemini-3.8-flash`, and Weathervane and Shelfmark each on `claude-sonnet-5-5`.
9. The [root README of `a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps/blob/main/README.md) has no row for either new agent, and says that every agent but Shop C is built on the kit and that Shop C is started by hand. Section 9.4 of `SPEC.md` names the vendor agents and Shop C and has no line for the long-tail agents. Its section 9.2 says the themed basic catalog "is what Shop A, Shop B and the scaffolder's `basic` template carry" and lists "the seven app catalogs" by path. The tunnel environment document names neither port 13001 nor 13002. The launcher's README has both agents.
10. No platform finding was opened in the phase. The 22.1 spec's one finding candidate is finding 53 of `_dev/a2ui-findings.md`. Of the three candidates decision 23 of the 22.4 spec names, two are recorded, finding 55 of `_dev/a2ui-findings.md` and finding 30 of `_dev/a2a-findings.md`, beside finding 29 of `_dev/a2a-findings.md`. The third, "the TypeScript snippets of upstream's guide leave several pieces undefined", is not a finding, and neither the notes file nor that sub-task's done commit says it was dropped.

## Scope

1. The gates of both repos and of each new agent.
2. Stellify's preview of each new agent, and one launch that publishes both.
3. The sitting: two questions, each new agent discovered through the offer, installed in its slot, answering live and pressed, beside Shop A.
4. The findings of the phase, each accounted for.
5. The documents: section 9.4 and two sentences of section 9.2 of `SPEC.md`, the root README of `a2uiverse-apps`, the tunnel environment document, the notes file, the findings files and `_dev/TODO.md`.
6. Out: a merged view; a canvas holding both new agents; a sign-in; a recording or a sitting log; anything asked of Shop B or Shop C in the browser; the way back inside a fragment; reporting a finding upstream.

## Locked decisions

### 1. Shop A stands beside both new agents

The existing app on each canvas is Shop A. The kit agents run in `live`. Of Shop C the sitting asks only that the launch start it, publish it and install it.

### 2. One launch, the two new agents published and left uninstalled

One launch of the `mocks` and `long-tail` tiers under the publish flag starts Shop A, Shop B, Shop C, Weathervane and Shelfmark. The launcher publishes all five as the dev publisher, installs the three stores, and leaves Weathervane and Shelfmark uninstalled, in the Store for a slot to offer.

### 3. Stellify's preview is run by hand, before the first question

Once both new agents are up, Stellify's preview runs once for each on its card as it stands: Weathervane's from its card URL alone, with nothing packed, and Shelfmark's with its packed catalog.

### 4. Two questions, one canvas each

The sitting asks, in these words and this order:

1. "Show me Shop A's cameras, and what's the weather in Seoul this week?"
2. "Show me Shop A's cameras, and find books about the history of photography."

Each names Shop A and names neither new agent. On the first canvas a day is pressed in Weathervane, opening that day's hours. On the second a book is pressed in Shelfmark, opening that book.

### 5. Who does what

Claude runs the launch, the previews, the sweep and the gates, asks both questions, and makes every press, the Install in each offer among them, through the tunnel with Claude in Chrome. Each step passes on what the screen and the orchestrator's journal show. Claude stops on a failure, and on a word on screen that reads wrong for a person outside tech, and brings it to the owner.

### 6. A failure, once traced

Each failure is traced to its cause before anything is done about it.

1. A cause in the platform stops the sitting. Its fix is a sub-task of its own, 22.6, under decision 9 of the phase spec (the platform gives way), and lands first.
2. A defect of the agent's own, one that is not a matter of suiting the platform, is fixed in `a2uiverse-apps`, the agent's card at a patch version.
3. A cause in a released package is a finding in the findings files, worked around inside the agent in the smallest way (decision 6 of the phase spec).
4. For a cause outside all three, the model writing one bad paint, Open-Meteo or Open Library not answering, the Planner not offering the app on one ask, the question is asked again on a new canvas. A question that passes on the second ask passes, and the record names it with what the first ask showed. A third failure comes back to the owner. A step that passed on the first ask stays passed.

### 7. A code change starts the sitting over

After a code change under points 1 to 3 of decision 6, the sitting runs again from the top: a fresh launch on fresh scratch state and both questions. The sitting that passes is one launch with no code change inside it.

### 8. The gates run uncached at the final commits

After the sitting and after every fix has landed, `pnpm verify` runs uncached in both repos, and Weathervane's tests, its formatting check and its lint run by hand in its folder. The client's replay suite and its live suite run only if a fix under point 1 of decision 6 touches the client or the orchestrator.

### 9. Scratch state, swept and deleted

The orchestrator's state, the marketplace's state, the dev publisher file and the agents' sign-in stores sit in a scratch folder outside both checkouts. The main checkout's dev registry, dev marketplace and dev publisher file are read before and after and are unchanged. After the sitting passes, the secret sweep runs over the scratch state and the launch's captured output, and the scratch folder is deleted.

### 10. Every model on its default

The Planner runs on `claude-sonnet-5-5`, Shop A on `gemini-3.8-flash`, and Weathervane and Shelfmark each on `claude-sonnet-5-5`.

### 11. The record is the done-notes and the notes file

The sitting is recorded in the message of this sub-task's done commit, and no sitting log is written: both repos' commits, the launch and the models; each new agent's card version and Shelfmark's catalog build; each of Stellify's previews with its time; each question with what the offer showed, the install, the answer's time and the press; a question asked twice, with what its first ask showed; the launcher's lines for Shop C; each finding; the sweep's result; the gates' results.

The notes file takes a section for acceptance: what being published, offered and installed from the Store took for each new agent, and what failed first.

### 12. `SPEC.md`: a paragraph in section 9.4, two sentences of section 9.2

Section 9.4 ends with this paragraph:

> Two **long-tail agents** (S6, §3) stand beside the roster, each built without the agent kit, from released packages and public documentation alone, over a public source, asking no sign-in and sending nothing written for A2UIVerse: Weathervane, a weather agent over Open-Meteo, in Python on LangGraph, painting in the public basic catalog with nothing packed; and Shelfmark, a book finder over Open Library, in TypeScript on Genkit, carrying a themed basic catalog of its own. Each runs Claude, has one mode, the model over its source, and answers A2A 1.0 over JSON-RPC alone.

In section 9.2, the sentence on what carries a themed basic catalog names Shelfmark, and the sentence on a first-party catalog's id says eight app catalogs, with `long-tail/books/books-catalog` among their paths.

### 13. The other documents

1. The root README of `a2uiverse-apps`: a row for each new agent in its two tables, and each sentence the new agents and the launcher's sub-task make false, those saying every agent but Shop C is built on the kit and that Shop C is started by hand among them.
2. The tunnel environment document: the long-tail tier's ports, 13001 and 13002, neither through the tunnel.
3. The findings files, under decision 14.
4. `_dev/TODO.md`: its own line.

### 14. Every finding candidate is accounted for

Each finding candidate the four earlier sub-task specs named is a finding in the findings files, or is dropped with its reason in the done-notes. The one with no trace, the TypeScript snippets of upstream's agent integration guide, is reproduced against the guide at the pinned commit `f30d0c1bf` and checked against the findings already recorded, then recorded as a finding or dropped with its reason. What the sitting finds is recorded the same way. Nothing is reported upstream in this sub-task.

### 15. What proves 22.5

1. Stellify's previews: each ends clean with one surface painted, Weathervane's from its card URL alone and Shelfmark's with its packed catalog, painted in Shelfmark's catalog.
2. The launch: the launcher's own lines show all five apps started, Shop A, Shop B and Shop C published and installed, and Weathervane and Shelfmark published and left uninstalled, and the registry's list agrees.
3. Each question's offer: Shop A paints in its slot, and the other slot draws the offer naming the new agent, chosen by the Planner from its own search of the Store, nothing typed into the Store by hand.
4. Each install: after one Install press in the slot, the slot fills with the agent's live answer to the request the Planner wrote, with no second plan, beside Shop A's fragment, which does not move. The journal shows the install and the one dispatch.
5. Each press: the day in Weathervane and the book in Shelfmark are answered in place, with the source's credit on screen as each agent's own spec has it.
6. Shelfmark's own catalog: its fragment is drawn in the printed-page theme beside Shop A's theme, and the build named for its paint is its own catalog's, installed from the Store by id.
7. No answer of the sitting is refused by the hub or has a block rejected by the agent's SDK, a question that passed on its second ask under decision 6 aside.
8. The findings accounted for under decision 14; the documents of decisions 12 and 13 written, `prettier --check` green on each; the sweep finding no secret; the main checkout's dev state unchanged; the gates of decision 8 green.

## Invariants

1. Every run of the sitting is live (phase invariant 4), Shop A's among them.
2. Neither new agent is changed to suit the platform (decision 9 of the phase spec).
3. The main checkout's dev registry, dev marketplace and dev publisher file read after this sub-task as they did before it.
