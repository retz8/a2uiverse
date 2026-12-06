# 23.1 — The platform names the tags

Sub-task 23.1 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md), the phase's first. It makes the client register each element of a catalog's entries under a tag name of the build's own (decision 11 of the phase spec, the platform names the tags), writes that requirement into the two contracts (its decision 13, the platform gives way), and settles the three items the phase spec leaves to it: how the client names a tag for a build, whether the version of the host-module interface changes, and whether a catalog that registers its own elements is caught at publish.

The upstream check (phase decision 15) read on 2026-12-05, with `upstream/main` at `53a931343` of 2026-12-04 as last fetched, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.0 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Three searches of the issues and pull requests of `a2ui-project/a2ui`, for a tag name collision, a scoped custom element registry and `customElements.define` with a tag name, found nothing.

These words are used throughout.

1. A build is one catalog artifact of a catalog id, named by its artifact id. Its digest is the SHA-256 that id carries.
2. An entry is a component of a catalog's `CATALOG.components`. An own entry is an entry that carries an element class and a tag name and whose class the host does not lend. The given tag is the tag name the catalog wrote on an own entry. The build's tag is the tag name the client registers that entry's element under.
3. The host is the client's own A2UI runtime, `@a2ui/react` and `@a2ui/web_core` at 0.17.0, lent to a build through the host-module interface `0.17.0-v1.0`.
4. The two contracts are the catalog export contract and the catalog artifact contract of the platform sdk ([`catalog.json`](../../../packages/sdk/contracts/catalog.json) and [`catalog-artifact.schema.json`](../../../packages/sdk/contracts/catalog-artifact.schema.json)).
5. Upstream's guide is the guide to universal components, `docs/site/src/content/docs/guides/authoring-universal-components.mdx` of `a2ui-project/a2ui`, read at `f30d0c1bf`. Its no-Lit example is the `StatBadgeElement` of its section on writing a universal component without Lit.
6. Stellify is the platform's pack and publish tool. The registry snapshot is [`packages/registry-snapshot`](../../../packages/registry-snapshot/README.md), the packed catalog artifacts the client's tests and its preview server load.
7. The findings file is [`_dev/a2ui-findings.md`](../../a2ui-findings.md). The protocol delta register is section 14 of [`SPEC.md`](../../../SPEC.md).

Read on 2026-12-05 and 2026-12-06, the facts these decisions rest on.

