<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../../docs/images/stellify-mark-dark.svg">
  <img alt="Stellify's mark: a rounded box, its corner turning into a four-pointed star, a small star beside it" src="../../docs/images/stellify-mark.svg" width="64">
</picture>

# @a2uiverse/stellify

Stellify packs your A2UI catalog into the bundle A2UIVerse installs, and publishes your app to A2UIVerse's marketplace. _Stellify: to turn into a star._

**Works with** a catalog package for A2UI v1.0, made of React components on `@a2ui/react` or of custom elements in any framework. A package laid out like the ones in [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps) needs no configuration. Stellify reads your built code and never edits it.

A few words used below:

- The **catalog artifact** is the folder `stellify pack` writes: your catalog bundled into one module, its stylesheets and fonts, your schema, and a descriptor listing every file with its hash. It is what A2UIVerse installs.
- The **marketplace** is A2UIVerse's index of published apps, behind its Store.
- A **publisher** is a name you claim on the marketplace, with a secret token only you hold.

## Install

In your catalog package, from this repo at a commit:

```bash
pnpm add -D "github:retz8/a2uiverse#86d4813fb8492e950561e7875bf560a5917b804e&path:packages/stellify"
```

## Quick start

### 1. Build and pack

```bash
pnpm build             # Stellify bundles the built entry, not the source
pnpm exec stellify pack    # writes dist/artifact/
```

### 2. Claim a publisher name, once

```bash
pnpm exec stellify claim acme --marketplace http://localhost:10002   # the token stays in your home directory
```

### 3. Publish

With your agent running:

```bash
pnpm exec stellify publish shop http://localhost:12001/.well-known/agent-card.json dist/artifact
#   published shop · card 0.1.0 · catalog sha256-1E-0aZuq…
```

The marketplace fetches your live agent card, sends your agent one question, and lists the app once the answer checks out. Anyone can then install it by its id.

> [!IMPORTANT]
> **Does your agent ask for sign-in?** The marketplace can't sign in to it, so take the preview, the app's first screen on its Store page, on your own machine with a credential of yours, and hand it to `publish`:
>
> ```bash
> STELLIFY_CREDENTIAL=<your token> pnpm exec stellify preview shop http://localhost:12001/.well-known/agent-card.json dist/artifact
> pnpm exec stellify publish shop http://localhost:12001/.well-known/agent-card.json dist/artifact --preview preview.json
> ```

> [!TIP]
> **Rather click than type?** If you run A2UIVerse, its Publish page, under Apps, claims a name and publishes too: give it the folders `pack` wrote and the file `preview` took. Packing and the preview stay on the terminal.

## Commands

| Command                                                                     | What it does                                                                                    |
| --------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `stellify check`                                                            | Runs the whole pack and the install's checks in memory, writing nothing                         |
| `stellify pack [--out <dir>]`                                               | Writes the catalog artifact, to `dist/artifact/` by default                                     |
| `stellify claim <name> --marketplace <url> [--replace]`                     | Claims your publisher name once, and keeps its token                                            |
| `stellify preview <app-id> <card-url> [<artifact-dir>…] [--out <file>]`     | Asks your running agent its first screen and writes `preview.json`; needed when it asks sign-in |
| `stellify publish <app-id> <card-url> [<artifact-dir>…] [--preview <file>]` | Publishes: the marketplace reads your live card, checks the folders, tries the agent, lists it  |
| `stellify unpublish <app-id>`                                               | Takes the app off the marketplace; installs keep it, and the name stays yours                   |
| `stellify list`                                                             | What you've published, and what the Store is missing of it                                      |

A finding prints on a line of its own and exits 1, and a usage error exits 2. `--json` prints a result for a script on stdout.

Every command that reaches the marketplace first tells you, on stderr, about each app of yours that is **ahead of the Store**: its live card names a catalog or a version the Store doesn't have yet.

```
notice: shop is ahead of the Store: its card declares catalog https://…/shop/catalog.json the Store has no artifact for, and version 0.2.0 the Store does not know; publish it
```

## Packing

`pack` bundles your built entry, every stylesheet it reaches with their fonts and icons, and your catalog schema into one folder, with a descriptor listing every file and its hash.

### No configuration, usually

Stellify finds your built entry where `exports["."]` in `package.json` names it, and your schema at `catalogs/v1.0/catalog.json`. Anywhere else, add a `stellify.config.ts`, every field optional:

