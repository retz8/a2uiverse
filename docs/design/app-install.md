# App install: how an app gets into A2UIVerse

This guide explains **app install**: how an app A2UIVerse has never seen becomes one it routes questions to and draws on the canvas, with no line of A2UIVerse's code naming it. It's written for a frontend engineer meeting A2UIVerse for the first time. It starts with the ideas, follows one app from its catalog package to its first paint, then opens up the algorithms and data structures, and ends with the design decisions and where the code lives.

One example runs through the whole guide: **the GitHub app**, installed into an empty registry from its agent card and its packed catalog, then asked _"What pull requests need my review?"_. It's a real install, made by hand on the deterministic apps, and every id and hash below is a real one. You can repeat it yourself (see [Trying it without a model](#trying-it-without-a-model)).

[`marketplace.md`](marketplace.md) is the chapter after this one: how a vendor publishes an app so that a registry can install it by its id alone, and how the orchestrator tells that an installed app is behind what its publisher ships. This guide covers what both share — the artifact, the gate, the registry — and names the two places the marketplace reaches into it, [install by id and the update check](#install-by-id-and-the-update-check).

## Problem it solves

An app in A2UIVerse is an A2A agent running somewhere, which answers a question by painting A2UI in its own catalog: GitHub paints in a catalog of components built on Primer, GitHub's design system. To draw that paint, the canvas needs three things the protocol doesn't give it:

1. **Something that says the app exists**: which agents are installed, where each one is, and what it can do.
2. **The catalog's code.** A2UI names a catalog by id, and GitHub's card names `https://github.com/retz8/a2uiverse-apps/blob/main/github/github-catalog/catalogs/v1.0/catalog.json`. But A2UI has no way to deliver a catalog's implementation, or to say where one is: it assumes the renderer was built with every catalog it renders. A2UIVerse's client was built before GitHub's catalog existed, and isn't rebuilt for each app.
3. **A reason to let it in.** A catalog is code, and it runs in your browser, on one page with every other app's catalog and the shell. Something has to decide what is let in, and stop one app painting in another's catalog.

A2UIVerse answers with two units joined by an id, a pack tool, and one writer:

- The **app** is its agent card, and nothing else.
- The **catalog** is its own unit: a **catalog artifact**, a folder of files the client loads at runtime, packed from the vendor's catalog package by **Stellify** ("to turn into a star").
- The **registry**, the orchestrator's persisted state, is the one place that says what's installed. **Install** is the one way in, and it checks everything the files can prove before anything is stored.

```mermaid
flowchart LR
    subgraph vendor["The vendor's side"]
        A["GitHub's agent<br/>and its card"]
        P["github-catalog<br/>the package"] -->|"stellify pack"| ART["the catalog artifact<br/>101 files"]
    end
    A -->|"its card URL"| INS["install<br/>into the orchestrator's registry"]
    ART -->|"its files"| INS
    MK["the marketplace"] -.->|"or the app id alone"| INS
    INS -->|"questions routed to"| A
    INS -->|"/registry"| C["the client<br/>loads the artifact at runtime"]
```

## Six ideas to hold on to

### 1. An app is its agent card

An A2A agent describes itself in an **agent card**, a JSON document it serves at `/.well-known/agent-card.json`. A2UIVerse reads nothing else about an app: there's no manifest, and nothing is added to the card. Here's GitHub's, trimmed:

```jsonc
{
  "name": "GitHub",
  "description": "Reads and acts on your GitHub: finds the pull requests that need you, …",
  "supportedInterfaces": [
    {"url": "localhost:11101", "protocolBinding": "GRPC", "protocolVersion": "1.0"},
    {"url": "http://localhost:11001", "protocolBinding": "JSONRPC", "protocolVersion": "1.0"}
    // …HTTP+JSON at A2A 1.0, then the same three at A2A 0.3
  ],
  "version": "0.3.0",
  "capabilities": {
    "streaming": true,
    "extensions": [{
      "uri": "https://a2ui.org/a2a-extension/a2ui/v1.0",
      "params": {"supportedCatalogIds": ["https://github.com/retz8/a2uiverse-apps/blob/main/github/github-catalog/catalogs/v1.0/catalog.json"]}
    }]
  },
  "skills": [
    {"id": "pr_triage", "name": "Pull request triage",
     "examples": ["What needs my attention today?", "What's on my plate?", "…"]}
    // …Reading a pull request, Composing a review, Acting on GitHub
  ]
}
```

Everything the platform needs is in it:

| From the card | Used for |
| --- | --- |
| `name` | the app's name above its slot, and in the Planner's view of the platform |
| `description`, `skills` | routing: the Router ranks a question against them |
| `supportedInterfaces`, or `url` on a card written for A2A 0.3 | where a question to the app is sent: the first interface in the card's order that the platform speaks |
| `supportedCatalogIds`, under the A2UI extension | the catalogs the app paints in |
| `provider` | the vendor the app fronts, at its own site: where "Continue on <App>" goes when a paint was refused |
| `documentationUrl` | the app's help page: the link on the page where a key is pasted, and where "Continue on <App>" goes when there's no `provider` |
| `securitySchemes`, `securityRequirements` (`security` on a card written for A2A 0.3) | the sign-in the app needs, checked before every dispatch ([`authority.md`](authority.md)) |

GitHub's card is written for A2A 1.0. A card written for A2A 0.3 says the same things in 0.3's fields, and every process reads either one through the card's one reading, into one shape ([`card.md`](card.md)).

The one thing the platform adds is the **app id**, `github` here: the namespace on every surface the app paints (`github:notifications-1`), and the app's name in every ref the merged view makes into its data. It's given at install: a lowercase slug, with `shell` reserved for A2UIVerse itself.

### 2. A catalog is its own unit, joined by its id

An A2UI catalog has two faces: the **schema**, `catalog.json`, which says what components exist and what props they take, and the **implementation**, the code that draws them: React components, or custom elements a catalog makes of its own. GitHub's two are one package in the apps repo, `github-catalog`.

The catalog is installed beside the app, not inside it, and the two meet only through the **catalog id**. One app may paint in several catalogs, and several apps may share one. The **catalog table** says, for each catalog id, where its implementation comes from:

```jsonc
// GET /registry/catalogs.json, after GitHub's install
[
  {"catalogId": "https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json", "provided": "client"},
  {"catalogId": "https://github.com/retz8/a2uiverse/blob/main/packages/shell-catalog/catalogs/v1.0/catalog.json", "provided": "client"},
  {"catalogId": "https://github.com/retz8/a2uiverse-apps/blob/main/github/github-catalog/catalogs/v1.0/catalog.json",
   "artifact": "sha256-CJfg0fDfrwjrFauC7jrrtrEZwGhGp4v0AmML5hSq-To", "entry": "index.js"}
]
```

Two rows are always there: the standard **basic catalog**, which every A2UI renderer ships, and the **shell catalog**, A2UIVerse's own. The client has both built in, so they name no artifact. Every other row names an installed one.

### 3. Catalog artifact: a folder under one URL

Stellify packs `github-catalog` into a **catalog artifact**, a folder the orchestrator serves under one base URL, `/registry/artifacts/sha256-CJfg0fDf…/`:

```
artifact.json                                    the descriptor: every other file and its hash
index.js                                         the whole catalog, one ES module, 2.3 MB
catalog.json                                     the schema, byte for byte
dist/primer-children.css                         the package's own stylesheets
dist/primer-narrow.css
dist/primer-scoped.css
node_modules/@primer/react/dist/…/*.css          94 of Primer's component stylesheets
node_modules/@primer/primitives/…/light.css      Primer's tokens, light and dark
node_modules/@primer/primitives/…/dark.css
```

The **descriptor**, `artifact.json`, names everything:

```jsonc
// artifact.json, trimmed: 101 files in all
{
  "catalogId": "https://github.com/retz8/a2uiverse-apps/blob/main/github/github-catalog/catalogs/v1.0/catalog.json",
  "entry": "index.js",
  "schema": "catalog.json",
  "hostInterface": "0.18.0-v1.0",
  "files": {
    "catalog.json": "sha256-lISH+U2KUU6Q6RSVSSnvDWI2sKYapeyEQbvRiF1bQGw=",
    "dist/primer-scoped.css": "sha256-wUxytl+aoj55Eo3DO4U/78JsiZffBgRd0Hd/uzQ0jNo=",
    "index.js": "sha256-EgItQQ3dxUMDOidbFp4hH4cj9l+Ez/aPk2vohRY+QY0=",
    "node_modules/@primer/react/dist/ActionBar/ActionBar-3767d551.css": "sha256-70jMseXmGWC1itfLStJn1OMCy+3PJpF3meCiRx3uVC0="
    // …
  },
  "package": {"name": "github-catalog", "version": "0.5.0"},
  "packedBy": {"tool": "@a2uiverse/stellify", "version": "0.16.0"}
}
```

Every file is listed with its **hash**, so a file that's missing, changed or extra is caught. The **artifact id**, `sha256-CJfg0fDf…`, is the hash of `artifact.json` itself. Because the descriptor lists every other file's hash, that one id covers all 102 files: change one byte of one stylesheet and the id changes. So what's at an artifact's URL never changes. The orchestrator serves it as immutable content, and nothing downstream ever asks whether it's stale.

### 4. Host-module interface: one React for the whole page

GitHub's catalog imports React, the A2UI runtime and zod. If its bundle carried copies of its own, the page would hold two Reacts, and hooks would break as soon as GitHub's components rendered inside the client's tree. So the artifact leaves those out and reads them from one object the client puts on the page before any artifact loads, `globalThis.__a2uiverse_host__`, the **host-module interface**:

```ts
interface HostInterface {
  version: string;                             // "0.18.0-v1.0": the A2UI runtime release it lends, and the A2UI version
  modules: Record<HostSpecifier, unknown>;     // the client's own module for each specifier lent
  loadStylesheet(url: string): Promise<void>;  // the sheet held to its build's surfaces, resolved once applied
}
```

It lends exactly nine imports: `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `zod`, `@a2ui/react`, `@a2ui/web_core/v1_0`, `@a2ui/web_core/catalogs/basic/v1` and `@a2ui/web_core/universal/host`, the path upstream's guide to universal components takes a custom element's helpers from. A catalog built on the basic catalog shares the page's, as it shares React. Everything else a catalog imports, Primer included, is bundled into its own `index.js`. The interface is named by the release of `@a2ui/web_core` it lends, `@a2ui/react` 0.17.1 beside it, and the A2UI version its entry points speak, `0.18.0-v1.0`. An artifact names the interface version it was built against, and one the platform doesn't supply is refused at publish, at install and at load.

The vendor never writes code against this interface: Stellify rewrites the imports in the bundle, never in the vendor's source ([Packing](#packing-what-stellify-does) shows how).

### 5. Registry: one writer, three operations

The **registry** is the orchestrator's persisted state: the installed apps and the catalog table, kept as files in its state directory. The orchestrator is its only writer, through three operations:

- **Install** an app: its id, its card's URL, and an artifact for each catalog its card names other than the basic catalog — or its id alone, the card URL and the artifacts resolved through the marketplace ([below](#install-by-id-and-the-update-check)).
- **Uninstall** an app, by id.
- **Install-over**: install an id that's already installed. Its card, its artifacts and its entitlement are replaced in place.

Each is an HTTP call on the orchestrator's own port, under `/registry`, carrying a write token, and a small command wraps them. A change is live at once: the next question can route to a new app, and a page already open loads the new catalog when the app's first paint arrives, with no reload. The orchestrator boots from the registry alone. A fresh state directory is an empty registry, and that's a working platform, with only A2UIVerse's own card to answer.

### 6. Entitlement: each app paints in its own catalogs

An app's **entitlement** is the set of catalogs it may paint in: the ones handed at its install, plus the basic catalog. GitHub's has two:

```json
["https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json",
 "https://github.com/retz8/a2uiverse-apps/blob/main/github/github-catalog/catalogs/v1.0/catalog.json"]
```

It changes only by install-over. The registry works it out each time it reads the app, never from what the record stores: the basic catalog, plus each catalog on the record whose artifact is packed for the host-module interface the platform supplies. An app installed before the platform moved to v1.0 has artifacts packed for the old interface, so its entitlement is the v1.0 basic catalog alone until it is updated, and `registry.json` is not rewritten at boot. The orchestrator tells each app its own entitlement, never the table, and refuses a paint outside it. So no app paints in another app's catalog, whatever else is installed, and the shell catalog, in nobody's entitlement, stays the shell's.

## One app, end to end

```mermaid
flowchart TD
    P["1. The vendor packs its catalog<br/>stellify pack"] --> U["2. The agent is up,<br/>its card served"]
    U --> I["3. Install: the card fetched,<br/>everything the files can prove checked"]
    I --> W["4. Stored in the state directory,<br/>routable on the next question"]
    W --> Q["5. A question routes to GitHub,<br/>sent with its entitlement"]
    Q --> H["6. GitHub paints in its catalog,<br/>checked at the hub and relayed"]
    H --> G["7. The client holds the paint<br/>until the catalog loads"]
    G --> L["8. The loader fetches and checks the artifact;<br/>the paint fills its slot"]
```

**1. The vendor packs.** In the catalog package's own checkout, after its build:

```bash
cd ../a2uiverse-apps/github/github-catalog
pnpm build
pnpm exec stellify pack
# github-catalog 0.5.0 — 101 files written to …/github-catalog/dist/artifact
```

Stellify bundles the built entry, copies every stylesheet the code reaches, runs the checks install will run, and writes `dist/artifact/`. It runs none of the vendor's code and edits none of its files. It's one dev dependency of the package, pinned to a commit of this repo, and a package laid out like GitHub's needs no configuration.

**2. The agent is up.** GitHub's agent serves its card at `http://localhost:11001/.well-known/agent-card.json`.

**3. Install.** From this repo:

```bash
pnpm --filter @a2uiverse/orchestrator registry install github \
  http://localhost:11001/.well-known/agent-card.json \
  ../a2uiverse-apps/github/github-catalog/dist/artifact
# installed github · card 0.3.0 · catalog sha256-CJfg0fDf…
```

The command reads the artifact folder, base64-encodes every file, and posts `{appId, cardUrl, catalogs: [{files}]}` to `POST /registry/install` with the write token. The files travel in the request: the orchestrator never reads a path it's handed. It fetches the card, then checks the app, collecting every finding before it answers and refusing the whole app on any:

- the app id is a slug, and not `shell`;
- the card fetches, within ten seconds, and reads; it lists an interface the platform speaks; and its catalog declaration is valid A2UI;
- **coverage, both ways**: every catalog the card declares is handed or is the basic catalog, and every artifact handed is one the card declares;
- each artifact passes the **static gate**, everything its files alone can prove;
- no artifact is handed for the basic or the shell catalog;
- a new build for a catalog another installed app renders in is an additive evolution of the one it holds.

[Checking an app at install](#checking-an-app-at-install) has the details.

**4. Stored, and live.** The card is embedded for routing, the artifact is written under `artifacts/sha256-CJfg0fDf…/`, and the record goes into `registry.json`. Here is GitHub's record as a registry holds it on 2026-12-02, where the same card and artifact came by the Store:

```jsonc
{
  "id": "github",
  "cardUrl": "http://localhost:11001/.well-known/agent-card.json",
  "card": {"name": "GitHub", "supportedInterfaces": [{"url": "localhost:11101", "protocolBinding": "GRPC", "protocolVersion": "1.0"}, "…"], "version": "0.3.0", "…": "the card as fetched, verbatim"},
  "catalogs": {"https://github.com/…/github-catalog/catalogs/v1.0/catalog.json": "sha256-CJfg0fDfrwjrFauC7jrrtrEZwGhGp4v0AmML5hSq-To"},
  "entitlement": ["https://a2ui.org/…/basic/catalog.json", "https://github.com/…/github-catalog/catalogs/v1.0/catalog.json"],
  "installedAt": "2026-12-02T11:13:32.050Z",
  "source": "marketplace"
}
```

`source` says where the install came by: `local` for a pack handed from disk, as in this walk, `marketplace` for an install by id, as in the record above. Install answers with one line saying what changed, `installed github · card 0.3.0 · catalog sha256-CJfg0fDf…`, and the journal gets a line of kind `registry`. Nothing restarts: the Router ranks GitHub on the very next question, and the Planner's `installed_apps` reader lists it.

**5. A question routes to GitHub.** You ask _"What pull requests need my review?"_. The Router ranks GitHub's card against it (one of its skills' examples is that very question), and the Planner dispatches to it. The AgentsPool reads GitHub's record once, as the dispatch starts, and sends the Planner's request with GitHub's entitlement as the message's `a2uiRendererCapabilities`, under v1.0's key:

```json
{"1.0": {"supportedCatalogIds": ["https://a2ui.org/…/basic/catalog.json", "https://github.com/…/github-catalog/catalogs/v1.0/catalog.json"]}}
```

That's A2UI's own handshake: a renderer says which catalogs it can render, and the agent paints in one of them. To GitHub, the orchestrator stands where the renderer would, and what it says is GitHub's entitlement.

**6. GitHub paints, and the hub checks.** GitHub's first event carries a `createSurface` in its catalog, the message stamped `1.0`. The orchestrator checks every catalog the paint names, its surface's and any a component or a function call names, against the set it sent. GitHub's is in it, so the paint goes through, stamped and namespaced like any other ([`orchestrator.md`](orchestrator.md#relay-four-changes-and-no-more) has the relay).

**7. The client holds the paint.** The page has been open since before the install. Its boot read the catalog table then and found nothing to load. Now a surface arrives in a catalog it doesn't hold. Each answer has a **catalog gate** in front of its turn runner: the gate holds the batch, and everything after it in that answer, while the catalog loads. GitHub's slot shows "Loading…".

**8. The loader loads the artifact.** The **catalog loader**:

1. finds no row for GitHub's catalog in the table it read at boot, so it reads the table again, past the browser's cache, and finds it;
2. reads `artifact.json`, and checks that it's for this catalog and built against an interface version the client lends;
3. imports `index.js` from its served URL, `…/registry/artifacts/sha256-CJfg0fDf…/index.js`. As it evaluates, the entry reads React and the rest from the host interface and starts 82 stylesheet loads at once, each a sheet the host adopts in import order, scoped to the surfaces of this build. The import settles once all 82 have loaded;
4. checks the module: it exports `CATALOG`, a catalog whose id is GitHub's, and its `Provider` is a component;
5. keeps the build by its artifact id, with its Provider for its surfaces.

The gate assigns the build to the batch's create and releases the held batches, in order. The answer's processor takes GitHub's catalog in through `addCatalog` just before the create, and GitHub's surface is created in it and mounts in its slot inside the fragment boundary, with GitHub's Provider around it, and "My Open Pull Requests" draws in Primer. The answer from before the install, the one with the capability tile, is still in the trail.

On the next reload, the paint waits for nothing: the boot's **preload** loads every artifact the table lists, in the background, before any question is asked.

## Inside the machinery

### Packing: what Stellify does

`packages/stellify` turns a built catalog package into an artifact in one in-memory pipeline (`src/pack.ts`, `src/bundle.ts`). `pack` writes the result; `check` runs the same pipeline and writes nothing, for a vendor's CI.

1. **Find the inputs.** The built entry is what `package.json`'s `exports["."]` names, else `main`. The schema is `catalogs/v1.0/catalog.json`, the place written from the sdk's A2UI version. A `stellify.config.ts` with four optional fields (`entry`, `schema`, `catalogId`, `outDir`) covers a package laid out otherwise; GitHub's has none.
2. **Read the schema, never run the code.** The catalog id is the schema's `catalogId`. The schema must pass the catalog gate install runs: a catalog document for A2UI v1.0.
3. **Bundle with esbuild** into one ES module: for the browser, no code splitting, no minification, no source maps. Two esbuild plugins do the rewriting below.
4. **Assemble, hash, describe.** The files are sorted by path and hashed, the descriptor is built, and the result is checked by the same sdk functions install runs.

Every failure is a **finding**, `file: reason`, and every one is reported together. Nothing throws on a refusal.

**The host rewrite.** Every import is classified by the sdk's `classifySpecifier`:

| Import | Class | What happens |
| --- | --- | --- |
| one of the nine lent | host | becomes a read from the host interface |
| any other under `react`, `react-dom`, `@a2ui/react`, `@a2ui/web_core` or `zod`, like `react-dom/server` | refuse | a finding: the host doesn't lend it |
| everything else: `@primer/react`, the package's own files | bundle | bundled into `index.js` |

A host import resolves to a tiny virtual CommonJS module, so every named import (`useState`, `jsx`) becomes a property read at runtime. From GitHub's `index.js`:

```js
// a2uiverse-host:react
var require_react = __commonJS({
  "a2uiverse-host:react"(exports, module) {
    module.exports = globalThis.__a2uiverse_host__.modules["react"];
  }
});
```

That read takes any name, so a name the client doesn't lend would pack clean and be `undefined` in the client, as `basicCatalog` from `@a2ui/react` would be. Once the entry packs, Stellify bundles it once more with each host import standing in as a module that exports only the names the sdk lists for it (`HOST_EXPORTS`), and each import esbuild finds no export for, named or read through `import * as`, is a finding: `"basicCatalog" is not exported by "@a2ui/react" as the host lends it, at host interface 0.18.0-v1.0`. The shipped bundle keeps the runtime read. The list is written from the client's own modules by `pnpm --filter @a2uiverse/client write:host-exports`, and a client test fails when it and what the client lends differ.

**The stylesheet rewrite.** A catalog imports its CSS the way any React package does, and each Primer component imports its own sheet. A browser can't import CSS as a module, and a vendor shouldn't have to change how it writes styles. So each stylesheet import, static or dynamic, becomes a load through the host, resolved against the module's own URL:

```js
// a2uiverse-stylesheet:node_modules/@primer/react/dist/BaseStyles-fda34843.css
var load = globalThis.__a2uiverse_host__.loadStylesheet(new URL("node_modules/@primer/react/dist/BaseStyles-fda34843.css", import.meta.url).href);
if (loads.done) await load;
else loads.early.push(load);
```

`import.meta.url` is wherever `index.js` was imported from, so every sheet resolves under the artifact's base URL, and no URL is written into the bundle. That's why the client imports the entry from its served URL: a blob would have no base to resolve against. The sheet itself is copied into the artifact, its bytes never rewritten.

**Waiting for the sheets, once.** A component shouldn't render before its CSS applies. Awaiting each sheet in turn would make GitHub's 82 a chain of 82 round trips. Instead, the loads the entry makes as it evaluates are only started, their promises collected in `loads.early`, and Stellify's wrapper around the entry ends with:

```js
await Promise.all(loads.early);
loads.done = true;
```

The entry finishes once the slowest sheet has loaded. A sheet the package imports only later, like the five GitHub's Provider loads lazily (Primer's light and dark tokens and its own three sheets), is started there too: Stellify finds each sheet a module imports dynamically and has the entry import it after its own, so it lands in `loads.early` with the rest. The Provider's own import then finds the sheet loaded. The host takes each sheet's place synchronously as it's called — an empty adopted sheet, filled when the text arrives — so the cascade follows import order whatever order the sheets arrive in. Each sheet's rules are wrapped, as written, in `@scope ([data-catalog-build="sha256-CJfg0fDf…"])`, the mark `SurfaceFrame` puts around each surface of that build, so GitHub's reset (`*{box-sizing:border-box}`) reaches GitHub's surfaces and nothing else, and a newer build's sheets never restyle a canvas still showing the older one. A font face, keyframes and a rule aimed at `body` stay page-wide. The sheet is wrapped as text, not parsed and written back: Chromium writes back a `border` shorthand holding a variable without its width.

