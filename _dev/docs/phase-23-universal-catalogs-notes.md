# Phase 23: universal catalogs, notes for the guide

What building the catalogs of [Phase 23](spec/phase-23-universal-catalogs.md) took, each made as custom elements in a web framework other than React, that upstream's guide to universal components and the framework's own documentation do not cover. Facts only. The guide itself is Phase 24's.

## Florin, the exchange rates app in Angular on Spartan UI (23.2)

Florin is a kit agent over Frankfurter with a catalog of nine custom elements made in Angular 22.3.2 on Spartan UI 1.11.3, in `a2uiverse-apps/rates/` ([task spec](spec/task-23.2-the-exchange-rates-app.md)).

### What was read before building

1. Upstream's guide to universal components at the pinned commit `f30d0c1bf` has its no-Lit example take a `context`, which `@a2ui/react` 0.17.0 never assigns (finding 57 of `_dev/a2ui-findings.md`). At `upstream/main` `642b3e0be` the example takes `node`, subscribes to `node.props` with `effect` and `getValue`, and has a container make each child by its entry's tag, give it its `node`, reconcile its children in place and call `dispatchA2uiElementConnected`.
2. That example imports from `@a2ui/web_core/universal/host`, which no release carries, and calls `dispatchA2uiElementConnected`, which 0.17.0 exports from `@a2ui/web_core/universal` alone, a path A2UIVerse's pack tool refuses (finding 58). Every other name it uses is exported by `@a2ui/web_core/v1_0`, the path the host lends. Florin's container leaves the call out; `@a2ui/react` 0.17.0 never listens for the event it dispatches.
3. Angular's [guide to custom elements](https://angular.dev/guide/elements) gives the element a property for each input of its component. No Angular document describes subclassing the class `createCustomElement` returns, so the element is that class unchanged, and `node` is an input of the component.
4. Angular's guide to libraries publishes a library in partial compilation, which a bundler cannot take until Angular's linker finishes it; Spartan UI's `@spartan-ng/brain` is published so. Angular's application builder compiles fully and links, and Stellify's bundler runs no Angular compiler, so the catalog is an Angular application.
5. Spartan UI's select makes its list as an Angular CDK overlay inside `@spartan-ng/brain`, with no input for where it goes. The CDK puts an overlay in one container under `document.body` by default; a connected overlay's position strategy takes `withPopoverLocation('inline')`, which inserts it right after its trigger. Spartan UI's `provideSpartanHlm` turns the CDK's native popovers off for the whole application.

### What building it took

1. The scaffolder, `create-a2ui-agent rates --catalog custom --ecosystem`, wrote the app's README, a kit agent and a React catalog package. The agent was kept, its kit dependency moved from a git pin to the path form, and its `app/mcp.py`, `scripts/record_beats.py`, canned fixtures, greeting example and placeholder skill deleted: Florin has no MCP server, and its canned data is a snapshot of Frankfurter's answers taken by a script of its own. Its tests were kept, the greeting's rewritten for Florin's answers, and the examples' test made to check an update-only example as a payload, as Shop A's does. The React catalog package was deleted whole.
2. The catalog package was made with Angular's CLI, `ng new --style tailwind --zoneless --ssr false`, then Spartan UI's own tool: `ng g @spartan-ng/cli:init`, whose default theme is `neutral`, and `ng g @spartan-ng/cli:ui` for each part, whose default style is `nova`. The tool asks its questions on a terminal even under `--defaults`; it was run with each default taken. It copies its code into `libs/ui/`, adds a path for each part to `tsconfig.json`, writes `components.json`, and pins `@ng-icons/core` and `@ng-icons/lucide` below 34, so they are at 33.4.0, not the latest 36.2.0.
3. The application builder writes one entry the pack tool can take with `"index": false`, `"outputHashing": "none"`, `"outputPath": "dist"` and `"externalDependencies": ["@a2ui/web_core", "zod"]`: `dist/browser/main.js`, 370 kB, its exports and its top-level `await` kept, the two host packages left as imports, and a stylesheet beside it that no code imports.
4. The pack tool carries a stylesheet only when the entry's code imports it, so the package's entry is a file of its own, `index.js`, that imports `dist/browser/styles.css` and re-exports `dist/browser/main.js`; `exports["."]` names it.
5. Florin's one Angular application is made with `createApplication` and no root component when the module loads; its injector is the one every `createCustomElement` is given. Each entry of `CATALOG` is the component's Api, the tag it gives and the class `createCustomElement` returns.
6. One glue module, `src/glue.ts`, holds what joins an Angular component to the contract: `node` as an input, the props it resolves to as a signal, and a directive that makes a container's children by their entries' tags and reconciles them in place.
7. The CDK's `OverlayPositionBuilder` is replaced in the application by a subclass whose `flexibleConnectedTo` adds `withPopoverLocation('inline')`, so the select's list opens after its trigger, inside the fragment, still in the top layer. `provideSpartanHlm` is not called.
8. With no `Provider`, each element marks itself: the class `florin`, and `dark` while `prefers-color-scheme: dark` matches. Spartan UI's theme writes its dark values on `:root.dark`, which an element marking itself does not reach.
9. In a throwaway workspace on 2026-12-08, a `node` assigned after the element was inserted reached the component some frames later, and Angular destroyed a component 10 ms after its element left the DOM.
10. A catalog function's args are checked against its schema as the agent wrote them, a binding or a literal, before they are resolved, so `convertAmount` declares its args with `DynamicNumberSchema`, and `execute` gets the resolved numbers.
11. `BASIC_FUNCTIONS` holds `@index`, a function of the protocol that a catalog document does not declare: the catalog's parity test leaves out the names in `SYSTEM_FUNCTIONS`.
12. `formatDate` reads `E` as the short weekday and `EEEE` as the long one; `EEE` writes the short weekday three times.
13. In jsdom the select's list needs `ResizeObserver` and `Element.prototype.scrollIntoView`, which the catalog's own tests stand in for.
14. Angular writes each component's styles, and the CDK its `.cdk-overlay-*` rules, as a `<style>` in `document.head`; the CDK also makes its empty container under `document.body` when every overlay is inserted inline. Florin's own components carry no component styles.
15. Under `pnpm verify` the package answers `build` with `ng build`, `typecheck` with `tsc` over the app and spec configs, `test` with `ng test` on Vitest 5.1.2, and `check` with `stellify check`. The root lint config takes `angular-eslint` 22.8.0 for the package in place of the React rules, with `no-input-rename` off for the code Spartan UI's tool copies in. Prettier ignores Angular's cache, `.angular/`. Angular 22 asks Node `^22.22.3`, TypeScript 6.0, and builds of `lmdb`, `msgpackr-extract` and `@parcel/watcher` that pnpm asks to approve; Spartan UI's tool brings Nx with a build of its own. None of the four builds runs.
16. A2UIVerse's registry snapshot installs the apps repo and builds each catalog through its `prepare` script, which the package gives as `ng build`.

### The first live runs

Not run yet: after sub-task 23.8 (task-23.2 decision 18).
