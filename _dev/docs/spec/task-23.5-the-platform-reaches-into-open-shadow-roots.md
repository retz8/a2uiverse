# 23.5 — The platform reaches into open shadow roots

Sub-task 23.5 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md). It makes the client's navigation from a merged view's cell find and land on a component that stands inside an open shadow root, a nested one among them (decision 10 of the phase spec, each framework's default), and settles the item the [23.3 spec](task-23.3-the-public-holidays-app.md) leaves to it: where the nested shadow roots that a test lands in come from.

The upstream check (phase decision 15) read on 2026-12-10, with `upstream/main` at `fa3cc5efa` of 2026-12-09, and found no event: `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.9.0, `a2ui-agent-sdk` at 0.14.0, `a2ui-a2a` at 0.5.0 and `a2a-sdk` at 1.4.1 on PyPI, as the 23.3 spec's check read them, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Three searches of the issues and pull requests of `a2ui-project/a2ui`, for a shadow root, `shadowRoot` with `querySelector`, and Shadow DOM with a custom element, found three open items: [issue 4279](https://github.com/a2ui-project/a2ui/issues/4279) and [pull request 4286](https://github.com/a2ui-project/a2ui/pull/4286), on the basic catalog adopting its stylesheet on the document, read by their titles alone, and [issue 2434](https://github.com/a2ui-project/a2ui/issues/2434) (fact 9).

These words are used throughout.

1. Navigation is the tap on a merged view's cell that lands on the component bound to the cell's data path in the vendor's fragment (section 7 of [`SPEC.md`](../../../SPEC.md)). Landing is what it does to the element it ends on: the scroll, the keyboard focus and the ring.
2. The navigation index is the client's reverse index from a data path to the component that renders it ([`bindingIndex.ts`](../../../apps/client/src/canvas/navigation/bindingIndex.ts)), read from the page at the moment of a tap.
3. `node` is the object `@a2ui/web_core` resolves for one component: its properties, its children and its bindings. A component's element is the element the renderer or a container hosts the component in, the one that carries its `node`.
4. A shadow host is an element that has a shadow root. The light DOM of a shadow host is its own children, which are drawn only where a slot of its shadow root shows them.
5. The flat tree is the tree CSS draws a page from, as the [CSS Shadow Module Level 1](https://drafts.csswg.org/css-shadow-1/#flattening) defines it (fact 7).
6. A fragment's boundary is the shell's element every vendor fragment is mounted inside. The frame is the element the client mounts a catalog in, marked with its build (sections 9.1, 9.2 and 10 of `SPEC.md`).
7. The catalog export contract is the `exportContract` rule of the platform sdk's [`catalog.json`](../../../packages/sdk/contracts/catalog.json), one of the two contracts of the phase spec. The host-module interface is what the client lends a loaded catalog, at the version `0.17.0-v1.0`.
8. The registry snapshot is [`packages/registry-snapshot`](../../../packages/registry-snapshot/README.md), the packed catalog artifacts the client's tests and its preview server load. The tag fixture is its catalog of plain `HTMLElement` entries, made by sub-task 23.1.
9. Redletter is the public holidays app of sub-task 23.3, its catalog made in Svelte. The step hold is the client's hold that keeps a fragment in its place on screen while a back or forward step beside its attribution is in flight ([`useStepHold.ts`](../../../apps/client/src/canvas/components/useStepHold.ts)).
10. Upstream's guide is the guide to universal components, `docs/site/src/content/docs/guides/authoring-universal-components.mdx` of `a2ui-project/a2ui`.

Read on 2026-12-10, the facts these decisions rest on.

1. The navigation index reads the document's own tree in four places, read from the code and not run inside a shadow root. It finds components with `querySelectorAll('*')` under the fragment's boundary and keeps each element whose `node` is a resolved component node. It tells the root of a repeated row by walking `parentElement` to the nearest component's element and comparing base paths. Where a component's element is `display: contents`, it looks for the first box among `element.children`. Where several elements bind one path, it takes the first by `compareDocumentPosition`.
2. Landing ([`landing.ts`](../../../apps/client/src/canvas/navigation/landing.ts)) acts on the one element the index hands it: `scrollIntoView`, `focus` with a `tabindex` the element carries while it holds the focus, and a ring in the shell's own layer that follows the element's `getBoundingClientRect`. The header of the client's browser test of navigation ([`navigation.spec.ts`](../../../apps/client/e2e/navigation.spec.ts)) says why it runs in a real browser: "scroll position, keyboard focus and the ring's box need one".
3. Beside navigation, two things the client does read or write the page inside a fragment. The step hold watches the canvas's scroller with a `MutationObserver` over its subtree, which reports nothing from inside a shadow root, and a `ResizeObserver` over the scroller's children. The client's loader adopts an artifact's stylesheets on the document alone ([`host.ts`](../../../apps/client/src/catalogs/host.ts)), as fact 8 of the phase spec has it. A press is not read from the page: an element calls its node's action function (fact 20 of the 23.3 spec). The trail's preview mounts an answer's layout surface a second time from its own runtime ([`client.md`](../../../docs/design/client.md)) and copies no element.
4. A component's element that stands in the light DOM and gives its `node` back is found today, its content in a shadow root of its own or not (fact 20 of the 23.3 spec). Redletter places every child in its container's light DOM behind a slot (decision 16 of the 23.3 spec). A component's element that stands inside another component's shadow root is not found.
5. Upstream's guide at `upstream/main` [`fa3cc5efa`](https://github.com/a2ui-project/a2ui/blob/fa3cc5efafeca9870d6a6dbec3fb21b10817f792/docs/site/src/content/docs/guides/authoring-universal-components.mdx), in its section on a universal component without Lit: "Extend `HTMLElement` and implement `A2uiWebComponentElement` with a `node` getter and setter accepting `ComponentNode` from the host renderer". `A2uiWebComponentElement` in `@a2ui/web_core` 0.17.0 declares `node?: ComponentNode`.
6. The tag fixture holds `Stack`, a container in the light DOM, and `Stat`, a leaf whose content is in an open shadow root. Its elements have a `node` setter and no getter, so the navigation index reads none of them. It is packed three times, a first build, a second and a twin under a second catalog id, and the client's tests of the tags it names for each build and of the rules it lands on a build's frame run over the three.
7. The CSS Shadow Module Level 1, editor's draft: "the rest of CSS needs a single unified tree structure to work with. This is called the flattened element tree (or flat tree)", and "the flat tree is the top-level DOM tree, but shadow hosts are filled with their shadow tree children instead of their light tree children (and this proceeds recursively if the shadow tree contains any shadow hosts), and slots get filled with the nodes that are assigned to them". The [DOM Standard](https://dom.spec.whatwg.org/#concept-shadow-including-tree-order) defines another order, shadow-including tree order, in which a shadow host's shadow tree is walked "just after it is encountered", before the host's light DOM.
8. The DOM Standard on [`Element.shadowRoot`](https://dom.spec.whatwg.org/#dom-element-shadowroot): "If shadow is null or its mode is "closed", then return null." Svelte's custom elements have an open shadow root by default (fact 10 of the 23.3 spec).
9. Issue 2434 of `a2ui-project/a2ui`, "Rendered components should be traceable back to the A2UI Component", proposes a `data-a2ui` attribute holding the component's id on the outermost element of each rendered component. It is open, with two comments, and nothing of it is in a release.
10. The catalog export contract says nothing of navigation. Decision 13 of the phase spec: "What the platform asks of a catalog is what the two contracts say. A new requirement, decision 11's among them, is written into the contracts." Decision 7 of the [23.1 spec](task-23.1-the-platform-names-the-tags.md) kept the host-module interface at `0.17.0-v1.0`, with nothing new lent, when it wrote a requirement into the same rule.
11. Decision 16 of the phase spec asks of the platform's automated tests that "navigation lands on an element inside an open shadow root and inside a nested one". Item 8.2 of its scope: "A plain `HTMLElement` appears only as a fixture of the platform's tests." Open item 6 of the 23.3 spec: Redletter has no shadow root inside another, so the nested shadow roots "come from another source".
12. `a2uiverse-apps` holds no `holidays/` folder, and sub-task 23.4, the places to see app in Vue, has no spec.

## Scope

1. The navigation index reading the flat tree: open shadow roots, nested ones among them, and slots.
2. One sentence in the catalog export contract on what navigation needs of an element.
3. A new fixture in the registry snapshot, a catalog of plain `HTMLElement` entries written for navigation.
4. The tests of decision 6.
5. The documents of decision 7.
6. Out:
   1. The step hold watching inside a shadow root.
   2. The loader adopting a catalog's stylesheets into its elements' shadow roots.
   3. Finding a component inside a closed shadow root (item 8.6 of the phase spec's scope).
   4. Any change to landing's scroll, focus or ring.
   5. Any change to the tag fixture.
   6. Anything in `a2uiverse-apps`. Redletter's own navigation test is sub-task 23.3's (decision 20 of its spec), and the acceptance sitting's tap is sub-task 23.7's.
   7. A warning or a report when a tap lands on an ancestor or on the fragment's boundary.

## Locked decisions

### 1. 23.5 is navigation

Of what the client does inside a fragment, sub-task 23.5 changes navigation alone. The step hold and the loader's stylesheets stay as they are, and section 16 of `SPEC.md` records both (decision 7).

### 2. The navigation index reads the flat tree

The navigation index reads the page as it is drawn. A shadow host whose shadow root is open is read through its shadow tree, and a slot through the elements assigned to it. This one tree decides four things:

1. which elements are found: a component's element anywhere in the flat tree under the fragment's boundary, and a child that no slot shows not at all;
2. which component is an element's parent, when the index tells the root of a repeated row;
3. where a box is looked for, when a component's element draws none of its own;
4. which element is first, when several bind one path.

The index finds a component by the `node` its element gives back, as today.

### 3. A closed shadow root is not told apart

The client cannot tell a shadow host whose shadow root is closed from an element with no shadow root (fact 8), and does not try. Such an element is read as today: the element itself and its light DOM. A component inside a closed shadow root is not found, and a tap that names it lands on the nearest bound ancestor the index found, then on the fragment's boundary, as section 7 of `SPEC.md` has it.

A tap that lands on an ancestor or on the boundary reports nothing.

### 4. One sentence in the catalog export contract

The catalog export contract gains one sentence: a tap on a merged view's cell lands on an entry's element where the element gives its `node` back and stands outside every closed shadow root, and elsewhere on the nearest element that does. It states a condition. Nothing checks it at pack, at publish, at install or at load.

### 5. A new fixture beside the tag fixture

The shadow roots the tests land in come from a fixture of the platform's own: a second catalog of plain `HTMLElement` entries in the registry snapshot, beside the tag fixture, written for navigation and packed once. Its containers place their children inside their own open shadow roots, so a container inside a container gives a shadow root inside a shadow root. It repeats rows. One of its containers has a closed shadow root. Its elements give `node` back.

### 6. What proves 23.5

1. Unit tests of the navigation index, one for each thing the flat tree changes:
   1. a component found inside an open shadow root, and inside a shadow root inside a shadow root;
   2. the root of a repeated row told as one where the rows stand in a shadow root;
   3. children behind a slot found in the order they are drawn, and a child no slot shows not found;
   4. the box of an element that draws none found inside its shadow root;
   5. the first as drawn taken where several elements bind one path;
   6. a component inside a closed shadow root landing on the nearest bound ancestor outside it.
2. One browser test over the fixture of decision 5 under a merged view: a tap on a cell lands on the row it names inside a nested open shadow root, scrolled into view, the keyboard focus on it, the ring over its box, and no request sent.
3. The client's navigation tests as they stand, unit and browser, pass unchanged.
4. `pnpm verify` is green, and the client's browser suite passes.

### 7. The documents

1. `SPEC.md` section 7: the navigation row and the line on the reverse index say that the index reads the page as it is drawn, entering open shadow roots, and that a component inside a closed one lands on the nearest bound ancestor found.
2. `SPEC.md` section 9.1: its account of the catalog export contract gains the sentence of decision 4.
3. `SPEC.md` section 16, two lines: a stylesheet a catalog ships does not reach inside its elements' shadow roots, where a custom property set on the frame does (fact 17 of the 23.3 spec); and the step hold does not watch a change inside a shadow root.
4. The catalog export contract in [`catalog.json`](../../../packages/sdk/contracts/catalog.json): the sentence of decision 4, and Stellify's committed build made again over it.
5. The client's design record, [`client.md`](../../../docs/design/client.md): its section on navigation from a merged cell, its design decision "Navigation reads the page at the tap", and its known limits.
6. The registry snapshot's [README](../../../packages/registry-snapshot/README.md): the fixture of decision 5.
7. The notes file, [`phase-23-universal-catalogs-notes.md`](../phase-23-universal-catalogs-notes.md): to be landed on, an element gives its `node` back and keeps its shadow roots open.
8. The 23.3 spec: a note on its open item 6, pointing at the fixture of decision 5.
9. `_dev/TODO.md`.

The protocol delta register in section 14 of `SPEC.md` is unchanged. A findings file changes only if a finding is made.

## Invariants

1. A catalog that is drawn today is drawn the same, and a tap that lands today lands on the same element.
2. The host-module interface stays `0.17.0-v1.0`, and nothing new is lent.
3. The shell writes nothing into a vendor's element but the `tabindex` it carries while it holds the focus, inside a shadow root as outside one.
4. The catalog is not changed to suit the platform (decision 13 of the phase spec). Nothing 23.5 does is a condition of a catalog being drawn.

## Open items

Left to the implementation plan:

1. The fixture's vocabulary and its file names.
2. The synthetic beat that puts the fixture under a merged view.
3. How each unit test builds its page.
