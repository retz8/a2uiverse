# 23.8 — The stylesheet loader and a rule aimed at the document

Sub-task 23.8 of [Phase 23](phase-23-universal-catalogs.md) in [`_dev/TODO.md`](../../TODO.md), the platform finding of decision 18 of the [23.2 spec](task-23.2-the-exchange-rates-app.md). It settles how the client's stylesheet loader treats a rule a catalog's stylesheet aims at the document, and the two items the 23.2 spec leaves to it: a rule aimed at `:root` or `html` inside a block the loader scopes, and whether a top-level rule aimed at `:root` moves to the frame. Amends sections 9.1, 9.2, 10 and 16 of [`SPEC.md`](../../../SPEC.md).

The upstream check (phase decision 15) read on 2026-12-09, with `upstream/main` at `5086aa382` of 2026-12-09, and found one event: `a2a-sdk` is at 1.4.1 on PyPI, released on 2026-12-08, where the 23.2 spec's check read 1.4.0. `@a2ui/web_core` and `@a2ui/react` are at 0.17.0, `@a2ui/markdown-it` at 0.2.5, `@a2ui/agent` at 0.3.0 and `@a2a-js/sdk` at 1.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0 and `a2ui-a2a` at 0.5.0 on PyPI, and upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open.

These words are used throughout.

1. A build is one catalog artifact of a catalog id. The frame is the element the client mounts a catalog in, marked with its build by the attribute `data-catalog-build` (sections 9.1, 9.2 and 10 of `SPEC.md`).
2. The loader is the client's stylesheet loader ([`host.ts`](../../../apps/client/src/catalogs/host.ts)), which reads a stylesheet inside a catalog artifact as text and holds its rules to the build's frames inside an `@scope`.
3. A document selector is `:root`, `html` or `body` in a selector. A rule is aimed at the document when a document selector is its target, the element the rule's declarations apply to.
4. State on the root is a class, an attribute or a pseudo-class a selector asks of a document selector, as `.dark` in `:root.dark` or the attribute in `body[data-scroll-locked]`.
5. The collision detector is the client's test over every packed catalog's stylesheets ([`collisionDetector.ts`](../../../apps/client/src/canvas/composition/collisionDetector.ts)), and its known-violations list is the list of findings its test accepts ([`collisionDetector.test.ts`](../../../apps/client/src/canvas/composition/collisionDetector.test.ts)).
6. The two contracts are the catalog export contract and the catalog artifact contract of the platform sdk ([`catalog.json`](../../../packages/sdk/contracts/catalog.json) and [`catalog-artifact.schema.json`](../../../packages/sdk/contracts/catalog-artifact.schema.json)).
7. Florin is the exchange rates app of sub-task 23.2, its catalog made in Angular on Spartan UI and Tailwind 4. The registry snapshot is [`packages/registry-snapshot`](../../../packages/registry-snapshot/README.md), the packed catalog artifacts the client's tests load.
8. The notes file is [`_dev/docs/phase-23-universal-catalogs-notes.md`](../phase-23-universal-catalogs-notes.md), the file of decision 18 of the phase spec.
9. The survey is a reading on 2026-12-09 of twelve libraries' published stylesheets and source and of the CSS specification drafts, from primary sources. Nothing in it was run in a browser.

Read on 2026-12-09, the facts these decisions rest on.

