# Phase 23 — Universal catalogs

Phase 23 of [`_dev/TODO.md`](../../TODO.md). Three small apps are built in `a2uiverse-apps`, each a kit agent with a catalog of its own implemented as custom elements in a different web framework: Angular, Vue and Svelte. The platform hosts such a catalog as it hosts a React one. Amends sections 7, 9.1, 9.2, 9.4, 10, 14, 15 and 16 of [`SPEC.md`](../../../SPEC.md).

These words are used throughout.

1. The universal contract is upstream A2UI's contract for a custom element used as a component: a catalog entry pairs a component's schema with a tag name and an element class, the renderer gives the element its `node`, and the element binds itself.
2. `node` is the object `@a2ui/web_core` resolves for one component: its properties, its children and its bindings.
3. The host is the renderer that creates a custom element and puts it in the page. In the client it is `@a2ui/react`.
4. The glue is the code that joins a framework's component to the universal contract: it takes `node` and hands its values to the component, and in a container it creates each child's element and hands it its `node`.
5. A container is a component that holds children.
6. A build is one artifact of a catalog id, and the frame is the element the client mounts a catalog in (sections 9.1 and 9.2 of `SPEC.md`).
7. The kit is `a2ui-agent-kit`, the vendor-agent SDK of `a2uiverse-apps`. A kit agent is an agent built on it.
8. Stellify is the platform's pack and publish tool. The scaffolder is `create-a2ui-agent` in `a2uiverse-apps`.
9. The two contracts are the catalog export contract and the catalog artifact contract of the platform sdk ([`catalog.json`](../../../packages/sdk/contracts/catalog.json) and [`catalog-artifact.schema.json`](../../../packages/sdk/contracts/catalog-artifact.schema.json)).
10. Spartan UI is a design-system library for Angular. `spartan-a2ui-adapter` is a sibling repository that maps Spartan UI to an A2UI v0.8 catalog rendered by `@a2ui/angular`.
11. Findings 24 to 26 are three entries of [`_dev/a2ui-findings.md`](../../a2ui-findings.md), each a reason an element made by `@a2ui/angular` is not drawn inside `@a2ui/react`: the element throws when it is connected before it has its `node` (24), `@a2ui/angular` replaces the signal implementation of `@a2ui/web_core` for the whole module (25), and a native Angular container looks its children up in its own processor (26).
12. The upstream check is decision 17 of the [Phase 21 spec](phase-21-v1-0-migration.md): each sub-task starts by reading the releases on npm and PyPI of the packages A2UIVerse uses beside the versions it pins, and the upstream pull requests it waits on; its spec opens with what the check read; a new release moves the pin, and the sub-task that starts absorbs the move in both repos.

Read on 2026-12-04, the facts these decisions rest on.

