# 23.5 — Implementation plan

The plan for [the 23.5 spec](../spec/task-23.5-the-platform-reaches-into-open-shadow-roots.md), which makes the client's navigation from a merged view's cell land on a component inside an open shadow root. It settles the spec's three open items and lists the steps.

## The three open items

1. **The fixture's vocabulary and its file names.** The navigation fixture is `packages/registry-snapshot/fixtures/nav-catalog`, catalog id `https://example.com/a2uiverse/nav-catalog/v1.0/catalog.json`, three entries of plain `HTMLElement`, each giving its `node` back:
   - `Panel`, a container that draws a heading, when it has one, and its children inside its own open shadow root;
   - `Sealed`, a container that draws its children inside its own closed shadow root;
   - `Line`, a leaf that draws its text inside its own open shadow root.

   A container makes each child by the tag its entry carries and gives it its `node`, read from the container's own props. It ships no stylesheet. It is packed once, not in the table, and `nav-build.json` names it (`{catalogId, build}`), exported as `NAV_BUILD_FILE`.
2. **The synthetic beat.** `shadow-navigation:<build>`: one canvas with a merged view over the days off of a fixture fragment. The fragment's root is a `Panel` holding a heading `Line`, a `Panel` that repeats one `Line` per day, its rows, and a `Sealed` holding a `Line`; each row is inside the list's shadow root, inside the root's. Each cell of the merged view is a ref into a row by its date.
3. **How each unit test builds its page.** A surface is resolved by `@a2ui/web_core`'s `NodeResolver` over the basic catalog, and the test builds the page around the resolved nodes by hand: elements given their `node`, shadow roots open or closed, slots, a box drawn or not. The navigation index then reads the page it was handed.

## Steps

1. `bindingIndex.ts`: one function for an element's children as drawn, read by the walk that finds components, by the parent a repeated row is told by, and by the search for a box; the first of several taken in that walk's order, the fragments' boundaries in document order.
2. Unit tests in `navigation.test.tsx` for the six cases of decision 6.1.
3. The fixture, its packing in `scripts/generate.mjs`, `NAV_BUILD_FILE` in `index.js` and `index.d.ts`.
4. The beat and `e2e/shadow-navigation.spec.ts`.
5. The catalog export contract's sentence, Stellify's committed build made again.
6. The documents of decision 7.
7. `pnpm verify`, and the client's browser suite.