**Where each file goes.** The artifact mirrors the package, so a relative `url()` inside a copied sheet keeps resolving and Stellify rewrites no CSS; the host makes each relative address whole against the sheet's own URL as it loads it, since a font face in an adopted sheet resolves against the page:

- A file of the package keeps its path from the package root, `dist/primer-scoped.css`, wherever the package sits: in its own checkout, or installed in a `node_modules`.
- A dependency's file goes under the name its `package.json` gives, `node_modules/@primer/react/dist/…`, never pnpm's real path inside its store.
- Each copied sheet is scanned for `url(…)`, and every file it reaches is copied beside it. A reference outside the package and its dependencies is refused; `data:` and absolute URLs are left alone. An `@import`, relative or absolute, is refused: the client puts each sheet on a constructed stylesheet, which drops it.

**Same input, same bytes.** Paths are sorted, nothing records a time or an absolute path, and esbuild's output is stable, so packing one package twice gives the same artifact, hash for hash. Two apps handing the same catalog hand the same artifact, which is one row in the table.

### Hashes and the artifact id

`packages/sdk/js/src/artifact.ts` holds both:

- **A file's hash** is SHA-256 in standard base64: `sha256-Oh2nkmMl…CQ6PQCTX6Ta8rkWBIxcLQ=`. It's computed with Web Crypto, so Stellify and the orchestrator in Node and the client in the browser run one function.
- **The artifact id** is the hash of `artifact.json`'s exact bytes, spelled URL-safe because it's a path segment (`+` becomes `-`, `/` becomes `_`, no padding): `sha256-CJfg0fDfrwjrFauC7jrrtrEZwGhGp4v0AmML5hSq-To`.