1. The loader puts an `@media`, `@supports`, `@container`, `@layer`, `@scope` or `@starting-style` block inside the build's `@scope` whole. It keeps a top-level rule page-wide when every selector of the rule starts with a document selector, so a top-level rule such as `html.dark .button` is kept page-wide. Section 10 of `SPEC.md` has "fonts, keyframes, a layer order and rules aimed at `:root`, `html` or `body` staying page-wide".
2. Florin's packed stylesheet writes Tailwind's variables on `:root, :host` inside `@layer theme`, text defaults on `html, :host` inside `@layer base`, a variable on `:root, :host` inside `@supports` inside `@layer properties`, page colours on `body`, and Spartan UI's theme on `:root` and on `:root.dark` at the top level.
3. The client draws a frame as an element with `display: contents` ([`catalogFrame.tsx`](../../../apps/client/src/catalogs/catalogFrame.tsx), [`CatalogContext.tsx`](../../../apps/client/src/catalogs/CatalogContext.tsx)): a custom property or an inherited property set on it reaches what is inside it, and a box property set on it does nothing.
4. The collision detector has six rules. Two report a write to the page: a custom property defined at a document selector, and any other property declared there. The known-violations list holds five lines for the GitHub catalog under those two rules, and four for Florin's: its writes of custom properties at a document selector, its other declarations there, its read of `--brn-select-width`, and the class name `focus-visible`.
5. Selectors in a scoped rule "are relative selectors, with the scoping root and descendant combinator implied at the start", and "Their selectors can only match elements that are in scope. (This only applies to the subject; the rest of the selector can match unrestricted.)" A selector that contains `:scope` or the nesting selector "is interpreted as a non-relative selector". `:scope` matches the scoping root with the specificity of a pseudo-class, as `:root` has, and the nesting selector matches it with none ([CSS Cascading and Inheritance Level 6](https://drafts.csswg.org/css-cascade-6/), section 3.5.3).
6. "Global name-defining at-rules such as @keyframes or @font-face or @layer that are defined inside @scope are valid, but are not scoped or otherwise affected by the enclosing @scope rule" (CSS Cascading and Inheritance Level 6, section 3.5). `@property` registrations "interact in a single global registration map for the Document", and of two for one name "the last such one in document order is the registration" ([CSS Properties and Values API Level 1](https://drafts.css-houdini.org/css-properties-values-api-1/), section 2.8).
7. `rem` is "Equal to the computed value of the em unit on the root element" ([CSS Values and Units Level 4](https://drafts.csswg.org/css-values-4/), section 6.1.1). `color-scheme` on any element sets its form controls, its system colours and `light-dark()`, and "On the root element, the element color scheme additionally must affect the surface color of the canvas, and the viewport's scrollbars" ([CSS Color Adjustment Level 1](https://drafts.csswg.org/css-color-adjust-1/), section 2.4).
8. The survey's stylesheets. Tailwind 4.3.5, shadcn/ui, Spartan UI, Bootstrap 5.3.9, MUI, Radix Themes 3.3.0, Chakra UI, Mantine 9.9.0, Carbon and Angular Material 22.3.2 write their variables at a document selector, Radix Themes, Carbon, MUI and Tailwind inside `@media` or `@supports` blocks among them. Text defaults sit on `html` and page colours on `body` in most of the twelve. Ant Design 5.29.3 writes `html, body { width: 100%; height: 100% }`, Chakra `body { min-height: 100dvh }`, Bootstrap `scroll-behavior: smooth` on `:root`. A document selector stands as an ancestor in Carbon (`:root .cds--user-avatar--…`), Ant Design (`html [type='button']`) and Chakra (`:root &`), inside `:where()` in Chakra (`:where(:root, :host)`), and with `:has()` in Radix Themes.
9. The survey's state on the root. The code of next-themes, which shadcn/ui's documentation sets up, of MUI and of Mantine puts the dark setting on the `<html>` element, as Tailwind's documented convention does. Mantine (`getRootElement`) and MUI (`colorSchemeNode`) take another element; next-themes takes none. Spartan UI's theme writes its dark values on `:root.dark`, Mantine's on `:root[data-mantine-color-scheme='dark']`. Radix's dialog, Primer's, Carbon's, Ant Design's and the Angular CDK's scroll lock put a class or an attribute on `<body>` or `<html>` and read it there. Tailwind's `dark:` classes compile to `:is(.dark *)`.
10. The eight packed catalogs of the registry snapshot: Florin's declares 58 `@property` names and the layers `properties`, `theme`, `base`, `components` and `utilities`; the GitHub catalog declares one `@property` name and the layer `primer.components.IssueLabel`; the other six declare none.
11. `a2a-sdk` is pinned at 1.4.0 in ten `pyproject.toml` files of `a2uiverse-apps`: the agent kit, the eight kit agents and Weathervane. Its [1.4.1 release](https://github.com/a2aproject/a2a-python/releases/tag/v1.4.1) lists one feature, "server: check required extensions on every method", and fourteen fixes.
12. A Backlog line of `_dev/TODO.md` records Primer's ProgressBar writing `--progress-bg` and `--progressBar-track-bgColor` on `:root` inside `@media (forced-colors: active)`, where the loader's `@scope` leaves them matching nothing.

## Scope

1. The loader's treatment of a document selector in a build's stylesheet.
2. The line of the catalog export contract on a catalog marking its frame, and what the two contracts say of a rule aimed at the document.
3. The collision detector: its two rules on a write to the page removed, and two rules added, for `@property` and for `@layer`.
4. The move of `a2a-sdk` to 1.4.1 in `a2uiverse-apps`.
5. The documents of decision 15.
6. Out: any change to Florin's catalog, the registry snapshot's pin and a browser test of Florin in dark mode (sub-task 23.2, decision 10); any change to Stellify; a change of the host-module interface's version; a catalog's stylesheet inside a shadow root (sub-task 23.5); a page that cannot hold a stylesheet to a build, which keeps the plain links it has today; the collision detector's rules for keyframes and for font families.

## Locked decisions

### 1. The frame is the catalog's document

A document selector in a build's stylesheet is read as the build's frame. A rule aimed at the document lands on the frame, whatever it declares. A catalog's stylesheet writes nothing to the page.

### 2. At the top level and inside a block alike

The reading holds for a rule at the top level of the stylesheet and for a rule inside a block the loader scopes, at any depth, and inside a nested rule.

### 3. As the target and as an ancestor

The reading holds wherever a document selector stands in a selector: as the target, as an ancestor, and inside `:is()`, `:where()`, `:not()` and `:has()`. Document selectors that follow one another are one frame: `html body` is the frame, and `html.a body.b` is the frame carrying both.

`:host` is left as written.

### 4. The frame keeps the root's specificity

A document selector read as the frame keeps the specificity it had.

### 5. State on the root is read on the frame or on the real document

A rule that asks state of a document selector holds when the frame carries the state or when the element of the real document it named does. Its declarations land on the frame alone.

### 6. The frame stays box-less

The frame keeps `display: contents`. A box property a catalog aims at the document does nothing. A catalog that needs its page background paints it on an element of its own.

### 7. A catalog may mark its frame

The catalog export contract gains one line: a catalog may put classes and attributes of its own on its frame, and its frame is the nearest ancestor of what it draws that carries `data-catalog-build`.

The version of the host-module interface is unchanged.

### 8. The documents tell a vendor

What becomes of a rule aimed at the document is said in the two contracts, in sections 10 and 16 of `SPEC.md` and in the notes file. Stellify is unchanged. A warning at pack is a Backlog line.

### 9. Decision 16 of the 23.2 spec is amended

Florin marks its frame with the `dark` class when the operating system's setting is dark, where decision 16 of the 23.2 spec has each element put the `dark` class on itself.

### 10. Florin's change is sub-task 23.2's

Sub-task 23.2, when it resumes, makes Florin mark its frame, moves the registry snapshot's pin and adds a browser test of Florin in dark mode, beside the first live runs it holds. This sub-task proves state on the frame with a fixture catalog of plain custom elements.

### 11. The collision detector loses its two rules on a write to the page

The rule for a custom property defined at a document selector and the rule for any other property declared there are removed. Their lines leave the known-violations list: the GitHub catalog's five and Florin's two. Florin's lines for `--brn-select-width` and for `focus-visible` stay.

Section 9.2 of `SPEC.md` has the loader hold a catalog's CSS setup to its frame, where it has the collision detector check it.

### 12. Two rules for names the page shares

The collision detector gains a rule for `@property` and a rule for `@layer`. Each reports a share that changes a result:

1. An `@property` name two catalogs register with a `syntax`, an `inherits` or an `initial-value` that differs, compared with whitespace trimmed.
2. Two layer names that two catalogs both establish, in opposite order.

A name two catalogs share with nothing differing is not reported.

### 13. The move to `a2a-sdk` 1.4.1 is absorbed first

The ten pins of `a2a-sdk` in `a2uiverse-apps` and their lock files move to 1.4.1 before the loader is changed. What the release breaks is fixed, or recorded in [`_dev/a2a-findings.md`](../../a2a-findings.md).

### 14. What proves 23.8

1. The pin move: `a2a-sdk` at 1.4.1 in the ten files, the agents' tests and `pnpm verify` green in `a2uiverse-apps`.
2. The loader's unit tests, a case for each form the survey read, each quoted from its library: variables on `:root` inside `@layer` (Tailwind) and inside `@supports` inside `@media` (Radix Themes); a top-level `:root` (Spartan UI) and a top-level `html` (Angular Material); text defaults on `html` and `body` (Bootstrap); state on the root as the target (Mantine's `:root[data-mantine-color-scheme='dark']`, Radix's `body[data-scroll-locked]`) and a document selector as an ancestor (Ant Design's `html [type='button']`, Carbon's `:root .cds--…`); `html body` (Ant Design); a document selector inside `:where()` and with `:has()` (Chakra, Radix Themes); a `:root, :host` list. A rule with no document selector comes out as it went in.
3. The client's browser tests:
   1. Florin's look reaches its frame, the card's padding 16px and its text 14px, the test's expected-failure mark removed.
   2. A fixture catalog of plain custom elements is drawn in two builds whose `:root` values differ, each in its own, and the real `<html>` holds none of them.
   3. The fixture's rule on state on the root applies when its frame carries the state, and when the real `<html>` does.
   4. The GitHub catalog's ProgressBar in forced-colors mode reads its two variables, which closes the Backlog line on Primer's ProgressBar. A browser suite that cannot emulate forced colours goes back to the user as a question.
4. The collision detector: the two rules of decision 11 and their lines gone; each rule of decision 12 tested on a pair that agrees and a pair that differs.
5. `pnpm verify` is green in both repositories, and the client's browser suite passes.
6. The documents of decision 15.

No live run through the tunnel is part of this sub-task.

### 15. The documents

1. `SPEC.md`: section 10, the loader's rule; section 9.2, a catalog marking its frame, the loader holding a catalog's CSS setup to its frame, and Florin marking its frame; section 9.1, the catalog export contract's account; section 16, the consequences of invariant 3.
2. The two contracts: decision 7's line, and what becomes of a rule aimed at the document.
3. The design record [`docs/design/client.md`](../../../docs/design/client.md).
4. The notes file: what a vendor's stylesheet aimed at the document becomes, and a catalog marking its frame.
5. `_dev/TODO.md`: the Backlog line on Primer's ProgressBar closed; a Backlog line for a warning at pack; sub-task 23.2's line carrying the items of decision 10.
6. The 23.2 spec: a note on its decision 16, amended by decision 9 of this spec.

## Invariants

1. A catalog built by the book is not changed to suit the platform, and what the platform asks of a catalog is what the two contracts say (decision 13 of the phase spec).
2. A rule with no document selector is held to its build's frames as it is today, its text kept as written.
3. Four consequences are recorded in section 16 of `SPEC.md` and not worked around: `rem` is the real root's; a box property aimed at the document does nothing on a frame; the canvas colour and the viewport's scrollbars do not follow a catalog's `color-scheme`; a vendor's code that puts state on the real `<html>` or `<body>` changes every catalog that reads that state.
4. Stellify and the version of the host-module interface are unchanged.

## Open items

Left to the implementation plan:

1. How the loader's reading of a stylesheet's text is built.
