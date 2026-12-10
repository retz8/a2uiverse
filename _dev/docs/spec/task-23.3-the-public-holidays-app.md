# 23.3 — The public holidays app

Sub-task 23.3 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md), an `[apps]` sub-task. It builds Redletter, the public holidays app, in `a2uiverse-apps`: a kit agent over Nager.Date with a catalog of its own made as custom elements in Svelte, written without a library, rendering into shadow roots (decisions 2, 5 to 8, 10, 12 and 18 of the phase spec). It settles the items the phase spec leaves to each app's own spec: the product's name and look and the components of its vocabulary; its folder, its ports and its tier in the launcher; the kit's modes it runs in and its model.

The upstream check (phase decision 15) read on 2026-12-10, with `upstream/main` at `fa3cc5efa` of 2026-12-09, and found one event: `a2ui-core` is at 0.9.0 and `a2ui-agent-sdk` at 0.14.0 on PyPI, both released on 2026-12-09, where the [23.8 spec](task-23.8-a-rule-aimed-at-the-document.md)'s check read 0.8.0 and 0.13.0. `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.1 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Three searches of the issues and pull requests of `a2ui-project/a2ui`, for a Svelte custom element, a Svelte universal component and Svelte's `customElement` option with a shadow root, found nothing.

These words are used throughout.