1. Upstream's guide to universal components, at the pinned commit `f30d0c1bf` ([`authoring-universal-components.mdx`](https://github.com/a2ui-project/a2ui/blob/f30d0c1bf36cdb69e6ed3ed412c17737b7b8575f/docs/site/src/content/docs/guides/authoring-universal-components.mdx)), says: "the renderer contract has no Lit dependency. Any class extending `HTMLElement` and implementing `A2uiWebComponentElement` works across Lit, React, and Angular". Its example binds through `GenericBinder` of `@a2ui/web_core`.
2. Upstream's web renderers are React, Lit and Angular, at the pinned commit and at `upstream/main` `53a931343`. Its [Community Projects page](https://github.com/a2ui-project/a2ui/blob/53a931343970b374ee4a213ef036282afd5f27b4/docs/site/src/content/docs/ecosystem/renderers.mdx) lists a Vue renderer for v0.8 and v0.9.x and a Svelte renderer for v1.0, each maintained by its author.
3. Findings 24 to 26 are in the code of `@a2ui/angular` 0.17.0, reproduced on 2026-12-02.
4. `@a2ui/react` 0.17.0 creates a custom element entry as an empty tag and assigns its `node`. The element makes its own children.
5. No catalog in either repo defines custom elements of its own. Shop A's, Shop B's and Shelfmark's catalogs and the client's basic catalog are the basic elements of `@a2ui/web_core`, and the five vendor catalogs are React components.
6. The host-module interface `0.17.0-v1.0` lends `@a2ui/web_core/v1_0`, which exports `GenericBinder`, `ComponentContext` and `registerUniversalElement`. Stellify refuses an import from the root of `@a2ui/web_core` or from `@a2ui/web_core/universal`, and bundles every import the host does not lend into the artifact.
7. The catalog export contract requires `CATALOG` and takes `Provider`, a React component, as optional: "absent, a passthrough wraps them".
8. The client's navigation into a fragment finds components by a search under the fragment's boundary that reads each element's `node` ([`bindingIndex.ts`](../../../apps/client/src/canvas/navigation/bindingIndex.ts)), and the search does not enter a shadow root. An artifact's stylesheets are adopted on the document alone ([`host.ts`](../../../apps/client/src/catalogs/host.ts)).
9. A page has one custom element registry, and a tag name is defined once. A second build of a catalog, or a second vendor, that registers a tag name already defined fails, and its slot shows a failure. Nothing in Stellify, the sdk or the client reads a tag name. `@a2ui/react` numbers the tags of the elements it makes for React entries.
10. Vue's [`defineCustomElement`](https://vuejs.org/api/custom-elements) and Svelte's [`customElement` option](https://svelte.dev/docs/custom-elements-api) render into a shadow root by default.
11. [Frankfurter](https://frankfurter.dev/) serves exchange rates with no key. [Nager.Date](https://nagerholidays.com/api) serves public holidays with no key; its [README](https://github.com/nager/Nager.Date) ends support for its v3 API on 2027-01-31, and its terms say "The Web API can be used for private or non-profit projects. For commercial purposes we require active sponsorship." A2UIVerse, local and not deployed, is read as outside the second sentence. Wikimedia's APIs take no key, require a `User-Agent` that carries contact details, and limit unauthenticated requests since March 2026 ([access policy](https://www.mediawiki.org/wiki/Wikimedia_APIs/Access_policy)). _Read again by task 23.3 (its fact 8 and decision 3):_ Nager.Date's terms hold a second sentence on use, "It is not allowed to use the holiday information to publish or operate your own holiday portal.", and its current API is version 4 at `nagerholidays.com`.
12. Spartan UI reached 1.0 in June 2026 ([changelog](https://www.spartan.ng/documentation/changelog)). In `@spartan-ng/brain` `0.0.1-alpha.645`, as `spartan-a2ui-adapter` installs it, the dialog, the hover card, the navigation menu, the select and the tooltip use Angular CDK's overlay. In Angular CDK 21.0.0 an overlay's container is attached to `document.body` by default, the container class can be replaced, and a connected overlay can be drawn as a native popover.

## Scope

1. Three new apps in `a2uiverse-apps`, each a kit agent with a catalog of its own implemented as custom elements: one in Angular on Spartan UI, one in Svelte, one in Vue.
2. The platform naming a custom element's tag for each build, and reaching into open shadow roots.
3. The platform fixes that the three catalogs force.
4. A catalog template in the scaffolder for each of the three frameworks. _Withdrawn with decision 14._
5. A notes file of what building the three catalogs took beyond the documentation.
6. The proof: the gates, the platform's automated tests, Stellify and one live sitting.
7. The writing: decision 17.
8. Out:
   1. Taking findings 24 to 26 upstream, and any use of `@a2ui/angular`.
   2. A framework other than Angular, Vue and Svelte. A plain `HTMLElement` appears only as a fixture of the platform's tests.
   3. A design-system library on the Vue catalog or the Svelte catalog.
   4. The community renderers for Vue and Svelte.
   5. A custom element drawing a child of another catalog in that catalog's frame (finding 42 of `_dev/a2ui-findings.md`). Each new catalog is used alone on its surfaces.
   6. Navigation into a closed shadow root.
   7. The host lending a framework's runtime. Each artifact bundles its own.
   8. Sign-in on the three new apps.
   9. An agent built without the kit, and a transport other than A2A.
   10. Any change to Weathervane, Shelfmark, Google Calendar or their catalogs, a change for the merge among them.
   11. Any change to `spartan-a2ui-adapter`.
   12. A question answered in place on the canvas being looked at.
   13. A recording, and the guide and the demo of Phase 24 (the community proposal).

## Locked decisions

### 1. What the phase claims

An A2UI agent whose catalog is built in a common web framework can join A2UIVerse.

### 2. Each framework's own custom elements, the universal contract implemented directly

A catalog's components are made into custom elements by its framework's own feature for it, and the element implements the universal contract itself, binding from its `node`. `@a2ui/angular` is not loaded. Findings 24 to 26 are handled outside this phase.

_Amended by task 23.2 decision 1._ The element binds from its `node`, as upstream's guide has it on `upstream/main` `642b3e0be`; the decision read "binding through `GenericBinder` of `@a2ui/web_core`".

### 3. Angular, Vue and Svelte

The three frameworks are Angular, Vue and Svelte.

### 4. One new app for each catalog, its agent on the kit

Each catalog belongs to a new app of its own in `a2uiverse-apps`, and the app's agent is a kit agent. The number of apps is not held to three.

### 5. A question decides the apps, and the question is travel

The new apps are the ones that answer one question together on one canvas, a person asking what to know before a trip to a city on given days. Each framework has at least one of them.

| App             | Public source    | Framework | Components               | Renders into |
| --------------- | ---------------- | --------- | ------------------------ | ------------ |
| Exchange rates  | Frankfurter      | Angular   | Spartan UI               | light DOM    |
| Public holidays | Nager.Date       | Svelte    | written for this catalog | Shadow DOM   |
| Places to see   | Wikimedia's APIs | Vue       | written for this catalog | Shadow DOM   |

Weathervane, Shelfmark and Google Calendar join the question as they are. Google Calendar puts a vendor catalog of React components on the canvas beside the three new ones, and its sign-in is part of the sitting.

### 6. A vocabulary of its own, containers among it

Each new catalog is its own component vocabulary, made whole in its framework, its containers included. It holds no React component and none of the basic elements of `@a2ui/web_core`.

### 7. The glue lives in each catalog

Each catalog package carries its own glue as its own code. No shared library holds it, in `a2uiverse-apps` or in the platform sdk.

### 8. One catalog on a design-system library

The Angular catalog wraps Spartan UI. The Svelte catalog and the Vue catalog are written without a library, in their framework's own components and styles. `spartan-a2ui-adapter` is read for its mapping of Spartan UI's components to A2UI's, and none of its code is used.

### 9. An overlay inside the frame

The Angular catalog holds Spartan UI's select, for choosing a currency, and the select's overlay is drawn inside the catalog's frame.

### 10. Each framework's default: light DOM on Angular, Shadow DOM on Vue and Svelte

The Angular catalog renders into the light DOM. The Vue catalog and the Svelte catalog render into shadow roots, their frameworks' default. The platform supports both: what it does inside a fragment reaches into open shadow roots, nested ones among them. Navigation that meets a closed shadow root falls back as section 7 of `SPEC.md` has it.

### 11. The platform names the tags

A catalog gives each entry an element class and a tag name and registers nothing itself. The client registers each element under a tag name of that build's own when it loads the build, so two builds of one catalog, and two vendors, never collide.

### 12. Built by the book, on the latest release

Each catalog is written from public documentation alone: upstream's guide to universal components, its framework's own documentation and, for the Angular catalog, Spartan UI's. It installs the latest release of each package on the day its sub-task starts, locked at exact versions.

A released package that blocks the catalog is a finding, recorded in `_dev/a2ui-findings.md` and worked around inside the catalog in the smallest way.

### 13. The platform gives way, and asks only what the two contracts say

A catalog that is built by the book and does not pack or is not drawn is a platform finding. It is fixed as a sub-task of this phase, before the acceptance sitting, and the catalog is not changed to suit the platform. A fix that would overturn a decision locked in `SPEC.md` or in an earlier phase spec goes back to the user as a question.

What the platform asks of a catalog is what the two contracts say. A new requirement, decision 11's among them, is written into the contracts.

### 14. The scaffolder gains a template for each framework

Once the three catalogs are built, the scaffolder gains a catalog template for Angular, one for Vue and one for Svelte, each drawn from its catalog and carrying the glue as generated source that the vendor owns. Each template is tested through scaffold, pack and paint.

_Withdrawn on 2026-12-11._ The scaffolder gains no catalog template for Angular, Vue or Svelte, and sub-task 23.6 is not built. Scope item 4, item 4 of decision 16, item 3 of decision 17 and item 6 of decision 20 are withdrawn with it.

### 15. The upstream check keeps going

The upstream check runs at the start of every sub-task of this phase, as in Phase 22.

### 16. What proves the phase

1. The gates: each catalog's own tests, formatting and lint pass in its own toolchain, and `pnpm verify` is green in both repos.
2. The platform's automated tests: a catalog with custom elements of its own is drawn by the client; two builds of it on one page are each drawn in their own build; navigation lands on an element inside an open shadow root and inside a nested one.
3. Stellify packs, previews and publishes each new app with its catalog artifact.
4. Each of the scaffolder's three new templates is scaffolded, packed and painted. _Withdrawn with decision 14._
5. One live sitting through the tunnel in the browser ([tunnel environment](../tunnel-environment.md)), on scratch state, started by the launcher.
   1. The three new apps are published. The public holidays app starts uninstalled, is offered in its slot on the travel question and is installed there, and its preview is drawn in the Store. The launcher installs the other two.
   2. One travel question on one canvas is answered by the three new apps, Weathervane, Shelfmark and Google Calendar, signed in.
   3. Each new app answers live and is drawn in its own catalog.
   4. Each new fragment takes a press. In the exchange rates fragment an amount is typed and a currency is chosen through the select, its overlay drawn inside the frame.
   5. A merged view over the days lands, and a press on one of its cells lands on the entry it names inside the public holidays fragment.
6. Every finding is closed or filed: a platform finding fixed under decision 13, a framework's or a package's recorded in the findings files.

A merged view that does not land because of what an agent's data holds goes back to the user as a question. No recording is made.

### 17. The documents the phase changes

In `a2uiverse-apps`:

1. Each new app's README and each new catalog's README.
2. The root README: its tables, and every sentence the new apps make false.
3. The scaffolder's README: the three new templates. _Withdrawn with decision 14._

In `a2uiverse`:

4. [`SPEC.md`](../../../SPEC.md): section 9.1, where a catalog implementation is "the React components", and its account of the catalog export contract; section 9.2, a catalog of custom elements among the kinds of catalog, and the frame rule in the light DOM and in a shadow root; section 9.4, the three new apps; section 10, the tag named for each build; section 7, navigation landing inside a shadow root; section 14, a line of the protocol delta register for each deviation the phase makes; sections 15 and 16, the lines the phase touches.
5. The two contracts: decision 11's requirement, and any other the phase adds.
6. The design records [`client.md`](../../../docs/design/client.md) and [`app-install.md`](../../../docs/design/app-install.md), where platform code changes. Whether a new record is needed is left to the platform sub-tasks.
7. Stellify's README ([`packages/stellify/README.md`](../../../packages/stellify/README.md)).
8. The launcher's README ([`scripts/README.md`](../../../scripts/README.md)) and the [tunnel environment](../tunnel-environment.md): the new apps' ports.
9. The two findings files, [`_dev/a2ui-findings.md`](../../a2ui-findings.md) and [`_dev/a2a-findings.md`](../../a2a-findings.md).
10. `_dev/TODO.md`.

### 18. A notes file for the guide

A notes file of its own in `_dev/docs/`, beside [Phase 22's](../phase-22-joining-a2uiverse-notes.md), is kept while the three catalogs are built. It records every step that building a catalog took and that upstream's guide and the framework's documentation do not cover. It holds facts only, and the guide itself stays Phase 24's.

### 19. Answering in place stays in the Backlog

The Backlog line of `_dev/TODO.md` for a question that changes only part of the canvas on screen is not part of this phase. It stays in the Backlog, and its words "Worth discussing before Phase 23" are brought up to date.

### 20. The sub-tasks and their order

1. The platform naming the tags, in `a2uiverse`, first.
2. The exchange rates app, in Angular on Spartan UI.
3. The public holidays app, in Svelte.
4. The places to see app, in Vue.
5. The platform reaching into open shadow roots, in `a2uiverse`, in any order with the three apps and before the acceptance sitting.
6. The scaffolder's three templates, after the three apps. _Withdrawn with decision 14._
7. Acceptance, last.

A platform finding becomes a sub-task of its own when it is found, and lands before the acceptance sitting.

## Invariants

1. An existing A2UI agent composes with zero changes (section 14 of `SPEC.md`).
2. No new catalog holds React code. It exports no `Provider`.
3. An agent is written to its vendor, never to the merge (section 9.4 of `SPEC.md`). The three new agents follow it, and no existing agent is changed for the merge.
4. The kit changes only where a new app forces it, and the app's spec names the change.
5. Every run of the sitting is live.

## Open items

Left to each app's own spec:

1. The product's name and look, and the components of its vocabulary.
2. Its folder, its ports and its tier in the launcher.
3. Which of the kit's modes it runs in, and its model.

Left to the spec of the platform naming the tags:

4. How the client names a tag for a build.
5. Whether the version of the host-module interface changes.
6. Whether a catalog that registers its own elements is caught at publish.

Left to the exchange rates app's spec:

7. How the Angular catalog is built so that Stellify can pack it. An Angular library's standard build output may need a step that Stellify's bundler does not run; this has not been checked.
8. How the overlay is kept inside the frame, with several fragments of the catalog on one page.
9. Whether the catalog export contract needs a way into the frame for a catalog that is not React.

Left to the places to see app's spec:

10. The contact details its `User-Agent` carries.

Left to the acceptance spec:

11. The words of the travel question. _Settled by task 23.7's decision 4._