```ts
import {defineConfig} from '@a2uiverse/stellify';

export default defineConfig({
  entry: 'lib/index.js', // default: what exports["."] names, else main
  schema: 'schema/catalog.json', // default: catalogs/v1.0/catalog.json
  catalogId: 'https://example.com/star/catalog.json', // must equal the schema's
  outDir: 'build/artifact', // default: dist/artifact; relative to the package
});
```

Keep it a plain object: one that reads the environment or the clock makes your artifact differ from run to run.

### What your code may import

Import React, `@a2ui/react` and your CSS as you always do. In the bundle, Stellify turns the imports below into reads from the copies the A2UIVerse client shares, and each stylesheet import into a load the client performs. Your files stay as they are.

The client shares `react`, `react/jsx-runtime`, `react-dom`, `react-dom/client`, `zod`, `@a2ui/react`, `@a2ui/web_core/v1_0`, `@a2ui/web_core/catalogs/basic/v1` and `@a2ui/web_core/universal/host`. Every other package is bundled with your code. Another way into these packages, such as the root of `@a2ui/web_core`, is refused.

> [!NOTE]
> **A catalog of custom elements**, in Angular, Svelte, Vue or anything else, follows upstream's [guide to universal components](https://github.com/a2ui-project/a2ui/blob/242488183b11647f6d1b3c1e5be04def487b254a/docs/site/src/content/docs/guides/authoring-universal-components.mdx#writing-a-universal-component-without-lit), its section on writing one without Lit, as Florin, Redletter and Gazetteer do in `a2uiverse-apps`. Two differences:
>
> 1. Take what the guide takes from the root of `@a2ui/web_core` from `@a2ui/web_core/v1_0` instead.
> 2. Give each entry an element class and a tag, and define nothing: the client defines the element under a tag of its own. Style it by `:host`, a class or an attribute, never by your tag.

### Your stylesheets

Your stylesheets apply only inside your own catalog's part of the screen, its **frame**: the nearest element around what your catalog draws that carries `data-catalog-build`. A rule aimed at `:root`, `html` or `body` lands on that frame, and `:root.dark` holds when the frame carries `dark`. A margin, a height or a page background aimed at the document does nothing there.

A catalog whose elements each draw in their own shadow root carries their styles there, and ships no stylesheet.

### Same input, same bytes

The same package with the same installed dependencies and the same Stellify version packs to the same artifact, hash for hash, wherever the package sits. A dependency at another path or version changes `index.js`, since esbuild writes each module's path into it.

### What it checks

Every failure is reported together, as `file: reason`:

1. The config has only known keys, and its `catalogId` matches the schema's.
2. `package.json` has a name and a version, and names a built entry that exists and bundles. An import the client doesn't share, or a name its shared copy doesn't export, is refused, with the list of what it does share.
3. Every stylesheet, and every `url()` in it, resolves to a file in your package or its dependencies. An `@import` is refused: import that stylesheet from your code instead.
4. The entry exports `CATALOG`.
5. The schema is a catalog for A2UI v1.0: it declares `protocolVersion: "1.0"`, and passes v1.0's catalog definition and common types.
6. The descriptor lists every file with its hash, and names the interface of the shared copies it was packed for (`0.18.0-v1.0`).

Stellify runs none of your code. A green `check` means the install's checks on the artifact pass; an install can still refuse the app for something outside it, such as a card that doesn't name the catalog.

## Publishing

### Your publisher name

1. `claim` registers the name, and the marketplace returns its token once. Stellify keeps the token and the marketplace's address in `publisher.json`, under `stellify` in your configuration folder (`~/.config` unless `XDG_CONFIG_HOME` says otherwise, or `STELLIFY_HOME`), readable by you alone.
2. One machine holds one publisher. `--replace` claims another name and forgets the kept token.
3. The token is never printed; read the file for a copy. **A lost token is a lost name:** there is no recovery.

### `publish`

`publish` takes your app id, your agent card's URL, and the folders `pack` wrote, one per catalog your card names. It never packs. The marketplace fetches your live card each time, so a publish that changes only the card hands no folder. A `401` means this machine's token isn't one this marketplace knows: claim again with `--replace`.

### `preview`

`preview` asks your running agent the question the marketplace would ask, its first skill's first example, and checks the answer as the marketplace will. It writes what your agent drew to `preview.json`, a look at your Store page.

1. **Your agent asks for sign-in:** `preview` is required. Set your credential in `STELLIFY_CREDENTIAL`; Stellify sends it in the header your card's sign-in scheme names, as A2UIVerse will.
2. **Your agent asks none:** `preview` sends no credential, and the marketplace takes the preview itself at publish.

<details>
<summary><b>What <code>preview</code> checks, and when it stops</b></summary>

<br>