1. Redletter is the public holidays app. Its agent is a kit agent, an agent built on `a2ui-agent-kit`, the vendor-agent SDK of `a2uiverse-apps`. The scaffolder is `create-a2ui-agent` in that repository. Florin is the exchange rates app of sub-task 23.2, its catalog made in Angular on Spartan UI.
2. Upstream's guide is the guide to universal components, `docs/site/src/content/docs/guides/authoring-universal-components.mdx` of `a2ui-project/a2ui`, and its no-Lit section is its section on writing a universal component without Lit.
3. `node` is the object `@a2ui/web_core` resolves for one component: its properties, its children and its bindings. The host is the client's own A2UI runtime, `@a2ui/react` and `@a2ui/web_core` at 0.17.0, lent to a build through the host-module interface `0.17.0-v1.0`.
4. The glue is the code that joins a Svelte component to the universal contract (the phase spec's words). A container is a component that holds children, and a host element is the custom element of one component, whose content is drawn in its own shadow root.
5. A build is one catalog artifact of a catalog id, and the frame is the element the client mounts a catalog in, marked with the build (sections 9.1, 9.2 and 10 of [`SPEC.md`](../../../SPEC.md)).
6. The two contracts are the catalog export contract and the catalog artifact contract of the platform sdk ([`catalog.json`](../../../packages/sdk/contracts/catalog.json) and [`catalog-artifact.schema.json`](../../../packages/sdk/contracts/catalog-artifact.schema.json)).
7. Stellify is the platform's pack and publish tool. The registry snapshot is [`packages/registry-snapshot`](../../../packages/registry-snapshot/README.md), the packed catalog artifacts the client's tests and its preview server load.
8. Nager.Date's v4 is its Community API version 4, under `https://nagerholidays.com/api/v4/`. Its terms are its [terms of service](https://nagerholidays.com/legal/termsofservice), last updated 2023-09-15.
9. The authority commit is the commit of `../A2UI` that section 2 of [`CLAUDE.md`](../../../CLAUDE.md) names for reading the v1.0 specification.
10. The findings file is [`_dev/a2ui-findings.md`](../../a2ui-findings.md). The notes file is [`_dev/docs/phase-23-universal-catalogs-notes.md`](../phase-23-universal-catalogs-notes.md), the file of decision 18 of the phase spec.
11. The spike is a throwaway Vite workspace of seven Svelte custom elements, built, packed by Stellify and run in Chromium 151 through a real `MessageProcessor` of `@a2ui/web_core` on 2026-12-10, outside both repositories.

Read on 2026-12-10, the facts these decisions rest on.

1. `a2ui-core` 0.9.0 and `a2ui-agent-sdk` 0.14.0 are tagged on `09ef3e628` of 2026-12-09, 100 commits after `f30d0c1bf`, the authority commit, from which `@a2ui/web_core` and `@a2ui/react` 0.17.0 and `a2ui-a2a` 0.5.0 were released. Between the two commits nothing changes in the JSON schemas of `specification/v1_0/`, in the basic catalog or in the A2A extension specification; `a2ui_protocol.md` changes in three sentences and the specification's README in one, each for a new MCP extension specification. Section 2 of `CLAUDE.md` ends: "When a pin moves under the upstream check … the commit named here moves with it."
2. The breaking changes of the two releases, from their changelogs. `a2ui-agent-sdk` 0.14.0 rejects a v1.0 `{"@call": "@index"}` on a component reachable from the surface root without crossing a list template. `a2ui-core` 0.9.0 makes `MessageProcessor.catalogs` a read-only copy, defaults `ValidationConfig.root_id` to none, fails a check rule whose `valid` is not a boolean, and holds function and argument names in expressions to identifier rules. A search of `a2uiverse-apps` found no agent file that writes `@index`, changes `catalogs` or reads `root_id`; the kit calls `validate_payload` and Weathervane uses `ResponseStream`. No agent's tests have been run on the new releases.
3. In `a2uiverse-apps`, `a2ui-agent-sdk` is pinned at 0.13.0 in the kit, Weathervane and the eight kit agents, and `a2ui-core` at 0.8.0 in the kit and Weathervane; eleven `uv.lock` files resolve them; the scaffolder writes the pin and its test snapshot holds it; the root README, `CLAUDE.md` and the kit's README name the versions, as do the README and `CLAUDE.md` of `a2uiverse`.
4. Upstream's guide is unchanged between `642b3e0be`, where the [23.2 spec](task-23.2-the-exchange-rates-app.md) read it, and `fa3cc5efa`. Its no-Lit section has an element take `node`, subscribe to `node.props` with `effect` and `getValue`, "schedule DOM rendering in a guarded microtask so child signal reads during connect do not attach to the parent effect", and has a container make each child's element by its entry's tag, assign its `node`, place it with `this.insertBefore`, and call `dispatchA2uiElementConnected`. Of shadow roots the guide says: "If your component requires style encapsulation or native `<slot>` projection, opt into Shadow DOM". Finding 58 of the findings file records that the 0.17.0 release gives a catalog neither the import path the guide names nor `dispatchA2uiElementConnected` on a path the host lends.
5. Nager.Date has moved to `nagerholidays.com`, and `date.nager.at` redirects there. Its [README](https://github.com/nager/Nager.Date/blob/main/README.md) lists "Community - WebApi v4", released 2026-06-30 and supported with no end date, and "Community - WebApi v3", ending 2027-01-31. v4's [OpenAPI document](https://nagerholidays.com/openapi/community-v4.json) has a country's holidays in a year, a country's holidays over the next 365 days, the list of countries and one country's names. No request takes a range of dates, and v4 has no long weekends. It asks no key, and its [API page](https://nagerholidays.com/api) says "No Rate Limits".
6. A holiday in v4 is `date`, `name` ("English name of the holiday."), `countryCode`, `nationalHoliday`, `subdivisionCodes` and `holidayTypes`. The local-language name is in v3 and in the paid API alone. A holiday that holds in some regions carries ISO 3166-2 codes, as Germany's Epiphany carries `["DE-BW","DE-BY","DE-ST"]`, and no request of v4 gives a region's name. `holidayTypes` holds one or more of `Public`, `Bank`, `School`, `Authorities`, `Optional` and `Observance`. Of the 2027 lists read, Japan's 16 holidays are all nationwide and `Public`, 10 of Germany's 19 hold in some regions, and the United States' list carries all six types.
7. Observed on 2026-12-10 and stated nowhere in Nager.Date's documents: v4 answers the years 2025 to 2031 and refuses others. The list of countries has 204 entries; Nager.Date's [coverage page](https://nagerholidays.com/country/coverage) has Asia at 38%, Thailand, India, Taiwan and Malaysia among the countries missing.
8. The terms' section on usage rights holds two sentences on use: "It is not allowed to use the holiday information to publish or operate your own holiday portal." and "The Web API can be used for private or non-profit projects. For commercial purposes we require active sponsorship." Fact 11 of the phase spec quotes the second alone. Nothing in the terms, the README or the API page defines a holiday portal. No document of Nager.Date asks for a credit.
9. The latest releases on the day: `svelte` 5.60.2, `@sveltejs/vite-plugin-svelte` 7.3.3, `vite` 8.4.2, `svelte-check` 4.7.9, `vitest` 5.1.2, `eslint-plugin-svelte` 3.24.1, `prettier-plugin-svelte` 4.2.0 and `typescript` 7.0.2. `svelte-check` 4.7.9 takes TypeScript 5 or 6 as its peer and, in the spike, stops with an error on 7.0.2; on 6.0.3, the last 6.x, it checks the spike clean.
10. Svelte's [custom elements page](https://svelte.dev/docs/svelte/custom-elements): a component is compiled to a custom element with the `customElement: true` compiler option; with no tag name Svelte defines nothing, and "Consumers of the component can still name it afterwards if needed, using the static `element` property which contains the custom element constructor"; the shadow root is open by default; "Any props are exposed as properties of the DOM element"; "Instead of being extracted out as a separate .css file, styles are inlined into the component as a JavaScript string". Its [migration guide](https://svelte.dev/docs/svelte/v5-migration-guide): "When using custom elements, you should still use `<slot />` like before."
11. Svelte's [wrapper source](https://github.com/sveltejs/svelte/blob/svelte@5.60.2/packages/svelte/src/internal/client/dom/elements/custom-element.js) at 5.60.2, confirmed in the spike: the inner component is made one microtask after the element is connected and destroyed one microtask after it is disconnected, so a move within the DOM keeps it; a property assigned before insertion is kept and handed over when the component is made; a property assigned after that reaches the component synchronously, an object as it is; and the element's `node` property reads back the node assigned in every state.
12. Svelte's [getting started page](https://svelte.dev/docs/svelte/getting-started) recommends SvelteKit and names the alternative: "You can also use Svelte directly with Vite via vite-plugin-svelte by running `npm create vite@latest` and selecting the `svelte` option". Its library template, `sv create --template library`, is a SvelteKit project whose `svelte-package` step writes preprocessed `.svelte` files ([packaging](https://svelte.dev/docs/kit/packaging)). No page of Svelte's documentation describes building a package of compiled custom elements; the compiler option's reference and the Vite plugin's [configuration reference](https://github.com/sveltejs/vite-plugin-svelte/blob/@sveltejs/vite-plugin-svelte@7.3.3/docs/config.md) give `compilerOptions`.
13. Stellify bundles a package's built entry and runs no framework's compiler. It lends `@a2ui/web_core/v1_0` and `zod`, bundles every other import, and packs a catalog with no stylesheet at all: a copy of the tag fixture of the registry snapshot with its stylesheet removed packed with no finding.
14. The spike's build: plain Vite in library mode with the custom element option wrote one entry of 189 kB, about 50 kB minified, Svelte's runtime inside, `@a2ui/web_core/v1_0` and `zod` left as imports and no stylesheet file. Importing it defined no custom element and wrote nothing to the document. Stellify checked and packed it with no finding and no configuration, and the packed entry drew a surface, took typing and took a press.
15. The spike's glue: web_core's `effect` feeding a Svelte state, with neither signal implementation configured and no guarded microtask, drew the surface, redrew a bound text one microtask after a data model update, wrote a typed value back and reached the action handler on a press.
16. The spike's containers, built both ways: with the children's elements in the container's light DOM behind `<slot />` and with them inside the container's shadow root, drawing and reconciling were the same when a child was added, removed or reordered. A walk from a light-DOM ancestor, `querySelectorAll('*')`, reached every host element with slots and the root host alone with children inside the shadow root.
17. The spike's styles: each `<style>` landed in the shadow root of the element that rendered it, the document's head and adopted stylesheets stayed empty, a custom property set on the frame was read inside the shadow roots, `prefers-color-scheme` and `light-dark()` followed Chromium's emulated dark setting, and no selector of a page stylesheet reached inside a shadow root.
18. The spike's two builds on one page drew side by side and stayed apart. Each copy of Svelte's runtime sets `globalThis.__svelte`, adds symbol-keyed slots to `Element.prototype` and `Text.prototype` and the string-keyed `__e` to `Element.prototype`, and creates a trusted-types policy named `svelte-trusted-html`; under a response header that allows that policy name once, the second copy's import throws. The client sets no trusted-types policy.
19. In jsdom, under Vitest with the `browser` resolve condition, the spike's surface is drawn and read through `element.shadowRoot`; jsdom reports no layout, no `:host` rule and no dark setting.
20. The client's navigation into a fragment runs on an index built by `querySelectorAll('*')` under the fragment's boundary, reading each element's `node` ([`bindingIndex.ts`](../../../apps/client/src/canvas/navigation/bindingIndex.ts)). Read from the code and not run: it reaches a host element in the light DOM that gives its `node` back, and nothing inside a shadow root. No test of the client navigates into a catalog of custom elements of an app's own. A press is not a DOM event to the client: an element calls its node's action function.
21. The launcher's roster ([`dev-roster.mjs`](../../../scripts/dev-roster.mjs)) holds Florin alone in the `travel` tier, on port 11007, and takes a kit app's catalog package to be `<id>-catalog` in the app's folder; nothing holds port 11008 or 11108. Its `--leave-uninstalled` flag publishes an app and leaves it uninstalled. The registry snapshot pins a commit of `a2uiverse-apps`, lists each catalog package with its folder, and builds each through the package's `prepare` script.
22. Decision 4 of the 23.2 spec gives the public holidays app port 11008 in the `travel` tier. Its decision 9 has Florin's `deterministic` and `stub` modes read a snapshot of the source's answers, taken by a script in the app and kept in the repository; the repository's README has canned data "recorded from live runs, not written by hand". Florin's first live runs measured a press the agent answers in `live` mode at 6.7 s and 7.3 s, and a Backlog line of `_dev/TODO.md` records a press the kit answers without a model turn.

## Scope

1. The move of `a2ui-core` and `a2ui-agent-sdk` in `a2uiverse-apps`, and the authority commit.
2. Redletter in `a2uiverse-apps`: its agent, its catalog and their READMEs.
3. Redletter's row in the launcher's roster.
4. Redletter's catalog in the registry snapshot, and the client's browser tests over it.
5. Redletter's first live runs.
6. The notes file, carried on.
7. The documents of decision 22.
8. Out: the platform reaching into open shadow roots (sub-task 23.5); the scaffolder's Svelte template (sub-task 23.6); starting uninstalled, the offer in a slot, the preview in the Store, the travel question and the merged view (sub-task 23.7); any change to the kit, to Stellify's code, to the two contracts or to the host-module interface; which region a city lies in; reporting a finding upstream.

## Locked decisions

### 1. The move to `a2ui-core` 0.9.0 and `a2ui-agent-sdk` 0.14.0 is absorbed first

Every pin of the two packages in `a2uiverse-apps`, the lock files and the pin the scaffolder writes move to the new releases before Redletter is scaffolded. What a release breaks is fixed, or recorded in the findings file.

### 2. The authority commit moves to `09ef3e628`

Section 2 of `CLAUDE.md` names `09ef3e628` as the authority commit, and says which pinned releases were released from it and which from `f30d0c1bf`.

### 3. Redletter stands on Nager.Date's v4

The agent reads Nager.Date's v4. Both sentences of fact 8 are this spec's reading of the terms, and the reading is recorded as a reading: an app run locally for its own user is a private project, and is not published or operated as a holiday portal. The copy of Nager.Date's answers kept in the repository is held small (decision 11).

### 4. The book is upstream's guide as it stands on `upstream/main`

Redletter's catalog follows upstream's guide at `upstream/main` `fa3cc5efa`. An element binds from its `node`. The catalog imports from `@a2ui/web_core/v1_0`, as the two contracts require.

### 5. The days asked about, with the year behind them

Redletter shows the country and the period as a heading, then one dated row for each public holiday in the period. When a question names no days, it shows the country's next holidays. A line beneath says how many public holidays the year holds.

A period with no holiday says so in words and names the next one. A country Nager.Date does not cover is answered in words.

### 6. A country chosen through the agent, the year opened in the renderer

The heading holds a select of countries. Choosing a country is a press the agent answers, in place, with that country's holidays for the same days.

The line that counts the year's holidays is a disclosure. Pressing it opens the year's rows in the renderer with no request: the agent sends the year's rows with its first answer.

### 7. What a row says

A row is the weekday and the date, the holiday's English name as Nager.Date gives it, and, for a holiday that holds in some regions, a quiet second line: "In some regions only", followed by the codes as Nager.Date gives them.

Only a holiday whose types include `Public` is a row.

### 8. The product is Redletter

The app's name is Redletter. Its look is a printed calendar page: the typeface already on the machine, ink on the canvas's own background, light and dark following the operating system's setting, one red accent on the date of each row, a quieter ink for a region line and for the year's count, a hairline between rows, no card and no shadow. It ships no typeface and no icons.

Nager.Date is credited in Redletter's README and in its card's description.

### 9. `holidays/`, the `travel` tier, port 11008

The app's folder is `holidays/` at the top level of `a2uiverse-apps`, its app id `holidays` and its catalog package `holidays-catalog`. It is in the launcher's `travel` tier. Its port is 11008 and its gRPC port 11108.

### 10. A vocabulary of six general parts

The containers are `Stack`, which lays its children out in a column or a row, `List`, which repeats one child for each row of data, and `Disclosure`, a summary line that opens its children in place. The leaves are `Text`, `Select`, which sends a press when its choice changes, and `Item`, a row holding a leading mark, a title and an optional quiet note. A holiday is drawn as an `Item`.

The catalog carries the basic functions the host lends, and no function of its own.

### 11. The kit's three modes, and a snapshot of three countries

`deterministic` and `stub` read a snapshot of Nager.Date's answers, taken by a script in the app and kept in the repository: the holidays of Japan, Germany and the United States in 2027, and a list of countries that holds those three. `live` calls Nager.Date through plain Python functions: the list of countries, a country's holidays in a year, a country's next holidays. The model is the kit's default.

### 12. A press in `live` mode is a model turn

The kit is unchanged: in `live` mode the model answers a chosen country. Redletter's first live runs measure the wait, and the notes file records it.

### 13. Started from the scaffolder

The scaffolder writes `holidays/`. Its agent is kept and its kit dependency changed to the path form. Its React catalog package is deleted, and `holidays-catalog` is made with `npm create vite@latest` on its Svelte and TypeScript template. The notes file records what was kept, what was deleted and what was changed by hand.

### 14. Built by Vite in library mode, on the latest releases but TypeScript's

`holidays-catalog` is built by Vite in library mode, with Svelte's custom element compiler option, into one entry that Stellify packs. Stellify is unchanged.

Each package is installed at its latest release of 2026-12-10, locked at an exact version. TypeScript is at 6.0.3, the latest release `svelte-check` takes.

### 15. The glue: Svelte's own element, `node` as a prop

An entry's element is the class Svelte's compiler makes, unchanged, and `node` is a prop of the component. No component gives a tag name. One glue module in the catalog package feeds `node.props` through web_core's `effect` and `getValue` into Svelte state, and gives containers one way to make their children's elements by the tag each entry carries, assign each its `node` and reconcile them in place.

The guarded microtask of upstream's guide is left out. The catalog never sets the signal implementation of `@a2ui/web_core`.

### 16. A container's children stand in its light DOM, behind a slot

Every Redletter element draws its own content in its own open shadow root. A container places its children's elements as its own children in the light DOM and shows them through `<slot />`.

### 17. The catalog export contract is unchanged

Redletter exports `CATALOG` and its catalog id, and no `Provider`. Its styles live in its elements' shadow roots: it loads no stylesheet through the host and marks nothing on its frame.

### 18. `dispatchA2uiElementConnected` is left out

A container of Redletter's does not call `dispatchA2uiElementConnected`, as finding 58 of the findings file records for Florin. No finding is added.

### 19. What Svelte leaves on the page is accepted

Each build's copy of Svelte's runtime marks the page as fact 18 has it. It is a known consequence, named in section 16 of `SPEC.md` and in the notes file.

### 20. What proves 23.3

1. The move of decision 1: the two packages at their new releases in every pin and lock file, and the agents' tests and `pnpm verify` green in `a2uiverse-apps`.
2. The gates of decision 21, and `stellify check` and `stellify pack` over `holidays-catalog`.
3. The platform's browser tests, over Redletter's packed catalog in the registry snapshot:
   1. Redletter's screen is drawn in its look, each element's content in its own shadow root, and nothing of Redletter's is in the document's head or its adopted stylesheets.
   2. The disclosure opens the year's rows with no request sent.
   3. A country chosen sends the press, and the answer is drawn in place.
   4. With the operating system's setting dark, the ink and the background follow, and they return when it turns light.
   5. Redletter and Florin on one page are each drawn in their own look.
   6. The client's navigation finds a Redletter row by its data path and lands on it.
4. Redletter's first live runs, through the tunnel: published by Stellify, installed, started by the launcher in its `travel` tier, asked one question naming a country and days, the disclosure opened, a country chosen, the wait for the press measured.
5. `pnpm verify` is green in both repositories, and the client's browser suite passes.

### 21. Inside `pnpm verify`

`holidays-catalog` answers the four scripts `pnpm verify` runs in every workspace package with Svelte's and Vite's own tools: `build` with Vite, `typecheck` with `svelte-check`, `test` with Vitest on jsdom, and `check` with `stellify check`. Its `prepare` script builds it for the registry snapshot. The root lint config gains one block for the package, with `eslint-plugin-svelte` and without the React rules, and the root formatter formats it with `prettier-plugin-svelte`.

### 22. The documents

In `a2uiverse-apps`:

1. Redletter's README, its agent's and its catalog's.
2. The root README and `CLAUDE.md`: Redletter's row in the tables, the versions decision 1 moves, and every sentence Redletter makes false.

In `a2uiverse`:

3. The notes file: a section for Redletter, shaped as Florin's, with what was read before building, what building it took and the first live runs. It holds: Svelte's library template writing files Stellify does not pack; the custom element option set in the Vite plugin's `compilerOptions`; TypeScript at 6.0.3; an element class taken from a component's static `element` with no tag name given; the glue without the guide's guarded microtask; a container's children behind a slot; styles in each shadow root and no stylesheet file; light and dark through the components' own styles with nothing marked; what Svelte leaves on the page; what the scaffolder wrote that was deleted; the measured wait of decision 12.
4. `SPEC.md`: section 9.4, Redletter among the travel apps; section 9.2, a catalog whose styles live in its elements' shadow roots, with no stylesheet and nothing marked on its frame; section 16, what Svelte leaves on the page.
5. `CLAUDE.md` section 2 and the README: the versions decision 1 moves, and the authority commit of decision 2.
6. The launcher's README ([`scripts/README.md`](../../../scripts/README.md)) and the [tunnel environment](../tunnel-environment.md): port 11008.
7. The registry snapshot's README: Redletter's catalog among the packed ones.
8. The phase spec: a note on its fact 11, which quotes one sentence of Nager.Date's terms, pointing at fact 8 and decision 3 of this spec.
9. `_dev/TODO.md`.

A findings file changes only if a finding is made. What Svelte and Vite made harder goes in the notes file, and in no findings file.

## Invariants

1. The platform asks of a catalog only what the two contracts say, and the catalog is not changed to suit the platform (decision 13 of the phase spec). A catalog built by the book that does not pack or is not drawn becomes a sub-task of its own.
2. `holidays-catalog` holds no React code and exports no `Provider` (invariant 2 of the phase spec).
3. Redletter's agent is written to its vendor, never to the merge (invariant 3 of the phase spec).
4. The kit, Stellify, the two contracts and the host-module interface are unchanged.

## Open items

Left to the implementation plan:

1. Each component's properties.
2. The words of the line for a period with no holiday and of the answer for a country Nager.Date does not cover.
3. Which country and days `deterministic` mode opens on.
4. A period that crosses the turn of a year, and a year outside those Nager.Date answers.
5. The canned beat the browser tests replay, and the level at which the navigation test of decision 20 runs.

Left to the specs of sub-tasks 23.4 and 23.5:

6. Redletter has no shadow root inside another (decision 16), so the nested shadow roots that decision 10 of the phase spec has the platform reach into, and that its decision 16 has a test land in, come from another source. _Settled by the [23.5 spec](task-23.5-the-platform-reaches-into-open-shadow-roots.md) (its decision 5):_ they come from the navigation fixture, a catalog of plain `HTMLElement` entries in the registry snapshot whose containers draw their children inside their own shadow roots.
