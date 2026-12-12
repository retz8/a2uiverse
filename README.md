# A2UIVerse

> **The application ecosystem for A2UI agents.**

A2UI asks: _how does an agent express UI?_\
**A2UIVerse asks: how do the UI and data that many agents express become one application?**

A2UIVerse is to A2UI agents what a browser is to websites: it draws UI from any A2UI agent, in markup it didn't write. Where a browser takes an address and shows one site, A2UIVerse takes a question and puts every app that holds part of the answer on one screen.

A2UIVerse is a working proof, built on [A2UI](https://a2ui.org) v1.0 and [A2A](https://github.com/a2aproject/A2A) as they are released, of three claims: many agents can be coordinated on one screen, agents can be published to a marketplace and installed like apps, and an app's catalog can be written in any web framework.

<p align="center">
  <img src="docs/images/composing-inbox.gif" width="800" alt="One question answered on one screen: the layout lands, Gmail, GitHub and Linear fill their slots, and a merged table puts them on one timeline">
  <br>
  <em>"What needs my attention today in my inbox, GitHub and Linear?" The layout lands first, Gmail, GitHub and Linear each fill their slot in their own look, and the merged table on top puts them on one timeline. Replayed from a recording, with the waits shortened.</em>
</p>

**[Try it](#try-it)**: a replay in two commands, or the whole thing live.

## Many agents on one screen

Several agents answer one question at once, each painting its own interface into a slot of one screen. Each agent's ids and data are kept apart from every other agent's, and only the shell draws across them.

**One question, one screen.** Ask in words, from the palette (`⌘K`), and A2UIVerse picks the apps that hold the answer and asks them all at once. Each fills its slot in its own design system, GitHub in Primer and Gmail in Material 3. [More in the client README](apps/client/README.md).

**A merged view across apps.** When the answers can be joined, a table on top puts them on one timeline, or a Linear issue, its pull request and its CI run on one row. A model writes it as formulas over the apps' data, never as copied values, every join checked against the data, and the table stays live with no further model call. [One row merged, step by step](apps/orchestrator/README.md#merges-across-apps).

**Honest when apps are slow or fail.** An app that fails says why in its slot and offers Retry, and the rest of the screen carries on without it. A late app still fills its slot and joins the merged view on Include.

**Every question kept.** Each question gets its own answer, and a past answer still works like a browser tab. Asking from a past answer starts a branch on the trail.

<p align="center">
  <img src="docs/images/trail-hover-preview.png" width="560" alt="The trail drawer, four questions on two branches, its live entry hovered and previewed">
  <br>
  <em>The trail: four questions on two branches. Hovering an entry previews its answer.</em>
</p>

**Back and forward inside each app.** Each app keeps its own history in its slot, with a back arrow beside its name. Going back restores the merged view too, with no model call.

<table>
  <tr>
    <td align="center" valign="top"><img src="docs/images/way-back-branch-circleci.gif" width="260" alt="CircleCI's slot: a run, its failing job, Back twice to the runs list, the run opened again, then Back twice to the list and on to the job"></td>
    <td align="center" valign="top"><img src="docs/images/way-back-branch-merged.gif" width="520" alt="The merged table's CI column, empty while a run or a job is open and filled again on the runs list"></td>
  </tr>
  <tr>
    <td align="center"><em>CircleCI's slot: a run, its failing job, Back twice, the run opened again, then Back twice: the runs list, and the job left behind.</em></td>
    <td align="center"><em>The merged view at the same moments.</em></td>
  </tr>
</table>

More in the design records of the [client](docs/design/client.md), the [orchestrator](docs/design/orchestrator.md) and the [synthesis](docs/design/synthesis.md) behind the merged view.

## A store and a marketplace

An agent is published once from its agent card, tried before it is listed, found from a question, and installed anywhere by its id, as an app is from a store.

**Publish once, install by name.** A publisher publishes an app from its agent card and its packed catalog, and the marketplace tries it before listing it. Anyone then installs it by its id from the Store, which opens with the App Library and Publish on one page over the canvas. More in the [marketplace](docs/design/marketplace.md) and [trusted page](docs/design/trusted-page.md) design records.

**Installed where it's needed.** When no installed app can answer, the slot that needs one offers apps from the Store. Install fills that slot in place, nothing else on the screen moving. [More in the store loop design record](docs/design/store-loop.md).

**Sign-in the shell draws.** An app never draws its own sign-in: A2UIVerse reads what its card asks for and draws the sign-in itself. No app can put a password field on the screen, and no credential reaches the client or the models. [More in the authority design record](docs/design/authority.md).

**Your A2UI agent, unchanged.** A2UI's [who-is-it-for page](https://a2ui.org/introduction/who-is-it-for/#3-platform-builders-sdk-creators) asks platform builders: "Do you ship your agent into other apps you don't necessarily control?" Upstream's own restaurant finder was shipped into this one with no change to its code. Any agent on A2UI v1.0 joins the same way, from its card's address alone. An agent built only for an older version is turned away at the door in plain words, with nothing installed, as upstream's Python restaurant finder, on v0.8 and v0.9, is. An agent on A2A 0.3 or 1.0, over JSON-RPC, HTTP+JSON or gRPC, joins by whichever its card lists first: [one app joining on each of the six](docs/runs/an-app-on-each-a2a-path.md) is the account. More in the [card](docs/design/card.md) and [A2UI on A2A](docs/design/a2ui-on-a2a.md) design records.

<p align="center">
  <img src="docs/images/ecosystem-run-question.gif" width="800" alt="The question asked with no restaurant app installed: Calendar's agenda in one slot, the Store's offer of Restaurant Agent in the other, Install through the consent card, and the slot filled with five Chinese restaurants in New York beside the agenda">
  <br>
  <em>"I want to book a table at a Chinese restaurant in New York for dinner tonight. Show me today's calendar too, so I can pick a time that fits." No restaurant app is installed: Calendar answers in its slot, the Store's offer fills the other, and Install fills it with the restaurant finder's answer, with no second plan. Recorded live, the waits shortened.</em>
</p>

<table>
  <tr>
    <td align="center" valign="top"><a href="docs/images/ecosystem-run-publish.gif"><img src="docs/images/ecosystem-run-publish-store.png" width="390" alt="The restaurant finder's page in the Store, Restaurant Agent by a2ui-samples-mirror, its sample answer drawn live"></a></td>
    <td align="center" valign="top"><a href="docs/images/ecosystem-run-booking.gif"><img src="docs/images/ecosystem-run-booking-confirmation.png" width="390" alt="The booking confirmed inside the restaurant finder's slot, 2 people at 19:30 on 2026-11-01, beside Calendar's agenda"></a></td>
  </tr>
  <tr>
    <td align="center"><em>In the Store, its sample answer drawn live.</em></td>
    <td align="center"><em>A table booked inside it, beside Calendar.</em></td>
  </tr>
</table>

[The restaurant finder's run](docs/runs/restaurant-finder-joins.md) is the full account: published, found from a question, installed from the Store's offer, and a table booked inside it.

## Any framework

A vendor keeps the framework and the design system it already has. An app's catalog is packed into a catalog artifact, installed with the app and loaded by the client at runtime, so the client, which is React, never needs to know which framework drew a slot. Catalogs written as React components and as custom elements made with Lit, Angular, Vue and Svelte are drawn side by side on one screen.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/any-framework-dark.png">
    <img src="docs/images/any-framework.png" width="800" alt="Six catalogs in a row, React for GitHub, Gmail, Calendar, CircleCI, Linear and the basic catalog, Angular for Florin, Vue for Gazetteer, Svelte for Redletter, Lit for Shop A, Shop B and Shelfmark, and any custom element, each packed as a catalog artifact and loaded at runtime by the one React client">
  </picture>
</p>

<p align="center">
  <img src="docs/images/travel-three-frameworks.png" width="800" alt="The question about Kyoto from 29 April to 5 May 2027 above three slots: Gazetteer's places to see in Kyoto with photos, Redletter's four public holidays in Japan in red, and Florin's converter showing 100 dollars as 92.16 euros with the last seven days' rates">
  <br>
  <em>"I'm in Kyoto from 29 April to 5 May 2027: what should I see, are there public holidays, and how much is 100 dollars in euros?" Gazetteer answers in Vue, Redletter in Svelte and Florin in Angular. The canvas stacks the three slots; here the top of each is placed side by side. A hand-built replay, <code>?beat=gazetteer</code>.</em>
</p>

Upstream's [guide to universal components](https://github.com/a2ui-project/a2ui/blob/242488183b11647f6d1b3c1e5be04def487b254a/docs/site/src/content/docs/guides/authoring-universal-components.mdx) says "Any class extending `HTMLElement` and implementing `A2uiWebComponentElement` works across Lit, React, and Angular". The three travel apps hold A2UIVerse to it with Angular, Vue and Svelte inside a React host. [More in the app install design record](docs/design/app-install.md).

## The apps, built outside the platform

The apps live in their own repository, [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps), built as other vendors would build them. That repository may not depend on this one, and an app joins only through its agent card and its packed catalog, so nothing an app does is shared code with the platform. The apps differ on every axis an ecosystem of vendors would:

| App             | Its look                  | Catalog in  | First path on its card | Sign-in              | Built with               |
| --------------- | ------------------------- | ----------- | ---------------------- | -------------------- | ------------------------ |
| GitHub          | Primer                    | React       | gRPC at A2A 1.0        | OAuth by redirect    | the agent kit, in Python |
| Gmail           | Material 3                | React       | HTTP+JSON at A2A 1.0   | OAuth by redirect    | the agent kit, in Python |
| Google Calendar | Material 3                | React       | JSON-RPC at A2A 0.3    | OAuth by redirect    | the agent kit, in Python |
| CircleCI        | CircleCI's own            | React       | JSON-RPC at A2A 1.0    | OAuth by redirect    | the agent kit, in Python |
| Linear          | Linear's own              | React       | HTTP+JSON at A2A 0.3   | OAuth by redirect    | the agent kit, in Python |
| Shop A          | the basic catalog, themed | Lit         | JSON-RPC at A2A 1.0    | none                 | the agent kit, in Python |
| Shop B          | the basic catalog, themed | Lit         | gRPC at A2A 0.3        | an API key           | the agent kit, in Python |
| Shop C          | the basic catalog         | none packed | gRPC at A2A 1.0        | OAuth by device code | by hand, in Go           |
| Weathervane     | the basic catalog         | none packed | JSON-RPC at A2A 1.0    | none                 | LangGraph, in Python     |
| Shelfmark       | the basic catalog, themed | Lit         | JSON-RPC at A2A 1.0    | none                 | Genkit, in TypeScript    |
| Florin          | Spartan UI                | Angular     | JSON-RPC at A2A 1.0    | none                 | the agent kit, in Python |
| Redletter       | its own                   | Svelte      | JSON-RPC at A2A 1.0    | none                 | the agent kit, in Python |
| Gazetteer       | its own                   | Vue         | JSON-RPC at A2A 1.0    | none                 | the agent kit, in Python |

The first path is the binding and the A2A version an app's card lists first, the one the platform takes; every kit agent answers all six. An app with nothing packed is drawn with the shell's own basic catalog. Upstream's restaurant finder, which neither repository holds, is the strongest case: it joined with no change to its code. What each app answers about and how to run it are in [the apps' README](https://github.com/retz8/a2uiverse-apps#apps).

## Try it

**A replay, with nothing to set up:**

```bash
pnpm install
pnpm --filter @a2uiverse/client preview:snapshot
```

Open **http://localhost:4173/?beat=27** for the session in the GIF at the top, replayed with no orchestrator, no apps and no model. `?beat=trail` replays four questions on two branches, `?beat=26` the way back inside an app, `?beat=31` an app offered from the Store, `?beat=gazetteer` the three travel apps on one canvas, and `?page=store` opens the Store over the seven apps.

**For real**, with **Node 22** or newer (Corepack resolves the pinned pnpm), [uv](https://docs.astral.sh/uv/), a [Claude API key](https://platform.claude.com/docs/en/get-api-key) and a [Gemini API key](https://aistudio.google.com/apikey), and [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps) checked out beside this repo:

```bash
git clone https://github.com/retz8/a2uiverse-apps ../a2uiverse-apps
pnpm install
echo "ANTHROPIC_API_KEY=<your Claude key>" > apps/orchestrator/.env   # the Planner
echo "GOOGLE_API_KEY=<your Gemini key>" >> apps/orchestrator/.env     # the Synthesizer
pnpm dev:all        # the five vendor apps and the platform, the apps installed
```

Open **http://localhost:5173** and press `⌘K`. The apps answer from recordings, their sign-in pages offering made-up accounts, while the Planner and the Synthesizer run live. `pnpm dev:all --tier default,mocks,long-tail,travel` runs all thirteen apps. For real data, `pnpm dev:all --mode live` needs a Gemini key in each agent's `.env` and a sign-in to each vendor; each app's agent README has the steps.

<details>
<summary><b>Every command</b></summary>

```bash
pnpm dev:all          # the apps and the platform, the apps installed
pnpm dev              # the platform only: client, orchestrator, marketplace
pnpm dev:agents       # the apps only, installed into the running orchestrator
pnpm agents:list      # what a launch would run, and what would stop it
pnpm dev:client       # one platform process, in its own terminal
pnpm dev:orch
pnpm dev:marketplace
pnpm verify           # build, typecheck, test, lint and format check
pnpm sweep:secrets    # after a sitting: every token and key searched for in what it left, counts only
```

</details>

The launcher's flags, its roster and the ports: [scripts/README.md](scripts/README.md).

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.png">
    <img src="docs/images/architecture.png" width="860" alt="You ask the client, which asks the orchestrator over A2A; the orchestrator calls the Planner on Claude Sonnet 5.5 and the Synthesizer on gemini-3.8-flash, and asks the apps over A2A. The apps sit outside the platform: GitHub, Gmail, Google Calendar, CircleCI, Linear, upstream's restaurant finder and eight more. Stellify packs an app's catalog and publishes it to the marketplace, and the orchestrator installs it from there by its id">
  </picture>
</p>

The client talks only to the orchestrator, and the orchestrator to the apps. One question goes like this:

1. **Router** ranks the installed apps' agent cards against the question, with a small embedding model, and hands a shortlist on.
2. **Planner**, the first model call, picks the apps, writes each one's request, and designs the layout. For what no installed app can do, it searches the Store and offers the apps it found in that slot. Its answer is read as it's written: the apps are asked as soon as the plan names them, while the layout is still being written, and the layout reaches the client piece by piece, whole before any app's answer is shown.
3. **Apps** are asked in parallel, and each answer is relayed into its slot as it arrives. The client draws it with that app's own catalog.
4. **Synthesizer**, the second model call, runs once the apps have answered, when the plan reserved a merged view. It writes the view as formulas over the apps' data.
5. **Client** evaluates the formulas, and again on every change, with no model call.

Before an app is asked, the orchestrator's **AuthVault** checks the app's card against the accounts it holds, and the request carries the account's credential as a header. An app you aren't signed in to isn't asked: its slot takes the sign-in tile, and signing in sends the request then. Nor is an app whose live card no longer names a look it's installed with: its slot takes the update tile.

An app arrives the other way: Stellify packs its catalog package into a catalog artifact and publishes the app from its card to the marketplace, which tries it and lists it; installing it copies its card and its artifact into the orchestrator's registry, from which the client loads the artifact.

| Part                                                        | What it is                                                                                                                                                                                                 |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`apps/client`](apps/client/)                               | The canvas: the palette, the composed screen, the merged view, the trail; and the page over it: the Store, the App Library, Publish. Vite and React                                                        |
| [`apps/orchestrator`](apps/orchestrator/)                   | The hub: an A2A agent server that picks the apps, plans the screen, relays the answers and writes the merge, and keeps the apps' sign-ins in its vault; it relays the Store and Publish to the marketplace |
| [`apps/marketplace`](apps/marketplace/)                     | Where apps are published and found: the index of published apps with its search, their catalogs hosted, and the publish step with its smoke test                                                           |
| [`packages/sdk`](packages/sdk/)                             | The contracts the parts agree on — the composition, the catalog artifact, the marketplace — and generic A2UI tools                                                                                         |
| [`packages/shell-catalog`](packages/shell-catalog/)         | The shell's own A2UI catalog: the basic catalog on Radix Themes, plus the components that compose a screen                                                                                                 |
| [`packages/stellify`](packages/stellify/)                   | Stellify, the pack and publish tool: turns a catalog package into the catalog artifact the registry installs, and takes an app to the marketplace                                                          |
| [`packages/card`](packages/card/)                           | An agent's card: the one reading every process reads it through, the fetch of the live card, the interface the platform takes, and when two cards are the same                                             |
| [`packages/smoke-transport`](packages/smoke-transport/)     | How the orchestrator, the marketplace and Stellify reach an agent: the dial over a card's interfaces, and the transport of the smoke request                                                               |
| [`packages/embedder`](packages/embedder/)                   | The one embedding model the Router and the marketplace rank with                                                                                                                                           |
| [`packages/registry-snapshot`](packages/registry-snapshot/) | The catalog table and the ten catalog packages, packed, at one pinned commit, for the tests and replays                                                                                                    |
| [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps) | The apps, their agent kit and the scaffolder, in their own repo                                                                                                                                            |

Going deeper: **[SPEC.md](SPEC.md)** is the full design, and [`docs/design/`](docs/design/) has a guide to each part — the [synthesis](docs/design/synthesis.md) behind the merged view, the [client](docs/design/client.md), the [orchestrator](docs/design/orchestrator.md), the [shell catalog](docs/design/shell-catalog.md), the [agent kit](docs/design/agent-kit.md), [app install](docs/design/app-install.md), the [marketplace](docs/design/marketplace.md), [authority](docs/design/authority.md): sign-in, accounts and the credential bar, the [trusted page](docs/design/trusted-page.md): the Store, the App Library and Publish, the [store loop](docs/design/store-loop.md): an app offered, installed and updated in the slot that needs it, the [card](docs/design/card.md): how an agent's card is read and its agent reached, and [A2UI on A2A](docs/design/a2ui-on-a2a.md): how an app's interface travels inside A2A 0.3 and 1.0.

## How fast it answers

Six questions asked once on 2026-10-31, the apps live on real data: a plan in 2–8 s, the first app on screen at 10–75 s, the screen settled at 16–173 s, $2.53 for the six. The plan is fast and the apps are asked as soon as it names them, the merge's rows appear as the Synthesizer writes them, and what's left of the wait is the apps' own work. [Every measured run, with its setup](docs/runs/latency-and-tokens.md).

<details>
<summary><b>The models and their effort</b></summary>

Each model and its effort is a default, set by a variable:

| Part        | Model              | Effort | Set by                                                        | Why                                                                           |
| ----------- | ------------------ | ------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Planner     | Claude Sonnet 5.5  | `low`  | `A2UIVERSE_PLANNER_MODEL`, `A2UIVERSE_PLANNER_EFFORT`         | [orchestrator](docs/design/orchestrator.md#model-seam-and-the-planners-model) |
| Synthesizer | `gemini-3.8-flash` | `low`  | `A2UIVERSE_SYNTHESIZER_MODEL`, `A2UIVERSE_SYNTHESIZER_EFFORT` | [synthesis](docs/design/synthesis.md#synthesizers-model-and-effort)           |
| The apps    | `gemini-3.8-flash` | `low`  | `MODEL_NAME`, `MODEL_EFFORT`, in each agent's `.env`          | [agent kit](docs/design/agent-kit.md#model-and-thinking-tier)                 |

`low` is the least thinking the model accepts. The Planner and the Synthesizer take any Gemini model, or any Claude model as `anthropic/<model>`: `A2UIVERSE_SYNTHESIZER_MODEL=anthropic/claude-sonnet-5-5` in the orchestrator's `.env` puts the Synthesizer on Claude, for one. The kit's apps take any Gemini model; Claude runs on them with the limits [the kit's README](https://github.com/retz8/a2uiverse-apps/tree/main/agent-kit#quick-start) lists.

</details>

## Built on

A2UIVerse speaks the A2UI protocol at v1.0 and the A2A protocol at 0.3 and 1.0, on the packages the two projects publish:

| Package          | Version | Used by                                                                                                      |
| ---------------- | ------- | ------------------------------------------------------------------------------------------------------------ |
| `@a2ui/web_core` | 0.18.0  | the client, the orchestrator, the sdk, Stellify and the shell catalog; lent to the apps' catalogs at runtime |
| `@a2ui/react`    | 0.17.1  | the client and the shell catalog; lent to the apps' catalogs at runtime                                      |
| `a2ui-agent-sdk` | 0.14.1  | the agent kit in `a2uiverse-apps`                                                                            |
| `a2ui-core`      | 0.9.0   | the agent kit                                                                                                |
| `a2ui-a2a`       | 0.5.0   | the agent kit                                                                                                |
| `@a2a-js/sdk`    | 1.3.0   | the client, the orchestrator, the marketplace and Stellify                                                   |
| `a2a-sdk`        | 1.4.1   | the agent kit                                                                                                |

## Where it's headed

1. Agents on transports other than A2A joining A2UIVerse.
2. A guide to bringing your own agent.

## Feedback

A2UIVerse is in active development and isn't done. Feedback from anyone interested is welcome: ideas and questions in [Discussions](https://github.com/retz8/a2uiverse/discussions), bugs in [issues](https://github.com/retz8/a2uiverse/issues). [CONTRIBUTING](CONTRIBUTING.md) says more.

## License

MIT. See [LICENSE](LICENSE).

A2UIVerse is an independent project, not affiliated with or endorsed by GitHub, Google, Linear, CircleCI, Anthropic, Meta, or the Vue and Svelte projects. Their product names and logos identify the services the apps connect to, the models A2UIVerse calls and the frameworks the catalogs are written in, and are trademarks of their owners.
