# @a2uiverse/stellify

_Stellify: to turn into a star._ Stellify packs your A2UI catalog package into the **catalog artifact** A2UIVerse installs, and takes your app to the **marketplace**: claim a name, preview, publish. One dev dependency, zero configuration for a package laid out like the ones in [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps). It reads your built code and never edits it.

## Install

In your catalog package, as a git dependency pinned to a commit of this repo:

```json
"devDependencies": {
  "@a2uiverse/stellify": "github:retz8/a2uiverse#<commit>&path:packages/stellify"
}
```

## Quick start

```bash
pnpm build                                                   # Stellify bundles the built entry, not the source
stellify pack                                                # → dist/artifact/
stellify claim acme --marketplace http://localhost:10002     # once per machine; the token stays in your home directory
stellify publish shop http://localhost:12001/.well-known/agent-card.json dist/artifact
#   published shop · card 0.1.0 · catalog sha256-1E-0aZuq…
```

Your agent must be running: the marketplace fetches its live card and asks it its first screen before listing it. Then anyone can install your app by its id alone.

**If your card requires sign-in**, the marketplace can't try your agent itself. Capture the first screen on your machine, with a credential of your own, and hand it to publish:

```bash
STELLIFY_CREDENTIAL=<your token> stellify preview shop http://localhost:12001/.well-known/agent-card.json dist/artifact
stellify publish shop http://localhost:12001/.well-known/agent-card.json dist/artifact --preview preview.json
```

## Commands

| Command                                                                     | What it does                                                                                                          |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `stellify check`                                                            | Runs the whole pack in memory plus the registry's install checks, writes nothing. Green here means the gate passes    |
| `stellify pack [--out <dir>]`                                               | Writes the artifact folder, `dist/artifact/` by default                                                               |
| `stellify claim <name> --marketplace <url> [--replace]`                     | Claims your publisher name once; keeps the token and the address in your publisher file                               |
| `stellify preview <app-id> <card-url> [<artifact-dir>…] [--out <file>]`     | Asks your running agent its first screen and writes `preview.json`; required for a card that needs sign-in            |
| `stellify publish <app-id> <card-url> [<artifact-dir>…] [--preview <file>]` | Publishes: the marketplace fetches your live card, checks the folders, tries the agent, lists the app                 |
| `stellify unpublish <app-id>`                                               | Takes the app off the index; registries that installed it keep it, and the names stay yours                           |
| `stellify list`                                                             | What you've published: each app's id, card version, catalogs at their builds, retired lines, and what the Store lacks |

Common to every command: findings print one per line and exit 1; a usage error exits 2; `--json` prints a machine-readable result on stdout. Every command that reaches the marketplace first prints, to stderr, one notice per app of yours that is **ahead of the Store** — a live card declaring a catalog the Store has no artifact for, or a version it doesn't know:

```
notice: shop is ahead of the Store: its card declares catalog https://…/shop/catalog.json the Store has no artifact for, and version 0.2.0 the Store does not know; publish it
```

## Packing

`pack` bundles your built entry, every stylesheet it reaches with their fonts and icons, and your catalog schema into one folder with a descriptor listing every file and its hash. That folder is what the registry installs and what you publish.

- **Zero configuration** when the built entry is what `exports["."]` names and the schema is at `catalogs/v1.0/catalog.json`. Anything else is a four-field `stellify.config.ts`, every field optional:

  ```ts
  import {defineConfig} from '@a2uiverse/stellify';

  export default defineConfig({
    entry: 'lib/index.js', // default: what exports["."] names, else main
    schema: 'schema/catalog.json', // default: catalogs/v1.0/catalog.json
    catalogId: 'https://example.com/star/catalog.json', // must equal the schema's
    outDir: 'build/artifact', // default: dist/artifact; relative to the package
  });
  ```

  Keep it a plain object: one that reads the environment or the clock makes your artifact differ from run to run. `--out` is relative to the working directory.

