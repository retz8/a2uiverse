# A2UIVerse

**The application ecosystem for A2UI agents.**\
Ask one question, and every app that holds part of the answer draws its own UI on one screen.

<p align="center">
  <a href="#what-it-does">What it does</a> · <a href="#try-it">Try it</a> · <a href="#bring-your-own-agent">Bring your own agent</a> · <a href="#how-it-works">How it works</a> · <a href="#working-on-a2uiverse">Working on it</a>
</p>

<p align="center">
  <img src="docs/images/composing-inbox.gif" width="800" alt="One question answered on one screen: the layout lands, Gmail, GitHub and Linear fill their slots, and a merged table puts them on one timeline">
</p>

<sub>"What needs my attention today in my inbox, GitHub and Linear?" Gmail, GitHub and Linear each answer in their own look, and the table on top puts their answers on one timeline. Replayed from a recording, with the waits shortened.</sub>

## Why

A2UI asks: _how does an agent express UI?_\
A2UIVerse asks: _how do the UI and data that many agents express become one application?_

A2UIVerse is to A2UI agents what a browser is to websites: it draws UI from any A2UI agent, in markup it didn't write. A browser takes an address and shows one site. A2UIVerse takes a question and puts every app that holds part of the answer on one screen.

Built on [A2UI](https://a2ui.org) v1.0 and [A2A](https://github.com/a2aproject/A2A), it brings three things together:

1. **Multi-agent coordination:** many agents contributing to one screen.
2. **An agent marketplace:** agents published once and installed like apps.
3. **Universal components:** an app's catalog written in any web framework.

A few words used below:

- An **app** is an A2A agent that answers with A2UI, together with its catalog.
- A **slot** is the part of the screen one app draws in.
- An **agent card** is the JSON file an A2A agent publishes about itself: its name, its skills, its address and how to sign in to it.
- The **shell** is A2UIVerse's own screen around the slots: the palette, the layout, the merged table and the sign-in tiles.

## What it does

### Many agents on one screen

- **One question, one screen.** Ask in words from the palette (`⌘K`). A2UIVerse picks the apps that hold the answer and asks them all at once. Each draws its surface with its own catalog, in its own design system: GitHub in Primer, Gmail in Material 3.
- **A merged view.** When the answers can be joined, a table on top puts them together: on one timeline, or a Linear issue, its pull request and its CI run on one row. The model writes formulas into the apps' data, never values, so the table stays live with no further model call.
- **Honest when an app is slow or fails.** A failed app says why in its slot and offers Retry, and the rest of the screen carries on. A late app still fills its slot.
- **Every question kept.** A past answer still works like a browser tab, and asking from it starts a branch on the trail.
- **Back and forward inside each app.** Each app keeps its own history in its slot, and going back restores the merged view too.

<div align="center">
<table>
  <tr>
    <td align="center" valign="top"><img src="docs/images/trail-hover-preview.png" width="420" alt="The trail drawer, four questions on two branches, its live entry hovered and previewed"></td>
    <td align="center" valign="top"><img src="docs/images/way-back-branch-circleci.gif" width="220" alt="CircleCI's slot: a run, its failing job, Back twice to the runs list, the run opened again, then Back twice to the list and on to the job"></td>
  </tr>
  <tr>
    <td align="center"><sub>The trail: four questions on two branches.</sub></td>
    <td align="center"><sub>Back and forward in CircleCI's slot.</sub></td>
  </tr>
</table>
</div>

More in the [client](docs/design/client.md), [orchestrator](docs/design/orchestrator.md) and [synthesis](docs/design/synthesis.md) design docs.

### An agent marketplace

- **Publish once, install anywhere.** A publisher publishes an app from its agent card. The marketplace tries the app before listing it, and anyone installs it from the Store.
- **Installed where it's needed.** When no installed app can answer, the slot that needs one offers apps from the Store. Install fills that slot in place.
- **Sign-in the shell draws.** An app never draws its own sign-in: A2UIVerse reads what the card asks for and draws it. No app can put a password field on the screen, and no credential reaches the browser or the models.
- **Your A2UI agent, unchanged.** Upstream's restaurant finder, from the A2UI repository, was published and installed with no change to its code.

<p align="center">
  <img src="docs/images/ecosystem-run-question.gif" width="800" alt="The question asked with no restaurant app installed: Calendar's agenda in one slot, the Store's offer of Restaurant Agent in the other, Install through the consent card, and the slot filled with five Chinese restaurants in New York beside the agenda">
</p>

<sub>"I want to book a table at a Chinese restaurant in New York for dinner tonight. Show me today's calendar too, so I can pick a time that fits." No restaurant app is installed, so its slot offers one from the Store, and Install fills it with the restaurant finder's answer. Recorded live, the waits shortened. [The whole run](docs/runs/restaurant-finder-joins.md): published, found, installed and a table booked.</sub>

More in the [marketplace](docs/design/marketplace.md), [store loop](docs/design/store-loop.md) and [authority](docs/design/authority.md) design docs.

### Universal components

A vendor keeps the framework and design system it already has. Its catalog is packed into one bundle, installed with the app and loaded by the browser at runtime, so the React client never needs to know which framework drew a slot.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/any-framework-dark.png">
    <img src="docs/images/any-framework.png" width="800" alt="Six catalogs in a row, React for GitHub, Gmail, Calendar, CircleCI, Linear and the basic catalog, Angular for Florin, Vue for Gazetteer, Svelte for Redletter, Lit for Shop A, Shop B and Shelfmark, and any custom element, each packed as a catalog artifact and loaded at runtime by the one React client">
  </picture>
</p>

<p align="center">
  <img src="docs/images/travel-three-frameworks.png" width="800" alt="The question about Kyoto from 29 April to 5 May 2027 above three slots: Gazetteer's places to see in Kyoto with photos, Redletter's four public holidays in Japan in red, and Florin's converter showing 100 dollars as 92.16 euros with the last seven days' rates">
</p>

<sub>"I'm in Kyoto from 29 April to 5 May 2027: what should I see, are there public holidays, and how much is 100 dollars in euros?" Gazetteer answers in Vue, Redletter in Svelte and Florin in Angular. The screen stacks the three slots; here the top of each is placed side by side. A hand-built replay.</sub>

Upstream's [guide to universal components](https://github.com/a2ui-project/a2ui/blob/242488183b11647f6d1b3c1e5be04def487b254a/docs/site/src/content/docs/guides/authoring-universal-components.mdx) says "Any class extending `HTMLElement` and implementing `A2uiWebComponentElement` works across Lit, React, and Angular". Gazetteer, Redletter and Florin are such elements, in Vue, Svelte and Angular, drawn inside a React host. More in the [app install](docs/design/app-install.md) design doc.

### The apps

Thirteen apps live in their own repository, [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps), which doesn't depend on this one: an app joins only through its agent card and its catalog.

1. **GitHub, Gmail, Google Calendar, CircleCI and Linear**, on their vendors' MCP servers, each in its product's own look.
2. **Florin, Redletter and Gazetteer**, three travel apps, their catalogs in Angular, Svelte and Vue.
3. **Shop A, Shop B and Shop C**, three mock stores. Shop C is written by hand in Go.
4. **Weathervane and Shelfmark**, built without the apps' kit, on LangGraph and on Genkit.

The [apps' README](https://github.com/retz8/a2uiverse-apps#apps) says what each answers about and how it's built.

## Try it

### 1. A replay, with nothing to set up

With Node 22 or newer:

```bash
pnpm install
pnpm --filter @a2uiverse/client preview:snapshot
```

Open **http://localhost:4173/?beat=27** for the session in the GIF at the top, with no apps and no model running. Other replays, at the same address:

| Add               | To see                              |
| ----------------- | ----------------------------------- |
| `?beat=trail`     | four questions on two branches      |
| `?beat=26`        | going back inside an app            |
| `?beat=31`        | an app offered from the Store       |
| `?beat=gazetteer` | the three travel apps on one screen |
| `?page=store`     | the Store                           |

### 2. The whole thing, live

You need:

1. Node 22 or newer, and [uv](https://docs.astral.sh/uv/) for the apps.
2. A [Claude API key](https://platform.claude.com/docs/en/get-api-key), a [Gemini API key](https://aistudio.google.com/apikey), or both.
3. [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps) checked out beside this repo.

```bash
git clone https://github.com/retz8/a2uiverse-apps ../a2uiverse-apps
pnpm install
echo "ANTHROPIC_API_KEY=<your Claude key>" > apps/orchestrator/.env
echo "GOOGLE_API_KEY=<your Gemini key>" >> apps/orchestrator/.env
pnpm dev:all
```

> [!NOTE]
> **Only one key?** By default the Planner runs on Claude and the merged view on Gemini. With a Gemini key alone, add `A2UIVERSE_PLANNER_MODEL=google/gemini-3.8-flash` to the same `.env`, and both run on Gemini. With a Claude key alone, add `A2UIVERSE_SYNTHESIZER_MODEL=anthropic/claude-sonnet-5-5`.

Open **http://localhost:5173** and press `⌘K`. The five vendor apps answer from recordings, and their sign-in pages offer made-up accounts.

> [!TIP]
> `pnpm dev:all --tier default,mocks,long-tail,travel` runs all thirteen apps. `pnpm dev:all --mode live` runs them on your real data; each app's agent README has its sign-in steps.

The launcher's flags and ports are in [scripts/README.md](scripts/README.md).

## Bring your own agent

**Works with** an agent speaking **A2UI v1.0** over **A2A 0.3 or 1.0**, on JSON-RPC, HTTP+JSON or gRPC, in any language. An agent on an older A2UI version alone is turned away, and nothing is installed.

### 1. Run A2UIVerse and your agent

Start A2UIVerse with `pnpm dev`, and your agent wherever it runs.

### 2. Publish it

In A2UIVerse, open **Apps** (under Back and Trail), then **Publish**. Claim a publisher name, then give your app an id and the URL of your agent card. With nothing more, your app draws with A2UI's basic catalog.

To draw with your own components, pack your catalog with [Stellify](packages/stellify/README.md) and give Publish the folder it writes. Stellify installs from this repo, in your catalog package:

```bash
pnpm add -D "github:retz8/a2uiverse#86d4813fb8492e950561e7875bf560a5917b804e&path:packages/stellify"
pnpm build && pnpm exec stellify pack    # writes dist/artifact/
```

### 3. Ask for it

Ask a question your agent can answer. The Store offers your app in the slot that needs it, and Install fills the slot.

> [!TIP]
> **Starting from scratch?** The apps repo's [scaffolder](https://github.com/retz8/a2uiverse-apps#building-a-new-app) makes a whole app, agent, catalog and README, that runs before you edit anything. [Publishing an app](https://github.com/retz8/a2uiverse-apps#publishing-an-app) covers Stellify from the terminal, and an agent that asks for sign-in.

## How it works

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/architecture-dark.png">
    <img src="docs/images/architecture.png" width="860" alt="You ask the client, which asks the orchestrator over A2A; the orchestrator calls the Planner on Claude Sonnet 5.5 and the Synthesizer on gemini-3.8-flash, and asks the apps over A2A. The apps sit outside the platform: GitHub, Gmail, Google Calendar, CircleCI, Linear, upstream's restaurant finder and eight more. Stellify packs an app's catalog and publishes it to the marketplace, and the orchestrator installs it from there by its id">
  </picture>
</p>

The browser talks only to the orchestrator, and the orchestrator to the apps. One question goes like this:

1. **The Router** picks a shortlist of installed apps for the question, with a small embedding model.
2. **The Planner**, the first model call, picks the apps, writes each one's request and designs the layout. Each app is asked as soon as the Planner names it.
3. **The apps** answer in parallel, each into its own slot, drawn with its own catalog.
4. **The Synthesizer**, the second model call, writes the merged view as formulas over the apps' data.
5. **The browser** works out the formulas, and again on every change, with no model call.

Before an app is asked, the orchestrator checks that you're signed in to it and sends your credential with the request. If you aren't signed in, the slot shows a sign-in tile instead.

An app arrives the other way: Stellify packs its catalog and publishes the app to the marketplace, which tries it and lists it. Installing the app copies its card and its catalog into the orchestrator, and the browser loads the catalog from there.

### Design docs

Each doc explains one part: the problem it solves, how it works over one real example, and where its code is.

| Doc                                           | What it explains                                                       |
| --------------------------------------------- | ---------------------------------------------------------------------- |
| [Synthesis](docs/design/synthesis.md)         | The merged view: formulas over the apps' data, and how they're checked |
| [Client](docs/design/client.md)               | The screen: the palette, the slots, the trail, back and forward        |
| [Orchestrator](docs/design/orchestrator.md)   | The Router, the Planner, asking the apps and relaying their answers    |
| [Shell catalog](docs/design/shell-catalog.md) | The shell's own components: the basic catalog on Radix Themes          |
| [Agent kit](docs/design/agent-kit.md)         | The Python kit most apps are built on                                  |
| [App install](docs/design/app-install.md)     | How a catalog is packed, installed and loaded at runtime               |
| [Marketplace](docs/design/marketplace.md)     | Publishing, the check before listing, and search                       |
| [Store loop](docs/design/store-loop.md)       | An app offered, installed and updated in the slot that needs it        |
| [Trusted page](docs/design/trusted-page.md)   | The Store, the App Library and Publish                                 |
| [Authority](docs/design/authority.md)         | Sign-in, accounts, and keeping credentials away from the browser       |
| [Card](docs/design/card.md)                   | How an agent card is read and its agent reached                        |
| [A2UI on A2A](docs/design/a2ui-on-a2a.md)     | How an app's UI travels inside A2A 0.3 and 1.0                         |

[SPEC.md](SPEC.md) is the full design.

### How fast it answers

Six questions asked live on real data: a plan in 2 to 8 seconds, and the first app on screen at 10 to 75 seconds. Most of the wait is the apps' own work. [Every measured run](docs/runs/latency-and-tokens.md).

<details>
<summary><b>The models</b></summary>

| Part        | Model              | Effort | Set by                                                        |
| ----------- | ------------------ | ------ | ------------------------------------------------------------- |
| Planner     | Claude Sonnet 5.5  | `low`  | `A2UIVERSE_PLANNER_MODEL`, `A2UIVERSE_PLANNER_EFFORT`         |
| Synthesizer | `gemini-3.8-flash` | `low`  | `A2UIVERSE_SYNTHESIZER_MODEL`, `A2UIVERSE_SYNTHESIZER_EFFORT` |
| The apps    | `gemini-3.8-flash` | `low`  | `MODEL_NAME`, `MODEL_EFFORT`, in each agent's `.env`          |

The Planner and the Synthesizer take any Gemini or Claude model, named as `google/<model>` or `anthropic/<model>`. Another provider is a code change: its [AI SDK](https://ai-sdk.dev/providers/ai-sdk-providers) provider package and a line in the orchestrator's model seam, [`getModel.ts`](apps/orchestrator/src/model/getModel.ts). Why each default is what it is: the [orchestrator](docs/design/orchestrator.md#model-seam-and-the-planners-model), [synthesis](docs/design/synthesis.md#synthesizers-model-and-effort) and [agent kit](docs/design/agent-kit.md#model-and-thinking-tier) design docs.

</details>

## Built on

A2UIVerse speaks A2UI v1.0 and A2A 0.3 and 1.0, on the packages the two projects publish:

| Package          | Version | Used by                                                                                               |
| ---------------- | ------- | ----------------------------------------------------------------------------------------------------- |
| `@a2ui/web_core` | 0.18.0  | the client, the orchestrator, the sdk, Stellify and the shell catalog; shared with the apps' catalogs |
| `@a2ui/react`    | 0.17.1  | the client and the shell catalog; shared with the apps' catalogs                                      |
| `a2ui-agent-sdk` | 0.14.1  | the apps' agent kit                                                                                   |
| `a2ui-core`      | 0.9.0   | the apps' agent kit                                                                                   |
| `a2ui-a2a`       | 0.5.0   | the apps' agent kit                                                                                   |
| `@a2a-js/sdk`    | 1.3.0   | the client, the orchestrator, the marketplace and Stellify                                            |
| `a2a-sdk`        | 1.4.1   | the apps' agent kit                                                                                   |

## Working on A2UIVerse

### In this repo

| Part                                                        | What it is                                                                       |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [`apps/client`](apps/client/)                               | The screen, and the page over it with the Store, the App Library and Publish     |
| [`apps/orchestrator`](apps/orchestrator/)                   | The server between the browser and the apps: plans, asks, merges, holds sign-ins |
| [`apps/marketplace`](apps/marketplace/)                     | Where apps are published, checked and found                                      |
| [`packages/sdk`](packages/sdk/)                             | The contracts the parts share                                                    |
| [`packages/shell-catalog`](packages/shell-catalog/)         | The shell's own A2UI catalog                                                     |
| [`packages/stellify`](packages/stellify/)                   | The command that packs a catalog and publishes an app                            |
| [`packages/card`](packages/card/)                           | Reading an agent card                                                            |
| [`packages/smoke-transport`](packages/smoke-transport/)     | Reaching an agent on each A2A version and binding                                |
| [`packages/embedder`](packages/embedder/)                   | The embedding model the Router and the marketplace rank with                     |
| [`packages/registry-snapshot`](packages/registry-snapshot/) | The packed catalogs the tests and replays use                                    |

### Development

With Node 22 or newer and pnpm through Corepack, from the repository root:

```bash
pnpm install
pnpm dev        # the client, the orchestrator and the marketplace
pnpm verify     # build, typecheck, test, lint and format check
```

Each part's README has its own commands. Before writing code, open a [discussion](https://github.com/retz8/a2uiverse/discussions) or an [issue](https://github.com/retz8/a2uiverse/issues) so the change is agreed on first. [CONTRIBUTING](CONTRIBUTING.md) says more.

## Where it's headed

1. Agents on transports other than A2A joining A2UIVerse.
2. A full guide to bringing your own agent.

## Feedback

A2UIVerse is in active development. Ideas and questions are welcome in [Discussions](https://github.com/retz8/a2uiverse/discussions), and bugs in [issues](https://github.com/retz8/a2uiverse/issues).

## License

MIT. See [LICENSE](LICENSE).

A2UIVerse is an independent project, not affiliated with or endorsed by GitHub, Google, Linear, CircleCI, Anthropic, Meta, or the Vue and Svelte projects. Their product names and logos identify the services the apps connect to, the models A2UIVerse calls and the frameworks the catalogs are written in, and are trademarks of their owners.
