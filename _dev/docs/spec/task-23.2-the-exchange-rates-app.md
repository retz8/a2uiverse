# 23.2 — The exchange rates app

Sub-task 23.2 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md), an `[apps]` sub-task. It builds Florin, the exchange rates app, in `a2uiverse-apps`: a kit agent over Frankfurter with a catalog of its own made as custom elements in Angular on Spartan UI (decisions 2, 5 to 9, 12 and 18 of the phase spec). It settles the items the phase spec leaves to it: the product's name and look and the components of its vocabulary; its folder, its ports and its tier in the launcher; the kit's modes it runs in and its model; how the Angular catalog is built so that Stellify can pack it; how the overlay is kept inside the frame with several fragments of the catalog on one page; and whether the catalog export contract needs a way into the frame for a catalog that is not React.

The upstream check (phase decision 15) read on 2026-12-08, with `upstream/main` at `642b3e0be` of 2026-12-08, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.0 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. `upstream/main` holds the commit that prepares `a2ui-core` 0.9.0 and `a2ui-agent-sdk` 0.14.0 (`df7e20832`); PyPI held neither when the check read it, at the start of the sub-task and again before this spec was written. Three searches of the issues and pull requests of `a2ui-project/a2ui`, for an Angular custom element, an Angular universal component and `createCustomElement`, found pull request 2211 alone, closed, which made `@a2ui/angular` host universal web components on v0.9.

These words are used throughout.