1. `@a2ui/react` 0.17.0 draws an entry that carries an element class by calling `registerUniversalElement` on it and creating its `tagName`. `registerUniversalElement` in `@a2ui/web_core` 0.17.0 defines a free tag name, does nothing when the same class or a subclass of it holds the name, and throws "Custom element tag name collision" when another class holds it.
2. `renderA2uiNode` in `@a2ui/web_core` 0.17.0 and the container of upstream's guide both make a child by looking its entry up in the catalog and creating that entry's `tagName`.
3. The client's loader loads a build once for the page, by its artifact id, each build its own module evaluation; a retry imports the entry again, which evaluates the module again. At load it already replaces entries in `CATALOG.components`, for the frame. A Store sample's build is loaded by the same loader.
4. An artifact id is `sha256-` and the digest in unpadded base64url, which holds uppercase letters.
5. The [HTML Standard](https://html.spec.whatwg.org/multipage/custom-elements.html) has a valid custom element name be a valid element local name, start with a lowercase ASCII letter, hold no uppercase ASCII letter, hold a hyphen and be none of eight reserved names. `define` throws a `SyntaxError` for a name that is not valid, and a `NotSupportedError` for a name already defined and for a constructor already defined. A definition lasts as long as the page.
6. Every entry of the basic catalog the host lends, `@a2ui/web_core/catalogs/basic/v1`, is made from one element class of the host's. Shop A's, Shop B's and Shelfmark's catalogs reuse those entries unchanged. The host defines a basic element when it first draws one. An entry drawn in React carries no element; `@a2ui/react` makes one for it and numbers its tag.
7. The GitHub catalog bundles Primer, whose `@primer/live-region-element` 0.8.0 defines `live-region` page-wide when its module loads, unless the name is taken, and Primer creates that element by that name. Section 16 of `SPEC.md` says two apps wanting different versions of one design-system library put both in one document.
8. A custom element with no shadow root has no `:host`; a rule that selects it by its tag stops matching under another tag. The client's stylesheet loader scopes each sheet a build loads through the interface to that build's frame, and reaches no other style. A build loads its sheets while its module evaluates.
9. Stellify evaluates no catalog code: it reads the entry's export names from its bundle. Its preview asks the running agent for its first screen. The marketplace checks an artifact's files at publish. A catalog's code first runs in the client.
10. The export contract names the host-module interface by "the A2UI runtime release the host lends" and "the A2UI version its entry points speak", and an artifact packed for a name the platform does not supply is refused at publish, at install and at load. It says: "A catalog importing from the `@a2ui/web_core` root or from `@a2ui/web_core/universal` is refused at pack." The interface lends `@a2ui/web_core/v1_0`, which exports `GenericBinder`, `ComponentContext`, `registerUniversalElement`, `isWebComponentImplementation` and `renderA2uiNode`. Upstream's guide imports those names from the root of `@a2ui/web_core` and from `@a2ui/web_core/universal`.
11. The export contract's rule is prose beside its `required` and `optional` lists. The artifact contract is the JSON Schema of `artifact.json`, and its own description says "a change to its shape is additive".
12. A build the client cannot load rejects with the client's reason, written to the console; the client reports `CATALOG_LOAD_FAILED` with the catalog id, and the hub fails the slot with the `load` cause, Retry kept (the protocol delta register).
13. The registry snapshot packs the seven catalogs of the apps repo and a second build of Shop A's catalog. A browser test of the client's replay suite draws both builds on one canvas on the preview server. No packed catalog has an own entry. The client's unit tests run in jsdom.
14. `A2uiWebComponentElement` in `@a2ui/web_core` 0.17.0 says the host assigns "`node` (preferred) or `context`" and marks `context` deprecated. `@a2ui/react` 0.17.0 assigns `node` alone, as finding 24 of the findings file notes, and so does `upstream/main`. A node carries its context. The no-Lit example of upstream's guide has a `context` setter and no `node`, binds nothing without a context, and is said to work "across Lit, React, and Angular". This is read from the code and has not been run.
15. Upstream's guide gives no advice on a unique tag name. A surface holds a default catalog and other available catalogs, so two catalogs giving one tag can meet in any host. The findings file's highest entry is 55.

## Scope

1. The client naming and registering the build's tags when it loads a build, for a canvas and for a Store sample.
2. The faults among a build's own entries, and how a build that has one fails.
3. The requirement, in the two contracts.
4. A fixture catalog of plain `HTMLElement` entries, and the tests that prove the sub-task.
5. Findings 56 and 57 of the findings file.
6. The documents of decision 14.
7. Out: what the platform does inside a shadow root (sub-task 23.5); a way into the frame for a catalog that is not React (the exchange rates app's spec); the three apps and the scaffolder's templates; lending the root of `@a2ui/web_core` or `@a2ui/web_core/universal`; a change to Stellify's code; a live sitting; reporting a finding upstream.

## Locked decisions

### 1. The build's tag is the given tag and eight hex characters of the build's digest

The client registers an own entry's element under the given tag, a hyphen, and the first eight characters of the build's digest in lowercase hex, as `fx-rate-card-3fa9c21e`.

### 2. Own entries get a build's tag, and no other entry

Every own entry gets a build's tag. An entry whose element class the host lends keeps its tag. An entry drawn in React is left untouched.

### 3. The rule covers the elements of a catalog's entries

The catalog registers no element of an entry. An element that a library the build bundles defines for itself stays page-wide, outside the rule; `SPEC.md` names it in section 16 as a known consequence.

### 4. The client writes the build's tag on the entry

At load the client sets `tagName` on each own entry object to the build's tag. A catalog makes an entry's element by the `tagName` its entry carries when it makes the element, never by a tag written as a constant.

### 5. A catalog's styles and code never name the tag it gave

An element is selected by `:host` inside a shadow root, or by a class or an attribute the element puts on itself. Code that needs the tag reads it from the element or from the entry. The client rewrites no selector and marks no element.

### 6. A catalog that registers its own entry's element is caught at the client's load

An own entry whose class is already defined fails the build's load, also when the build is alone on the page. Publish does not catch it, and Stellify gains nothing.

### 7. The host-module interface is unchanged

The version stays `0.17.0-v1.0` and nothing new is lent. The export contract's refusal of the root of `@a2ui/web_core` and of `@a2ui/web_core/universal` stands: the imports of upstream's guide do not pack as written, and a catalog of custom elements imports those names from `@a2ui/web_core/v1_0`.

### 8. The two contracts gain the requirement on the catalog

The export contract's rule gains, in prose: an entry of `CATALOG` is drawn in React or carries an element class and a tag name; the catalog registers no element of an entry; the client registers each under a tag name of the build's own; the catalog makes an entry's element by the tag name its entry carries, and names the tag it gave nowhere in its styles or code.

The artifact contract keeps its shape. The description of its `entry` field gains one sentence: the entry defines no custom element for an entry of its catalog.

The form of the build's tag is in neither contract. Section 10 of `SPEC.md` and the client's design record state it.

### 9. Any fault fails the whole build, and nothing is defined

The faults among a build's own entries:

1. The class is already defined.
2. The build's tag is already taken.
3. Two classes give one tag.
4. One class is under two different given tags.
5. The given tag is not a valid custom element name by itself.
6. The client cannot write the build's tag on the entry.

The client checks every own entry before it defines any, and registering is the last step of the load, so a build that fails has defined nothing. Any fault fails the build's load, the reason listing every fault by the entry's name. The failure is said as every failed load is: the loader's reason, `CATALOG_LOAD_FAILED`, the slot's `load` cause with Retry. It adds no cause and no word on the screen.

### 10. The fixture is a catalog of plain `HTMLElement` entries, in this repo

It is written as the no-Lit example of upstream's guide writes one, importing from `@a2ui/web_core/v1_0`: a leaf with a shadow root, styled through `:host`, and a container in the light DOM that marks itself and makes its children by the tag their entries carry.

Stellify packs it at two builds, and once more under a second catalog id that gives the same tags.

### 11. An element of the fixture takes its context from its `node`

The fixture follows upstream's guide and adds a `node` setter that takes the node's context (decision 12 of the phase spec: a released package that blocks the catalog is worked around inside the catalog in the smallest way).

### 12. What proves 23.1

1. Browser tests on the preview server: the fixture is drawn with its bound values and its children; two builds of it on one canvas are each drawn in their own build, under their own tags; the two catalog ids that give the same tags are drawn side by side.
2. The client's unit tests: each fault of decision 9 fails the load with its reason, and nothing is defined.
3. The seven catalogs of the registry snapshot are drawn as before: the replay suite passes with its snapshots unchanged.
4. `pnpm verify` is green.

No live sitting is held.

### 13. Two findings

Finding 56: the universal contract fixes an entry's tag page-wide and gives a host no way to draw two catalogs that give one tag; the second throws when it is drawn. Its reproduction uses upstream artifacts alone.

Finding 57: the no-Lit example of upstream's guide is not drawn by `@a2ui/react` 0.17.0, which never assigns the `context` the example waits for. The fixture's test is its reproduction. It is filed only if that test confirms it.

### 14. The documents

1. `SPEC.md`: section 9.1, the export contract's requirement and each sentence the sub-task makes false about a catalog implementation being React components; section 10, the tag named for each build and the faults that fail a load; section 14, a line of the protocol delta register tagged upstream candidate, pointing at finding 56 and naming two builds of one catalog on one page as A2UIVerse's own reason; section 16, the element a bundled library defines for itself.
2. The two contracts (decision 8).
3. The design records [`docs/design/client.md`](../../../docs/design/client.md) and [`docs/design/app-install.md`](../../../docs/design/app-install.md).
4. [Stellify's README](../../../packages/stellify/README.md): a catalog of custom elements imports the names of upstream's guide from `@a2ui/web_core/v1_0`.
5. The README of the package that holds the fixture.
6. The findings file, and `_dev/TODO.md`.

## Invariants

1. No published catalog is packed or published again, and each is drawn as it was before the sub-task.
2. The platform asks of a catalog only what the two contracts say (decision 13 of the phase spec).
3. The fixture is the only place a plain `HTMLElement` catalog appears (the phase spec's scope).