The answer must be stamped A2UI `1.0` in every message, create a surface, draw each surface in a catalog your card names with a tree valid against its schema, and show no credential field.

Three findings stop it before anything is sent, and the marketplace refuses a publish with the same words:

| Finding                                                                                                                                       | Why                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `the card declares A2UI v0.8 and v0.9, which A2UIVerse no longer supports: A2UIVerse speaks A2UI v1.0`                                        | The card names A2UI versions, and not v1.0. A card with no A2UI entry draws in the basic catalog |
| `the card at <card URL> could not be read:` and the reason                                                                                    | The URL holds no agent card, or one the A2A SDK refuses                                          |
| `the card lists no interface A2UIVerse speaks: it lists ACME-RPC at A2A 1.0; A2UIVerse speaks JSONRPC, HTTP+JSON and GRPC at A2A 0.3 and 1.x` | No interface on the card is one A2UIVerse can reach                                              |

The request goes to the first interface on your card that A2UIVerse speaks and reaches. One it can't connect to in 10 seconds is passed over, with a note. A signed card is checked as the marketplace checks it. When your card says your agent serves a card of its own to a signed-in account, `preview` asks for that card with your credential and uses it.

Timeouts are the marketplace's own: `A2UIVERSE_CARD_TIMEOUT_SECONDS` (10) for the card, and `A2UIVERSE_SMOKE_TIMEOUT_SECONDS` (60) for your agent's answer.

</details>

## From code

```ts
import {stellify, writeArtifact, artifactFiles} from '@a2uiverse/stellify';

const result = await stellify('path/to/catalog-package');
if (result.findings.length === 0) await writeArtifact(result);
```

`stellify()` returns the artifact in memory, with its `descriptor`, its `files` and its `findings`, and never throws on a refusal. `writeArtifact()` empties the output folder and writes it. `artifactFiles()` gives the same files without touching disk.

The marketplace commands are functions too. Each takes the address and the token you pass, never reading the publisher file:

```ts
import {claim, listPublished, preview, publish, unpublish} from '@a2uiverse/stellify';

const claimed = await claim({marketplace, name: 'acme'}); // {ok, publisher, token}: keep the token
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

`catalogs` are what `artifactFiles()` returns. A2UIVerse's launcher publishes its apps this way.

<details>
<summary><b>What the artifact looks like</b></summary>

<br>

The artifact mirrors your package. Your own files keep their path from the package root, and a dependency's go under its package name:

```
artifact.json                         the descriptor: every file below with its hash
index.js                              your whole catalog, one ES module
catalog.json                          your schema, byte for byte
dist/theme.css                        your stylesheet, at its path in the package
dist/fonts/inter.woff2                the font it references, beside it
node_modules/@primer/primitives/…     a dependency's stylesheet, under the package that owns it
```

In `index.js`, `import {useState} from 'react'` becomes a read from `__a2uiverse_host__.modules["react"]`, and `import('./theme.css')` a load through `__a2uiverse_host__.loadStylesheet(…)`. The stylesheets your entry imports load together, and the entry finishes once they all have, so nothing draws before its styles apply.

</details>

## Developing Stellify

```bash
pnpm --filter @a2uiverse/stellify build   # dist/, with the sdk, the smoke transport and the card package inlined
pnpm --filter @a2uiverse/stellify test    # vitest over the fixture catalog, a scripted agent and a scripted marketplace
```

`dist/` is committed, because an install from git sees none of this repo's other packages. The build inlines three of them: the sdk, [`packages/smoke-transport`](../smoke-transport/README.md) (how an agent is reached) and [`packages/card`](../card/README.md) (how its card is read). Its other dependencies come from npm: esbuild, `@a2a-js/sdk` at exactly `1.3.0` with the two packages its gRPC transport imports, `jose` at exactly `6.2.17`, and the sdk's own. A test holds each at the version the inlined package declares.

`pnpm verify` at the root rebuilds `dist/` and fails on any difference. After editing `src/`, the sdk, the smoke transport or the card package, run `build` and commit the result.

<details>
<summary><b>Where things are</b></summary>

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

| Doc                                                    | What it explains                                                   |
| ------------------------------------------------------ | ------------------------------------------------------------------ |
| [App install](../../docs/design/app-install.md)        | How the artifact is installed and loaded, end to end               |
| [Marketplace](../../docs/design/marketplace.md)        | Publish to install: publishers, versions, the check, update states |
| [`apps/marketplace`](../../apps/marketplace/README.md) | The marketplace's side of a publish                                |
| [Trusted page](../../docs/design/trusted-page.md)      | Publish, the same publish from A2UIVerse's own page                |