1. Florin is the exchange rates app. Its agent is a kit agent, an agent built on `a2ui-agent-kit`, the vendor-agent SDK of `a2uiverse-apps`. The scaffolder is `create-a2ui-agent` in that repository.
2. Upstream's guide is the guide to universal components, `docs/site/src/content/docs/guides/authoring-universal-components.mdx` of `a2ui-project/a2ui`. Its no-Lit example is the `StatBadgeElement` of its section on writing a universal component without Lit.
3. `node` is the object `@a2ui/web_core` resolves for one component: its properties, its children and its bindings. The host is the client's own A2UI runtime, `@a2ui/react` and `@a2ui/web_core` at 0.17.0, lent to a build through the host-module interface `0.17.0-v1.0`.
4. The glue is the code that joins an Angular component to the universal contract (the phase spec's words).
5. A build is one catalog artifact of a catalog id, and the frame is the element the client mounts a catalog in, marked with the build (sections 9.1, 9.2 and 10 of [`SPEC.md`](../../../SPEC.md)).
6. The two contracts are the catalog export contract and the catalog artifact contract of the platform sdk ([`catalog.json`](../../../packages/sdk/contracts/catalog.json) and [`catalog-artifact.schema.json`](../../../packages/sdk/contracts/catalog-artifact.schema.json)).
7. Stellify is the platform's pack and publish tool. The registry snapshot is [`packages/registry-snapshot`](../../../packages/registry-snapshot/README.md), the packed catalog artifacts the client's tests and its preview server load.
8. The CDK is `@angular/cdk`. The application builder is `@angular/build:application`, the builder of a new Angular workspace.
9. The findings file is [`_dev/a2ui-findings.md`](../../a2ui-findings.md). The notes file is the file of decision 18 of the phase spec, named in decision 22 below.
10. The spike is a throwaway Angular workspace built and loaded on a plain page on 2026-12-08, outside both repositories.

Read on 2026-12-08, the facts these decisions rest on.

1. Upstream's guide at the pinned commit `f30d0c1bf`, which the phase spec cites, has its no-Lit example take a `context` setter and bind through `GenericBinder`. At `upstream/main` `642b3e0be`, after pull request 4601 of 2026-12-05, [the example](https://github.com/a2ui-project/a2ui/blob/642b3e0be42085ab958842341adfe15042a54146/docs/site/src/content/docs/guides/authoring-universal-components.mdx) takes a `node` getter and setter, subscribes to `node.props` with `effect` and `getValue`, has a container create each child by its entry's tag, assign its `node`, reconcile its children in place and call `dispatchA2uiElementConnected`, and imports from the root of `@a2ui/web_core` and from `@a2ui/web_core/universal/host`.
2. `@a2ui/web_core` 0.17.0 has no `universal/host` export path; commit `9ffba640b` of 2026-12-02 added it, and no release carries it. Of the names the example at `upstream/main` uses, the host-module interface lends `effect`, `getValue`, `isComponentNode`, `ResolvedBinding`, `registerUniversalElement` and `isWebComponentImplementation` from `@a2ui/web_core/v1_0`. It does not lend `dispatchA2uiElementConnected`, which 0.17.0 exports from `@a2ui/web_core/universal` alone, a path Stellify refuses (decision 7 of the [23.1 spec](task-23.1-the-platform-names-the-tags.md)). `@a2ui/react` 0.17.0 and the client's source do not mention the event that function dispatches; on `upstream/main` the Angular renderer alone refers to it.
3. Finding 25 of the findings file: `@a2ui/angular` replaces the signal implementation of `@a2ui/web_core` for the whole module, which breaks a React surface on the same `@a2ui/web_core`. The findings file's highest entry is 57.
4. [Frankfurter](https://frankfurter.dev/) serves its current API at `/v2/` with no key and no stated quota; "The v1 API is deprecated in favor of v2, but remains available indefinitely." v2 serves the latest rate of a pair, the rate on a date and a daily series over a date range, and lists 200 entries by default, 161 of type `currency`, 35 of type `crypto` and 4 of type `metal`. It has no conversion endpoint.
5. The basic functions of A2UI v1.0 format numbers, currencies and dates and do no arithmetic. The GitHub catalog carries five functions of its own.
6. In `a2uiverse-apps`, the kit agents over a vendor's service are top-level folders on ports 11001 to 11005, the launcher's `default` tier; `mocks/` takes ports from 12001 and `long-tail/` from 13001. The pnpm workspace and the agents' test script find a top-level app with no change. The launcher starts the `default` tier when no tier is named, builds each app's catalog before it starts the app, and takes a kit app's catalog package to be `<id>-catalog`. Port 11006 is the upstream restaurant finder's in the [tunnel environment](../tunnel-environment.md). A kit agent answers gRPC 100 above its port.
7. The kit has three modes: `deterministic`, its default, where the app answers a question and a press in its own code with no model; `stub`, the model over tools that read canned data; and `live`, the model over the app's tools, a plain list of Python functions among what it takes. In the two model modes the kit turns every press into a prompt for the model. Its default model is `gemini-3.8-flash`. The kit asks no recorded material of `deterministic`; the repository's README has canned data "recorded from live runs, not written by hand".
8. The scaffolder always writes an app's README, a kit agent and a catalog package, the catalog `basic` or `custom`, where `custom` is a React catalog. The agent it writes takes the kit as a git dependency; an app inside `a2uiverse-apps` takes it by path.
9. Stellify bundles the package's built entry, the file `exports["."]` names, with esbuild, and runs no Angular compiler and no linker. It carries a stylesheet only when the entry's code imports it, and refuses a stylesheet holding an `@import`. Its optional config has four fields.
10. Angular's [guide to custom elements](https://angular.dev/guide/elements) has `createCustomElement` of `@angular/elements` give the element "a property for each input of the corresponding component". No Angular document describes subclassing the class it returns. [Angular's guide to libraries](https://github.com/angular/angular/blob/v22.3.2/adev/src/content/tools/libraries/creating-libraries.md) has a library published in partial compilation, which "cannot be bundled directly" and is finished by the Angular linker; `@spartan-ng/brain` is published so. The application builder compiles fully and links. Angular 22 requires TypeScript 6.0 and Node 22.22.3 or later.
11. The CDK's [overlay guide](https://github.com/angular/components/blob/v22.3.2/src/cdk/overlay/overlay.md) at 22.3.2: an overlay is drawn as a native popover where the browser supports one, inserted by default in one container under `document.body`; a connected overlay's position strategy takes `withPopoverLocation`, whose `'inline'` "Inserts the popover in the DOM immediately following its trigger element"; a browser without the Popover API takes the container under `document.body`.
12. Spartan UI's select at 1.11.3 creates its overlay inside `@spartan-ng/brain` and has no input for its place. Its [`provideSpartanHlm`](https://github.com/spartan-ng/spartan/blob/v1.11.3/libs/helm/utils/src/lib/provide-spartan-hlm.ts) turns native popovers off for the whole application. Its tool copies the styled components into the project in one of six named styles, its theme is a block of CSS variables on `:root` and one on `.dark`, its dark styles apply under an ancestor carrying the `dark` class, and it ships no typeface ([installation](https://www.spartan.ng/documentation/installation)).
13. The latest releases on the day: Angular and the CDK 22.3.2, `@spartan-ng/brain` and `@spartan-ng/cli` 1.11.3, Tailwind 4.3.5.
14. The spike, with the application builder writing no index file, no hashed names and the two host packages left external: one `main.js` of 283 kB optimized and no other chunk, its export and its top-level `await` kept, no partially compiled code left in it; esbuild with Stellify's options bundled it with no warning. A stylesheet came out beside it that `main.js` does not import and that holds no `@import`. A component input named `node` gave the element a `node` property, and a value assigned before and after insertion reached the component, the later one some frames on. Angular destroys a component 10 ms after its element leaves the DOM.
15. The spike's overlay: with the CDK's defaults the select's overlay opened under `document.body`; with the CDK's `OverlayPositionBuilder` replaced by one that adds `withPopoverLocation('inline')`, it was inserted after its trigger, still in the top layer, and two selects under two parents each opened under their own.
16. The spike's styles: a component's own styles became a `<style>` in `document.head`, their selectors carrying an attribute of the component; the CDK appended a `<style>` of its `.cdk-overlay-*` rules to `document.head`, page-wide, and created an empty container under `document.body` also when the overlay was inserted inline.
17. The built stylesheet writes Tailwind's variables on `:root, :host` inside `@layer theme`, the default line height and font on `html, :host` inside `@layer base`, and Spartan UI's theme on `:root` at the top level. The client's stylesheet loader ([`host.ts`](../../../apps/client/src/catalogs/host.ts)) puts an `@layer`, `@media` or `@supports` block inside the build's `@scope` whole, where `:root` and `html` match nothing, and leaves a top-level rule aimed only at `:root`, `html` or `body` page-wide, as section 10 of `SPEC.md` has it. A Backlog line of `_dev/TODO.md` records the first case for Primer's ProgressBar. This is read from the code and has not been run.
18. The catalog export contract takes `Provider`, a React component, as optional. Google Calendar's catalog uses its `Provider` for a wrapper carrying its class, its light or dark marking and loading its stylesheets, and reads `prefers-color-scheme` itself. Decision 5 of the 23.1 spec has an element selected "by a class or an attribute the element puts on itself". The client's own rule for a fragment's boundary has "a menu still reaches past the slot".
19. `pnpm verify` in `a2uiverse-apps` runs `build`, `typecheck`, `test` and `check` in every workspace package, the agents' tests, and lint and format from the root. The root lint config applies its React rules to every catalog package's TypeScript. The React catalogs are on TypeScript 5.9.
20. Section 16 of `SPEC.md` records Primer's `live-region`, an element a library bundled in a build defines for itself page-wide.

## Scope

1. Florin in `a2uiverse-apps`: its agent, its catalog and their READMEs.
2. The launcher's `travel` tier and Florin's row in its roster.
3. Florin's catalog in the registry snapshot, and the client's browser tests over it.
4. Florin's first live runs.
5. Finding 58 of the findings file, and the platform finding of decision 18.
6. The notes file, started.
7. The documents of decision 22.
8. Out: the fix of the client's stylesheet loader (sub-task 23.8); any change to the kit, to Stellify's code, to the two contracts or to the host-module interface; the scaffolder's Angular template (sub-task 23.6); the acceptance sitting, the other apps and the merged view (sub-task 23.7); a new design record; reporting a finding upstream.

## Locked decisions

### 1. The book is upstream's guide as it stands on `upstream/main`

Florin's catalog follows upstream's guide at `upstream/main` `642b3e0be`. An element binds from its `node`. The catalog imports from `@a2ui/web_core/v1_0`, as the two contracts require.

Decision 2 of the phase spec is amended: the element binds from its `node`, where it read "binding through `GenericBinder` of `@a2ui/web_core`".

### 2. A converter, and the pair's rate over the last days

Florin shows a converter: an amount, a currency to convert from, a currency to convert to, the result, and the rate with its date. Below it, it shows the pair's rate over the last days as dated rows.

### 3. The amount in the renderer, the currency through the agent

Typing an amount recomputes the result in the renderer, from the rate in the data model, through a function of the catalog's own. Choosing a currency is a press the agent answers with the new pair's rate and dated rows.

While the agent fetches a newly chosen pair, the result keeps showing the earlier pair whole.

### 4. `rates/`, a tier of its own, port 11007

The app's folder is `rates/` at the top level of `a2uiverse-apps`, and its catalog package is `rates-catalog`. The launcher's roster gains a tier named `travel`, which holds it. Its port is 11007 and its gRPC port 11107.

The public holidays app and the places to see app take ports 11008 and 11009 in the same tier.

### 5. The product is Florin

The app's name is Florin. Frankfurter is credited in its README and its description.

### 6. Spartan UI as its tool generates it

Florin's look is the style and the theme Spartan UI's tool offers by default, light and dark, following the operating system's setting. It ships no typeface.

### 7. A vocabulary of nine general parts

The containers are `Card`, `Stack`, and `List`, which repeats one child for each row of data. The leaves are `Text`, `NumberField`, `Select`, `Button`, `Item`, a row holding a label and a value, and `Separator`. `Button` swaps the two currencies, a second press.

The catalog carries the basic functions the host lends and the one function of its own (decision 3).

### 8. Frankfurter v2, currencies only

The agent reads Frankfurter's v2 API. The select offers the entries of type `currency`.

### 9. The kit's three modes

`deterministic` and `stub` read a snapshot of Frankfurter's answers, taken by a script in the app and kept in the repository. `live` calls Frankfurter through plain Python functions: the list of currencies, a pair's latest rate, a pair's rates over a range. The model is the kit's default.

### 10. A press in `live` mode is a model turn

The kit is unchanged: in `live` mode the model answers a chosen currency and the swap. Florin's first live runs measure the wait and the notes file records it. A wait that is poor for a converter goes back to the user as a question.

### 11. Started from the scaffolder

The scaffolder writes `rates/`. Its agent is kept and its kit dependency changed to the path form. Its React catalog package is deleted, and `rates-catalog` is made with Angular's and Spartan UI's own tools. The notes file records what was kept, what was deleted and what was changed by hand.

### 12. An Angular application, built with the application builder

`rates-catalog` is an Angular application built with the application builder into one entry that Stellify packs. Stellify is unchanged.

### 13. An entry file of the package's own brings the stylesheet

The package carries an entry file that imports the built stylesheet and re-exports the built entry, and `exports["."]` names it.

### 14. The glue: Angular's own element, `node` as an input

An entry's element is the class `createCustomElement` returns, unchanged, and `node` is an input of the component. One glue module in the catalog package subscribes to `node.props` as upstream's guide shows and hands the values to the component, and gives containers one way to create their children's elements by the tag each entry carries, assign each its `node` and reconcile them in place.

The catalog never sets the signal implementation of `@a2ui/web_core`.

### 15. The overlay is inserted beside its trigger

Florin replaces the CDK's `OverlayPositionBuilder` in its Angular application so that a connected overlay is inserted in the DOM after its trigger, inside the fragment that holds it. Florin does not call `provideSpartanHlm`.

The overlay is drawn in the top layer and is not clipped by its slot. In a browser without the Popover API the CDK inserts it under `document.body`, where Florin's styles do not reach.

### 16. The catalog export contract is unchanged

Florin exports `CATALOG` alone. Each element marks itself: the class its styles select it by, and the `dark` class when the operating system's setting is dark. Florin's one Angular application is made when the build's module loads.

Amended by decision 9 of the [23.8 spec](task-23.8-a-rule-aimed-at-the-document.md): Florin marks its frame, the nearest ancestor of what it draws that carries `data-catalog-build`, with the `dark` class when the operating system's setting is dark, where each element put the `dark` class on itself.

### 17. `dispatchA2uiElementConnected` is left out

A container of Florin's does not call `dispatchA2uiElementConnected`. The call is added when a release Florin is built on exports the function on a path the host lends.

Finding 58 of the findings file records it with the import path of decision 1, as one finding: upstream's guide names an import path and a function that the 0.17.0 release does not give a catalog.

### 18. Tailwind's variables not reaching the frame is a platform finding

A stylesheet that writes its variables on `:root` or `html` inside an `@layer`, `@media` or `@supports` block, as Tailwind 4 does, is not drawn in a build's frame, and Spartan UI's theme at the top level is written page-wide (fact 17). It is a platform finding under decision 13 of the phase spec, and Florin's catalog is not changed for it. It becomes sub-task 23.8 of `_dev/TODO.md`, with a spec of its own.

The order: this sub-task goes as far as a packed artifact and a failing browser test over it, which is the finding's reproduction; sub-task 23.8 lands; then decision 20 is completed.

### 19. Angular's and the CDK's styles in the head are accepted

Florin's own components carry no component-level styles. The `<style>` the CDK appends to `document.head` and the empty container it creates under `document.body` are a known consequence, named in section 16 of `SPEC.md` and in the notes file.

### 20. What proves 23.2

1. The gates of decision 21, and `stellify check` and `stellify pack` over `rates-catalog`.
2. The platform's browser tests, over Florin's packed catalog in the registry snapshot: the result recomputes as an amount is typed; the select opens with its overlay inside the frame; two Florin fragments on one page each open their own.
3. Florin's first live runs, through the tunnel: Florin alone, published by Stellify, installed, started by the launcher in its `travel` tier, asked one question, an amount typed, a currency chosen, the wait for the press measured.
4. `pnpm verify` is green in both repositories.

### 21. Inside `pnpm verify`

`rates-catalog` answers the four scripts `pnpm verify` runs in every workspace package with Angular's own tools, and `check` with `stellify check`. The root lint config gains one block for the package, with Angular's lint rules and without the React rules, and the root formatter formats it. TypeScript 6.0 is the package's own dev dependency, and the repository's Node floor rises to what Angular 22 requires.

### 22. The documents

In `a2uiverse-apps`:

1. Florin's README, its agent's and its catalog's.
2. The root README and `CLAUDE.md`: Florin's row in the tables, the `travel` tier, and every sentence Florin makes false, a catalog package described as "catalog schema + React implementation" among them.

In `a2uiverse`:

3. The notes file, new: `_dev/docs/phase-23-universal-catalogs-notes.md`, shaped as [Phase 22's](../phase-22-joining-a2uiverse-notes.md), a section for each app with what was read before building, what building it took and the first live runs. Florin's section holds: the application made with `createApplication` and no root component; the entry file of decision 13; the replaced `OverlayPositionBuilder`; elements marking themselves; a `node` assigned after insertion reaching the component some frames on, and a component destroyed 10 ms after its element leaves the DOM; what the scaffolder wrote that was deleted; the measured wait of decision 10; the two gaps of finding 58 as a vendor meets them; the CDK's styles in the head.
4. The findings file: finding 58.
5. `_dev/TODO.md`: sub-task 23.8, its line referring to the Backlog line on Primer's ProgressBar.
6. `SPEC.md`: section 9.4, Florin among the apps; section 9.2, a catalog with no `Provider` whose elements mark themselves; section 16, the CDK's `<style>` in the head, its empty container under `document.body`, and the overlay without the Popover API.
7. The launcher's README ([`scripts/README.md`](../../../scripts/README.md)) and the [tunnel environment](../tunnel-environment.md): the `travel` tier and port 11007.
8. The registry snapshot's README: Florin's catalog among the packed ones.

What Angular, the CDK and Spartan UI made harder goes in the notes file, and in no findings file.

## Invariants

1. The platform asks of a catalog only what the two contracts say, and the catalog is not changed to suit the platform (decision 13 of the phase spec).
2. `rates-catalog` holds no React code and exports no `Provider` (invariant 2 of the phase spec).
3. Florin's agent is written to its vendor, never to the merge (invariant 3 of the phase spec).
4. The kit is unchanged (invariant 4 of the phase spec).
5. Each package Florin installs is at its latest release of 2026-12-08, locked at an exact version (decision 12 of the phase spec).

## Open items

Left to the implementation plan:

1. Each component's properties, and the name and signature of the catalog's own function.
2. How many days the dated rows cover.
3. Which pair `deterministic` mode opens on, and which currency Florin converts from when a question names none.
4. Which Angular lint package the root lint config's block uses, and the catalog's tests beyond the two every catalog of the repository has: the schema held to its components, and the agent's screens drawn in the catalog.

Left to sub-task 23.8's spec:

5. How the client's stylesheet loader treats a rule aimed at `:root` or `html` inside a block it scopes.
6. Whether a top-level rule aimed at `:root` moves to the frame, which changes a sentence of section 10 of `SPEC.md`.