- **Your source stays yours.** Import React, `@a2ui/react` and your CSS as you always do. Stellify rewrites those imports in the bundle, not in your files: the host packages become reads from the client's shared copies, and each stylesheet import becomes a load the client performs.
- **A catalog of custom elements** follows the [guide to universal components](https://github.com/a2ui-project/a2ui/blob/642b3e0be/docs/site/src/content/docs/guides/authoring-universal-components.mdx), its section on writing one without Lit, as Florin (Angular), Redletter (Svelte) and Gazetteer (Vue) in `a2uiverse-apps` do: each element binds from the `node` the renderer gives it, subscribing to `node.props` with `effect` and `getValue`, and a container makes each child by the tag its entry carries and gives it its `node`. Import every name the guide takes from the root of `@a2ui/web_core`, from `@a2ui/web_core/universal` or from `@a2ui/web_core/universal/host` from `@a2ui/web_core/v1_0`, which the client lends; an import from the others is refused, and `dispatchA2uiElementConnected`, which 0.18.0 exports from `universal` and `universal/host` alone, is left out. Each entry gives an element class and a tag and defines nothing: the client defines it under a tag of the build's own and writes that tag on the entry. Make an element by the tag its entry carries, and style it by `:host`, a class or an attribute, never by the tag you gave.
- **Your stylesheets land on your frame**, the nearest ancestor of what your catalog draws that carries `data-catalog-build`. A rule aimed at `:root`, `html` or `body`, at the top of a sheet or inside `@layer`, `@media` or `@supports`, lands on that frame, and one asking state of the document, such as `:root.dark`, holds when the frame carries it. A box property aimed at the document, a margin, a height or a page background, does nothing there, since the frame has no box. Your catalog may mark its own frame with classes and attributes of its own: Florin puts `dark` on its frame while the operating system is set to dark. A catalog whose elements each draw in a shadow root of their own carries their styles there and ships no stylesheet.
- **Same input, same bytes.** The same package tree with the same installed dependencies and the same Stellify version packs to the same artifact, hash for hash, wherever the package sits. Two installs can still differ: esbuild writes each bundled module's path into the entry, so a dependency at another path or version changes `index.js`.

**What it checks**, every failure reported together as `file: reason`:

1. The config has only known keys, and its `catalogId` matches the schema's.
2. `package.json` has a name and a version and names a built entry that exists and bundles. An import of a host package the client doesn't lend is refused, with the list of what it does lend: `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `zod`, `@a2ui/react`, `@a2ui/web_core/v1_0`, `@a2ui/web_core/catalogs/basic/v1`. So is a name one of those doesn't export as the client lends it, imported by name or read through `import * as`: `"basicCatalog" is not exported by "@a2ui/react" as the host lends it, at host interface 0.18.0-v1.0`.
3. Every stylesheet reached, and every `url()` inside it, resolves to a file inside your package or one of its dependencies. An `@import` is refused, since the client doesn't follow one: import that stylesheet from your code instead.
4. The entry exports `CATALOG`.
5. The schema parses, has a `catalogId` the descriptor carries, and is a catalog for A2UI v1.0: it declares `protocolVersion: "1.0"`, loads at v1.0, each component compiles against v1.0's common types, and it passes v1.0's catalog definition.
6. The descriptor is well formed, names the host-module interface the client lends (`0.18.0-v1.0`), and lists every file with its hash.

Stellify runs none of your code: exports are read from the bundle, the id from the schema file. Whether `CATALOG.id` agrees is the client's check when it loads the artifact. `check` passing means the registry's gate will pass; the install can still refuse the app for what lies outside the artifact, such as a card that doesn't name the catalog.

## Publishing

**Your publisher name.** A publisher is a name plus a secret. `claim` registers the name against the marketplace, which mints a token and returns it once; Stellify keeps it, with the marketplace's address, in `publisher.json` under `stellify` in your XDG configuration directory (`~/.config` unless `XDG_CONFIG_HOME` says otherwise; `STELLIFY_HOME=<dir>` keeps it elsewhere), readable by you alone. One publisher per machine: a second `claim` refuses while the file holds one, and `--replace` claims another name, forgetting the kept token. The token is never printed; read the file for a copy. A lost token is a lost name — there's no recovery.

**`publish`** takes what the orchestrator's `registry install` takes: your app id, your agent's card URL, and the folders `pack` wrote, one per catalog your card declares. It never packs. The card URL goes on every publish, because the marketplace fetches your live card and publishes what it says; a catalog the marketplace already holds for you needn't be handed again, so a publish that changes the card alone hands nothing. It prints the marketplace's answer as `registry install` prints the registry's — a summary line, then each note as `note: …` — or `refused <app-id>:` with every finding indented, in the marketplace's words. A `401` means the token on this machine isn't one this marketplace knows: the name was claimed elsewhere, or the marketplace was reset; claim again with `--replace`.

**`preview`** is required for a card that requires sign-in, and a useful look at your Store listing for any card. It fetches your live card and reads it as the marketplace will, whether it is written for A2A 0.3 or 1.0, a signed card checked as the marketplace checks it (a pass is a note, `the card's signature passed: key "…" (ES256) in the key set at …`, and a card none of whose signatures passes stops `preview` with `the card at … could not be confirmed:` and why), picks the header your credential rides in from the card's sign-in requirements and schemes exactly as the orchestrator will after install — a bearer `Authorization` header for OAuth (the authorization-code flow or the device-code flow), OpenID Connect and a bearer token, the named header for an API key; where a card offers OAuth by redirect and by device code, the redirect first, as the orchestrator does — and sends your agent the request the marketplace sends: its first skill's first example, else "Hello! Show me what you can do.", advertising your catalogs plus the basic catalog, as the orchestrator will. It checks the paint as the marketplace will — every message stamped `1.0`, a surface created, every surface in a catalog your card declares, each tree valid against its schema, no credential input — and writes `preview.json` (`--out` elsewhere) holding the paint as that check judged it, each surface's tree as it stood when the answer ended, printing the card version, the surfaces painted and the file. The credential comes from `STELLIFY_CREDENTIAL`. For a card that needs no sign-in it sends none (a set credential is noted and ignored), still writes the document so you see the screen, and the marketplace captures that app's preview itself at publish, refusing a handed one. Where your live card requires sign-in and says your agent serves an extended card, `preview` asks your agent, with your credential, for the card it serves your account, as the orchestrator asks for a person's, reads it and checks its signature, and sends its request over that card's interfaces: a note says the card was read, another names each sign-in scheme, scope or catalog id it carries that your live card lacks, which A2UIVerse never uses, and one says when your agent served none and the preview went ahead on the live card. A card of your account's that lists no interface A2UIVerse speaks stops `preview` with `your account's card lists no interface A2UIVerse speaks: …`. Each folder you hand goes through the registry's gate first, so a folder that would fail at publish fails here. A catalog your card declares that you didn't hand — one the marketplace already holds for you — has its schema fetched from the marketplace; a marketplace that can't be reached is a note, and the run goes on. A catalog the marketplace holds at a build packed for another host-module interface is not fetched, and a note says so: publish takes a new build of it. Timeouts, the marketplace's own: `A2UIVERSE_CARD_TIMEOUT_SECONDS` (10) for the card, `A2UIVERSE_SMOKE_TIMEOUT_SECONDS` (60) for your agent's answer.

Three findings stop `preview` before anything is sent to your agent, and the marketplace refuses a publish with the same words:

1. A card that declares A2UI and not v1.0, alone, whatever else it carries: `the card declares A2UI v0.8 and v0.9, which A2UIVerse no longer supports: A2UIVerse speaks A2UI v1.0`. A card declaring only a newer version reads `which is newer than this A2UIVerse supports`, and one declaring an older and a newer version names the newer. A card with no A2UI entry paints in the basic catalog.
2. A card that cannot be read: `the card at <card URL> could not be read:` followed by the reason. A thing that is not a card reads `not an agent card`, or `not an agent card: no name`; a card the A2A SDK (`@a2a-js/sdk`) refuses reads in the A2A SDK's own words.
3. A card listing no interface A2UIVerse speaks, naming what the card lists and what A2UIVerse speaks: `the card lists no interface A2UIVerse speaks: it lists ACME-RPC at A2A 1.0; A2UIVerse speaks JSONRPC, HTTP+JSON and GRPC at A2A 0.3 and 1.x`. A card that lists none at all reads `the card lists no interface`. The request goes to the first interface in your card's order that A2UIVerse speaks and reaches, as publish sends it: an interface no connection could be opened to within 10 s, one that answers it does not serve the request, or a gRPC one your key's header cannot ride on is passed over, each a `note:` on your terminal, and when none is reached the one finding names each interface and why.

An answer stamped anything but `1.0` is one finding per stamp, quoting it: `the answer is stamped A2UI "v0.9", an older version A2UIVerse no longer supports: A2UIVerse reads only what is stamped "1.0"`. An answer in v0.8, whose messages carry no version, paints nothing.

**From A2UIVerse's Publish.** If you run A2UIVerse, you can publish from Publish, on the page over its canvas, instead of this command line: claim a name there, or sign in with the name and the token from your publisher file, then hand it the folders `pack` wrote and the file `preview` captured. Packing and the preview stay here, on your terminal.

**`--json`** prints, per command: `claim` the name, the address and the path; `preview` the document; `publish` and `unpublish` the marketplace's response body as it came; `list` the apps.

## From code

```ts
import {stellify, writeArtifact, artifactFiles} from '@a2uiverse/stellify';

const result = await stellify('path/to/catalog-package');
if (result.findings.length === 0) await writeArtifact(result);
```

`stellify()` returns the artifact in memory — `descriptor`, `files` (a sorted `Map` of artifact path to bytes) and `findings` — and never throws on a refusal. `writeArtifact()` is the one thing that touches disk; it empties the output folder first. `artifactFiles()` gives the same files without touching disk, `artifact.json` among them: what you hand an install request, or `publish`.

The marketplace verbs are functions too, each taking the address and the token explicitly — never reading the publisher file — and each returning the marketplace's answer or its findings:

```ts
import {claim, listPublished, preview, publish, unpublish} from '@a2uiverse/stellify';

const claimed = await claim({marketplace, name: 'acme'}); // {ok, publisher, token} — keep the token
const captured = await preview({
  appId,
  cardUrl,
  catalogs: [files],
  credential,
  marketplace,
  publisher,
});
const published = await publish({
  marketplace,
  token,
  appId,
  cardUrl,
  catalogs: [files],
  preview: captured.document,
});
await unpublish({marketplace, token, appId});
const mine = await listPublished({marketplace, publisher: 'acme'}); // {ok, apps, notices}
```

`catalogs` are the maps `artifactFiles()` returns. `preview` returns the document, whether the card requires sign-in, the findings, the notices and the notes; `publish` the summary and the notes, or the findings with the marketplace's status. The launcher in this repo publishes the dev roster this way, with a token of its own.

<details>
<summary>What the artifact looks like</summary>

The artifact mirrors your package, so nothing inside a stylesheet is rewritten. Your own files keep their path from the package root; a dependency's go under the name its `package.json` gives, never pnpm's real path:

```
artifact.json                         the descriptor: every file below with its hash
index.js                              your whole catalog, one ES module
catalog.json                          your schema, byte for byte
dist/theme.css                        your stylesheet, at its path in the package
dist/fonts/inter.woff2                the font it references, beside it
node_modules/@primer/primitives/…     a dependency's stylesheet, under the package that owns it
```

In `index.js`, `import {useState} from 'react'` has become a read from `__a2uiverse_host__.modules["react"]`, and `import('./theme.css')` a load through `__a2uiverse_host__.loadStylesheet(new URL("dist/theme.css", import.meta.url).href)`. The stylesheets your entry imports as it evaluates start loading together, in import order, and the entry finishes once they have all loaded — the wait is the slowest sheet's, not the sum. A stylesheet your code imports only later, like a Provider's lazy theme, is loaded with them, after the entry's own, so nothing paints before its styles apply; the later import finds it loaded.

</details>

## Developing Stellify

```bash
pnpm --filter @a2uiverse/stellify build       # dist/: index.js and cli.js with the sdk, the smoke transport and the card package inlined, sharing shared.js; declarations
pnpm --filter @a2uiverse/stellify test        # vitest over the fixture catalog, a scripted agent and a scripted marketplace
```

`dist/` is committed, because a git install sees no workspace siblings. The build ships with three workspace packages inlined and needs no build step of its own: the sdk; the smoke transport ([`packages/smoke-transport`](../smoke-transport/README.md), the smoke request's transport and the dial that walks a card's interfaces, which the marketplace and the orchestrator use too); and the card package ([`packages/card`](../card/README.md), the fetch of the live card and its one reading, which every process of the platform uses). Its runtime dependencies come from npm: esbuild; the A2A SDK, `@a2a-js/sdk`, pinned at exactly `1.3.0`, and the two packages its gRPC transport imports, `@grpc/grpc-js` and `@bufbuild/protobuf`, so `preview` speaks every binding publish speaks; `jose`, at exactly `6.2.17`, which the card package's check of a signed card verifies with; and the sdk's own, `@a2ui/web_core`, zod and ajv, at the sdk's versions. A test holds each equal to the version the inlined package declares.

The A2A SDK stays outside the build until a patch to it first alters how an agent is reached. A pnpm patch reaches installs of this workspace alone, so the change that carries such a patch also moves the A2A SDK into `dist/`, and the build a vendor installs carries the patch.

`pnpm verify` at the root rebuilds `dist/` and fails on any difference. After editing `src/`, the sdk, the smoke transport or the card package, run `build` and commit the result.

The tests pack the fixture catalog in `test/fixtures` and drive the marketplace verbs against fakes, each recording what it received so the tests assert on the wire: an in-process agent on A2A 0.3 scripted per turn, the smoke transport's fake agent with Stellify's own cards and paints; the smoke transport's fake agent on A2A 1.0; and a marketplace scripted per route. The round trip against the real marketplace is run by hand, and by the launcher under `--publish`.

<details>
<summary>Where things are</summary>

| Concern                                    | File                                           |
| ------------------------------------------ | ---------------------------------------------- |
| Pipeline and checks                        | `src/pack.ts`                                  |
| Bundler and the two rewrites               | `src/bundle.ts`                                |
| Artifact paths                             | `src/layout.ts`                                |
| Stylesheet assets                          | `src/stylesheets.ts`                           |
| Config file                                | `src/config.ts`                                |
| The package's entry and name               | `src/manifest.ts`                              |
| Writer                                     | `src/write.ts`                                 |
| The publisher file                         | `src/publisher.ts`                             |
| The marketplace's routes over fetch        | `src/marketplace.ts`                           |
| claim, publish, unpublish, list            | `src/verbs.ts`                                 |
| preview                                    | `src/preview.ts`                               |
| The smoke request's transport              | `../smoke-transport/src/smokeRunner.ts`        |
| The fetch of the live card and its reading | `../card/src/liveCard.ts`, `readCard.ts`       |
| The credential's header                    | `src/credential.ts`                            |
| The notices                                | `src/notices.ts`                               |
| A packed folder read                       | `src/tree.ts`                                  |
| Command line                               | `src/cli.ts`, `src/main.ts`                    |
| The API and its types                      | `src/index.ts`, `src/types.ts`                 |
| The committed build                        | `scripts/build.mjs`                            |
| Fixture catalog and dependency             | `test/fixtures/`                               |
| The scripted agent and marketplace         | `test/fakeAgent.ts`, `test/fakeMarketplace.ts` |

</details>

## Further reading

- [`docs/design/app-install.md`](../../docs/design/app-install.md) — how the artifact is installed and loaded, end to end.
- [`docs/design/marketplace.md`](../../docs/design/marketplace.md) — publish to install: the publisher, the version rules, the smoke test, the update states.
- [`apps/marketplace/README.md`](../../apps/marketplace/README.md) — the marketplace's side of publish.
- [`docs/design/trusted-page.md`](../../docs/design/trusted-page.md) — Publish, the same publish from A2UIVerse's own page.