It's a **hash tree** one level deep, like a Merkle tree: the id is a hash over the descriptor, and the descriptor holds a hash for every file. Checking an artifact is checking each file against the descriptor. The id is always computed from the descriptor's bytes, never taken from whoever handed it.

### Checking an app at install

`apps/orchestrator/src/registry/registry.ts` (`Registry.install`) and the sdk's `gateArtifact` (`packages/sdk/js/src/gate.ts`). Every check is a function of the sdk's, and the marketplace runs the same gate at publish, so both refuse the same things for the same reasons. Install runs every check and collects every finding before it answers. One finding refuses the whole app, and the publisher sees everything there is to fix at once.

**Reading the card.** The registry fetches the card through the card package's fetch (`fetchLiveCard` in `packages/card`, naming A2A 1.0 in its request, ten seconds unless `A2UIVERSE_CARD_TIMEOUT_SECONDS` says otherwise) and reads it through the card's one reading (`readCard`). A card that can't be fetched, or that was fetched and doesn't read (`the card at … could not be read: …`, ending in the A2A SDK's own message, or in `not an agent card: no name` for a card with no name), refuses the install as an app that couldn't be reached. A card that lists no interface the platform speaks refuses it under a cause of its own, `no-interface`, with one finding saying what the card lists and what the platform speaks, and nothing else is checked. The fetch checks a signed card's signatures as it fetches it ([`card.md`](card.md#checking-a-signed-card)): a card none of whose signatures passes refuses the install under the cause `unconfirmed`, with one finding, `the card at … could not be confirmed: …`, and a key set that doesn't answer in time is the card that couldn't be fetched. Each fetch of a signed card writes a `cardSignature` line in the journal.

**Reading the card's catalogs.** `readSupportedCatalogIds` in the sdk reads the card's A2UI entries: those whose URI is v1.0's are read, their params flat and validated against the `1.0` part of the pinned schema, and a card with no A2UI entry declares nothing, the basic-catalog fallback. A malformed v1.0 entry is a finding for the whole card, under the cause `checks`, never read as "declares none". A card whose A2UI entries are all for other versions is refused under a cause of its own: `older` when every one is below v1.0, "Shop B can't be installed. It's built in an older format A2UIVerse no longer supports, so nothing was installed.", as upstream's ADK restaurant finder is with its v0.8 and v0.9 entries; `newer` when a newer version is among them, "Shop B can't be installed. It's built in a newer format than this A2UIVerse supports, so nothing was installed."; an update says "so nothing changed." in place of the last words, and neither leaves a press. Beside the refusal the registry prints the sdk's line for the card as written, the one publish and Stellify's preview print: `the card declares A2UI v0.8 and v0.9, which A2UIVerse no longer supports: A2UIVerse speaks A2UI v1.0`. From the Store, the sdk's drift test passes the same finding through, so an install by id tells the case apart as an install from disk does.

**Coverage, both ways.** With `declared` the card's catalog ids and `handed` the id of each artifact handed:

```
missing = declared − handed − public     a catalog the card paints in that nothing implements
orphan  = handed − declared              an artifact no card names
```

Both must be empty. `public` is the basic catalog alone. A card that declares no catalogs installs on the basic catalog, and install answers with a note saying so. A card that declares the shell catalog can't install: unhanded, it's missing, and handed, it's refused as the client's own.

**The static gate** (`gateArtifact`) checks each artifact with nothing evaluated:

1. `artifact.json` is there, parses, and conforms to the descriptor's JSON Schema; its entry and its schema are among its files.
2. Every listed file is there with its hash, and nothing unlisted is.
3. The host interface is one the platform supplies, `0.18.0-v1.0`.
4. The schema parses, its `catalogId` is the descriptor's, and it is an A2UI v1.0 catalog document: it declares `protocolVersion: "1.0"`, loads through `@a2ui/web_core` at 1.0, each component compiles against the pinned v1.0 common types, and it validates against the pinned `catalog_definition.json`.

What only running code can show, like what the module exports and whether `CATALOG.id` agrees, is the client's check, when it loads the artifact.

#### Credential inputs are checked at the paint

Install doesn't look for credential inputs in a catalog. The orchestrator checks every paint instead, and refuses one that carries a password, code or card field, whatever catalog it's in: the credential bar, in [`authority.md`](authority.md#credential-bar-no-password-field-on-the-canvas). Install's part is the options each installed catalog's components declare, which the registry keeps when it installs or loads an artifact, for the bar to read.

**One build per catalog id, and the row moves with its followers.** The table holds one artifact per catalog id. An artifact for a held id at another hash is a new **build** of that catalog: the row moves to it, and every other installed app naming the id **follows** — its record pointed at the new build, nothing else about it changed — the install's line naming them. When the move would carry another app, the new build's schema must first be an additive evolution of the one they render in — nothing removed, no type changed, no constraint tightened — through the sdk's `checkAdditiveEvolution`; otherwise the whole install is refused: `catalog "…/linear-catalog/catalogs/v1.0/catalog.json" at its new build is not an additive evolution of the build linear-admin renders in: components/PriorityIcon: removed`. An app alone on its row moves it freely. A v1.0 build handed for an id the registry holds as a catalog for an older A2UI version is one finding, and the walk does not run: `the Store holds this catalog id as a catalog for an older A2UI version, and a catalog on v1.0 takes a new catalog id`. Two apps share a catalog by handing the same artifact: same id, same hash. The old build's files go once no record names them. It's the same rule the marketplace applies at publish ([`marketplace.md`](marketplace.md#additive-evolution-what-a-build-may-change)).

### Store on disk

`apps/orchestrator/src/registry/store.ts`:

```
.state/registry/
  registry.json                  {"apps": [...]}: every installed app's record, sorted by id
  artifacts/sha256-CJfg0fDf…/    one folder per artifact: artifact.json, index.js, catalog.json, its stylesheets
  write-token                    this run's write token, readable by the owner only
```

- **Every write is a rename.** `registry.json` is written to a temporary file and renamed over the old one; an artifact is written into a temporary folder and renamed to its id. A crash leaves the old state or the new one, never half of each. An artifact whose folder already exists isn't written again, so apps sharing one share a folder.
- **Artifacts are collected after every write.** Install, install-over and uninstall all end the same way: the artifacts some record still names are kept, and every other folder under `artifacts/` is removed. An artifact lives exactly as long as an installed app names it, and an install-over to a new hash drops the old one. The basic and the shell catalog have no folder: their rows are built from code at every boot.
- **The boot checks everything again.** At startup the orchestrator reads `registry.json`, checks each record's shape, reads each record's stored card, and hashes every file of every artifact a record names. A file that won't parse, a stored card that doesn't read, or an artifact missing or changed, stops the boot with the path and the problem.

### Two cards per app

The record keeps the card as it was fetched at install, as its agent served it, in the shape of the A2A version it was written in. At every startup the orchestrator fetches each card again from its stored URL, all in parallel, each given ten seconds, and reads it, and that's the card the run uses: where questions are sent, the skills the Router ranks, the name the Planner reads. Each update check fetches them all again, and a Retry from an app's update tile fetches that app's again first, given five seconds ([`store-loop.md`](store-loop.md#update-and-what-it-sends-again)), so the run never judges on a card older than its last check. An agent that's down at startup, or whose card doesn't read, stays installed, can't be routed to until a check reaches a card that reads, and is named in the boot log.

The card on disk changes only by install-over, and a refreshed card never grows the entitlement. An agent that starts declaring a new catalog paints in it only once it's installed over with that catalog's artifact.

### Install summary

`installSummary` in `registry.ts` writes the line the command and the launcher print:

```
installed github · card 0.1.0 · catalog sha256-CJfg0fDf…
updated github · card 0.1.0 · catalog sha256-CJfg0fDf… → sha256-bYxc_jOA…
reinstalled github · nothing changed · card 0.1.0 · catalog sha256-CJfg0fDf…
updated github · card 0.1.0 · catalog …/catalogs/v1.0/catalog.json sha256-CJfg0fDf… gone · catalog …/v2/catalogs/v1.0/catalog.json sha256-A9ZrhYLo… new
updated linear · card 0.1.0 · catalog sha256-JvcQSoor… → sha256-zJbZyJNl… · linear-admin followed
```

It's a small diff of the two records, each with its stored card read, written in parts joined by `·`:

1. The verb: `installed` when there was no record; `updated` when the card is not the same card or the set of catalogs and their artifacts differs; otherwise `reinstalled`, followed by `nothing changed`. Two cards are the same card when they are equal as read, how the agent is reached set aside: its interfaces and its signatures (`sameCard` in the card package).
2. The card's version, `old → new` when it moved.
3. Each catalog the old record had and the new one doesn't, named in full, `gone`.
4. Each catalog of the new record: its artifact; `old → new` when the artifact moved, then the other installed apps that followed the moved row; the id named in full and `new` when the catalog is new.

An artifact id is shortened to `sha256-` and its next eight characters. (The catalog ids above are shortened for the page; the line prints them whole.)

### Install by id and the update check

Both came with the marketplace, and [`marketplace.md`](marketplace.md) is their record. The trusted page's Install and Update are this same install by id, sent from the browser ([`trusted-page.md`](trusted-page.md#install-and-update-one-press)). What they add to the registry:

**Install by id** (`Registry.installFromMarketplace`) is `POST /registry/install` with `{appId}` and nothing else. The registry reads the app's entry from the marketplace (`MARKETPLACE_URL`, `http://localhost:10002` by default), fetches the live card from the URL the entry names, refuses under the `no-interface` cause a card that lists no interface the platform speaks, and refuses in words that say the Store is behind the app when the card declares a catalog or a version the entry lacks. Then it resolves each artifact the entry names: one already held is read from disk; otherwise its descriptor is fetched and, file by file, a file whose hash some held artifact lists is copied from disk and the rest fetched. From there `#install` runs exactly as for a pack from disk, with `source: 'marketplace'`. An install by id of an app already installed is the install-over.

**The update check** (`registry/updates.ts`, behind `GET /registry/updates.json` and the boot) fetches, for each installed app, its marketplace entry and its live card, and computes one of eight states: up to date, newer build, card update, major update, update required, ahead of the Store, not published, unknown. A newer build of an app installed from the marketplace, the card unchanged, is installed over on the spot through the install by id and journaled as `automatic` — unless the row's move would carry an app installed from a local pack, which is left for the person. The states and what each means are in [`marketplace.md`](marketplace.md#6-update-state-computed-by-the-orchestrator-from-three-things), the algorithm in [`orchestrator.md`](orchestrator.md#registry-whats-installed).

The journal's `registry` line carries three fields from this: `source`, `followed` — the apps a moved row carried — and `automatic` when the check made the install.

### Routes shaped like static files

`apps/orchestrator/src/registry/api.ts` serves everything under `/registry` on the orchestrator's own port:

| Route | What it serves |
| --- | --- |
| `GET apps.json` | the installed records, each with `reachable`, whether this run holds its card, `noInterface`, whether that live card lists no interface the platform speaks, and `unconfirmed`, whether it was last fetched signed and refused; `Cache-Control: no-cache` |
| `GET catalogs.json` | the catalog table, `Cache-Control: no-cache` |
| `GET artifacts/<id>/<path>` | an artifact's files, `Cache-Control: public, max-age=31536000, immutable` |
| `GET updates.json` | each installed app's update state, the check run first; `Cache-Control: no-cache` |
| `POST install` | `{appId, cardUrl, catalogs: [{files: {<path>: <base64>}}]}` — or `{appId}` alone, the install by id |
| `POST uninstall` | `{appId}`; answers what became of each account's access |

The read routes are shaped like files on purpose: a folder with the same layout, served by any static server, stands in for the orchestrator. The [registry snapshot](#dev-harness-the-launcher-and-the-snapshot) the tests load is exactly that. A write answers `200` with what it did, `400` for a malformed request, `401` for a missing or wrong token, `403` from a browser origin outside the list, `404` to uninstall an app that isn't installed, `415` for a body that isn't JSON, and `422` with every finding of a refusal.

**Who may write.** The orchestrator's port is public through the dev tunnel, and an artifact is code that runs in your browser. Every write carries `Content-Type: application/json`: a page on another origin can't send that without the browser asking the orchestrator first and checking the answer against the page's real origin, and a form can't send it at all. From the browser, a write needs no token when its origin is `localhost` or `127.0.0.1` on any port, or the orchestrator's own dev tunnel on any port, read from its base URL: that's the trusted page's Install, Update and Uninstall. Anything else takes the **write token**: 32 random bytes, written into `.state/registry/write-token` at every startup, readable by the owner only, sent as `Authorization: Bearer <token>`, and compared in constant time. Only something on the machine with the state directory can read it: the command and the launcher. Each write's journal line says which way it came, `by: "page"` or `by: "token"`.

### Entitlement at the hub

`apps/orchestrator/src/agentsPool/agentsPool.ts`. A dispatch reads the app's record once, as it starts, and keeps that snapshot to its end:

- It sends the message's `a2uiRendererCapabilities` as the app's entitlement under v1.0's key, in place of what the client sent, so an app is told only what it may paint in, and asks for the one v1.0 A2UI extension.
- The sdk's `catalogsOutside`, the rule the marketplace's smoke test shares, checks every event the app sends in the four places a paint names a catalog: a `createSurface`, a component's `@catalogId`, a component's bare `catalogId` where its schema declares no such property, and a function call's `catalogId`. A bare `catalogId` on a surface an earlier event created is read against that surface's default, which the pool keeps; a catalog's schema comes from the registry (`catalogSchema`). A miss is never relayed: the app is sent A2A's Cancel Task, and the dispatch fails with the `catalog` cause, carrying the id; the error names the place. The slot's failure tile says "This app sent something that can't be shown here." with no Retry, since the same paint would be refused the same way.
- An app that isn't installed when the dispatch starts isn't asked at all: its slot fails with the `uninstalled` cause.
- An app whose card lists no interface the platform speaks isn't asked either: its slot fails with the `interface` cause.
- Nor is an app whose live card was last fetched signed and refused: its slot fails with the `unconfirmed` cause, judged before the others.

The snapshot is what keeps uninstall and install-over safe in the middle of a question: a dispatch already running finishes under the entitlement it was sent with, and the next one reads the registry as it stands.

### Loading in the client

`apps/client/src/catalogs/`.

**At boot** (`canvas.tsx`):

1. `registerHost()` puts the host interface on `globalThis.__a2uiverse_host__`: the client's own module for each of the eight, and `scopedStylesheetLoader`. It's the first thing the entry does, because an artifact reads the interface as it evaluates.
2. `createCatalogLoader` builds the loader over the registry's URL, holding the client's own two catalogs from the start.
3. `preload()` starts in the background, and the canvas renders at once. The shell never waits on the registry.

**One load**, in `fetchAndCheck`:

```mermaid
flowchart TD
    R["Find the row: in the table held,<br/>else read the table once more"] -->|"no row"| F1["Fail: the registry holds no catalog …"]
    R --> D["Read artifact.json, past the browser's cache"]
    D --> C1{"For this catalog id?<br/>An interface the client lends?"}
    C1 -->|"no"| F2["Fail"]
    C1 -->|"yes"| E["Import index.js from its served URL"]
    E --> C2{"Exports CATALOG with this id?<br/>Its Provider a component?"}
    C2 -->|"no"| F2
    C2 -->|"yes"| T{"Its own custom elements<br/>free to define?"}
    T -->|"no"| F2
    T -->|"yes"| H["Define them under the build's tags;<br/>keep the build by its artifact id,<br/>with its Provider"]
```

The structures behind it:

- **`builds: Map<artifactId, ResolvedCatalog>`** holds every build loaded, by its artifact id, once for the page, shared by every canvas that holds it and by a Store sample drawn in it ([`trusted-page.md`](trusted-page.md#sample-one-build-per-artifact-id-drawn-apart)). **`loadingBuilds`** keeps one load in flight per build, so the preload and a paint arriving in that catalog share one; an entry goes when its load settles.
- **A build per catalog of a paint.** A surface may draw in several catalogs, a component naming its own with `@catalogId`. Each is drawn in the build the orchestrator's stamp names for it, `builds` on the stamp, the one the registry held when the paint was relayed, when the surface first uses it; with none named, the one the table names as last read. The gate loads those builds and assigns them to the message (`catalogs/paintBuilds.ts`), and the canvas's processor draws the create in them, so a surface on screen keeps the build of each of its catalogs beside a newer one. A change to a surface's components assigned a newer build of any of its catalogs, or a catalog it hadn't drawn in, moves the surface there, re-created with its tree and data; a change to its data alone moves nothing. A paint the way back returns to is restored with each catalog in the build it was drawn in.
- **A catalog list per answer.** Every answer's `MessageProcessor` is built over a list of its own, copied from the catalogs the page holds when the answer opens. web_core looks a create's catalogs up by id in that list, and a surface keeps the ones it was created with, so the processor puts the builds assigned to a create there just before it (`BuildProcessor`): a catalog the list doesn't hold comes in through web_core's `addCatalog`, upstream's PR #3304; another build of one it holds, which `addCatalog` refuses, takes the held one's place in the processor's own list as it was loaded. So an answer opened before an install still draws the new catalog.
- **A failed load isn't kept**, so the next paint in that catalog, or a Retry, tries again.

**The build's own custom elements** (`buildTags.ts`). A catalog may draw an entry as a custom element instead of in React: the entry carries an element class and a tag name, as upstream's universal contract has it. The page has one custom element registry and a tag is defined once, so two builds of one catalog, or two catalogs giving one tag, would collide. The catalog defines nothing itself. As the last step of the load, the client defines each of the build's own entries, every entry carrying an element class the host does not lend, under the tag the entry gave, a hyphen and the first eight characters of the build's digest in lowercase hex, and writes that tag on the entry:

```
entry Stat, tag-stat, in build sha256-2tgChpLp5Z52-…   →   <tag-stat-dad80286>
the same entry in build sha256-5Tp1l98N5j3F-…            →   <tag-stat-e53a7597>
```

`@a2ui/react` creates an entry's element by the tag the entry carries, and so does a container of the catalog making its children, so neither ever sees the tag the catalog gave. An entry of the basic catalog the host lends keeps its tag, and an entry drawn in React is left as it is. Every own entry is checked before any is defined: a class already defined, a build's tag already taken, two classes giving one tag, one class under two given tags, a given tag that isn't a valid custom element name, or an entry the tag can't be written on fails the whole build, nothing defined, the reason naming every fault by the entry's name. A catalog that defines its own entry's element is caught here, at the client's load, even alone on the page. An element that a library bundled in the build defines for itself, like Primer's `live-region`, is outside this: it stays page-wide.

**The Provider.** A catalog brings at most one `Provider`, its whole way into the page. GitHub's wraps its surfaces in a `github-catalog-scope` element with Primer's `ThemeProvider` and `BaseStyles`, and loads Primer's light and dark tokens and its own three sheets lazily. `SurfaceFrame`, in `CatalogContext.tsx`, wraps each surface in its own catalog's Provider and nothing else, and a component of another catalog inside it is framed in that catalog's Provider (`catalogFrame.tsx`); the client registers nothing at the app root for any vendor. [`client.md`](client.md#many-design-systems-on-one-page) explains how the fragment boundary and the collision detector keep catalogs' CSS apart.

**The catalog gate** (`catalogGate.ts`) sits in front of each answer's turn runner. A batch whose catalogs are all held passes straight through. A batch that names a catalog not held, where it creates a surface, in a component's `@catalogId` or in a function call, is held, with everything after it in that answer, in order, until the load settles, so the turn runner itself stays synchronous.

**Bounded asks.** Through a dev tunnel, a request sometimes gets no answer at all, not even an error. A stylesheet's `<link>` then fires neither `load` nor `error`, the entry's `Promise.all` never settles, and the slot would say "Loading…" for good. So every request of a load is bounded, and asked once more:

| Request | No answer in | Asked again as | Then |
| --- | --- | --- | --- |
| the table, `catalogs.json` | 10 s | the same URL, past the cache | the load fails |
| the descriptor, `artifact.json` | 10 s | the same URL, past the cache | the load fails |
| a stylesheet | 10 s | `…css?attempt=2`, a fresh `<link>` in the first one's place | the load fails |
| the entry, `index.js` | 30 s | `index.js?attempt=N` | the load fails |

Two browser behaviours shape the third column:

- **The browser holds a second request for a URL behind a first one still unanswered**, so asking the same URL again through its cache never leaves the page. The JSON reads go past the cache (`cache: 'no-store'`), and a stylesheet's second ask goes under a URL of its own.
- **The browser keeps a module whose evaluation failed** and answers its URL with the same failure. So from its second import on, the entry goes under a fresh `?attempt=N`, counted per catalog for the session. That's also what lets a Retry after a failed load really load again.

**A load that fails.** The gate drops the fragment's messages, and the answer reports a **catalog load failure** to the orchestrator: A2UI's generic renderer error, with the code `CATALOG_LOAD_FAILED` and the catalog that failed, sent on a stream beside the turn. The orchestrator fails the slot with the `load` cause: "Something went wrong loading this.", with Retry. The id rides on the slot and is never shown.

**What the client advertises.** The client's own messages to the orchestrator always carry the basic and the shell catalog as its supported catalogs, whatever it has loaded, since the orchestrator paints only the shell's surfaces. What each app may paint in is the orchestrator's to say.

### Uninstall and install-over with answers open

| Change | The registry | An answer already drawn | The next paint |
| --- | --- | --- | --- |
| Uninstall | the record goes; each artifact goes once no record names it | keeps what it drew | a dispatch to the app fails `uninstalled`: "This app isn't installed anymore.", with Retry |
| Install-over, same catalog, a new hash | the row moves to the new artifact; the old one's files go | keeps what it drew | a surface on screen keeps the build it was drawn in; the next paint, on any canvas, is drawn in the new one, with no reload |
| Install-over, a new catalog id | the old id's row goes, the new id's comes | keeps what it drew | the new catalog loads as the paint arrives, with no reload |

**Retry sends again what failed.** Say an answer drawn before GitHub was uninstalled is still open, and you click a pull request in GitHub's slot. The click fails `uninstalled`. GitHub is installed again, and you press Retry on its slot. Retry sends the click again, so the slot shows the pull request it opened, not GitHub's list from the plan. The orchestrator keeps a click that failed on its slot (`failedPress` in `composition/state.ts`) until a click or a Retry there completes. A slot whose question's dispatch failed retries the plan's request, and so does a slot whose kept click was made on a surface drawn in a catalog an update has since dropped: the app paints afresh in what it now holds ([`store-loop.md`](store-loop.md)).

### Dev harness: the launcher and the snapshot

**The launcher** (`scripts/dev-agents.mjs`) installs through the same operation as the command. Its roster, `scripts/dev-roster.mjs`, names each app it starts from the apps checkout, each on the port its agent listens on by default. An app's tier is the group folder it sits in; an app at the top of the checkout is in `default`, or in `travel`, the apps that answer a travel question together:

| App id | Folder | Tier | Port |
| --- | --- | --- | --- |
| `github` | `github` | default | 11001 |
| `gmail` | `gmail` | default | 11002 |
| `calendar` | `calendar` | default | 11003 |
| `circleci` | `circleci` | default | 11004 |
| `linear` | `linear` | default | 11005 |
| `shop-a` | `mocks/shop-a` | mocks | 12001 |
| `shop-b` | `mocks/shop-b` | mocks | 12002 |
| `shop-c` | `mocks/shop-c` | mocks | 12003 |
| `weather` | `long-tail/weather` | long-tail | 13001 |
| `books` | `long-tail/books` | long-tail | 13002 |
| `rates` | `rates` | travel | 11007 |
| `holidays` | `holidays` | travel | 11008 |
| `places` | `places` | travel | 11009 |

`pnpm dev:all` starts the default tier's agents and the platform. It builds each app's catalog package in the checkout, packs it in memory with Stellify's programmatic API (`stellify()`, then `artifactFiles()`), and installs each app once the orchestrator and the app's own card both answer, printing the install's line. Then it uninstalls every roster app it didn't launch, one installed by hand included, and leaves alone any app the roster doesn't name. An app that fails to build, pack, come up or install is named with its reason and left out; the rest run. `--tier mocks` runs the three mock shops instead, `--tier long-tail` runs Weathervane and Shelfmark and `--tier travel` runs Florin, Redletter and Gazetteer, two tiers no launch runs unless it names them, several tiers join by commas, `--only` narrows a launch to the apps it names, and `--no-install` starts the agents and nothing else, for installing by hand with the command.

**An app built without the agent kit.** The ten kit apps' entries say nothing of how they start: each runs the kit's command, `KIT_START` in `scripts/launch-plan.mjs`, `uv run python -m app --mode {mode} --host {host} --port {port}`. Shop C, in Go, Weathervane, on LangGraph, and Shelfmark, on Genkit, carry a `start` of their own, the command as data with the same slots, so the launcher holds no code for a language or an agent framework and the agents hold nothing written for it:

```js
// scripts/dev-roster.mjs, Shop C's entry (its preview command left out)
{
  id: 'shop-c', folder: 'mocks/shop-c', tier: 'mocks', port: 12003,
  start: {
    command: ['go', 'run', '.', '--host', '{host}', '--port', '{port}'],
    publicUrl: ['--public-url', '{publicUrl}'],   // added when A2UIVERSE_PUBLIC_URL is set
    stateDir: ['--state-dir', '{stateDir}'],       // added under --agent-state
  },
  store: {dir: 'agent/.state', keys: ['card-key.pem', 'id-token-key.pem'], signIn: 'signin.json'},
}
```

The launch's mode fills `{mode}`, which only the kit's command has: Shop C runs the same under every mode, and Weathervane and Shelfmark, whose entries say `alwaysLive`, call Claude on every question, so the launch line and the listing say so beside the kit apps' mode. A catalog is apart from how an app starts. A kit app's package is `<id>-catalog`; another app's is the one its `catalog` names, `books-catalog` for Shelfmark, and Shop C and Weathervane name none, so each is installed from its card URL with an empty list of catalogs, as the command installs one by hand. Each agent runs in a process group of its own, which stopping the launcher signals whole: `go run` keeps the store it compiled running when only `go` is signalled. An app whose toolchain is missing fails to start and is named and left out like any other. `--agent-state <dir>` starts each agent with `--state-dir <dir>/<app>`, so every agent keeps its sign-in store in that folder instead of in its own checkout; the client's live sign-in test passes a scratch folder it clears at its start, and the checkout's stores are never written. With `A2UIVERSE_PUBLIC_URL` set, a pattern with a `{port}` slot such as a tunnel address, the launcher gives each agent its `--public-url`: where the browser reaches its sign-in pages, its card and the rest staying on `localhost`. `--publish` sends every roster app through the marketplace instead — claimed, previewed where its card requires sign-in, published, and installed by id ([`marketplace.md`](marketplace.md#dev-harness-the-launcher-under---publish)). The orchestrator knows nothing about the apps checkout: only the launcher reads it.

**The registry snapshot** (`packages/registry-snapshot`) is the table and the packed artifacts of all ten catalog packages, for the tests and for replays with no orchestrator:

- `appsCheckout` in its `package.json` pins one commit of the apps repo and names the ten catalog packages' folders in it. Its build fetches that commit into `.checkout/<commit>` and installs it once, by the apps repo's own lockfile, which builds the ten. `pnpm install` here never reaches the apps repo.
- `generate.mjs` packs each with Stellify where the checkout holds it, names it with `artifactIdOf`, and writes `dist/registry/catalogs.json` and `dist/registry/artifacts/<id>/`: the layout of the orchestrator's read routes, without `apps.json`. It's git-ignored and never committed.
- Beside them, outside the table, it packs Shop A's second build and the tag fixture, a catalog of plain `HTMLElement` entries in this repo, at two builds and under a second catalog id that gives the same tags.
- The client's vitest suite loads it through the real loader, from disk. `preview:snapshot` builds the client against its own origin and serves the snapshot under `/registry`, which Playwright and offline replays read.

**No runtime code names an app.** `scripts/no-app-named.test.mjs`, part of `pnpm verify`, searches the runtime source of the client, the orchestrator and the shell catalog for every roster app's id, catalog package name and catalog id, comments and tests aside. Three paths may name one, and each must still hold a naming, so a stale entry fails: the replays' recorded fixtures, and the Planner's and the Synthesizer's worked examples.

## When things go wrong

| What happened | What you see |
| --- | --- |
| Stellify finds a problem | `file: reason`, one line each, then "N findings; nothing written"; exit 1 |
| Install fails any check | Nothing changes. Every finding is answered at once, `422`; the command prints `refused github:` and each finding, and exits 1 |
| The card can't be fetched at install | Refused: `the card at … could not be fetched: …` |
| The card was fetched and doesn't read | Refused: `the card at … could not be read: …`, ending in the A2A SDK's own message, or in `not an agent card: no name` |
| The card lists no interface the platform speaks | Refused under the `no-interface` cause, with one finding: `the card lists no interface A2UIVerse speaks: it lists …; A2UIVerse speaks JSONRPC, HTTP+JSON and GRPC at A2A 0.3 and 1.x` |
| The card is signed and none of its signatures passes | Refused under the `unconfirmed` cause, with one finding: `the card at … could not be confirmed: the card's signature did not pass: …` |
| No write token, or the wrong one | `401`; the command names the state directory it read the token from |
| A browser write from an origin outside the list, or not JSON | `403` or `415`; nothing changes |
| The registry on disk is damaged | The orchestrator doesn't start; the error names the file and the problem |
| An agent is down at startup | It stays installed and can't be routed to until a check reaches a card that reads; the boot log names it |
| An app paints outside its entitlement | The paint is dropped; the slot fails with the `catalog` cause, no Retry |
| A question or a click reaches an app uninstalled since | The slot fails with the `uninstalled` cause, with Retry |
| A question or a click reaches an app whose card lists no interface the platform speaks | The slot fails with the `interface` cause, "This app now connects in a way A2UIVerse can't use.", with Retry |
| A question or a click reaches an app whose live card was last fetched signed and refused | The slot fails with the `unconfirmed` cause, "This app's details couldn't be confirmed, so it isn't shown.", with Retry, which fetches the live card again first |
| The client can't load a catalog: the table or the artifact unanswered twice, an interface it doesn't lend, missing exports, another catalog id, an entry that throws, a fault among the build's own custom elements | The slot fails with the `load` cause, "Something went wrong loading this.", with Retry |

## Design decisions

| Decision | What it buys | What it costs |
| --- | --- | --- |
| **The card is the app** | Any A2A agent that paints A2UI installs by describing itself; nothing A2UIVerse-specific is asked of it | The platform knows nothing about an app that its card doesn't say |
| **A catalog is its own unit, joined by its id** | Several apps share one catalog; one app paints in several | A table to keep, and a rule for who may change a shared row |
| **No vendor catalog compiled into the client** | Installing an app needs no client build, and no client code names an app | Every vendor catalog is a network load, on every page |
| **A host-module interface** | One React and one A2UI runtime on the page; an artifact carries only its own code | The interface is a contract: lending one more module is a new version |
| **Imports rewritten in the bundle, never the source** | A vendor writes React and CSS as usual, with no wrapper and no config | The code that runs is a rewrite of what the vendor tested |
| **Stylesheets started together, awaited once** | GitHub's 82 sheets cost the slowest sheet, not their sum; no fragment paints before its styles apply | The entry waits for every sheet it reaches, a Provider's lazy ones and ones no paint uses among them |
| **An artifact is files under its descriptor's hash** | Immutable content: one id checks every file, and a static server can serve it | Any byte changes the id, so a rebuild against a dependency at another path is another artifact |
| **Install refuses the whole app, every finding at once** | An app is never half installed; the publisher sees every problem in one go | One bad file keeps out the whole app |
| **The gate is static** | Nothing of a vendor's runs on the orchestrator | What only running code shows waits for the client's load |
| **One writer, through operations over HTTP** | The command, the launcher and the trusted page all take one path | Writes need the token, which only the machine can read |
| **The registry is files, every write a rename** | Nothing to run beside the orchestrator; a crash leaves the old state or the new | One orchestrator per state directory |
| **One build per catalog id; a new build moves the row and the other apps follow, checked as an additive evolution** | Install is one operation on every path; a shared catalog upgrades in one install, and nothing another app renders in is removed or retyped under it | A hand install can move the build another hand-installed app renders in; the summary names it |
| **The record keeps where its install came by** | Only an app from the marketplace is ever moved by the index; a pack handed from disk stays where the operator put it | A local-pack app on a shared row holds back the automatic update of the apps sharing it |
| **Entitlement checked at the hub** | No app paints in another's catalog, whatever the client advertised | One check per relayed event |
| **A paint drawn in the build the registry holds when it arrives, each build's stylesheets scoped to its own surfaces** | Nothing on screen changes its look when an update moves the catalog, and the next paint takes the new build on any canvas with no reload; no catalog's sheet styles another's | Every artifact sheet is read as text and adopted; a rule a sheet aims at the whole page reaches only its own surfaces; an `@import` inside a sheet is not followed, an adopted sheet having none, so Stellify refuses one at pack |
| **The client names each build's tags** | Two builds of one catalog, and two catalogs giving one tag, draw side by side on one page | A catalog's styles and code never name the tag it gave: it selects its elements by `:host`, a class or an attribute, and makes them by the tag their entry carries |
| **Every request of a load bounded, then asked once more** | A request nothing answers fails its slot, with Retry, rather than leaving it loading for good | A load through a very slow link can fail where waiting longer would have worked |
| **Retry sends again what failed** | Retry after a failed click shows what the click opened | A slot keeps the failed click until something there completes; a click made on a surface whose catalog an update dropped is not sent again |

## Known limits

- **One package packs to one artifact only within one install layout.** esbuild writes each bundled module's path from the package into the entry, in a comment over the module and as the key of a CommonJS module's wrapper. Pack a catalog where its dependencies sit at other paths than an apps checkout's, and the same source gives another `index.js`, so another id. The registry snapshot packs in an apps checkout, so its seven artifacts are the publisher's, hash for hash. Two installs may also resolve different versions of a dependency.
- **GitHub waits for 82 stylesheets before its first paint**, sheets for components the paint doesn't use among them: through the tunnel, about 80 requests. The artifact carries 99 sheets, and its entry loads 82 of them; 17 are copied and never loaded.
- **Catalog version skew.** A surface already on screen keeps the build it was drawn in after an install-over; the next paint, on any canvas, is drawn in the new one, so one page can show both builds side by side. An agent restarted with a new catalog id before it's installed over is refused at the hub with the `catalog` cause until it is. After an update to a new catalog id, the old and the new can both be on one page.
- **A hand install can move a shared row.** Two apps installed from local packs on one catalog id: installing a new build for one moves the other with it. The summary names it, and the additive check keeps what it renders in; between publishers, the marketplace's owner-only rule is the protection.
- **A library's own custom elements are page-wide.** An element a library bundled in a build defines for itself when its module loads, unless the name is taken, keeps the name the library gives it: two builds bundling such a library share the element of the one loaded first.
- **Through the tunnel, a reload loads every artifact again.** The tunnel adds its own `Cache-Control: no-cache,no-store` beside the orchestrator's `immutable`, so the browser keeps no artifact across reloads there. Within a page, each is loaded once.

## Trying it without a model

Installing needs no model. Questions do, since the Planner is a model call, but a replay draws an app's paint with none.

- **Install by hand.** Start the deterministic apps and the platform without installing anything, on a fresh state directory for an empty registry: `STATE_DIR=.state-fresh pnpm dev:all --no-install`, and the same `STATE_DIR` for the command, which resolves it against `apps/orchestrator` as the orchestrator does. Copying the old state directory's `models/` in skips the embedding model's download. Then pack and install as in [One app, end to end](#one-app-end-to-end), `registry list` to see it, and `curl http://localhost:10001/registry/catalogs.json` for the table. Open the client and its network panel: the table, `artifact.json`, `index.js` and the stylesheets go by as the preload runs.
- **Install over, and uninstall.** Pack again after a change to the catalog and install again over it to see `updated` and the new hash; install the same pack again to see `reinstalled … nothing changed`; `registry uninstall github` and watch `artifacts/` empty.
- **Install from the marketplace.** With the marketplace running and the roster published, `registry install github` with no card URL installs by id, `registry list` shows its source as `marketplace`, and `registry updates` prints each app's state; [`marketplace.md`](marketplace.md#trying-it-without-a-model) walks the whole path.
- **Replay GitHub.** `?beat=1` replays GitHub's pull request list through the canvas, drawn in the catalog the loader loaded, from the live orchestrator's registry or, with `preview:snapshot`, from the snapshot.
- **The tests.** Stellify's (`pnpm --filter @a2uiverse/stellify test`) pack a small fixture catalog, `test/fixtures/star-catalog`, with a Provider, a lazy stylesheet, a font, an import from the basic catalog and a dependency that imports `react-dom/client`: both rewrites, every check, and the same bytes from two places. The orchestrator's `test/registry.test.ts`, `registryApi.test.ts` and `registryCommand.test.ts` install, refuse, install over and uninstall with no network. The client's `src/catalogs/loader.test.ts` loads every snapshot artifact through the real loader, and plays unanswered requests against the bounds; `buildTags.test.ts` fails a build for each fault of its own elements, nothing defined; `universalCatalog.test.tsx` draws the tag fixture's builds. `?beat=tag-builds:<first>:<second>:<twin>` on `preview:snapshot`, the three builds named in the snapshot's `tag-builds.json`, draws them on one canvas.

## Where the code is

| Concern | Where |
| --- | --- |
| The contracts, as JSON | `packages/sdk/contracts/catalog.json`, `packages/sdk/contracts/catalog-artifact.schema.json` |
| The contracts' checks | `packages/sdk/js/src/catalog.ts` (host interface, coverage, entitlement, app id), `packages/sdk/js/src/artifact.ts` (descriptor, hashes, files, schema) |
| Packing | `packages/stellify/src/` (`pack.ts`, `bundle.ts`, `layout.ts`, `stylesheets.ts`, `config.ts`, `manifest.ts`, `write.ts`, `cli.ts`) |
| Install, uninstall, the summary | `apps/orchestrator/src/registry/registry.ts` |
| Install by id, the marketplace client, the update check | `apps/orchestrator/src/registry/registry.ts` (`installFromMarketplace`), `marketplace.ts`, `updates.ts` |
| The card: its reading, the fetch of the live card, the interface taken, when two cards are the same | `packages/card/src/` (see [`card.md`](card.md)) |
| The static gate over one artifact, shared with the marketplace | `packages/sdk/js/src/gate.ts` |
| What a build may change, and the rows let go | `packages/sdk/js/src/evolution.ts`, `retirement.ts` |
| Storage, routes, token, command | `apps/orchestrator/src/registry/store.ts`, `api.ts`, `token.ts`, `command.ts`, `cli.ts`, `types.ts`; who may write, `apps/orchestrator/src/writeGuard.ts` |
| Routing an installed app | `packages/embedder/src/corpus.ts`, `apps/orchestrator/src/router/router.ts`, `planner/platformReaders.ts` |
| Entitlement at the hub | `apps/orchestrator/src/agentsPool/agentsPool.ts` |
| A failed click kept for Retry; the `load` cause | `apps/orchestrator/src/composition/state.ts`, `executor.ts` |
| Host interface and loading | `apps/client/src/catalogs/host.ts`, `loader.ts`, `paintBuilds.ts`, `clientCatalogs.ts`, `CatalogContext.tsx`, `apps/client/src/orchestratorApi.ts` |
| The build's tags | `apps/client/src/catalogs/buildTags.ts` |
| Holding a paint, reporting a load failure | `apps/client/src/catalogs/catalogGate.ts`, `apps/client/src/canvas/canvasRuntime.ts` |
| The launcher | `scripts/dev-agents.mjs`, `dev-roster.mjs`, `launch-plan.mjs`, `launch-registry.mjs` |
| The registry snapshot | `packages/registry-snapshot/scripts/generate.mjs`, `apps/client/tests/snapshot.ts`; the tag fixture, `packages/registry-snapshot/fixtures/tag-catalog/` |
| No runtime code names an app | `scripts/no-app-named.test.mjs` |

## Words used in this guide

| Word | Meaning |
| --- | --- |
| **App** | An A2A agent that paints A2UI, described by its agent card and nothing else |
| **Agent card** | The JSON an A2A agent serves about itself: name, description, skills, URL, the catalogs it paints in |
| **App id** | The platform's name for an installed app, given at install: a slug, `shell` reserved |
| **Catalog** | An A2UI component vocabulary: its schema, `catalog.json`, and its React implementation |
| **Catalog id** | The id a catalog's schema carries; what the card, the table and a paint name it by |
| **Catalog artifact** | A catalog packed for runtime loading: a descriptor, the schema, one ES module, its stylesheets and fonts |
| **Descriptor** | An artifact's `artifact.json`: its catalog id, entry, schema, host interface, and every file's hash |
| **Artifact id** | The hash of an artifact's descriptor, spelled URL-safe; it covers every file |
| **Catalog table** | Each catalog id and where it comes from: the client itself, or an installed artifact |
| **Stellify** | The pack tool: turns a built catalog package into a catalog artifact |
| **Host-module interface** | The object on the page an artifact reads React, the A2UI runtime and zod from, and loads its stylesheets through |
| **Registry** | The installed apps and the catalog table, the orchestrator's persisted state |
| **Install-over** | An install of an app id already installed, replacing its card, artifacts and entitlement |
| **Install by id** | An install with the app id alone, the card URL and the artifacts resolved through the marketplace |
| **Source** | On a record, where its last install came by: `local`, a pack from disk, or `marketplace` |
| **Build** | One artifact for a catalog id; a new one moves the row, and every app naming the id follows |
| **Update state** | One of eight per installed app, computed from the record, the marketplace's entry and the live card |
| **Coverage** | Every catalog a card declares is handed or public, and every artifact handed is declared |
| **Static gate** | Install's checks over an artifact's files, with nothing run |
| **Entitlement** | The catalogs an app may paint in: those handed at its install, plus the basic catalog |
| **Write token** | The secret the write operations need, written into the state directory at every startup |
| **Catalog loader** | The client's reader of the table, turning each artifact into a catalog the processors use |
| **Preload** | The loader loading every artifact the table lists, in the background from boot |
| **Catalog gate** | The holder in front of an answer's turn runner: a paint waits there while its catalog loads |
| **Catalog load failure** | The client's report that a catalog couldn't load, which fails the slot with the `load` cause |
| **Launcher** | The dev script that starts the apps and installs them through the same operation as the command |
| **Registry snapshot** | The table and the ten packed artifacts at one pinned commit of the apps repo, for tests and replays |
