# 23.4 — The places to see app

Sub-task 23.4 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md), an `[apps]` sub-task. It builds Gazetteer, the places to see app, in `a2uiverse-apps`: a kit agent over Wikimedia's APIs with a catalog of its own made as custom elements in Vue, written without a library, rendering into shadow roots (decisions 2, 5 to 8, 10, 12 and 18 of the phase spec). It settles the items the phase spec leaves to each app's own spec: the product's name and look and the components of its vocabulary; its folder, its ports and its tier in the launcher; the kit's modes it runs in and its model; and the contact details its `User-Agent` carries.

The upstream check (phase decision 15) read on 2026-12-10, with `upstream/main` at `fa3cc5efa` of 2026-12-09, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.9.0, `a2ui-agent-sdk` at 0.14.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.1 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Three searches of the issues and pull requests of `a2ui-project/a2ui`, for a Vue custom element, a Vue universal component and `defineCustomElement` or Vue with a shadow root, found nothing on authoring a universal component in Vue. Upstream's Community Projects page lists one Vue renderer, `shawnwang15/a2ui-vue`, for v0.8 and v0.9.x.

These words are used throughout.

1. Gazetteer is the places to see app. Its agent is a kit agent, an agent built on `a2ui-agent-kit`, the vendor-agent SDK of `a2uiverse-apps`. The scaffolder is `create-a2ui-agent` in that repository. Florin is the exchange rates app of sub-task 23.2, its catalog made in Angular on Spartan UI, and Redletter the public holidays app of sub-task 23.3, its catalog made in Svelte.
2. Upstream's guide is the guide to universal components, `docs/site/src/content/docs/guides/authoring-universal-components.mdx` of `a2ui-project/a2ui`.
3. `node` is the object `@a2ui/web_core` resolves for one component: its properties, its children and its bindings. The host is the client's own A2UI runtime, `@a2ui/react` and `@a2ui/web_core` at 0.17.0, lent to a build through the host-module interface `0.17.0-v1.0`.
4. The glue is the code that joins a Vue component to the universal contract (the phase spec's words). A container is a component that holds children, and a host element is the custom element of one component, whose content is drawn in its own shadow root.
5. A build is one catalog artifact of a catalog id, and the frame is the element the client mounts a catalog in, marked with the build (sections 9.1, 9.2 and 10 of [`SPEC.md`](../../../SPEC.md)).
6. The two contracts are the catalog export contract and the catalog artifact contract of the platform sdk ([`catalog.json`](../../../packages/sdk/contracts/catalog.json) and [`catalog-artifact.schema.json`](../../../packages/sdk/contracts/catalog-artifact.schema.json)).
7. Stellify is the platform's pack and publish tool. The registry snapshot is [`packages/registry-snapshot`](../../../packages/registry-snapshot/README.md), the packed catalog artifacts the client's tests and its preview server load.
8. Wikipedia is English Wikipedia, `en.wikipedia.org`, read through its Action API. Commons is Wikimedia Commons, where Wikipedia's free photos are kept. A tourist-attractions category is a Wikipedia category whose name starts "Tourist attractions in", followed by a place.
9. The findings file is [`_dev/a2ui-findings.md`](../../a2ui-findings.md). The notes file is [`_dev/docs/phase-23-universal-catalogs-notes.md`](../phase-23-universal-catalogs-notes.md), the file of decision 18 of the phase spec.
10. The spike is a throwaway Vite workspace of seven Vue custom elements, built, packed by Stellify and run in Chromium 151 through a real `MessageProcessor` of `@a2ui/web_core` and the surface of `@a2ui/react` on 2026-12-10, outside both repositories.

Read on 2026-12-10, the facts these decisions rest on.

1. Upstream's guide is unchanged at `fa3cc5efa` from where the [23.3 spec](task-23.3-the-public-holidays-app.md) read it (its fact 4): an element takes `node`, subscribes to `node.props` with `effect` and `getValue`, "schedule DOM rendering in a guarded microtask so child signal reads during connect do not attach to the parent effect", and a container makes each child's element by its entry's tag, assigns its `node`, places it with `this.insertBefore`, and calls `dispatchA2uiElementConnected`. Of shadow roots it says: "If your component requires style encapsulation or native `<slot>` projection, opt into Shadow DOM". Finding 58 of the findings file records that the 0.17.0 release gives a catalog neither the import path the guide names nor `dispatchA2uiElementConnected` on a path the host lends.
2. Wikimedia's [access policy](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy): "The API requires an HTTP User-Agent header for all requests." Its [User-Agent policy](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_User-Agent_Policy) gives the format `<client name>/<version> (<contact information>) <library/framework name>/<version>` and says: "The contact information should be given as an email address, a website, or a wiki user". Its [rate limits](https://www.mediawiki.org/wiki/Wikimedia_APIs/Rate_limits), enforced in full since June 2026, are counted each minute: 10 requests for a client with "no identifying characteristics other than IP address" and 200 for "unauthenticated bot requests with a compliant User-Agent header". Observed: an empty `User-Agent` and `python-requests/2.32.0` each got HTTP 403; a descriptive `User-Agent` with no contact details got HTTP 429 at its eleventh request inside a minute. The 200 tier was not tested. No document asks a client to register. Wikimedia's [API etiquette](https://www.mediawiki.org/wiki/API:Etiquette): "Make your requests in series rather than in parallel".
3. No Wikimedia API lists the sights of a city. Wikipedia's geosearch around a city returns every page with coordinates inside at most 10 km: of the first ten for Kyoto and for Lisbon, one or two are sights, beside battles, stations, agencies and companies.
4. Wikipedia's search with its `nearcoord:` and `deepcat:` keywords, limited to pages within 10 km of the city and inside its tourist-attractions category, returned about nine sights in its first twelve for Kyoto and for Lisbon, ten for Paris and ten for Seoul, in the search's own relevance order. Tokyo's first twelve held three universities and two stadiums. One request returns each page's title, coordinates, one-line description and lead photo, a free photo alone by default, and the search continues from an offset.
5. Of 24 cities checked, 18 have a tourist-attractions category under the city's name. Six do not: Nara, Jeju, Cusco, Sintra, Hoi An and Luang Prabang. A search of category titles found one for each of the three it was tried on, under another name: "Tourist attractions in Nara (city)" beside "Tourist attractions in Nara Prefecture", "Tourist attractions in Jeju Province" and "Tourist attractions in the Department of Cusco".
6. Wikivoyage keeps a large city's sights in district articles, each sight a listing in wikitext with no structured request for its text, its names not always English, and asks of a reuser "no more than one page every 30 seconds" ([How to re-use Wikivoyage guides](https://en.wikivoyage.org/wiki/Wikivoyage:How_to_re-use_Wikivoyage_guides)). Wikidata's query service, places in a city ranked by the number of wikis with a page on them, returned half to two thirds sights; its "tourist attraction" class held none of Kyoto's temples; its old endpoint timed out on that query, and is decommissioned on 2027-06-30, its new endpoint available since 2026-11-23 ([backend update](https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/WDQS_backend_update)).
7. A city's name resolves through Wikipedia's redirects: "Lisboa" and "Kyōto" reach the English articles. The city's article carries its coordinates and its own one-line description, as "City in the Kansai region of Japan". "Springfield" came back marked a disambiguation page with no coordinates, and "Cambridge" resolved to the English city.
8. A photo. Commons on [reuse](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia/technical): "Hotlinking is allowed from Wikimedia servers, but is not generally recommended: this is because anyone could change, vandalise, rename or delete a hotlinked image." and "If you do hotlink, then it is still necessary to follow the licensing conditions". Commons on [credit](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia): "it is the content creator who must be credited, not the uploader". One batched request returns each file's author, its licence's short name and address, and the file's page on Commons; the author comes as HTML. Thumbnails are served at [fixed widths](https://www.mediawiki.org/wiki/Common_thumbnail_sizes), 120, 250, 330 and 500 px among them, from the address the API returns, and a direct request at another width is rejected.
9. Text. Wikimedia's [Terms of Use](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use), section 7(g), has a reuser of a text page attribute its authors "Through hyperlink (where possible) or URL to the page or pages that you are reusing". [Reusing Wikipedia content](https://en.wikipedia.org/wiki/Wikipedia:Reusing_Wikipedia_content) adds a notice of the licence, CC BY-SA 4.0, with a link to it, and: "If you make modifications or additions, you must indicate in a reasonable fashion that the original work has been modified." Every one-line description in the Kyoto and Lisbon results was written on Wikipedia itself, so it is text under that licence. An article's opening cut to one sentence gave "Nintendo Co., Ltd." for Nintendo; the opening paragraph of Kiyomizu-dera is nine sentences.
10. Wikimedia's [maps terms](https://foundation.wikimedia.org/wiki/Policy:Terms_of_Use_for_Wikimedia_Maps): "Wikimedia Maps may not be used by third-party services outside of the Wikimedia projects."
11. Keeping copies. The API etiquette: "If your requests obtain data that can be cached for a while, you should take steps to cache it". Wikimedia's [API usage guidelines](https://foundation.wikimedia.org/wiki/Policy:Wikimedia_Foundation_API_Usage_Guidelines) have an operator "Follow the requirements of the content licenses when republishing downloaded or cached data".
12. A Wikipedia's language is its host name. Of 2,090 Wikidata items located in Kyoto with coordinates, 425 have an English Wikipedia article, and of Lisbon's 2,192, 437.
13. `a2uiverse-apps` is a public repository with its issues open, at `https://github.com/retz8/a2uiverse-apps`. Florin's and Redletter's agents set no `User-Agent`. Shelfmark shows book covers loaded from Open Library's own servers.
14. The latest releases on the day: `vue` 3.5.47, `@vitejs/plugin-vue` 6.1.1, `vite` 8.4.2, `vue-tsc` 3.4.1, `@vue/tsconfig` 0.9.1, `vitest` 5.1.2, `jsdom` 31.1.0, `eslint-plugin-vue` 10.13.0, `vue-eslint-parser` 10.5.1, `prettier` 3.10.2, `create-vue` 3.24.0, `create-vite` 9.4.0 and `typescript` 7.0.2. `vue-tsc` 3.4.1 stops with an error on TypeScript 7.0.2 and checks clean on 6.0.3, the last 6.x; `create-vue` and `create-vite` both write TypeScript 6.0.
15. Vue's [Quick Start](https://vuejs.org/guide/quick-start) starts a project with `npm create vue@latest`: "This command will install and execute create-vue, the official Vue project scaffolding tool." `create-vue` adds TypeScript, Vitest, ESLint and Prettier each on request. Neither `create-vue` nor `create-vite` has a template for a library or for custom elements. Vue's documentation describes compiled custom elements on one page, [Vue and Web Components](https://vuejs.org/guide/extras/web-components), and its plugins guide points at Vite's library mode.
16. That page and the [API reference](https://vuejs.org/api/custom-elements): `defineCustomElement` "returns a custom element constructor that extends `HTMLElement`" and registers nothing; "It is recommended to export the individual element constructors to give your users the flexibility to import them on-demand and register them with desired tag names."; "An SFC loaded in custom element mode inlines its `<style>` tags as strings of CSS", and "To opt-in to this mode, simply end your component file name with `.ce.vue`"; "All props declared using the `props` option will be defined on the custom element as properties."; an element mounts its component "when the element's `connectedCallback` is called for the first time", and after `disconnectedCallback` "Vue will check whether the element is detached from the document after a microtask tick". The Vite plugin's [`features.customElement`](https://github.com/vitejs/vite-plugin-vue/blob/plugin-vue%406.1.1/packages/plugin-vue/README.md) set to `true` "will import all `*.vue` files in custom element mode."
17. Vue's [`apiCustomElement.ts`](https://github.com/vuejs/core/blob/v3.5.47/packages/runtime-dom/src/apiCustomElement.ts) at 3.5.47, confirmed in the spike: a property reaches the component only when it is a declared prop; one assigned before the element is connected is kept, an object is handed over as it is, and the element's `node` reads back the node assigned in every state; the component is mounted synchronously when the element is connected, and a property assigned after that renders synchronously; an attribute on the host is copied onto the component's root element unless the component turns `inheritAttrs` off.
18. The spike's build: Vite in library mode with Vue bundled wrote one entry of 110 kB, 33.6 kB gzipped, `@a2ui/web_core` and `zod` left as imports and no stylesheet file. Importing it defined no custom element and wrote nothing to the document. Without `process.env.NODE_ENV` defined in Vite's config the entry throws where there is no `process`. Stellify checked and packed it with no finding and no configuration, and the packed entry drew a surface, redrew a bound text one microtask after a data model update, took typing and took a press. The class `defineCustomElement` returns is assignable to an entry's element class with no cast.
19. The spike's glue: web_core's `effect` feeding a Vue ref, with the signal implementation never set and no guarded microtask. Counting effect runs, a change to a child's bound value ran the child's effect alone. A container that made its children during its own `setup` threw inside Vue, `TypeError: Cannot read properties of null (reading 'type')`, and its children drew nothing; made after the container is mounted, they drew.
20. The spike's containers, built both ways: with the children's elements in the container's light DOM behind `<slot>` and with them inside the container's shadow root, drawing and reconciling were the same when a child was added, removed or reordered. A walk from a light-DOM ancestor, `querySelectorAll('*')`, reached every host element with slots and the root host alone with children inside the shadow root. Inside a shadow root the glue's elements stand beside Vue's own `<style>` and render. A container removed and connected again after Vue unmounted it drew its children twice unless the glue had taken its elements away at the unmount.
21. `@a2ui/react` 0.17.0 inserts an entry's element and then assigns its `node`, and writes no attribute on it. The client's navigation sets `tabindex="-1"` on the element it lands on.
22. The spike's styles: each `<style>` landed in the shadow root of its own element, the document's head and adopted stylesheets stayed empty, a custom property set outside was read inside, and no selector of a page stylesheet reached inside. Vite rewrites `light-dark()` into a media query on the operating system's setting unless its CSS target is raised; both forms computed the same colours under Chromium's light and dark settings, and differ only when `color-scheme` is set on the element itself.
23. The spike's two builds on one page drew side by side and stayed apart, elements of one copy nested inside the other's among them. Each copy of Vue's runtime pushes onto `globalThis.__VUE_INSTANCE_SETTERS__` and `globalThis.__VUE_SSR_SETTERS__` when it is imported, sets `globalThis.__VUE__` at its first mount, puts own properties on the host elements and shadow roots it makes, adds nothing to a prototype, and creates a trusted-types policy named `vue`. Under a response header that allows that policy name once, the second copy's import does not throw, and a component of it whose template compiles to a static HTML string is not drawn. The client sets no trusted-types policy.
24. In jsdom, under Vitest, the spike's surface is drawn and read through `element.shadowRoot` with no resolve condition set. happy-dom connects a nested element before its parent, and a nested Vue element then throws.
25. The launcher's roster ([`dev-roster.mjs`](../../../scripts/dev-roster.mjs)) holds Florin on port 11007 and Redletter on 11008 in its `travel` tier, and takes a kit app's catalog package to be `<id>-catalog` in the app's folder; nothing holds port 11009 or 11109. Decision 4 of the [23.2 spec](task-23.2-the-exchange-rates-app.md) gives the places to see app port 11009 in that tier.
26. Redletter's first live runs, in the notes file: an answer of about 15,000 characters broke its JSON on the first attempt and took 37.7 s, and a short one took 9.6 s.

## Scope

1. Gazetteer in `a2uiverse-apps`: its agent, its catalog and their READMEs.
2. Gazetteer's row in the launcher's roster.
3. Gazetteer's catalog in the registry snapshot, and the client's browser tests over it.
4. Gazetteer's first live runs.
5. The notes file, carried on.
6. The documents of decision 21.
7. Out: the scaffolder's Vue template (sub-task 23.6); starting uninstalled, the offer in a slot, the preview in the Store, the travel question and the merged view (sub-task 23.7); any change to the kit, to Stellify's code, to the two contracts or to the host-module interface.

## Locked decisions

### 1. `places/`, the `travel` tier, port 11009

The app's folder is `places/` at the top level of `a2uiverse-apps`, its app id `places` and its catalog package `places-catalog`. It is in the launcher's `travel` tier. Its port is 11009 and its gRPC port 11109.

### 2. Started from the scaffolder

The scaffolder writes `places/`. Its agent is kept and its kit dependency changed to the path form. Its React catalog package is deleted, and `places-catalog` is made with `npm create vue@latest`, TypeScript and Vitest chosen, its ESLint and Prettier left out. The notes file records what was kept, what was deleted and what was changed by hand.

### 3. The product is Gazetteer

The app's name is Gazetteer. Its look is a guidebook index: one row for each place, a small square photo on the left, the name and its line on the right, the photo's credit in small quiet type beneath them, a hairline between rows, no card and no shadow. The names are set in the machine's own serif typeface and everything else in the machine's default. Ink is on the canvas's own background, light and dark following the operating system's setting, each element's own through `light-dark()`. It ships no typeface and no icons.

### 4. Gazetteer stands on English Wikipedia alone

The agent reads English Wikipedia and no other Wikimedia project. A search of category titles finds the city's tourist-attractions category, and the places are the pages of Wikipedia's search near the city and inside that category, in the search's own order. The agent does no filtering of its own beyond what the search returns.

Gazetteer's names and descriptions are English Wikipedia's. A place with no English article is not listed.

### 5. The `User-Agent` carries the repository's address

Every request carries a `User-Agent` of the app's name and version, the address of `a2uiverse-apps` on GitHub as its contact, and the HTTP library, written in the agent's code. The agent sends its requests one after another.

### 6. The city on top, nothing about the days

Gazetteer shows the city's name as Wikipedia titles it, with Wikipedia's one-line description of the city beneath it, word for word, then the places. It says nothing about the days a question names.

A name that Wikipedia holds as several places is answered in words, asking which is meant. A question naming no city is answered in words, asking for one. A city with no tourist-attractions category found is answered in words. A place that is not a city, a country, a region or a neighbourhood, is treated as a city is.

### 7. What a place says

A place is its photo, its name and Wikipedia's one-line description of it, word for word. The name is a link to the place's Wikipedia page. The article's opening text is not shown, and no map is drawn.

The photo is the page's free photo, loaded from the address the API returns at one of the standard widths, and a place with no free photo is shown without one. Each photo carries a credit that names its author and its licence, as "Photo: Jordy Meow, CC BY-SA 3.0", and opens the photo's page on Commons.

Under the list, one line says the text is from Wikipedia under CC BY-SA 4.0, linked.

### 8. A name opened in the renderer, more places through the agent

Pressing a place's name opens its Wikipedia page in a new tab, with no request to the agent.

A button under the list, "More places", is a press the agent answers with the next places in Wikipedia's order, added to the list in place. Gazetteer shows eight places at first and eight more for each press. The first live runs confirm the number or change it.

### 9. A vocabulary of six general parts

The containers are `Stack`, which lays its children out in a column or a row, and `List`, which repeats one child for each row of data. The leaves are `Text`, `Image`, a picture with its description for screen readers, `Link`, words that open a page in a new tab, and `Button`. A place is drawn as a row `Stack` holding an `Image` and a column `Stack` of a `Link`, a `Text` and a quiet `Link`.

The catalog carries the basic functions the host lends, and no function of its own.

### 10. The kit's three modes, and a snapshot of three cities

`deterministic` and `stub` read a snapshot of Wikipedia's answers, taken by a script in the app and kept in the repository: Kyoto, Lisbon and Seoul, each with its first sixteen places. The snapshot holds each photo's address, author and licence, never the file, and each entry keeps its page's address. `deterministic` mode opens on Kyoto when a question names no city the snapshot holds. `live` calls Wikipedia through plain Python functions. The model is the kit's default.

### 11. A press in `live` mode is a model turn

The kit is unchanged: in `live` mode the model answers "More places". Gazetteer's first live runs measure the wait, and the notes file records it.

### 12. Built by Vite in library mode, on the latest releases but TypeScript's

`places-catalog` is built by Vite in library mode into one entry that Stellify packs, Vue bundled in it and `@a2ui/web_core` and `zod` left as imports, with `process.env.NODE_ENV` defined in Vite's config. Stellify is unchanged.

A component is in custom element mode by its file name, `.ce.vue`. Vite's default handling of `light-dark()` is kept, and the notes file records the rewrite.

Each package is installed at its latest release of 2026-12-10, locked at an exact version. TypeScript is at 6.0.3, the latest release `vue-tsc` runs on.

### 13. The glue: Vue's own element, `node` as a declared prop

An entry's element is the class `defineCustomElement` returns, unchanged, and `node` is a declared prop of the component. No component gives a tag name. One glue module in the catalog package feeds `node.props` through web_core's `effect` and `getValue` into a Vue ref, and gives containers one way to make their children's elements by the tag each entry carries, assign each its `node` and reconcile them in place.

A container makes its children only after it is mounted. The glue moves and removes only the elements it made, and takes them away when its container is unmounted. Every component turns `inheritAttrs` off.

The guarded microtask of upstream's guide is left out. The catalog never sets the signal implementation of `@a2ui/web_core`.

### 14. A container's children stand in its light DOM, behind a slot

Every Gazetteer element draws its own content in its own open shadow root. A container places its children's elements as its own children in the light DOM and shows them through `<slot>`.

### 15. The catalog export contract is unchanged

Gazetteer exports `CATALOG` and its catalog id, and no `Provider`. Its styles live in its elements' shadow roots: it loads no stylesheet through the host and marks nothing on its frame.

### 16. `dispatchA2uiElementConnected` is left out

A container of Gazetteer's does not call `dispatchA2uiElementConnected`, as finding 58 of the findings file records for Florin. No finding is added.

### 17. What Vue leaves on the page is accepted

Each build bundles its own copy of Vue's runtime, and each copy marks the page as fact 23 has it. It is a known consequence, named in section 16 of `SPEC.md` and in the notes file, with no workaround in the catalog and no finding.

### 18. What proves 23.4

1. The gates of decision 19, and `stellify check` and `stellify pack` over `places-catalog`.
2. The platform's browser tests, over Gazetteer's packed catalog in the registry snapshot, replaying the screen its `deterministic` mode paints for Kyoto:
   1. Gazetteer's screen is drawn in its look, each element's content in its own shadow root, and nothing of Gazetteer's is in the document's head or its adopted stylesheets.
   2. A place's name is a link to its Wikipedia page that opens in a new tab, and pressing it sends nothing to the agent.
   3. "More places" sends the press, and the answer, the agent's own given by the test standing in for the orchestrator, is drawn in place: the new rows added and the rows already there kept.
   4. With the operating system's setting dark, the ink and the background follow, and they return when it turns light.
   5. Gazetteer, Redletter and Florin on one page are each drawn in their own look.
   6. The client's navigation finds a place by its data path and lands on it.
   7. The test answers the picture requests itself, and no test reaches Wikimedia: a place with a photo shows it with its credit, and a place without one is drawn without.
3. Gazetteer's first live runs, through the tunnel: published by Stellify, installed, started by the launcher in its `travel` tier, asked one question naming a city and days, a name pressed, "More places" pressed and its wait measured. The runs confirm the number of places of decision 8, and that the `User-Agent` of decision 5 is not rate-limited.
4. `pnpm verify` is green in both repositories, and the client's browser suite passes.

### 19. Inside `pnpm verify`

`places-catalog` answers the four scripts `pnpm verify` runs in every workspace package with Vue's and Vite's own tools: `build` with Vite, `typecheck` with `vue-tsc`, `test` with Vitest on jsdom, and `check` with `stellify check`. Its `prepare` script builds it for the registry snapshot. The root lint config gains one block for the package, with `eslint-plugin-vue` and without the React rules, and the root formatter formats its `.vue` files with Prettier as it is.

### 20. Wikipedia is credited

Wikipedia is credited in Gazetteer's README and in its card's description. The agent's README credits Wikipedia for the snapshot's text under CC BY-SA 4.0 and says the photos stay on Wikimedia's servers.

### 21. The documents

In `a2uiverse-apps`:

1. Gazetteer's README, its agent's and its catalog's, with the credits of decision 20.
2. The root README and `CLAUDE.md`: Gazetteer's rows in the tables, and every sentence Gazetteer makes false.

In `a2uiverse`:

3. The notes file: a section for Gazetteer, shaped as Redletter's, with what was read before building, what building it took and the first live runs.
4. `SPEC.md`: section 9.4, Gazetteer among the travel apps; section 16, what Vue leaves on the page.
5. The launcher's README ([`scripts/README.md`](../../../scripts/README.md)) and the [tunnel environment](../tunnel-environment.md): port 11009.
6. The registry snapshot's README and the client's README: Gazetteer's catalog among the packed ones, and its canned screen.
7. `_dev/TODO.md`.

A findings file changes only if a finding is made. What Vue and Vite made harder goes in the notes file, and in no findings file.

## Invariants

1. The kit, Stellify, the two contracts and the host-module interface are unchanged.
2. Gazetteer's agent is written to its vendor, never to the merge (invariant 3 of the phase spec).
3. Text from Wikipedia is shown as Wikipedia gives it, never shortened or reworded.

## Open items

Left to the implementation plan:

1. Each component's properties.
2. The words of the answers in words, and of the two credit lines.
3. Which category is taken when a city's name matches several, as "Tourist attractions in Nara (city)" and "Tourist attractions in Nara Prefecture".
4. The photo's standard width.
5. The canned screen the browser tests replay, and the level at which the navigation test of decision 18 runs.
6. The names and shapes of the agent's Python functions.
