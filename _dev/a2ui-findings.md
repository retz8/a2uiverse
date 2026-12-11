# A2UI upstream findings

Issues found in the A2UI specification and reference implementations, recorded for
upstream contribution (`a2ui-project/a2ui`). Each finding is self-contained and
reproducible against upstream artifacts only.

---

## 5. Dynamic prop types other than `DynamicBoolean` are unenforced claims (web_core generic binder / DataContext)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from:
`ResolveA2uiProp` (line 1138) and `bindDynamicValue` (line 1359) in
`typescript/core/web_core/src/resolution/generic-binder.ts`, and `DataContext.resolveDynamicValue`
in `typescript/core/web_core/src/resolution/data-context.ts`, line 638.

**Severity:** typing versus runtime mismatch — components hand-roll defensive coercion against
their own declared prop types.

### Issue

`ResolveA2uiProp` types a dynamic prop by its literal branches: a `DynamicString` prop resolves
to `string`, `DynamicStringList` to `string[]`, `DynamicNumber` to `number`. Nothing enforces
those types at runtime. A `DataBinding` resolves to whatever sits at the path, and a
`FunctionCall` to whatever it returns — `FunctionCallSchema.returnType` explicitly admits
`'object'` and `'any'`. `DataContext.resolveDynamicValue<V>(v): V` casts to a caller-named type
without checking it.

The specification already defines the coercion that would make the declared types true.
`blueprints/modules/a2ui_core.blueprint.md` (Type Coercion Standards) applies it to component
properties and function arguments typed `DynamicBoolean`, `DynamicString` or `DynamicNumber`:
`Any → String`, `null | undefined → String` = `""`, `null | undefined → Number` = `0`, numeric
`String → Number`, and the boolean rules. Since 0.16.0 the binder applies the boolean rules and no
others: the scraper marks a `DynamicBoolean` prop `{type: 'DYNAMIC', isBoolean: true}`, and
`bindDynamicValue` passes its first value and every update through `coerceDynamicBoolean`
(`typescript/core/web_core/src/catalog/validation_result_coercion.ts`, line 49). A
`DynamicString`, `DynamicNumber` or `DynamicStringList` prop is handed on as it resolved.

Components compensate one at a time, with branches TypeScript considers unreachable:

| site (at `f30d0c1bf`, `typescript/core/web_core/src/universal/basic_catalog/components/`, which the v1.0 basic catalog draws with) | declared type | written guard |
| --- | --- | --- |
| `Text.ts:122` | `string` | `typeof props.text === 'string' ? props.text : String(props.text ?? '')` |
| `ChoicePicker.ts:177-181` | `string[]` | `Array.isArray(rawVal) ? (rawVal as string[]) : typeof rawVal === 'string' ? [rawVal] : []` |
| `DateTimeInput.ts:156` | `string` | `typeof props.min === 'string' ? props.min : props.min ? String(props.min) : ''` |

### Reproduction

A component in a catalog at `1.0` declaring `s: DynamicStringSchema`, `n: DynamicNumberSchema`,
`b: DynamicBooleanSchema` and `l: DynamicStringListSchema` from `@a2ui/web_core/v1_0`, over the
data model `{num: 42, str: 'abc'}`, `s` bound to `{"@path": "/num"}` and the other three to
`{"@path": "/str"}`: the binder's props hold `s` as the number `42`, `n` and `l` as the string
`'abc'`, and `b` as `false`. Run on 2026-12-02 on `@a2ui/web_core` 0.17.0.

### Fix

Apply the specification's coercion table at the binder boundary for the other kinds, as it is
applied for the boolean. Three changes in `@a2ui/web_core`:

1. **Scraper records the kind.** `getFieldBehavior`'s `{type: 'DYNAMIC', isBoolean?: true}` becomes
   `{type: 'DYNAMIC', kind: 'string' | 'number' | 'boolean' | 'string-list' | 'value'}`, read from
   the `REF:` description marker (`#/$defs/DynamicString` → `string`, etc.) as
   `isDynamicBooleanSchema` already reads `DynamicBoolean`'s.
2. **Coercions beside `coerceDynamicBoolean`** implementing the rest of the blueprint table, aligned
   with the protocol's §"Type conversion" and the existing `coerceToString`
   (`typescript/core/web_core/src/common/basic_functions.ts`, line 90):
   - `string`: null/undefined → `""`; number/boolean → `String()`; object/array → JSON
     stringify
   - `number`: number as-is; numeric string → parsed; anything else → `0`
   - `string-list`: non-array → `[]`; elements coerced by the string rules
   - `value`: pass through unchanged
3. **Binder applies it.** `bindDynamicValue` picks the coercion by kind, where it now picks
   `coerceDynamicBoolean` by `isBoolean`, for both the initial resolved value and every
   subscription update. `DataContext.resolveDynamicValue` / `resolveSignal` stay unchanged: they
   do not know the declared target kind, and their other callers (action contexts, function args)
   have `value` semantics.

The declared types then hold, and the per-component guards above can be deleted.

`DynamicValue` has no coercion target: its literal branches are the whole of the spec's "any
type", so a bound `DynamicValue` passes through the binder unchanged and stays untypeable. No
first-party component declares one — it appears in the v1.0 `ActionSchema`'s `event.context`
(`typescript/core/web_core/src/v1_0/schema/common-types.ts`, line 245) and as `formatDate`'s
`value` argument in the v1.0 basic catalog (`catalogs/basic/v1/catalog.json`, line 924) — but it
is part of the public schema surface (exported from `@a2ui/web_core/v1_0`,
`src/v1_0/schema/common-types.ts`, line 165, and listed in that file's `CommonSchemas`, line 313;
`src/catalog/schema_loader.ts` resolves a catalog's `$ref` name at line 94 against the
`CommonSchemas` of `src/types/common-types.ts`, which lists it at line 404), so consumer catalogs
can declare `DynamicValue` props. The pass-through
behavior is part of the fix's contract, not an omission.

### Prior art

This finding is the same as issue
[#846](https://github.com/a2ui-project/a2ui/issues/846) (Strict Type Coercion in DataContext),
open and triaged P2. The unreachable branches above are evidence it does not currently cite. PR
[#3850](https://github.com/a2ui-project/a2ui/pull/3850) ("feat(core): unify DynamicBoolean coercion
across core SDKs", merged 2026-11-03) made the boolean coercion in the TypeScript, Python, Dart and
Swift cores, and links no issue.

---

## 18. Every React component renders inside an element of its own (@a2ui/react)

**Component:** `@a2ui/react` 0.17.0, at `f30d0c1bf`, the commit it was released from: each
component is hosted in a custom element named `a2ui-react-<name>`
(`typescript/renderers/react/src/catalog/to_web_component.tsx`, line 33), styled
`display: contents` (`typescript/renderers/react/src/catalog/react_host_element.ts`, line 55),
created with no class (`typescript/renderers/react/src/web_component_node.tsx`, line 106) and no
way to render a component without it.

**Severity:** invalid markup and broken style rules — HTML that ties a parent to its child cannot be
written, and a stylesheet's rules between a parent and its children, or between siblings, miss.

### Issue

HTML that requires a child directly inside its parent cannot hold the host element between them. A
row component's `<tr>` lands inside its host under `<tbody>`, which React reports as invalid
nesting; a list item's `<li>` lands inside its host under `<ul>` the same way.

With each child alone in its host, a parent's rules that select its children (`>`) or relate
siblings (`+`, `:first-child`, `:last-child`, `:nth-child`) miss or always hold. In Primer
(`@primer/react` 38.36.0): ActionList's dividers, its item and group spacing, FormControl's and the
checkbox and radio groups' spacing, Timeline's line, SegmentedControl's dividers and AvatarStack's
overlap.

The same release builds each child as a node of its own. A component's render function gets its
child list as the child nodes' own ids (`a2ui-n15`), which name no component, so a parent that
routes a child by its type reads the id from the child list its model holds. And a parent builds
only its own children: building a child's child, or a component that a reference names but the
schema does not mark as a component id, such as an icon two levels down in an array, draws nothing
and reports an unresolved child reference on the surface. web_core resolves a marked field, a child
list, an array of ids, and a marked field one level into an array of objects. A property declared
as a union of a component id and another string is built as a child whatever was written (finding
36).

### Reproduction

A catalog at `1.0` whose `Table` renders `<table><tbody>` around its children and whose
`TableRow` renders `<tr>`, on a surface created at `1.0`: the rendered DOM puts the row's host
element, `<a2ui-react-tablerow style="display: contents;">`, between `<tbody>` and `<tr>`, and
React reports the nesting as invalid. A Primer `ActionList` with `showDividers` whose items are
components of their own draws no divider between them: the `::before` that draws each item's
divider is hidden on every item, where the same list written in Primer alone shows it on the
second and third. Primer's rule relates sibling items, and each item sits alone in its host. Run
in Chromium on 2026-12-02 on `@a2ui/react` 0.17.0 and `@a2ui/web_core` 0.17.0.

### Fix

Let a component render without a host element where the DOM it draws needs to sit directly in its
parent's, or carry the binding a host element provides on the component's own root.

A2UIVerse's shell catalog draws each `TableRow` child's `<tr>` itself and renders only the cells
through the renderer. Its GitHub catalog restates Primer's rules between a parent and its children
in a scoped sheet; its Gmail, Calendar and Linear catalogs' lists draw each `<li>` around the child
they build; Primer's lists keep an item's `<li>` inside its host, inside the list's `<ul>`.

---

## 20. A catalog written in zod over web_core's v0.9 common types warns in the console at each prop built on them, when its document is written (web_core schema serializer)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from:
`typescript/core/web_core/src/catalog/schema_serializer.ts`: `zodToUnbundledJson` (line 282)
converts a component schema with `zod-to-json-schema` under `$refStrategy: 'none'` (line 292), its
only `override` the exclusive-union one (line 293), and only then rewrites a `REF:`-marked schema to
its `$ref` (`rewriteRefMarkers`, called at line 297); `typescript/core/web_core/src/catalog/types.ts`:
`Catalog.validationSchema` (line 587) and `Catalog.toJson` (line 624) each write it once per catalog
and keep the result. The recursion it walks is v0.9's: `FunctionCallSchema` in
`typescript/core/web_core/src/v0_9/schema/common-types.ts`, line 57, holds `DynamicValueSchema` in
its `args`; v1.0's, in `src/v1_0/schema/common-types.ts`, line 66, takes any value there and holds
none.

**Severity:** console noise — a warning for every prop built on a dynamic type, about a part of the
schema the document never holds, the first time a catalog's document or its validation schema is
written.

### Issue

The v0.9 dynamic types are recursive: a v0.9 `FunctionCall`'s `args` hold `DynamicValue`s, which
hold `FunctionCall`s. Converting a component schema whose prop is one of them, `zod-to-json-schema`
walks into that recursion and, under `$refStrategy: 'none'`, prints `Recursive reference detected
at …! Defaulting to any`. The serializer then replaces the whole prop with its `$ref` into the
common types, so the document comes out right and the warning is about a subtree it drops. The
v1.0 ones are not: a v1.0 `FunctionCall` takes any value in its `args`, and a prop built on a v1.0
dynamic type converts without a warning.

The v0.9 basic catalog does not warn there: its generated components are wrapped in `spec()` and shaped
by rule (`src/catalog/spec_shape.js`). A component written in plain zod — every catalog a host or a
vendor writes — goes through `zodToUnbundledJson`. Building a `MessageProcessor` writes no catalog's
document: 0.15.0 removed `linkCatalogs` with cross-catalog `$ref` resolution (PR
[#3575](https://github.com/a2ui-project/a2ui/pull/3575)), and the processor uses its catalogs as they
are. The warnings come when something reads `validationSchema` or `toJson()`: one for each such prop
at each, once per catalog.

`MessageProcessor.getClientCapabilities({includeInlineCatalogs: true})` converts every catalog's
components the same way for an inline catalog below v1.0 (`generateV09InlineCatalog`,
`typescript/core/web_core/src/processing/message-processor.ts`, line 439), and keeps nothing: a
processor holding the v0.9 basic catalog alone logs 88 of these warnings at each call.

### Reproduction

```ts
import {Catalog, MessageProcessor, DynamicStringSchema} from '@a2ui/web_core/v0_9';
import {basicCatalog} from '@a2ui/web_core/v0_9/basic_catalog';
const Label = {name: 'Label', schema: z.object({text: DynamicStringSchema})};
const labels = new Catalog('https://example.com/labels/catalog.json', basicCatalog.protocolVersion, [Label]);
new MessageProcessor([basicCatalog, labels]);
// no warning
labels.toJson().components.Label.properties.text;
// console.warn: Recursive reference detected at
//   #/properties/text/anyOf/2/properties/args/additionalProperties/anyOf/0/anyOf/5! Defaulting to any
// {"$ref": "common_types.json#/$defs/DynamicString", "description": "Represents a string"}
```

Run on 2026-12-02 on `@a2ui/web_core` 0.17.0. The same code over `@a2ui/web_core/v1_0` and the v1.0 basic catalog logs
nothing, at `toJson()`, at `validationSchema`, or at `getRendererCapabilities` with inline catalogs
at `1.0`.

### Fix

Stop the conversion at a `REF:`-marked schema instead of rewriting after it: hand
`zod-to-json-schema` an `override` that returns the `$ref` for a schema whose description carries
the marker and defers to `exclusiveUnionOverride` otherwise, so the recursion behind it is never
walked. `generateV09InlineCatalog`'s conversions take the same override. The document is unchanged.

A2UIVerse's client holds the shell catalog and the seven apps' catalogs, all written in zod over
the v1.0 common types of `@a2ui/web_core/v1_0`, which convert without a warning: A2UIVerse, on v1.0
alone, no longer meets it. Nothing is done locally.

### Prior art

No issue or PR reports it. Issue [#3155](https://github.com/a2ui-project/a2ui/issues/3155) ("Direct
JSON prompt: list common types once instead of bundling them into every catalog schema", closed
2026-10-26) is about the prompt, not the serializer.

---

## 21. Parts of the basic catalog's look no token reaches (web_core basic catalog)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from, in the
components the v1.0 basic catalog draws with:
`typescript/core/web_core/src/universal/basic_catalog/components/Button.ts` (its tokens, lines
29–56; its styles, lines 57–99) and `Text.ts` (the caption's `<em>`, line 164; its tokens, lines
31–54; its styles, lines 55–112).

**Severity:** theming gap — a catalog themed on the basic catalog through its tokens cannot set four
parts of its look, and reaches them only through rules on the components' own classes.

### Issue

- **A button's text.** `.a2ui-button` sets a private `--_a2ui-text-color` to
  `--a2ui-color-on-secondary`, and the `Text` inside reads it; only the primary variant sets it
  again. The borderless variant sets `color` to `--a2ui-color-primary`, which reaches the button but
  not the `Text` it holds, so a borderless button's label draws in `--a2ui-color-on-secondary`.
  `--a2ui-color-secondary` reaches the default variant only through its hover,
  `--a2ui-color-secondary-hover`, which the basic catalog's default styles derive from it
  (`typescript/core/web_core/src/universal/basic_catalog/styles/default.ts`, lines 59–62); its
  background reads
  `--a2ui-button-background`, then `--a2ui-color-surface`.
- **A button's font.** `.a2ui-button` sets its weight alone, so the `<button>` keeps the browser's
  own font.
- **A caption's style and size.** The `caption` variant sets its text inside `<em>`, italic by the
  browser, and sizes it from `--a2ui-font-size-xs`, the extra-small size CheckBox, ChoicePicker,
  TextField, DateTimeInput and Slider share. Only its colour has a token,
  `--a2ui-text-caption-color`.
- **A heading's space.** Text sets the margin of every heading, paragraph, list and block it draws
  to `var(--_a2ui-text-margin, 0)`, a private variable; no token gives a heading space above or
  below it.

### Reproduction

A basic catalog surface created at `1.0` holding a Text whose text is `### Heading`, which the
v1.0 Text, with only the `caption` and `body` variants, draws as an `h3` through Markdown; a
`caption` Text; and a default, a borderless and a primary Button, each with a Text inside. Rendered
with `@a2ui/react` 0.17.0 and `@a2ui/markdown-it` 0.2.5 as the Markdown renderer, in a page whose
body is set in 18px Georgia, with `--a2ui-color-primary: red`, `--a2ui-color-on-primary: green` and
`--a2ui-color-on-secondary: blue`. Computed in Chromium on 2026-12-02:

| element | computed |
| --- | --- |
| the default button's Text | blue, Arial 16px |
| the borderless button | red; its Text blue, Arial 16px |
| the primary button's Text | green, Arial 16px |
| the `h3` | margins 0 |
| the caption | italic, 11.1px (`--a2ui-font-size-xs`) |

Each button is Arial 13.33px. Its Text, a Markdown `<p>`, takes 16px from `--a2ui-font-size-m` and
Arial from the button.

### Fix

Public tokens for each, defaulting to today's look: the borderless variant setting the text colour
its `Text` reads, as the primary does; a button font family and size; a caption font style and
size of its own; a heading margin in place of the private variable.

A2UIVerse's themed catalogs — Shop A, Shop B and the scaffolder's basic template — put their accent
on `--a2ui-color-on-secondary` and a tint of it on `--a2ui-color-secondary` beside
`--a2ui-color-primary`, and carry the caption at its row's size and upright, and the heading's
space, in a scoped sheet under the Provider's class; their buttons keep the browser's font.

### Prior art

Closed issue [#975](https://github.com/a2ui-project/a2ui/issues/975) ("Figure out how to let
application developers customize provided basic catalog implementation") ended in the CSS variables
the components document. No issue or PR names these four.

---

## 22. The comment on `A2uiStateError` names missing surfaces, which the processor throws as integrity failures (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from:
`typescript/core/web_core/src/errors.ts`: `A2uiStateError` (line 157), its comment (line 155) "Error thrown
for structural issues in the UI tree (missing surfaces, duplicate components)", and `A2uiIntegrityError`
(line 191), a subclass of `A2uiValidationError`; `typescript/core/web_core/src/processing/message-processor.ts`:
a surface created twice (line 1255) and an operation naming no surface (lines 1816 and 1844), each thrown as
`A2uiIntegrityError`.

**Severity:** documentation — a host reading the error classes catches the wrong one for a missing or a
doubled surface.

### Issue

The `MessageProcessor` throws `A2uiIntegrityError` for a `createSurface` naming a surface that exists, for
an `updateComponents` or `updateDataModel` naming one that doesn't, and for a component id given twice in
one `updateComponents`. Upstream's conformance suite pins that choice:
`conformance/core/message_processor_v1_0.yaml` expects `IntegrityError` for a component id given twice in one
`updateComponents` and for an `updateComponents` or an `updateDataModel` on a deleted surface, and
`message_processor_v0_9.yaml` for "Surface s1 already exists". `A2uiStateError` is thrown for none of them:
its throw sites are a component added twice to a surface's model (`state/surface-components-model.ts`, lines
141 and 165), a component context for a component the model doesn't hold (`resolution/component-context.ts`,
line 63) and a resolver handed another catalog (`resolution/node-resolver.ts`, line 119). A host that catches `A2uiStateError` for a
missing surface, as its comment says, never sees one; a host that catches `A2uiValidationError` gets the
three as validation failures.

### Reproduction

```ts
const processor = new MessageProcessor([basicCatalog]); // the v1.0 basic catalog
const create = {version: '1.0', createSurface: {surfaceId: 's', catalogId: basicCatalog.id}};
processor.processMessages([create, create]);
// A2uiIntegrityError: Surface s already exists.
// instanceof A2uiValidationError: true; instanceof A2uiStateError: false
```

An `updateComponents` or an `updateDataModel` naming no surface throws `A2uiIntegrityError: Surface not
found for message: nope`, and an `updateComponents` giving `root` twice `A2uiIntegrityError: Duplicate
component ID: 'root'`, alike. Run on 2026-12-02 on `@a2ui/web_core` 0.17.0.

### Fix

Bring the comment in line with what throws the class: a component the surface's model already holds, a
component it doesn't, a resolver handed another catalog. The missing and the doubled surface move to the
comment on `A2uiIntegrityError`, beside the tree checks it names.

A2UIVerse's client tells a streamed partial's validation failures from these three by the integrity
subclass, and reports them as they arrive.

### Prior art

Closed issue [#1223](https://github.com/a2ui-project/a2ui/issues/1223) ("[web_core,v0.9]
processCreateSurfaceMessage crashes on duplicate surfaceId") quotes `A2uiStateError: Surface <id> already
exists`. PR [#2884](https://github.com/a2ui-project/a2ui/pull/2884) ("feat(conformance): align message
processor, validator, and catalog parity across SDKs", merged 2026-10-01) moved the surface failures to
`A2uiIntegrityError` and left the comment. No issue or PR names the comment.

---

## 23. The restaurant finder reads every streamed reply twice (samples/agent/adk)

**Component:** `samples/agent/adk/restaurant_finder/agent.py` at `f30d0c1bf`, the commit the pinned
releases were released from: `token_stream` inside `RestaurantAgent.stream` (line 288), which feeds
`stream_response_to_parts` (`python/a2ui_a2a/src/a2ui/a2a/parts.py`, line 374). The same reader is in
`samples/agent/adk/custom-components-example/agent.py` (line 506). Both samples run A2UI v0.8 and v0.9
alone (`restaurant_finder/agent.py`, line 77; `custom-components-example/agent.py`, line 133). Run on
`google-adk` 2.3.0 and `gemini-3.6-flash`, the sample's default model.

**Severity:** behaviour — every first answer fails the sample's own stream check and is generated again,
and every answer is painted twice.

### Issue

Under `StreamingMode.SSE`, ADK's runner yields each chunk of a model reply as an event marked `partial`,
then the whole reply once more as one event that is not: `google/adk/utils/streaming_utils.py` marks every
chunk `partial = True` (line 308), and `StreamingResponseAggregator.close()` returns the aggregated
response (line 348). `token_stream` yields the text of every event that has content, partial or not, so the
response stream reads each reply twice.

A first answer creates its surface, and the second reading creates it again: the stream raises
`Surface default already exists`, the sample logs `A2UI stream failed` and runs the whole request again.
The retry's reply opens with `deleteSurface`, so its second reading passes. A first question therefore pays
a second model run, and the client receives the first attempt's surface, its deletion, and the retry's
paint twice. A later answer that opens with `deleteSurface` passes and is painted twice.

### Reproduction

Run the sample as its README says, then:

```bash
curl -N http://localhost:10002 -H 'Content-Type: application/json' \
  -H 'X-A2A-Extensions: https://a2ui.org/a2a-extension/a2ui/v0.9' \
  -d '{"jsonrpc":"2.0","id":1,"method":"message/stream","params":{"message":{"kind":"message","role":"user","messageId":"1","parts":[{"kind":"text","text":"Find me an Italian restaurant in New York"}]}}}'
```

The log reads `A2UI stream failed: Surface default already exists. (Attempt 1)`, then `Attempt 2/2`. The
stream carries the first attempt's `createSurface` with its components and data; then the retry's text,
`deleteSurface`, `createSurface`, components and data, chunk by chunk; then the same text, `deleteSurface`,
`createSurface`, components and data again, in one burst before the last status. Run on 2026-11-29 from
`../a2ui-upstream/` at `7a776e7a4`, with its own environment: the first question failed its first
attempt this way, three `createSurface`s in one stream, and a `book_restaurant` press sent next in the
same context passed its first attempt and carried its `deleteSurface`, `createSurface`, components and
data twice.

### Fix

While streaming, read only the partial events: under `StreamingMode.SSE`, `token_stream` skips an event
whose `partial` is false, since the reply it carries was already read chunk by chunk; under
`StreamingMode.NONE`, where no event is partial, it reads every event. The same change applies to
`custom-components-example`.

A2UIVerse, on v1.0 alone, no longer meets it: the sample's card declares A2UI v0.8 and v0.9 and not
v1.0, so A2UIVerse turns it away at install.

### Prior art

The reader came with PR [#918](https://github.com/a2ui-project/a2ui/pull/918) ("Streaming restaurant
sample"). No issue or pull request on `a2ui-project/a2ui` names the doubled reading or the
`already exists` retry, searched on 2026-10-31.

## 24. `@a2ui/react` hands a universal element its `node` after it is connected, and `@a2ui/angular`'s element wrapper throws at connect without it (@a2ui/react, @a2ui/angular)

**Component:** `@a2ui/react` 0.17.0, `chunk-LQ2Y5H7D.js` line 434
(`React.createElement(implementation.tagName, {ref: setRef}, children)`) and line 418
(`assign(element, nodeRef.current)`, which sets `element.node`, inside the ref callback); at
`f30d0c1bf`, the commit the pinned releases were released from,
`typescript/renderers/react/src/web_component_node.tsx:82-106`. `@a2ui/angular` 0.17.0,
`fesm2022/a2ui-angular.mjs` lines 458-466 (`AngularWcHost.connectedCallback`); at `f30d0c1bf`,
`typescript/renderers/angular/src/catalog/angular_wc_host.ts:186-246`.

**Severity:** interoperability — an Angular component wrapped as a universal element by
`@a2ui/angular`'s `toWebComponent` cannot be rendered by `@a2ui/react`: the element throws at
connect, the error reaches the window, React carries on, and the element stays empty.

### Issue

`WebComponentNode` creates a universal element with `React.createElement(tagName, {ref})` and
assigns `node` in the ref callback; it no longer sets the deprecated `context`. React runs the ref
callback after it has inserted the element, so `connectedCallback` runs with `node` unset. Measured
with React 19.3.1 under jsdom 31.0.1, on a surface created at `"1.0"`, an element logging each step:

```
connectedCallback (node UNSET, context UNSET)
node set (isConnected=true)
```

`A2uiLitElement` re-binds whenever `node` is set, so the order costs it nothing. `AngularWcHost` does
not: `connectedCallback` throws
`Cannot instantiate Web Component '<tag>': 'node' or 'context' must be set before the element is connected.`
when neither is set, and its `node` and `context` setters only call `updateContext()`, which returns
while `componentRef` is unset (`angular_wc_host.ts:299-348`), so nothing mounts later. Its own doc
states the order it needs ("`context` must be set before the element is attached to the document",
`angular_wc_host.ts:150-153`), and its own renderer keeps it: `ComponentHostComponent` mounts an
Angular-backed entry natively, not as its element (`core/component-host.component.ts:348-357`), and a
universal container's `renderA2uiNode` sets `node` on the element it creates before Lit inserts it
(`typescript/core/web_core/src/universal/render-a2ui-node.ts`, lines 45-54), so inside the Angular
renderer the throw never fires. Any host that inserts first, React among them, hits it.

### Reproduction

Run on 2026-12-02 under jsdom 31.0.1 with React 19.3.1, `@a2ui/react` 0.17.0, `@a2ui/web_core` 0.17.0,
`@a2ui/angular` 0.17.0 and Angular 22.3.0. An Angular application made with `createApplication` and
`provideA2Ui`, and its `A2uiRendererService`, which gives a universal element the injector it falls
back to; a v1.0 catalog of one entry from `createComponentImplementation` over a standalone Angular
component; a surface created at `"1.0"` whose root is that entry, drawn by `A2uiSurface`. The window
reports `Cannot instantiate Web Component 'a2ui-ng-xcomp': 'node' or 'context' must be set before the element is connected.`,
and the element renders nothing. The order alone, without Angular: an element whose
`connectedCallback` logs whether `node` is set, as the one entry of a v1.0 catalog drawn the same way,
logs `connectedCallback (node UNSET, context UNSET)` before `node set (isConnected=true)`.

### Fix

Either side. In `@a2ui/react`, pass `node` as a prop at create,
`React.createElement(implementation.tagName, {ref: setRef, node}, children)`. React 19 assigns a
non-attribute prop on a custom element as a property before insertion (measured on React 19.3.1:
`node set (isConnected=false)`, then `connectedCallback (node SET)`); the tag is defined before the
create, so the element is upgraded when the property lands. Or in `@a2ui/angular`, `connectedCallback`
returns instead of throwing when neither `node` nor `context` is set, and the `node` and `context`
setters mount when `isConnected && !componentRef`.

## 25. `@a2ui/angular` swaps web_core's signal implementation for the whole module, so no other renderer can share that web_core (@a2ui/angular, web_core)

**Component:** `@a2ui/angular` 0.17.0, `fesm2022/a2ui-angular.mjs` line 161
(`setSignalImplementation(angularSignalImpl)` in `initializeAngularReactivity`), called at line 174
(`ComponentBinder`'s constructor), line 658 (`provideA2Ui`'s environment initializer) and line 667
(`A2uiRendererService`'s constructor); at `f30d0c1bf`, the commit the pinned releases were released
from, `typescript/renderers/angular/src/core/reactivity.ts:114-175`,
`core/component-binder.service.ts:60`, `core/a2ui-renderer.service.ts:126`, and `provideA2Ui`
registering it as an environment initializer (`:104-106`). `@a2ui/web_core` 0.17.0,
`src/reactivity/signals.ts:52-59` at `f30d0c1bf`: the implementation is module-level state —
`let signalImpl`, `let getValueImpl`, … — read by every `signal`, `computed`, `effect`,
`getValue`, `peekValue` and `setValue` in the module.

**Severity:** a page rendering through `@a2ui/react` (or `@a2ui/lit`) that also loads
`@a2ui/angular` over the same web_core stops working at the first Angular binder. Every signal the
React renderer's processor and resolver created is a Preact signal, and after the swap web_core
reads them through the Angular implementation: `peekValue` and `setValue` assert an Angular signal
and throw `Received unexpected value. Expected an Angular signal.` (`reactivity.ts:123-141`), and
`getValue` calls the Preact signal as a function.

### Issue

The Angular renderer takes over web_core's reactivity for the module, on the assumption that it
owns the page. Its own comment says so: "Switch web_core to Angular signals before any
`MessageProcessor` or `NodeResolver` exists, so every signal they create is tracked by Angular
`computed` and `effect`" (`a2ui-renderer.service.ts:104-105`). The swap cannot be avoided from
outside: `initializeAngularReactivity` runs in the constructors of `ComponentBinder` and
`A2uiRendererService`, and `AngularWcHost` does `injector.get(ComponentBinder)` at connect
(`angular_wc_host.ts:221`), so an Angular component packaged as a universal element and hosted by
another renderer performs it on first mount. Bundling a second web_core into the Angular package
does not help either: `ComponentBinder.bindNode` reads `peekValue(node.props)`
(`component-binder.service.ts:74`) on a node the host's web_core made, a Preact signal under the
Angular implementation.

Since pull request [#4244](https://github.com/a2ui-project/a2ui/pull/4244) (merged 2026-11-16),
web_core goes back to its default implementation once every Angular injector that set the swap is
destroyed (`reactivity.ts:58-73`). While one is alive, the swap holds for the whole module.

The glossary names the Core SDK the library "shared by both Agent SDKs and client framework
adapters" (`docs/site/src/content/docs/concepts/glossary.mdx`, line 203), and `@a2ui/react` already
hosts universal elements from any source; the Angular renderer is the one web renderer that cannot
be one of several on a page.

### Reproduction

Run on 2026-12-02 under jsdom 31.0.1 with React 19.3.1, `@a2ui/react` 0.17.0, `@a2ui/angular` 0.17.0
and Angular 22.3.0, over one `@a2ui/web_core` 0.17.0. An `A2uiSurface` over a web_core
`MessageProcessor` whose v1.0 catalog holds one React component, on a surface created at `"1.0"`,
paints its text; then `createApplication` from `@angular/platform-browser` with `provideA2Ui`, and
`injector.get(A2uiRendererService)`. The next `updateComponents` on the React surface throws
`Received unexpected value. Expected an Angular signal.`, and the surface keeps its first text.

### Fix

Keep the implementation off module state: choose it per `MessageProcessor` (or per
`ComponentContext`), so each renderer's processor carries the reactivity it was built with; or have
`ComponentBinder` bind through the implementation a signal was made with — `isSignal` tells a
Preact signal (`value`/`peek`) from an Angular one (a function) — instead of asserting the Angular
kind.

## 26. Native Angular components reach their surface only through `A2uiRendererService`'s own processor, and leave no `node` on the DOM (@a2ui/angular)

**Component:** `@a2ui/angular` 0.17.0, `fesm2022/a2ui-angular.mjs` line 839
(`this.rendererService.surfaceGroup?.getSurface(surfaceId)` in the component host), line 674 (the
service's own `new MessageProcessor(…)`), lines 927-952 (`setupAngularComponent`, setting nothing
on the DOM) against 968-979 (`setupWebComponent`, setting `injector` and `node` on the element it
creates); at `f30d0c1bf`, the commit the pinned releases were released from,
`typescript/renderers/angular/src/core/component-host.component.ts:228, 270-272, 378-416, 445-459`,
`core/a2ui-renderer.service.ts:125-145`. The native basic components are the v0.9 basic catalog's
(`@a2ui/angular/v0_9`); the v1.0 `BasicCatalog` of `@a2ui/angular` draws each component as
web_core's universal element (`typescript/renderers/angular/src/basic-catalog.ts`), so on v1.0 a
native Angular component is one an author writes with `createComponentImplementation`.

**Severity:** a native Angular entry hosted by any renderer but `@a2ui/angular`'s own — through
`toWebComponent` inside a React or Lit surface — renders no children and lands no navigation: its
containers render each child as `<a2ui-v09-component-host>`, which looks the surface up in the
service's processor, never holds it, and waits forever (`Surface <id> not found. Waiting for it...`,
`component-host.component.ts:272`); and a host reading components off the page by the
`A2uiWebComponentElement` contract finds none of the Angular ones.

### Issue

Two couplings to the renderer's own session. First, children: a container's template is
`<a2ui-v09-component-host [componentKey]="child" [surfaceId]="surfaceId()">`
(`v0_9/catalog/basic/column.component.ts:47-48`), and the host resolves the child from
`rendererService.surfaceGroup.getSurface(surfaceId)` — the `SurfaceGroupModel` of the processor the
service built in its constructor; the node the element was given, whose `context.surface` already
holds the surface, is not consulted. Actions fall back the same way: a basic component calls the
action closure when its prop is one, otherwise it goes through the service's surface
(`v0_9/catalog/basic/button.component.ts:104-120`). Second, the DOM: the universal path sets
`injector` and `node` on the element it creates; the native path sets nothing on
`<a2ui-v09-component-host>` (`display: contents`), so the contract every other renderer's elements
carry — the one `@a2ui/react`'s `WebComponentNode` and the Lit base class honour — is absent for
native Angular components.

### Reproduction

Run on 2026-12-02 under jsdom 31.0.1 with React 19.3.1, `@a2ui/react` 0.17.0, `@a2ui/angular` 0.17.0
and Angular 22.3.0, over one `@a2ui/web_core` 0.17.0. Finding 25 was put aside by creating the Angular
application, with `provideA2Ui` and its `A2uiRendererService`, before any processor; finding 24 by
taking each Angular element out of the page and putting it back once `@a2ui/react` had set its `node`.
A v1.0 catalog held `Column` and `Text` from `createComponentImplementation`, over the v1.0 basic
catalog's schemas and the `ColumnComponent` and `TextComponent` of `@a2ui/angular/v0_9`, and a surface
created at `"1.0"` drew a `Column` of two `Text`s through `A2uiSurface`. The column mounted its Angular
component with one empty `<a2ui-v09-component-host>` per child; the console warned
`Surface s not found. Waiting for it...` twice; neither text was drawn; and of every element on the
page only the column's own, `a2ui-ng-column`, carried a `node`.

### Fix

Resolve a child from the node the host holds — `node.context.surface` and web_core's
`NodeResolver`, as `renderA2uiNode` does for universal elements — and fall back to the service's
processor only when the host has no node; and set `node` on the component host element for native
entries, as `setupWebComponent` does for universal ones.

## 27. The extension specification names one URI per version; a card carrying several has only samples and a helper to go by (spec, samples/agent/adk, a2ui-a2a)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from:
`specification/v0_9/docs/a2ui_extension_specification.md`,
`specification/v0_9_1/docs/a2ui_extension_specification.md` and
`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, line 11 ("The URI of this
extension is …"); `samples/agent/adk/restaurant_finder/agent.py`, line 77 (the versions it runs) and
lines 111–121 (`_build_agent_card`, one entry for each); `python/a2ui_a2a/src/a2ui/a2a/extension.py`,
line 125 (`_select_newest_a2ui_extension`) and line 150 (`try_activate_a2ui_extension`).

**Severity:** specification gap — nothing is blocked, and the rule the code follows works. A client
written from the specification alone has no way to know what a card with several entries means.

**Reported:** not filed; a candidate for the community proposal.

### Issue

Each version's extension specification has one "Extension URI" section naming one URI: "The URI of this
extension is https://a2ui.org/a2a-extension/a2ui/v0.9", and the same with `v0.9.1`. Its example card has
one entry. Neither says that a card may carry an entry per version, what a client does with an entry for
a version it does not speak, which versions a client names in its request, or which one an agent answers
in when it is named several. The v1.0 specification says "Because A2A gives each version its own
extension URI, `params` carries only the inner `1.0` object and never the `{"1.0": {...}}` wrapper"
(`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, line 17) and stops there too.

The code assumes several:

- The ADK restaurant finder runs v0.8 and v0.9 and declares one entry for each, each naming that
  version's basic catalog id.
- `try_activate_a2ui_extension` "Activates the newest A2UI extension that the client requests and the
  agent advertises", matching URIs exactly. The conformance suite holds it to that
  (`conformance/extensions/a2a/a2a_integration.yaml`, `test_select_newest`, line 103).
- The Python agent guide's "Multiple Version Support" (`python/a2ui_agent/agent_development.md`, line 586)
  tells an agent to list each version in its card and negotiate through the helper.

So the agent's half has a rule, in code and in a guide. The client's half has none, and two things follow:

- A client that reads only the entry for its own version takes a card declaring catalogs under another
  version's URI as declaring none.
- A client naming v0.9.1 alone activates nothing on the finder's card, though v0.9.1's message schemas
  admit the `v0.9` the agent would answer in. It has to name v0.9 too.

A2UIVerse names the v1.0 URI on every request and reads a card from its v1.0 entries alone
(`readSupportedCatalogIds` in `packages/sdk/js/src/catalog.ts`): two v1.0 entries merge, an entry for
any other version is passed over, and a card whose A2UI entries name no v1.0 is turned away at install,
the versions it declares named in the refusal.

### Reproduction

The card fetched on 2026-11-29 from `../a2ui-upstream/` at `7a776e7a4`; the helper run on 2026-12-02
from `a2ui-a2a` 0.5.0 on `a2a-sdk` 0.3.26. In
`samples/agent/adk/restaurant_finder`, with an API key as its README says:

```bash
uv run . --port 11006
curl -s http://localhost:11006/.well-known/agent-card.json | jq -c '.capabilities.extensions[] | {uri, params}'
# {"uri":"https://a2ui.org/a2a-extension/a2ui/v0.8","params":{"supportedCatalogIds":["https://a2ui.org/specification/v0_8/standard_catalog_definition.json"]}}
# {"uri":"https://a2ui.org/a2a-extension/a2ui/v0.9","params":{"supportedCatalogIds":["https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json"]}}
```

The helper, against that card:

```python
from types import SimpleNamespace

from a2a.types import AgentCard
from a2ui.a2a import try_activate_a2ui_extension

BASE = "https://a2ui.org/a2a-extension/a2ui/"
card = AgentCard.model_validate(card_json)  # the card fetched above


def activate(*versions):
    context = SimpleNamespace(
        requested_extensions=[BASE + v for v in versions],
        message=None,
        add_activated_extension=lambda uri: None,
    )
    return try_activate_a2ui_extension(context, card)


activate("v0.9", "v0.9.1")  # A2uiProtocolVersion.V0_9
activate("v0.8", "v0.9")  # A2uiProtocolVersion.V0_9
activate("v0.9.1")  # None
activate("v1.0")  # None
```

On v1.0 alone A2UIVerse turns this card away at install: its entries name v0.8 and v0.9 and none v1.0.

### Fix

Say it in the extension specification; the agent's half needs no code change. A card carries one entry
per version the agent speaks, each under that version's URI, its params holding for that version. A client
reads the entries for the versions it speaks and passes over the rest, and names every version it speaks.
An agent answers in the newest version named that its card advertises, the rule the helper and the
conformance suite already hold.

Whether a client naming v0.9.1 alone should reach a v0.9 card is a choice for that text: the helper says
no, and the v0.9.1 message schemas would allow it.

### Prior art

PR [#936](https://github.com/a2ui-project/a2ui/pull/936) ("A2ui extension selection", merged 2026-03-25),
its commit "Select the newest compatible A2UI extension version during activation", brought the rule into
the SDK, right after PR [#926](https://github.com/a2ui-project/a2ui/pull/926) ("Refactor A2UI extension
activation"), whose description reads "The agents may support multiple versions of A2UI extensions". Closed
issue
[#700](https://github.com/a2ui-project/a2ui/issues/700) ("Migrate all agent samples to support both v0.9
and v0.8") asked for the samples. Open PR [#2033](https://github.com/a2ui-project/a2ui/pull/2033) ("remove
a2a extension activation entirely in v1.0") would take activation out of v1.0, the helper's input with it.
No issue or pull request on `a2ui-project/a2ui` asks what a card with several entries means, searched on
2026-11-06.

---

## 28. The A2A extension specifications describe an A2A 0.3 part and name no A2A version (spec)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from:
`specification/v0_9/docs/a2ui_extension_specification.md` and
`specification/v0_9_1/docs/a2ui_extension_specification.md`, lines 170 to 252 ("Data encoding");
`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, lines 175 to 257.

**Severity:** specification gap. An agent or a client on A2A 1.0 cannot tell from the text where the
MIME type goes or what a 0.3 caller receives.

**Reported:** not filed.

### Issue

The three extension specifications name the part "an A2A `DataPart`" and mark it in
`DataPart.metadata["mimeType"]`. Their example parts carry `"kind": "data"`. `DataPart`, `kind` and a
part with no MIME field of its own are A2A 0.3's: A2A 1.0 has one `Part` with no `kind`, and gives every
part a `mediaType` ("The `media_type` (MIME type) of the part content … This field is available for all
part types.", `specification/a2a.proto` at A2A `v1.0.0`, lines 239 to 241). None of the three files
names an A2A version.

Two things follow that the text does not settle:

1. Whether an A2UI part on A2A 1.0 sets `mediaType`, `metadata.mimeType`, or both. A reader on A2A 1.0
   that looks at `mediaType` alone finds nothing on a part written as the specification says.
2. What a caller on A2A 0.3 receives from an agent on A2A 1.0. The 0.3 layers of both A2A SDKs drop
   `mediaType` from a data part, so `metadata.mimeType` is the one mark that survives both wires.

No upstream text ties the encoding to an A2A version. At `8bf644a37`, `docs/public/concepts/actions.md`,
line 413, did: "The use of a **list** in the `data` field was introduced in **A2A v1.0**. Earlier
versions of the A2A protocol expect the `data` field to contain a single JSON object." At `f30d0c1bf`
the page is `docs/site/src/content/docs/concepts/actions-and-functions.mdx` and the sentence is gone.
The extension specifications' examples still pair a list with `"kind": "data"`.

A2UIVerse reads a part by what its `data` holds and reads no mark. It writes its own parts marked
`application/a2ui+json` in `metadata.mimeType` and in `mediaType`.

### Reproduction

A scratch agent on Python's `a2a-sdk` 1.3.0 sets `media_type` on an A2UI part and nothing in its
metadata. Asked over JSON-RPC on A2A 1.0 and through the SDK's 0.3 layer by the client of
`@a2a-js/sdk` 1.3.0, each A2UI part on each wire, the first of a `createSurface` and an
`updateComponents` stamped `"1.0"`:

```text
A2A 1.0  {"data": {"version": "1.0", "createSurface": {…}}, "mediaType": "application/a2ui+json"}
A2A 0.3  {"data": {"version": "1.0", "createSurface": {…}}, "kind": "data"}
```

The other way, a press marked in both fields reaches the same agent with both on A2A 1.0 and with
`metadata.mimeType` alone on A2A 0.3:

```text
A2A 1.0  {"data": {"version": "1.0", "action": {…}}, "metadata": {"mimeType": "application/a2ui+json"}, "mediaType": "application/a2ui+json"}
A2A 0.3  {"data": {"version": "1.0", "action": {…}}, "metadata": {"mimeType": "application/a2ui+json"}}
```

Captured again on 2026-11-29 by `packages/smoke-transport/scripts/capture-fixtures.mjs` in
`retz8/a2uiverse`, written to a scratch folder; the parts are those of `python-1.0-media-type.json`,
`python-0.3-media-type.json`, `python-1.0-echo.json` and `python-0.3-echo.json` in
`packages/smoke-transport/test/fixtures/`.

### Fix

Say in each extension specification which A2A versions it covers, and for A2A 1.0 where the MIME type
goes. Keeping `metadata.mimeType` as the required mark on both versions costs nothing and survives a
0.3 layer; `mediaType` could be named as an optional second mark on A2A 1.0.

### Prior art

Pull request [#3603](https://github.com/a2ui-project/a2ui/pull/3603) ("docs(spec): put the A2UI MIME
type in DataPart.metadata in the extension specs", merged 2026-11-03) settled the mark on
`DataPart.metadata`. Issue [#3601](https://github.com/a2ui-project/a2ui/issues/3601) and pull request
[#3602](https://github.com/a2ui-project/a2ui/pull/3602), both open, move the Lit and React sample
clients to it. Pull request [#4418](https://github.com/a2ui-project/a2ui/pull/4418), merged on
2026-11-26 and released in `a2ui-a2a` 0.5.0, superseding pull request
[#3162](https://github.com/a2ui-project/a2ui/pull/3162), lets the Python helpers build parts on
`a2a-sdk` 1.x, where `create_a2ui_part` writes the MIME type in both `metadata.mimeType` and
`mediaType`; pull request [#2337](https://github.com/a2ui-project/a2ui/pull/2337), open, would do the
same. Neither changes the specification's text. No issue or pull request on
`a2ui-project/a2ui` asks which A2A version the extension specifications describe, searched on
2026-11-13.

---

## 29. The list the specification requires in `data` is written by no upstream helper or agent SDK and read by no upstream agent (spec, a2ui-agent-sdk, @a2ui/agent, a2ui-a2a, samples)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 and `@a2ui/agent` 0.3.0 were
released from: `specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, lines 181
to 191, with the same text in the v0.9 and v0.9.1 files;
`typescript/agents/a2ui_agent/src/rpc/renderer-to-agent-message-processor.ts`, `processMessage`
(line 144); `python/a2ui_agent/src/a2ui/rpc/processor.py`,
`RendererToAgentMessageProcessor.process_message` (line 168); `python/a2ui_a2a/src/a2ui/a2a/parts.py`,
`create_a2ui_parts` (line 209) and `get_a2ui_messages` (line 186);
`samples/agent/node/restaurant_finder/src/a2a.ts`, `readInboundMessage` (line 65);
`samples/agent/adk/restaurant_finder/agent_executor.py`, lines 80 to 94;
`samples/client/lit/shell/client.ts`, lines 81 to 84 and 111 to 115.

**Severity:** specification and implementations disagree, on v1.0 as on v0.9.1. A renderer that
follows the specification loses every press on upstream's agents, and an agent built on either agent
SDK refuses it.

**Reported:** not filed.

### Issue

The v1.0 extension specification: "The `data` field of the `DataPart` contains a list of A2UI JSON
messages (e.g., `createSurface`, `updateComponents`, `action`). It MUST be an array of messages." Its
processing rules and both of its examples build on the list.

The code at the same commit carries one message per part:

1. `@a2ui/agent` 0.3.0's `RendererToAgentMessageProcessor.processMessage` refuses a list: "A renderer
   message must be a JSON object, got an array."
2. `a2ui-agent-sdk` 0.13.0's `RendererToAgentMessageProcessor.process_message` refuses one: "A
   renderer-to-agent message must be an object, got list."
3. `a2ui_a2a`'s `create_a2ui_parts` writes one message per part, and `get_a2ui_messages` documents
   it: "Each A2UI `DataPart` carries one A2UI message". On `a2a-sdk` 1.x, `get_a2ui_messages` reads a
   part whose `data` holds a list as no message.
4. The Node restaurant finder takes a press with `data.version === version && data.action`. Given a
   list, no action is found and the press is dropped with nothing said.
5. The ADK restaurant finder takes one with `part.root.data.get("version")` and
   `"action" in part.root.data`. Given a list, `.get` raises.
6. The Lit sample client sends a press as one object in `data`, and reads each data part as one
   message.

A list also cannot ride A2A 0.3 as written: 0.3 types a data part's `data` as an object
(`types/src/types.ts` at A2A `v0.3.0`, lines 799 to 809), the A2A Python SDK on 0.3, `a2a-sdk`
0.3.26, which `a2ui_a2a` allows beside 1.x, cannot build a data part holding a list, and the 0.3 layer
of an A2A 1.x SDK wraps a list as `{"value": [...]}` with `data_part_compat` set in the part's
metadata.

A2UIVerse reads one message or a list, bare or wrapped by an A2A 0.3 layer as `{"value": [...]}`,
each entry judged on its own, and writes one message per part, since that is what every agent read
here takes.

### Reproduction

Run again on 2026-12-02 with `a2ui-a2a` 0.5.0, `a2ui-agent-sdk` 0.13.0 and `@a2ui/agent` 0.3.0 as
published, the Python ones on `a2a-sdk` 0.3.26 and on 1.4.0, each message stamped `"1.0"`:

```text
a2ui_a2a create_a2ui_parts([create, delete]): 2 parts; ['dict', 'dict']   (on 0.3.26 and on 1.4.0)
a2a-sdk 0.3.26 DataPart(data=[...]): refused, Input should be a valid dictionary [type=dict_type, …, input_type=list]
a2a-sdk 1.4.0 Part with data a list, marked application/a2ui+json: built; a2ui_a2a get_a2ui_messages([part]): []
a2ui-agent-sdk RendererToAgentMessageProcessor.process_message([action]): raises A2uiValidationError: A renderer-to-agent message must be an object, got list.
@a2ui/agent RendererToAgentMessageProcessor.processMessage([action]): throws A2uiValidationError: A renderer message must be a JSON object, got an array.
```

The Node restaurant finder, run on 2026-11-29 from `../a2ui-upstream/` at `7a776e7a4` with
`STUB_LLM=true`, sent `message/send` with
`a2uiRendererCapabilities` at `1.0` and one data part holding a `submit_booking` press: as one
message the task ends `completed`, the booking taken; as a list of that one message it ends
`input-required`, the press unread.

On the wire, captured again on 2026-11-29 from a scratch agent on `a2a-sdk` 1.3.0 sending one data part
that holds a list of two messages (`python-1.0-list.json`, `python-0.3-list.json` in
`packages/smoke-transport/test/fixtures/`):

```text
A2A 1.0  {"data": [{"version": "1.0", "createSurface": {…}}, {"version": "1.0", "updateComponents": {…}}],
          "metadata": {"mimeType": "application/a2ui+json"}}
A2A 0.3  {"data": {"value": [{"version": "1.0", "createSurface": {…}}, {"version": "1.0", "updateComponents": {…}}]},
          "kind": "data", "metadata": {"mimeType": "application/a2ui+json", "data_part_compat": true}}
```

The client of `@a2a-js/sdk` 1.3.0 unwraps the 0.3 form, so a reader on that SDK sees a bare list from
both. A reader on an A2A 0.3 SDK sees the object holding `value`.

### Fix

Choose one and say it in the specification: one message per part on every A2A version, as both agent
SDKs, the helper and the samples already do; or a list on A2A 1.0 with the processors and the readers
changed to take one, and one message per part on A2A 0.3. Either way the text and the code would
agree.

### Prior art

Issue [#645](https://github.com/a2ui-project/a2ui/issues/645) ("A2UI spec requires DataParts to contain
an array, which they can't do", closed 2026-05-14) raised the conflict with A2A's data part and was
closed once "the underlying libraries now all support lists in a data part". Issues
[#234](https://github.com/a2ui-project/a2ui/issues/234) and
[#549](https://github.com/a2ui-project/a2ui/issues/549), both closed, asked for a list of messages as
one unit. At `8bf644a37`, `docs/public/concepts/actions.md`, line 413, said the list came with A2A
v1.0; at `f30d0c1bf` the page is `docs/site/src/content/docs/concepts/actions-and-functions.mdx` and
the sentence is gone. No issue or
pull request reports that the helper, the agent SDKs' processors and the samples still carry one
message per part (searched on 2026-11-13; and "DataPart array messages", "data part list of
messages", "MUST be an array of messages", "one message per part", on 2026-11-28).

---

## 30. No source says whether an A2UI part rides a message or an artifact, and ADK's stock executor sends the last message's parts in both (spec, a2ui-adk)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from: the three extension
specifications' "Data encoding" sections; `python/a2ui_adk/tests/a2a/test_rpc_callback.py`, lines 667
to 684; `samples/agent/node/restaurant_finder/src/a2a.ts`, lines 127 to 144;
`samples/agent/adk/restaurant_finder/agent_executor.py`, lines 143 to 183;
`samples/client/angular/projects/restaurant/src/server.ts`, lines 161 to 165. In `google/adk-python` at
`v2.3.0`: `src/google/adk/a2a/executor/a2a_agent_executor.py`, lines 292 to 323.

**Severity:** specification gap. A client that reads both carriers paints an answer twice; one that
reads a single carrier misses agents that use the other.

**Reported:** not filed.

### Issue

The specification says how a part is encoded and not what holds it: "Agents and clients encode A2UI
messages as an A2A `DataPart`." A2A 1.0 says results belong in artifacts ("Messages SHOULD NOT be used
to deliver task outputs. Results SHOULD BE returned using Artifacts associated with a Task.",
`docs/specification.md` at A2A `v1.0.0`, section 3.7).

Upstream's agents do three different things:

1. Both restaurant finders put A2UI in the message of a status update and never in an artifact.
2. Agents on ADK's stock `A2aAgentExecutor` send each ADK event as a `working` status update carrying
   a message, then one artifact holding the parts of the last status message. Upstream's own test
   states it: "The reply goes out in the working status update, from the agent, and again as the
   task's artifact."
3. `samples/community/agent/adk/gemini_enterprise/v0_8/agent_engine` uses an artifact alone.

The sample clients differ in the same way: the Lit and React shells read messages only, and the
Angular restaurant sample reads an artifact update too.

A2UIVerse reads A2UI from a bare message and from a status message, never from an artifact, in its
client and in its orchestrator, so an answer from the stock executor is painted once.

### Reproduction

`python/a2ui_adk/tests/a2a/test_rpc_callback.py`,
`test_a2a_agent_executor_sends_the_reply_as_an_a2ui_part`, asserts both carriers hold the same reply,
the agent's `agentFunctionResponse` to a `callAgentFunction`, both stamped `"1.0"`:

```python
assert get_a2ui_messages(status_parts) == [_reply()]
assert get_a2ui_messages(artifact_parts) == [_reply()]
```

Run on 2026-12-02 from `python/a2ui_adk` at `f30d0c1bf`, on `google-adk` 2.3.0, `a2a-sdk` 0.3.26,
`a2ui-a2a` 0.5.0 and `a2ui-agent-sdk` 0.13.0: it passes.

### Fix

Name the carrier in the extension specification: the status message while a task streams, with a rule
for a client that also finds the same parts in an artifact, or the artifact alone. The agents and the
sample clients can then follow one text.

### Prior art

Pull request [#3795](https://github.com/a2ui-project/a2ui/pull/3795) ("feat(python-a2a,adk): answer
agent function calls in A2A and ADK", merged 2026-11-06) brought the test that states the double send.
Pull request [#4418](https://github.com/a2ui-project/a2ui/pull/4418) (merged 2026-11-26, released in
`a2ui-adk` 0.4.0) has `A2uiSubagentMap.update_from_server_event` accept a surface its owner creates
again, "as ADK's `RemoteA2aAgent` with `a2a-sdk` 1.x delivers a part in both a status update and the
final artifact"; the specification's text is unchanged. No issue or pull request on
`a2ui-project/a2ui` asks which carrier an A2UI part rides, searched on 2026-11-13.

---

## 31. `create_a2ui_part` marks a v0.9 message with the deprecated MIME type the v0.9 specification no longer names (a2ui-a2a)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from, whose
`python/a2ui_a2a/src/a2ui/a2a/parts.py` is the file `a2ui-a2a` 0.5.0 ships: lines 46 to 48 and
`create_a2ui_part`, lines 97 to 130; `specification/v0_9/docs/a2ui_extension_specification.md`, line
176.

**Severity:** specification conformance. A reader that follows the v0.9 text and looks for
`application/a2ui+json` passes over every part the helper writes for v0.9.

**Reported:** not filed.

### Issue

The v0.9 extension specification requires `DataPart.metadata["mimeType"] = "application/a2ui+json"`.
The helper writes the older string for that version:

```python
mime_type = A2UI_MIME_TYPE
if version is None or to_version_number(version) in ("0.8", "0.9"):
    mime_type = DEPRECATED_A2UI_MIME_TYPE
```

with `DEPRECATED_A2UI_MIME_TYPE = "application/json+a2ui"`. Its docstring says the same: "Without
either, or for v0.8 and v0.9, the part uses the deprecated MIME type." On `a2a-sdk` 1.x the helper
writes the same string in the part's `mediaType` too. `is_a2ui_part` accepts both strings, in either
field, so upstream's own readers are unaffected.

A2UIVerse, on v1.0 alone, no longer meets it: the helper marks a part stamped `1.0`
`application/a2ui+json`, A2UIVerse's agent kit writes its parts through the helper at `1.0`, and the
platform reads a part by what its `data` holds and reads no mark.

### Reproduction

```python
from a2ui.a2a.parts import create_a2ui_part

for version in ("v0.9", "1.0"):
    part = create_a2ui_part({"version": version, "createSurface": {"surfaceId": "s", "catalogId": "c"}})
    print(version, part.root.metadata)
# v0.9 {'mimeType': 'application/json+a2ui'}
# 1.0 {'mimeType': 'application/a2ui+json'}
```

Run on 2026-12-02 with `a2ui-a2a` 0.5.0 on `a2a-sdk` 0.3.26. On `a2a-sdk` 1.4.0 the part's `metadata`
and `mediaType` carry the same strings: `application/json+a2ui` for `v0.9`, `application/a2ui+json`
for `1.0`.

### Fix

Write `application/a2ui+json` for v0.9, as its specification says, or say in the v0.9 specification
that a v0.9 part may carry either string and a reader must take both.

### Prior art

Commit `c712e0fee` ("POTENTIALLY BREAKING CHANGE refactor: IANA convention requires mime type
application/a2ui+json", pull request [#1493](https://github.com/a2ui-project/a2ui/pull/1493), merged
2026-05-29) renamed the string. No issue or pull request reports the v0.9 text and the helper
disagreeing, searched on 2026-11-13.

---

## 32. No way to put another build of a held catalog in a processor (web_core, Python core, Dart core, Swift core)

**Component:** `MessageProcessor` at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 and `a2ui-core`
0.8.0 were released from: `typescript/core/web_core/src/processing/message-processor.ts`
(`registeredCatalogs`, line 226; `catalogs`, line 307; `addCatalog`, line 322),
`python/a2ui_core/src/a2ui/core/processing/message_processor.py` (`add_catalog`, line 241),
`dart/a2ui_core/lib/src/processing/processor.dart` (`catalogs`, line 106; `addCatalog`, line 309) and
`swift/core/Sources/A2UICore/Processing/MessageProcessor.swift` (`addCatalog`, line 121).

**Severity:** missing capability. A client whose catalogs never change under one id is unaffected; a
client that loads a newer build of a catalog its processor holds has no supported way to create
surfaces in it.

**Reported:** not filed.

### Issue

`addCatalog` (#3304, released in `@a2ui/web_core` 0.16.1 and `a2ui-core` 0.7.1) adds a catalog whose id the processor does not hold, and rejects
one it holds with `A2uiCatalogError`. No method replaces or removes a catalog, and the list cannot be
changed from outside: in web_core it is the private `registeredCatalogs` and `catalogs` returns a
copy, in Dart `catalogs` is an `UnmodifiableListView`, and in Swift the list and the id map are
private. Only Python's `catalogs` is the processor's own list, open to change. The one way left to
create surfaces in a newer build is a new processor, which drops every surface the old one holds.

In A2UIVerse's registry a catalog keeps its id across builds: a newer build is a newer artifact under
the same id. Each paint is drawn in the build the gate assigned to it, so a surface on screen keeps
its build beside a newer one of its catalog (task-15.6 decisions 1 to 6), and the build is put in the
processor's list just before its create (task-16.7 decision 2). On `@a2ui/web_core` 0.17.0, with no
local patch since sub-task 21.5, `BuildProcessor`'s `#hold` (`apps/client/src/catalogs/paintBuilds.ts`,
lines 123–132) takes a catalog the processor does not hold through `addCatalog`. For another build of
one it holds, it reads the private `registeredCatalogs` through a cast (lines 70–71) and splices the
newer build into the held one's place; the processor's `RpcHandler` holds the same array, so the
create that follows and renderer function calls read the newer build.

### Reproduction

```ts
const processor = new MessageProcessor([build1]);
processor.addCatalog(build2); // same id: A2uiCatalogError: Catalog already registered: <id>
```

Run on 2026-12-02 on `@a2ui/web_core` 0.17.0, `build1` the v1.0 basic catalog and `build2` a copy of
it by `withEntries`, both under `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`;
`a2ui-core` 0.8.0's `add_catalog` raises the same `A2uiCatalogError` for two loads of the v1.0 basic
catalog's `catalog.json` at `1.0`.

### Fix

A method that puts a catalog in the place of the held one with the same id, as `replaceCatalog` or
an option on `addCatalog`: `createSurface` messages, renderer function calls and
`getRendererCapabilities` see the new build from the next call on, and surfaces created before keep
the build they were created with, as they do for `addCatalog`. Or `removeCatalog(id)`, after which
`addCatalog` takes the new build; a `createSurface` naming the id between the two calls fails.
Whether upstream wants a catalog to change under one id at all is the first question to ask; if not,
the client gives each build an id of its own and rewrites the `catalogId` of each create it assigns.

### Prior art

No issue or pull request proposes replacing or removing a catalog in a processor (searched
`replaceCatalog`, `removeCatalog`, `remove_catalog` and catalog updates on 2026-11-21).

---

## 33. `@a2ui/web_core` and `a2ui-core` read `"format": "uri"` differently: a URL with no scheme passes one and fails the other (web_core, Python core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from:
`typescript/core/web_core/src/catalog/schema_loader.ts`, line 511, and `executeOpenUrl` in
`typescript/core/web_core/src/common/basic_functions.ts`, line 647;
`python/a2ui_core/src/a2ui/core/validation/schema_validator.py`, lines 139 to 146, and, for the v1.0
basic catalog defined in code, `SchemaKeywords._validate_uri` in
`python/a2ui_core/src/a2ui/core/schema/_json_schema.py`, lines 422 to 425, which reads `_URI_RE` from
line 40 of that file and which `OpenUrlArgs.url` carries
(`python/a2ui_core/src/a2ui/core/basic_catalog/v1_0/function_apis.py`, line 315). The same lines are
in the published `a2ui-core` 0.8.0.

**Severity:** the two reference SDKs disagree on one schema keyword. A paint whose `openUrl` names a
URL with no scheme is valid for a renderer on `@a2ui/web_core` and invalid for an agent on
`a2ui-core`, and on a web renderer the press opens a page on the renderer's own site.

**Reported:** not filed.

### Issue

Pull request [#4187](https://github.com/a2ui-project/a2ui/pull/4187) (merged 2026-11-16, for issue
[#4173](https://github.com/a2ui-project/a2ui/issues/4173)) made both SDKs judge `"format": "uri"`,
which the basic catalog puts on `openUrl`'s `url`, in v1.0 on the string branch of a `oneOf` beside
a binding and a call (`catalogs/basic/v1/catalog.json`, line 1001). The two judge it by different
rules.

`a2ui-core` requires a scheme, on its JSON-loaded catalogs and on the ones defined in code alike:

```python
_URI_RE: Final[regex.Pattern[str]] = regex.compile(r"^[A-Za-z][A-Za-z0-9+.-]*:\S*\Z")
```

Its changelog for 0.7.0 calls this "RFC 3986 scheme-prefixed URI syntax". `@a2ui/web_core`'s
`Catalog.fromJson` asks only that the string, trimmed, be non-empty and hold no whitespace:

```ts
s.refine(v => v.trim().length > 0 && !/\s/.test(v.trim()), 'Invalid URI')
```

so `example.com/page` and `www.example.com` pass, and so does `" https://example.com "`, which
`a2ui-core` refuses for its spaces. web_core's 0.16.0 changelog, under the same pull request, gives
"pass a scheme-prefixed URI to `openUrl.url`" as the migration, which its own check does not need.

When such a URL is pressed, `executeOpenUrl` resolves it against the page:
`new URL(target, window.location.href)`. A relative URL then names a page on the renderer's own
origin, which passes the `http:`/`https:` check and opens, where the agent meant another site.

### Reproduction

The same `Button` through each SDK's validator over the v1.0 basic catalog's `catalog.json` at
`f30d0c1bf`, loaded from JSON at `1.0` (`Catalog.fromJson` and `PayloadValidator` under
`STRICT_VALIDATION` in `@a2ui/web_core` 0.17.0; `Catalog.from_json` and `PayloadValidator` in
`a2ui-core` 0.8.0):

```json
{"id": "go", "component": "Button", "child": "label",
 "action": {"functionCall": {"@call": "openUrl", "args": {"url": "example.com/page"}}}}
```

| `url` | `@a2ui/web_core` 0.17.0 | `a2ui-core` 0.8.0 |
| --- | --- | --- |
| `https://example.com/page` | accepted | accepted |
| `example.com/page` | accepted | refused |
| `www.example.com` | accepted | refused |
| `" https://example.com "` | accepted | refused |

Run on 2026-12-02. `a2ui-core` refuses each as an `A2uiValidationError` at
`components.go.action.functionCall.args.url`: "'example.com/page' is not valid under any of the
given schemas", the URL failing the string branch and the binding and call branches beside it. Its
v1.0 basic catalog defined in code, `BasicCatalog("1.0")`, says "Invalid URI 'example.com/page'".
`@a2ui/web_core` refuses `"https://exa mple.com"` and `""` as "Invalid URI", so its check runs on
v1.0. The press on a web renderer is read from `executeOpenUrl`, not run.

### Fix

One rule in both SDKs. Taking `a2ui-core`'s, the JSON Schema `uri` format, which names an absolute
URI, web_core's refinement becomes the same regular expression. A renderer that wants to accept a
relative URL from an agent says so in the specification, and `a2ui-core` relaxes to it.

### Prior art

Issue #4173 and pull request #4187 are the change itself. No issue or pull request reports the two
SDKs disagreeing (searched "format uri", "openUrl scheme", "Invalid URI" and "scheme-prefixed" on
2026-11-26). Issue [#4045](https://github.com/a2ui-project/a2ui/issues/4045) (open) proposes a URL
policy across the SDKs, and pull request [#3199](https://github.com/a2ui-project/a2ui/pull/3199)
(open) adds `mailto` and `tel` to the specification's `openUrl` scheme list.

---

## 34. `@a2ui/react` deprecates `render` in favour of `view`, and still requires `render` and leaves `view` optional (@a2ui/react)

**Component:** at `f30d0c1bf`, the commit `@a2ui/react` 0.17.0 was released from, and unchanged on
`upstream/main` at `9319cedd4` (2026-12-02): `ReactComponentImplementation` in
`typescript/renderers/react/src/react_component_implementation.ts`, lines 79 and 86, and
`ChildElement` and `NodeContent` in `typescript/renderers/react/src/node-view.tsx`, lines 402 and 489.

**Severity:** a deprecation no implementation can follow. An entry written with `view` alone, as the
deprecation asks, does not type-check, and cast past the type it draws nothing.

**Reported:** not filed.

### Issue

Pull request [#3841](https://github.com/a2ui-project/a2ui/pull/3841) (merged 2026-11-04, released in
0.16.0) deprecates `ReactComponentImplementation.render`: "Implement `view({node, buildChild})`
instead." The interface it deprecates keeps `render` required and `view` optional:

```ts
render: React.FC<ReactRenderProps>;
view?: React.FC<NodeViewProps>;
```

The surface also tells a React entry by its `render`. `ChildElement` takes an entry for a React
implementation when `'render' in node.impl` and hosts any other as a Web Component, and
`NodeContent` returns nothing for an entry with no `render` before it reads `view`. So `render`
cannot be left out: an entry has to carry one that the surface never calls once `view` is there.

### Reproduction

One entry over the v1.0 basic catalog's `TextApi`, its `view` drawing
`<p>drawn {node.componentId}</p>`, in a catalog at `1.0`, through `MessageProcessor` and
`A2uiSurface` in `@a2ui/react` 0.17.0 and `@a2ui/web_core` 0.17.0:

| Entry | Type check | Drawn |
| --- | --- | --- |
| `{...TextApi, view}` | refused: `render` is missing | `<a2ui-react-text style="display: contents;"></a2ui-react-text>` |
| `{...TextApi, render: () => null, view}` | accepted | `<a2ui-react-text-2 style="display: contents;"><p>drawn root</p></a2ui-react-text-2>` |

Run on a surface created at `1.0` on 2026-12-02.

### Fix

The interface takes an entry carrying `view`, `render` or both, and the surface tells a React entry by
either field.

A2UIVerse's shell catalog builds `Slot` and `Attribution` with `createComponentImplementation` and
puts a `view` of its own in place of the one the factory returns, as its `Table` does, so the
factory's `render` fills the field. That `render` draws the component from the binder's props and,
with no component id to name a press by, raises nothing.

### Prior art

Pull request #3841 is the deprecation itself. No issue or pull request asks for `view` alone or
reports `render` still required (searched "render deprecated view", "ReactComponentImplementation
render", "view required render optional" and "deprecate render" on 2026-11-27). Pull request
[#4431](https://github.com/a2ui-project/a2ui/pull/4431) (open) edits the interface's file and leaves
both fields as they are.

---

## 35. `@a2ui/web_core` deprecates `ComponentNode.context`, and the props it names in its place lose a binding inside a function call and a template list's path (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `ComponentNode` in
`typescript/core/web_core/src/resolution/component-node.ts`, lines 100 and 104, and
`wrapDynamicValues` in `typescript/core/web_core/src/resolution/node-resolver.ts`, lines 824 to 847.

**Severity:** a host that reads which data paths a component binds, as A2UIVerse's navigation does,
has no route to them all from the node once `context` is removed. It has to go around the node to
the surface's component model.

**Reported:** not filed.

### Issue

Pull request [#3841](https://github.com/a2ui-project/a2ui/pull/3841) (merged 2026-11-04, released in
0.16.0) deprecates `ComponentNode.context`: "Read resolved values from props; adapters get the
surface from their ambient context. Removed in the next breaking release." The context was a host's
route from a node to the component's model, `context.componentModel.properties`, which holds the
payload's bindings as written, and to the component's scoped data context.

The props it names in their place keep a binding's path only where the payload binds a property
directly: `wrapDynamicValues` gives such a property a `WritableBinding` that holds the authored path,
before scope resolution. A `{"@path"}` inside a function call's arguments becomes a `ResolvedBinding`
holding only the call's result, and a template child list, `{path, componentId}`, becomes its child
nodes, `wrapDynamicValues` passing over a record with a `componentId` by name. The node keeps its
component id and its data path, and names neither its surface nor its component model.

### Reproduction

One surface on the v1.0 basic catalog, created at `1.0`, through `MessageProcessor` and
`NodeResolver` in `@a2ui/web_core` 0.17.0, its data model
`{shop: {name: 'Aperture'}, items: [{name: 'Lumen'}]}`:

| Component            | The property in the payload                                               | The same property in `node.props`                 |
| -------------------- | ------------------------------------------------------------------------- | ------------------------------------------------- |
| `title`              | `text: {'@call': 'formatString', args: {value: {'@path': '/shop/name'}}}` | `ResolvedBinding`, value `"Aperture"`, no path    |
| `list`               | `children: {path: '/items', componentId: 'row'}`                          | the child node `row`, no path                     |
| `row`, at `/items/0` | `text: {'@path': 'name'}`                                                 | `WritableBinding`, value `"Lumen"`, path `"name"` |

Run on 2026-12-02.

### Fix

The node names every data path its properties bind, a path inside a call's arguments and a template
list's among them, or names the component model it was resolved from.

A2UIVerse's binding index (`apps/client/src/canvas/navigation/bindingIndex.ts`) no longer reads
`context` (task-21.5 decision 6). Each fragment boundary registers its surface with the index; the
index reads a component's bindings from the surface's component model by the node's component id,
and resolves each path against the node's data path, the component's base path, with
`DataContext.resolvePath`. In sub-task 21.5, over every beat then recorded, 5,838 components on 163
surfaces, the new read and the read through `context` agreed on every component and every data
path.

### Prior art

Issue [#3095](https://github.com/a2ui-project/a2ui/issues/3095) (open, 2026-10-08) proposes removing
`context` from the node, adapters reading `node.componentId` and `node.dataPath` and views
`node.props` alone; it does not mention a reader of the node's bindings. Pull request
[#2879](https://github.com/a2ui-project/a2ui/pull/2879) (merged 2026-09-30) put the context on the
node. No issue or pull request asks for a node's binding paths (searched "ComponentNode context",
"context deprecated", "WritableBinding path", "data paths component binds" and "componentModel
ComponentNode" on 2026-11-27).

## 36. `@a2ui/web_core` builds a property declared as a union of a component id and another string as a child, whatever was written (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `classifyExplicitProperty` in
`typescript/core/web_core/src/resolution/ref-fields.ts`, lines 932 to 945, and the `single` case of
`NodeResolver` in `typescript/core/web_core/src/resolution/node-resolver.ts`, lines 595 to 601.

**Severity:** a catalog that lets one property hold either an icon's id or text loses the text, and
one that lets it hold an id or a keyword such as `none` loses the keyword. The component receives a
child's id it cannot tell from a real one, and the value the agent wrote is gone from the props.

**Reported:** not filed.

### Issue

Pull request [#3938](https://github.com/a2ui-project/a2ui/pull/3938) (merged 2026-11-11, released in
0.16.0) has `extractRefFields` classify the options of a `ZodUnion` and merge their kinds. A union
with a `CommonSchemas.ComponentId` option is classified `single`, the kind of a plain
`ComponentId`, whatever its other options are. `NodeResolver` then turns every non-empty string at a
`single` key into a child node: the string is taken as the component id, and a string that names no
component becomes a placeholder node. `@a2ui/react` hands the component that node's id.

On 0.14.0 a union was not classified, and the property arrived as written. A catalog that declared
`z.union([CommonSchemas.ComponentId, z.string()])` told an id from text by looking the string up in
the surface; on 0.17.0 there is nothing left to look up.

### Reproduction

One surface through `MessageProcessor` and `NodeResolver` in `@a2ui/web_core` 0.17.0, created at
`1.0` on a catalog at `1.0` of two components, its `ComponentId` the v1.0
`CommonSchemas.ComponentId` of `@a2ui/web_core/v1_0`: `Icon`, and `Menu` with `icon: ComponentId`,
`trailingVisual` and
`items[].trailingVisual` as `z.union([ComponentId, z.string()])`, and `overflowIcon` as
`z.union([ComponentId, z.literal('none')])`. The surface holds `Icon`s with the ids `glyph` and
`pin`.

| Property                  | Written | In `node.props`                                       |
| ------------------------- | ------- | ----------------------------------------------------- |
| `icon`                    | `glyph` | a child node, component id `glyph`, type `Icon`       |
| `trailingVisual`          | `⌘C`    | a child node, component id `⌘C`, type `Placeholder`   |
| `overflowIcon`            | `none`  | a child node, component id `none`, type `Placeholder` |
| `items[0].trailingVisual` | `⌘C`    | a child node, component id `⌘C`, type `Placeholder`   |
| `items[1].trailingVisual` | `pin`   | a child node, component id `pin`, type `Icon`         |

Run on 2026-12-02.

### Fix

A union classifies as `single` only when every option can hold a component id, or the node keeps
the written value beside the child it builds, so a component can tell a string that names no
component from one that does.

A2UIVerse's GitHub catalog declares `ActionBar.Menu`'s `trailingVisual` and `overflowIcon` as plain
strings in its Zod schema (task-21.7 decision 4), its catalog schema unchanged. The component
receives each as written and draws an id that names an `Icon` from that component's model.

### Prior art

Issue [#3783](https://github.com/a2ui-project/a2ui/issues/3783) (closed 2026-10-30) asked for child
references in open and unannotated schemas to resolve, and #3938 closed it. Pull request
[#4171](https://github.com/a2ui-project/a2ui/pull/4171) (open) writes a v1.0 child reference as an
`@child` key, which would tell a reference from a string on the wire. No issue or pull request
reports a union's other option being lost (searched "union ComponentId", "ComponentId union
string", "child ref union", "Placeholder union", "classifyExplicitUnionOptions", "union child
reference string literal", "ComponentId literal none", and web_core issues on unions and child
references opened since 2026-11-03, on 2026-11-27).

---

## 38. `@a2ui/web_core` takes a v0.9 binding and a v0.9 call on a v1.0 surface, and draws them as literals (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `DataBindingSchema` (line 37) and `FunctionCommonSchema` (line 48) in `typescript/core/web_core/src/v1_0/schema/common-types.ts`, which `DynamicStringSchema` (line 74) and the other dynamic types are built on.

**Severity:** a v0.9 payload sent at `1.0` passes strict validation and draws wrong. A bound text shows an object where the data should be, and a call to a function the catalog lacks is never refused.

**Reported:** [#4346](https://github.com/a2ui-project/a2ui/issues/4346), filed 2026-11-21, open.

### Issue

v1.0 writes a binding `{"@path": …}` and a call `{"@call": …}`. The evolution guide says plain objects holding `path` or `call` "are treated as literal dictionary values and are no longer intercepted as dynamic directives". The v1.0 JSON schema's `DataBinding` requires `@path` and its `FunctionCall` requires `@call`, so a `DynamicString` written `{"path": …}` or `{"call": …}` fails it.

`@a2ui/web_core`'s v1.0 Zod schemas take both spellings: `DataBindingSchema` has `@path` and `path` both optional, refined to need one, and `FunctionCommonSchema` does the same for `@call` and `call`. Validation therefore passes `{"path": "/name"}` as a binding and `{"call": …}` as a call. Resolution reads only the `@` keys, so the component receives the object as written. The check of nested calls reads only `@call`, so a function the catalog lacks passes when it is written `call`.

### Reproduction

`MessageProcessor` from `@a2ui/web_core` 0.17.0 with the v1 `basicCatalog`, `version: '1.0'` and `STRICT_VALIDATION`, one surface created at `1.0` with the data model `{name: "Ada"}`, a root `Text`, and `NodeResolver` over the surface. Run on 2026-12-02.

| `Text.text` written                | Validation                                    | `text` resolves to                |
| ---------------------------------- | --------------------------------------------- | --------------------------------- |
| `{"@path": "/name"}`               | accepted                                      | `"Ada"`                           |
| `{"path": "/name"}`                | accepted                                      | `{"path": "/name"}`               |
| `{"@call": "nosuch", "args": {}}`  | refused: `Unrecognized function 'nosuch'`     |                                   |
| `{"call": "nosuch", "args": {}}`   | accepted                                      | `{"call": "nosuch", "args": {}}`  |

### Fix

On a surface at `1.0` or later, refuse a `DataBinding` or a `FunctionCall` written without its `@` key, as the v1.0 schema does. Or take the bare keys as the literal dictionary the evolution guide says they are: validated against the property's literal branch, which a `DynamicString` does not have.

A2UIVerse holds what it writes itself to the v1.0 JSON schemas, with the sdk's schema-form check beside the validator (task-21.10 decision 10).

### Prior art

Pull request [#4044](https://github.com/a2ui-project/a2ui/pull/4044) (merged 2026-11-11) moved the component envelope to `@` keys. For the envelope alone, the evolution guide keeps a bare key on v1.0 "when the component's schema does not declare a property of that name"; it names no such transition for `path` or `call`. Issue [#4346](https://github.com/a2ui-project/a2ui/issues/4346), filed from A2UIVerse, reports it; no other issue or pull request reports a bare `path` or `call` passing inside a dynamic value (searched "path binding literal v1.0", "@path legacy path", "call without @ prefix", "reserved key path literal", "plain object path DynamicString", "unknown function call key", on 2026-11-28).

---

## 39. `@a2ui/web_core`'s `MessageProcessor` applies a message to a surface created at another protocol version (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `MessageProcessor.validateTargetVersion` (line 1016) and `processUpdateComponentsOp` (line 1811) in `typescript/core/web_core/src/processing/message-processor.ts`, and beside it `processUpdateDataModelOp` (line 1839) and `processDeleteSurfaceOp` (line 1349).

**Severity:** a renderer applies messages of two protocol versions to one surface. A v0.9 message on a `1.0` surface is judged and drawn by the v1.0 rules, a `1.0` message on a `v0.9` surface by the v0.9 rules, and nothing says that the agent changed versions.

**Reported:** `a2ui-project/a2ui` issue
[#4451](https://github.com/a2ui-project/a2ui/issues/4451), PR
[#4452](https://github.com/a2ui-project/a2ui/pull/4452) (in review).

### Issue

A surface takes its protocol version from its `createSurface`. No spec sentence says that every later message for a surface must carry that version. Two come close. The evolution guide asks renderers to support "simultaneous version handling during session initialization by inspecting the `version` property (e.g., `"1.0"`) to route payloads to version-specific controllers" (`evolution_guide.md` line 187). And "All catalogs mixed within a surface must use the same A2UI specification version" (line 182, `a2ui_protocol.md` line 513), a rule for catalogs, not for messages.

The processor checks a message's `version` against nothing but `ValidationConfig.targetVersion`. Without it, even under `STRICT_VALIDATION`, an `updateComponents`, `updateDataModel` or `deleteSurface` stamped `v0.9` for a surface created at `1.0` is applied to that surface, and a `1.0` one for a `v0.9` surface. `createSurface` alone compares the message's version, with its catalog's.

### Reproduction

`MessageProcessor` from `@a2ui/web_core` 0.17.0 with the v1 `basicCatalog` and `version: '1.0'`, a `createSurface` at `1.0`, then an `updateComponents` at `v0.9` setting a root `Text`. Run on 2026-12-02.

| Rules                                           | The `v0.9` update                                                                   |
| ----------------------------------------------- | ----------------------------------------------------------------------------------- |
| no `validationConfig`                           | applied, the surface still at `1.0`                                                 |
| `STRICT_VALIDATION`                             | applied, the surface still at `1.0`                                                 |
| `STRICT_VALIDATION` with `targetVersion: '1.0'` | refused: `Message version 'v0.9' does not match expected target version '1.0'`      |

On the same release, a `v0.9` `updateDataModel` and `deleteSurface` are applied the same way, and so is a `1.0` `updateComponents` on a `v0.9` surface. On the `1.0` surface the v0.9 update is judged by the v1.0 rules: the id `go-label`, accepted on a `v0.9` surface, is refused as not a UAX #31 identifier, and the binding `{"path": "/name"}` is drawn as a literal. #4451 has the script and its output.

### Fix

Refuse a message for an existing surface whose `version` is not the surface's own, whatever the validation config. `targetVersion` would still state the one version a processor accepts at all.

A2UIVerse's validator sets `targetVersion` to `1.0`, so every message stamped otherwise is a finding (task-21.10 decision 8).

PR #4452 does this in `processUpdateComponentsOp`, `processUpdateDataModelOp` and `processDeleteSurfaceOp`, judging compatibility with the `isCatalogVersionCompatible` check `createSurface` uses, so v0.9 and v0.9.1 still mix. It also stamps an operation only with the version its message names, no longer with `MessageProcessorOptions.version`, so a v0.8 message, which names none, is not refused on its own v0.8 surface by a processor defaulting to v0.9. A message that names no version is not checked. An error raised while such a message is applied now reports its surface's version.

### Prior art

Pull request [#2997](https://github.com/a2ui-project/a2ui/pull/2997) (merged) added a version adapter registry to the Dart core. [#4077](https://github.com/a2ui-project/a2ui/pull/4077) (merged) made `SurfaceModel.protocolVersion` record the `createSurface` message's version.

The Python core has the same gap, run on 2026-12-02 on `a2ui-core` 0.8.0: a `v0.9` message sent in its own `process_messages` call to a `1.0` surface is applied, with or without a `ValidationConfig`, which has no `target_version`. It takes one adapter per call from the call's first message, so a batch mixing versions is refused. Dart's `_updateComponents` does not compare the versions either (read, not run). #4451 names both; #4452 changes web_core only. No issue or pull request reports a message applied to a surface of another version (searched "targetVersion", "version mismatch surface", "v0.9 message on v1.0 surface", "mixed version surface", "protocolVersion surface message version", "message version differs surface", on 2026-11-28).

## 40. The v1.0 evolution guide names the identifier rule for catalog entity names, and a component's `id` must follow it too (spec)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: the evolution guide, `specification/v1_0/docs/evolution_guide.md`, its summary (line 20), its catalog changes (line 50), its processing rules (line 116) and its migration steps for agents (line 171) and renderers (line 190); beside it the protocol document, `specification/v1_0/docs/a2ui_protocol.md` (line 501), and `PayloadValidator` in `typescript/core/web_core/src/validation/payload-validator.ts` (line 230).

**Severity:** a v0.9 payload migrated by the guide's steps is refused on v1.0 whenever a component id holds a hyphen, the commonest spelling in upstream's own v0.9 examples. Nothing in the guide tells an agent author to rename the ids.

**Reported:** not filed.

### Issue

Every time the evolution guide states the identifier rule, it names catalog entities: "component names, function names, and argument keys" (lines 20 and 50), "catalog entity naming compliance" (line 116), "all generated catalog entity names" (line 171) and "all catalog entity names (components, functions, prop keys)" (line 190). None of its migration steps names component ids.

The protocol document requires the rule of every component instance: `id` "MUST follow the Catalog Entity Naming Rules (UAX #31): `user_card` and `userCard` are valid; `user-card` and `1st_item` are not" (line 501). `@a2ui/web_core` 0.17.0 enforces it on a v1.0 surface (line 230).

Upstream's basic catalog examples follow the protocol document, not the guide. The 43 examples kept as a v0.9, a v0.9.1 and a v1 copy hold 574 component ids in each copy. The v0.9 and v0.9.1 copies hold 398 ids the rule refuses; the v1 copies hold none, every hyphen an underscore.

### Reproduction

`MessageProcessor` from `@a2ui/web_core` 0.17.0 with the v1 basic catalog read by `Catalog.fromJson` at `1.0`: a `createSurface` at `1.0`, then an `updateComponents` at `1.0` with a root `Column` whose child is a `Text` with the id `go-label`. Run on 2026-12-02.

| Rules                | The `updateComponents`                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------- |
| no options           | refused: `A2uiValidationError: Component id 'go-label' must be a valid UAX #31 identifier` |
| `validationConfig: {}` | refused: `A2uiValidationError: Component id 'go-label' must be a valid UAX #31 identifier` |

The same payload with the id `go_label` is applied.

### Fix

Name component ids beside catalog entity names in the guide's summary and processing rules, and add a migration step for agents: rename every component id that is not a UAX #31 identifier, with every reference to it, as the v1 copies of the basic catalog examples have them.

A2UIVerse's converter renames each refused id by turning its hyphens into underscores, at its definition and wherever a position refers to it, and stops on an id the rewrite does not make conform or on two ids of a surface landing on one (task-21.11 decision 4).

### Prior art

Issue [#3390](https://github.com/a2ui-project/a2ui/issues/3390) (closed by pull request [#3394](https://github.com/a2ui-project/a2ui/pull/3394), merged 2026-10-22) reported that the Express decompilers did not account for the v1.0 rule that component ids themselves must be UAX 31 identifiers; the fix is in the Express grammar and decompilers, not the guide. No issue or pull request reports the guide's migration steps leaving out component ids (searched "UAX component id", "evolution guide component id", "hyphen component id", "UAX #31 migration", "component id identifier v1.0", "identifier rule", "XID_Start", on 2026-11-28).

## 41. A v1.0 catalog document cannot require `@accessibility`: `Catalog.toJson()` writes what `Catalog.fromJson` refuses, and a bare `required` entry is not enforced (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `parseCatalogComponents` in `typescript/core/web_core/src/catalog/schema_loader.ts` (line 1509), `convertPropertiesToShape` in the same file (line 659), `serializeComponentModel` in `typescript/core/web_core/src/catalog/schema_serializer.ts` (line 316), and the round-trip promise on `Catalog` in `typescript/core/web_core/src/catalog/types.ts` (line 470).

**Severity:** a catalog whose icon-only controls must carry an accessible label cannot say so in a v1.0 document under the envelope key the protocol gives the label. A catalog written in code can, but the document it computes does not load, so the requirement does not reach an agent or a validator that reads the document.

**Reported:** not filed.

### Issue

On v1.0, a component's accessibility attributes travel under the envelope key `@accessibility` (evolution guide, section 2.9). A catalog may want a component to require them: an icon-only button has no visible text from which a screen reader can infer a name.

1. A catalog built in code whose component model declares `'@accessibility'` as a required key enforces it: a component without it is refused, one with it is applied.
2. `Catalog.toJson()` writes that model as a component definition with `@accessibility` among its `properties` and its `required`.
3. `Catalog.fromJson` refuses that document at `1.0`: `parseCatalogComponents` checks every key of a component's `properties` against UAX #31 (line 1509), and `@accessibility` is not an identifier. `types.ts` promises that `Catalog.fromJson(doc).toJson()` equals `doc` (line 470); for this document `fromJson` does not return.
4. A document that lists `@accessibility` under `required` alone, with no entry in `properties`, loads, and the requirement is not enforced: `convertPropertiesToShape` builds the component's model from its `properties` (line 659), so a name only `required` lists is dropped.

### Reproduction

`@a2ui/web_core` 0.17.0, Node 22, run on 2026-12-02. A component `IconButton` with a required string `icon`; each payload is a `createSurface` at `1.0` and an `updateComponents` at `1.0` whose root is the `IconButton`.

| Catalog | Load | Root without `@accessibility` | Root with `@accessibility: {label: 'More'}` |
| --- | --- | --- | --- |
| built in code, model `{icon, '@accessibility': CommonSchemas.AccessibilityAttributes}` | applied | refused: `Validation failed for component 'IconButton' (root): @accessibility: Expected object, received undefined` | applied |
| `Catalog.fromJson(catalogInCode.toJson(), '1.0')` | refused: `Invalid UAX #31 property identifier: '@accessibility' in component 'IconButton'` | | |
| a document whose `IconButton` has `required: ['component', 'icon', '@accessibility']` and no `@accessibility` property | applied | applied | |

### Fix

Let a v1.0 component definition name the envelope keys it requires. Two ways, either of which makes the document and the model agree:

1. `parseCatalogComponents` accepts the `@`-prefixed envelope keys (`@accessibility`, `@checks`) among a component's `properties`, as `toJson` already writes them, and checks every other key against UAX #31.
2. `convertPropertiesToShape` enforces a `required` entry that names an envelope key, against the envelope's own schema.

A2UIVerse's GitHub catalog keeps `accessibility` as a property of its own on 42 components, required on its seven icon-only controls, so the wire carries the bare key on those components (task-21.18 decision 15). The release reads that bare key as the legacy envelope key, as the catalog declares it with the standard accessibility schema (`componentMixinLayout`, line 265 of `typescript/core/web_core/src/catalog/component_envelope.ts`), and stores it on the component's model under `@accessibility` (`componentPayloadState`, line 430); `@a2ui/react` hands it to the view as `accessibility`.

### Prior art

None reports either behaviour (searched "@accessibility required", "required accessibility", "accessibility required catalog", "catalog require accessibility", "mandatory accessibility", "fromJson @accessibility", "fromJson identifier property", "toJson fromJson", "required envelope key catalog", on 2026-11-28). Related: issue [#4082](https://github.com/a2ui-project/a2ui/issues/4082) (open) asks to remove the legacy bare-key fallback for the v1.0 envelope keys, after which a bare `accessibility` a catalog declares stays an ordinary property; issue [#4166](https://github.com/a2ui-project/a2ui/issues/4166) (open) asks to expose resolved accessibility attributes on `ComponentNode` in place of `props['@accessibility']`.

## 42. A web component cannot frame a child of another catalog on a mixed v1.0 surface, and a themed catalog's tokens reach it (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `renderA2uiNode` and `renderNode` in `typescript/core/web_core/src/universal/render-a2ui-node.ts` (lines 85 to 110 and 133 to 144), and the default tokens in `typescript/core/web_core/src/universal/basic_catalog/styles/default.ts` (line 43).

**Severity:** on a surface that mixes catalogs, a component drawn as a web component inside another catalog's web component is drawn in the outer catalog's look: a basic catalog `Text` inside a themed basic catalog's `Column` takes that catalog's text color and font. A renderer cannot keep each catalog's look to its own components when both are web components.

**Reported:** not filed.

### Issue

From v1.0 a component names its own catalog with `@catalogId`, so one surface may draw components of several catalogs. A2UIVerse draws each component of a second catalog inside its own catalog's Provider and a mark the enclosing catalog's stylesheet stops at (task-21.14 decision 2). For a component drawn in React, `@a2ui/react` hands each view a `buildChild`, which the client wraps to put the mark around a child of another catalog.

1. A web component draws its children itself. `renderA2uiNode` builds a child's element from its implementation's tag name, `a2uiElement(implementation.tagName, …)` (lines 110 and 144), with no step a renderer can wrap. A web component of one catalog building a web component of another puts nothing between them.
2. A mark would not be enough. The basic catalog's design tokens are custom properties, declared only on `:where(:root), :where(.a2ui-dark), :where(.a2ui-light)` (line 43), and a themed basic catalog sets the same names on its own wrapper. Custom properties inherit, so a basic catalog component inside a themed catalog's component reads the themed catalog's values. The `.a2ui-light` and `.a2ui-dark` classes re-declare the defaults, but not the component-level tokens a themed catalog also sets, such as `--a2ui-button-border-radius`.

### Reproduction

`@a2ui/web_core` 0.17.0 and `@a2ui/react` 0.17.0, Chromium through Playwright, run on 2026-12-02: `apps/client/e2e/mixed-catalogs.spec.ts` on the platform's `main` at `e1dd50ab`. One surface in the GitHub catalog (drawn in React) holds a Shop A `Column` (Shop A a themed basic catalog, drawn as web components) and basic catalog components; each part's computed style is compared with the same part on a surface of its own catalog.

| Part | Built by | Frame | Differences from itself alone |
| --- | --- | --- | --- |
| basic `Text`, beside the GitHub components | GitHub `Stack`, React | yes | none but `font-family`, inherited from what surrounds it |
| Shop A `Text` and `Button`, in the Shop A `Column` | the `Column`, a web component of the same catalog | the Shop A `Column`'s | none |
| basic `Text`, in the Shop A `Column` | the `Column`, a web component of another catalog | none | `color` `rgb(51, 51, 51)` alone and `rgb(28, 30, 33)` in the column, Shop A's `--a2ui-color-on-background`, and `border-top-color` with it; `font-family` Shop A's |

### Fix

Give a web component the seam a React view has: `renderA2uiNode`, or `A2uiLitElement`'s child rendering, takes a renderer-supplied wrapper for a child node, as `buildChild` is for `@a2ui/react`, so a renderer can put a mark and a Provider around a child of another catalog. A scoped selector for the basic catalog's defaults, such as one a renderer can put on a mark, would let that mark reset the tokens a themed catalog set around it.

### Prior art

None reports either behaviour (searched "buildChild web component", "mixed catalogs nested", "renderA2uiNode child", "catalog scope nested web component", "theme tokens leak nested catalog", "multiple catalogs one surface styles", "renderA2uiNode", "multiple catalogs", "injectBasicCatalogStyles", "a2ui-dark", on 2026-11-29). Related: issue [#4279](https://github.com/a2ui-project/a2ui/issues/4279) (open) reports that the basic catalog always adopts its default stylesheet onto `document`, and suggests moving `color-scheme` to a scoped selector such as `.a2ui-light` or `.a2ui-dark`; issue [#3508](https://github.com/a2ui-project/a2ui/issues/3508) (closed) asked for a guide to registering and drawing several catalogs on one v1.0 surface with `@a2ui/react`.

## 43. `read_renderer_capabilities` refuses a `"1.0"` capabilities entry with a key the v1.0 `renderer_capabilities.json` leaves open (a2ui-agent-sdk)

**Component:** at `f30d0c1bf`, the commit `a2ui-agent-sdk` 0.13.0 was released from: `read_renderer_capabilities` in `python/a2ui_agent/src/a2ui/utils/renderer_capabilities.py` (line 37), which validates the entry in `_validated_entry` in the same file (line 122) with `V10Capabilities` in `python/a2ui_core/src/a2ui/core/schema/v1_0/renderer_capabilities.py` (line 29), a `StrictBaseModel`, `extra="forbid"` (`python/a2ui_core/src/a2ui/core/schema/common_types.py`, line 101). The module blueprint, `blueprints/modules/a2ui_agent.blueprint.md`, has the helper raise "when the version entry contains unrecognized keys outside `supportedCatalogIds` and `inlineCatalogs`", and the conformance suite's case "entry with unknown property raises CatalogError" (`conformance/agent/renderer_capabilities.yaml`, line 224) holds it to that.

**Severity:** a renderer whose capabilities are valid by the v1.0 schema is read by an agent on the SDK as malformed. An agent that calls the helper as its blueprint shows gets an error for the turn, and A2UI is off for it unless the agent catches the error itself.

**Reported:** not filed.

### Issue

The v1.0 `renderer_capabilities.json` declares the `"1.0"` entry as an object with `supportedCatalogIds`, required, and `inlineCatalogs`, and no `additionalProperties`: by JSON Schema, any other key is allowed. The SDK, its blueprint and the conformance suite close the entry to those two keys. The schema and the agent SDK disagree on what a renderer may send.

### Reproduction

`a2ui-agent-sdk` 0.13.0 on Python 3.14.3, run on 2026-12-02, against `specification/v1_0/json/renderer_capabilities.json` at `f30d0c1bf`, validated with `jsonschema`'s `Draft202012Validator`:

| `a2uiRendererCapabilities` | The schema | `read_renderer_capabilities(metadata, "1.0")` |
| --- | --- | --- |
| `{"1.0": {"supportedCatalogIds": ["https://example.org/catalogs/basic.json"]}}` | valid | returns it |
| the same with `"acceptsThemes": true` beside `supportedCatalogIds` | valid | raises `A2uiCatalogError: Invalid '1.0' renderer capabilities under 'a2uiRendererCapabilities': 1 validation error for V10Capabilities acceptsThemes Extra inputs are not permitted` |

### Fix

Make the two say the same thing. Either the schema closes the entry, `"additionalProperties": false` on `properties["1.0"]` of `renderer_capabilities.json`, which keeps the SDK and the conformance case as they are, or the reader accepts a key it doesn't know and returns the entry without it, with the conformance case changed to say so.

A2UIVerse's agent kit reads the capabilities with this helper and, where it raises, logs a warning with its words and paints in the app's current catalog, as for a request carrying no capabilities (task-21.16 decision 4).

### Prior art

None reports it (searched "read_renderer_capabilities", "renderer capabilities extra", "V10Capabilities", "capabilities additionalProperties", "rendererCapabilities unknown key", "extra forbid capabilities", issues and pull requests, on 2026-11-29). Related: pull request [#4013](https://github.com/a2ui-project/a2ui/pull/4013) (merged) added the helper and its conformance suite, the case above among them; issue [#3134](https://github.com/a2ui-project/a2ui/issues/3134) (closed) was the v0.9.1 capabilities keyed `"v0.9"` by the schemas and the Python SDK and `"v0.9.1"` by the guide and `web_core`.

---

## 44. `@a2ui/web_core` takes an `@accessibility` object with a key the v1.0 schema forbids (web_core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from:

1. `PayloadValidator.validateEnvelopeMixins` in `typescript/core/web_core/src/validation/payload-validator.ts`: its `case 'accessibility'` (line 421) and `validateLegacyAccessibility` (line 350) parse the value with `AccessibilityAttributesSchema`, imported from `../types/common-types.js` (line 24).
2. That schema, at line 105 of `typescript/core/web_core/src/types/common-types.ts`, is a `z.object` without `.strict()`.
3. The strict v1.0 schema, `AccessibilityAttributesSchema` in `typescript/core/web_core/src/v1_0/schema/common-types.ts` (line 86, `.strict()` at line 98), is not the one the validator uses.

**Severity:** a payload that breaks the v1.0 schema passes strict validation and keeps its unknown key on the component's model. The two upstream cores disagree on the same payload: `a2ui-agent-sdk` 0.13.0's `validate_payload` refuses it.

**Reported:** not filed.

### Issue

The v1.0 `AccessibilityAttributes` (`specification/v1_0/json/common_types.json`, lines 15 to 39) declares `label`, `description`, `live` and `hidden`, with `"additionalProperties": false` (line 38). `ComponentCommon` gives it to every component as `@accessibility` (line 58).

`@a2ui/web_core` checks `@accessibility`, and the legacy bare `accessibility`, against the shared superset schema of the v0.9 and v1.0 common types. That schema is open, because v0.9's `AccessibilityAttributes` is open. Zod's default object strips an unknown key when it parses, but the processor stores the value as written, so the key reaches the component's model.

### Reproduction

`MessageProcessor` from `@a2ui/web_core` 0.17.0 with the v1 `basicCatalog`, `version: '1.0'`, on Node 22, run on 2026-12-02. The payload is a `createSurface` at `1.0`, then an `updateComponents` at `1.0` whose root is a `Text` with `text: 'Hi'` and the `@accessibility` below.

| Rules | `@accessibility: {label: 'More'}` | `@accessibility: {label: 'More', bogus: 1}` |
| --- | --- | --- |
| no `validationConfig` | applied | applied, stored `{"label":"More","bogus":1}` |
| `STRICT_VALIDATION` | applied | applied, stored `{"label":"More","bogus":1}` |
| `STRICT_VALIDATION` with `targetVersion: '1.0'` | applied | applied, stored `{"label":"More","bogus":1}` |

`a2ui-agent-sdk` 0.13.0's `validate_payload`, with the v1 basic catalog document loaded by `CatalogConfig.from_path`, refuses the second payload: `A2uiValidationError: Validation failed for component 'Text': components.root.@accessibility.bogus: Additional properties are not allowed: unrecognized key(s) in object: 'bogus' (extra inputs are not permitted)`.

### Fix

On a surface at `1.0` or later, check `@accessibility`, and the bare `accessibility` read as it, against a closed schema. Keep the open one for v0.9 and v0.9.1. Pull request #4436 does this with a closed copy of the shared schema rather than the generated v1.0 one, whose `FunctionCall` takes any key.

A2UIVerse's validator, whose verdicts are the release's, takes the payload. The schema-form check of task-21.10 decision 10, which holds what the platform writes itself to the v1.0 JSON schemas, refuses it: `/1/updateComponents/components/0/@accessibility: must NOT have additional properties ("bogus")`.

### Prior art

Issue [#4435](https://github.com/a2ui-project/a2ui/issues/4435) (open, 2026-11-27) reports this behaviour, and the same for a `@checks` rule. Pull request [#4436](https://github.com/a2ui-project/a2ui/pull/4436) (open) fixes it. Related: issue [#4348](https://github.com/a2ui-project/a2ui/issues/4348) (open) reports that `Catalog.fromJson` takes v1.0 check rules with a literal boolean `condition` or an extra key, from the same superset. I searched "accessibility strict" (issues) and "AccessibilityAttributes" (pull requests), on 2026-11-29.

---

## 45. Ten surfaces of the v1.0 validator conformance suite name a basic catalog id that no catalog carries (conformance)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from:

1. `conformance/core/validator_v1_0.yaml`, where ten `createSurface` messages name `https://a2ui.org/catalogs/basic/v1/catalog.json`. They are at lines 31, 200, 226, 249, 272, 298, 319, 350, 381 and 447, in the cases `test_validator_1_0`, `test_v10_topology_circular_reference_error`, `test_v10_topology_dangling_child_reference_error`, `test_v10_topology_self_reference_error`, `test_v10_topology_orphaned_component_error`, `test_v10_topology_missing_root_component_error`, `test_v10_unknown_component_type`, `test_v10_unknown_component_property`, `test_v10_unknown_nested_function` and `test_v10_uax31_invalid_identifier_error`.
2. Each of these cases loads `catalogs/basic/v1/catalog.json`, whose `$id` and `catalogId` are `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json` (lines 3 and 7).
3. `conformance/core/message_processor_v1_0.yaml` names the same id five more times (lines 653, 674, 698, 712 and 744).
4. The runner that makes them pass is `getCatalogsForTestCase` in `typescript/core/web_core/tests/conformance/conformance_test.mjs`, with `addCatalogId` at line 3042.

**Severity:** the cases test their condition only because the runners invent the missing catalog. Run against the catalog file alone, a conforming SDK refuses each surface as a catalog error before it reaches the reference, the property or the identifier the case is about. The cases also tell an SDK author that the v1 basic catalog has an id it does not have.

**Reported:** not filed.

### Issue

The v1.0 protocol document resolves each component through its own `@catalogId` or the surface's `catalogId`, with "**no fallback** to the list of catalogs declared in `rendererCapabilities`" (`specification/v1_0/docs/a2ui_protocol.md`, lines 517 to 522). A catalog's `catalogId` is "A unique string identifier for this catalog" (line 543).

The ten surfaces name an id that matches neither the catalog file's id nor any other catalog's. They pass in upstream's runners only through substitution:

1. `@a2ui/web_core`'s runner aliases an unknown id to a copy of the declared catalog under that id when the case expects an error. Otherwise it uses a permissive stand-in ("Undefined catalogs default to a permissive stand-in so tests can use shorthand payloads without schema errors", lines 3026 to 3065).
2. A2UIVerse's own run of the suite reads the document under every id the case's `createSurface` messages name, after `dart/a2ui_core/test/conformance/validator_conformance_test.dart`.

### Reproduction

`@a2ui/web_core` 0.17.0, run on 2026-12-02. `catalogs/basic/v1/catalog.json` at `f30d0c1bf` was loaded with `Catalog.fromJson(doc, '1.0')`, and each step of the ten cases was run through a `MessageProcessor` with `STRICT_VALIDATION` and `version: '1.0'`.

| Run | The steps that name the old id |
| --- | --- |
| as written | each refused: `A2uiCatalogError: Catalog not found: https://a2ui.org/catalogs/basic/v1/catalog.json`, including step 0 of `test_validator_1_0`, which expects acceptance |
| the id replaced by the file's | each meets its expectation, for example `Circular reference detected involving component 'root'`, `Component 'root' references non-existent component 'missing_child' …`, `Component id '123invalid_id' must be a valid UAX #31 identifier`, and step 0 of `test_validator_1_0` accepted |

### Fix

Replace the fifteen occurrences with `https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json`, the id the cases' own `catalogPaths` file carries. The runners' aliasing of undeclared ids could then be narrowed to the cases that use shorthand on purpose.

### Prior art

None reports it. I searched "catalogs/basic/v1/catalog.json", "validator_v1_0 catalogId", "conformance catalog id basic v1" and "catalogId mismatch conformance", issues and pull requests, on 2026-11-29.

---

## 46. No upstream agent SDK reads `a2uiRendererDataModel`, and upstream's feature registry says three do (a2ui-agent-sdk, @a2ui/agent, a2ui-adk, conformance)

**Component:** at `f30d0c1bf`:

1. `python/a2ui_agent/src/a2ui/constants.py`, line 44, defines `A2UI_CLIENT_DATA_MODEL_KEY = "a2uiClientDataModel"`, v0.9's key, and no v1.0 key.
2. `python/a2ui_adk/src/a2ui/adk/orchestration/a2ui_subagent_map.py`: its docstring tells a caller to pass `a2a_message.metadata[A2UI_CLIENT_DATA_MODEL_KEY]` to `strip_unowned_surfaces_from_data_model` (lines 63 to 72, the method at line 304).
3. `samples/community/agent/adk/orchestrator/orchestrator_agent_executor.py`, lines 123 to 131, does that.
4. `conformance/features.yaml`, line 931, has the feature registry entry `F-AGT-59`, "Inbound a2uiRendererDataModel / a2uiClientDataModel extraction and RendererState sync". It is claimed by `python-agent`, `ts-agent` and `dart-agent`. Its blueprint anchor, section 2 of `blueprints/features/agent_renderer_app.blueprint.md` (line 26), says nothing about inbound metadata.

The released packages are `a2ui-agent-sdk` 0.13.0, `@a2ui/agent` 0.3.0 and `a2ui-a2a` 0.5.0, released from `f30d0c1bf`, and `a2ui-adk` 0.4.0 (PyPI, 2026-12-01).

**Severity:** no defect against the v1.0 text. The A2A extension specification has renderers send the data model, "`message.metadata["a2uiRendererDataModel"]` = Renderer Data Model Schema on every message" (`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, line 148), and sets agents no rule for reading it. Two things are wrong:

1. The feature registry claims coverage that no SDK has.
2. The ADK helper's only guidance names v0.9's key, so an orchestrator that follows it forwards a v1.0 data model to every subagent without removing the surfaces they do not own.

An agent author can read the key by hand, as the agent integration guide shows: `docs/site/src/content/docs/guides/agent-integration.mdx`, lines 1248 and 1265, falling back to `a2uiClientDataModel`.

**Reported:** not filed.

### Issue

1. None of the four released agent packages contains the string `a2uiRendererDataModel`. The Dart `a2ui_agent` at `f30d0c1bf` does not either.
2. `RendererState`, which the registry entry pairs with extraction, mirrors the surfaces the agent itself sent. It reads nothing inbound.
3. The ADK's surface stripping exists to prevent data leakage between subagents, and is documented and called only under `a2uiClientDataModel`.
4. Upstream's Kanban sample reads its data model from a data part's `surfaces` (`samples/community/mcp/a2ui-kanban/agent/agent_executor.py`, `parse_turn`, lines 105 to 127), not from message metadata.

### Reproduction

Run on 2026-12-02. Each released package was unpacked and searched for `a2uiRendererDataModel`. `@a2ui/agent` 0.3.0 came by `npm install`; `a2ui-agent-sdk` 0.13.0, `a2ui-a2a` 0.5.0 and `a2ui-adk` 0.4.0 came as PyPI wheels.

| Package | `a2uiRendererDataModel` | `a2uiClientDataModel` |
| --- | --- | --- |
| `a2ui-agent-sdk` 0.13.0 | absent | `a2ui/constants.py`, the constant alone, used nowhere in the package |
| `@a2ui/agent` 0.3.0 | absent | absent |
| `a2ui-a2a` 0.5.0 | absent | absent |
| `a2ui-adk` 0.4.0 | absent | `a2ui/adk/orchestration/a2ui_subagent_map.py`, the docstring at lines 63 to 72 |

### Fix

1. Give the agent SDKs a reader beside `read_renderer_capabilities`: it takes a message's metadata and a version, and returns the version's data model under its key, `a2uiRendererDataModel` for `1.0` and `a2uiClientDataModel` before.
2. Add the v1.0 key to the constants, and point the ADK docstring and the orchestrator sample at the reader.
3. Until then, take the three claims off `F-AGT-59`, or mark it uncovered.

A2UIVerse's agent kit reads `a2uiRendererDataModel` itself (`agent-kit/src/a2ui_agent_kit/executor_llm.py`, line 61).

### Prior art

Pull request [#3274](https://github.com/a2ui-project/a2ui/pull/3274) (open, 2026-10-16) says the orchestrator sample's subagents advertise only v0.8 and v0.9, and that "supporting v1.0 there also needs the SDK's data model stripping to read `a2uiRendererDataModel`". No issue reports it. I searched "a2uiRendererDataModel", "renderer data model agent sdk" and "RendererDataModel python", issues and pull requests, on 2026-11-29. Related: issue [#2322](https://github.com/a2ui-project/a2ui/issues/2322) (open) asks where a reported data model rides in MCP `_meta`.

---

## 47. Two upstream samples send A2UI on a turn that offers none: the Node restaurant finder paints v0.9 when no capabilities are sent, and the Kanban sample paints v1.0 on activation alone (samples)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from:

1. `pickA2ui` in `samples/agent/node/restaurant_finder/src/pick-a2ui.ts` (lines 41 to 64; the default at line 63) and `DEFAULT_VERSION` in `src/versions.ts` (lines 56 to 60).
2. `KanbanAgentExecutor.execute` in `samples/community/mcp/a2ui-kanban/agent/agent_executor.py`. It takes the version from `try_activate_a2ui_extension` (line 138) and sends A2UI only when one was activated (line 160). Otherwise it says "(The board needs an A2UI-capable client.)" (line 168).
3. The helper `try_activate_a2ui_extension` in `python/a2ui_a2a/src/a2ui/a2a/extension.py` (line 150), the same in `a2ui-a2a` 0.5.0.

**Severity:**

1. The Kanban half breaks the v1.0 text outright. The sample sends v1.0 A2UI to a renderer that offered no catalogs, and sends none to a renderer that offered them without the header.
2. The Node finder half breaks it only if the v1.0 rule binds an agent that also speaks v0.9. The v0.9 and v0.9.1 extension specifications have no such rule, and the finder answers in v0.9. The text does not say which reading holds for an agent of two versions, beside finding 27, on cards carrying an entry for each of several versions.
3. A renderer that relies on the card to decide whether to send capabilities sends none to the finder, whose card declares no A2UI (finding 48), and still gets v0.9.

**Reported:** not filed.

### Issue

The v1.0 extension specification, under "Capability scoping" (`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, line 144): "An agent MUST treat a message that carries no `a2uiRendererCapabilities` entry for its version as a turn in which the renderer offers no A2UI, and MUST NOT send `application/a2ui+json` DataParts in reply to it. Activating the extension through `X-A2A-Extensions` alone does not offer catalogs." Activation itself is optional (line 51).

1. The Node finder answers a message with no capabilities in v0.9 and the v0.9 basic catalog, with `application/a2ui+json` parts. Its README says so: "A request with no capabilities gets v0.9, which every sample client in this repository renders."
2. The Kanban sample never reads the capabilities. It paints when the header activated the extension, and only then.

### Reproduction

Run on 2026-11-29 from `../a2ui-upstream/` at `7a776e7a4`, each with the prompt for a list or a board. The Node finder ran with `STUB_LLM=true PORT=13906 node dist/src/index.js`. The Kanban executor ran in-process with its scripted agent and the tests' `FakeKanbanMcp`, over `httpx`'s ASGI transport, on the repository's own environment, where `a2ui-a2a`'s `extension.py` is the same as 0.4.0's.

| `message/send` | Node restaurant finder | Kanban sample |
| --- | --- | --- |
| no metadata, no header | v0.9 parts, `createSurface` with `catalogId` `https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json` | text alone, "(The board needs an A2UI-capable client.)" |
| no metadata, `X-A2A-Extensions: https://a2ui.org/a2a-extension/a2ui/v1.0` | v0.9 parts, the same | activated v1.0; `createSurface`, `updateDataModel` and `updateComponents` at `1.0` as `application/a2ui+json` parts |
| `a2uiRendererCapabilities` `{"1.0": {"supportedCatalogIds": [v1.0 basic]}}`, no header | `1.0` parts, `catalogId` the v1.0 basic catalog's | text alone, "(The board needs an A2UI-capable client.)" |

### Fix

1. In the Kanban executor, read the capabilities with `a2ui.a2a`'s wrapper of `read_renderer_capabilities`, as the specification's own line names it. Paint when it returns a `1.0` entry, whether or not the header activated the extension.
2. In the Node finder, answer a message with no capabilities with text alone. Or keep the v0.9 default, and have the v1.0 extension specification say that its rule binds only replies in v1.0.

A2UIVerse sends `a2uiRendererCapabilities` under `1.0` on every message to an agent, so neither path is taken in its traffic.

### Prior art

Pull request [#3799](https://github.com/a2ui-project/a2ui/pull/3799) (merged 2026-10-31) added the "Capability scoping" text. That was after the Kanban sample came, in pull request [#3226](https://github.com/a2ui-project/a2ui/pull/3226) (merged 2026-10-15), and after the Node finder came, in pull request [#2816](https://github.com/a2ui-project/a2ui/pull/2816) (merged 2026-09-26). No issue or pull request reports either sample. I searched "capability scoping", "no a2uiRendererCapabilities", "activation alone capabilities", "kanban", "kanban activation", "kanban capabilities", "restaurant finder default v0.9" and "try_activate_a2ui_extension capabilities", issues and pull requests, on 2026-11-29.

---

## 48. The Node restaurant finder's card declares no A2UI extension (samples/agent/node)

**Component:** at `f30d0c1bf`, the commit the pinned releases were released from: `buildAgentCard` in `samples/agent/node/restaurant_finder/src/index.ts` (lines 35 to 55), whose `capabilities` are `{streaming: true}` alone (line 53).

**Severity:** no defect against the v1.0 text. Advertising is "encouraged … however it is not explicitly required" (`specification/v1_0/extensions/a2a/docs/a2ui_extension_specification.md`, lines 7 and 17). A renderer or store that decides from the card cannot tell that the agent speaks A2UI, which versions it speaks or which catalogs it paints in. The specification names that use: the card "informs the renderer whether to send `message.metadata["a2uiRendererCapabilities"]`" (line 17).

**Reported:** not filed.

### Issue

The finder serves v0.9 and v1.0, each in its basic catalog (`src/versions.ts`). Its card says neither. Upstream's other samples that speak A2UI declare one entry for each version they run, using `get_a2ui_agent_extension` (finding 27).

### Reproduction

Run on 2026-11-29 from `../a2ui-upstream/` at `7a776e7a4`, with `STUB_LLM=true PORT=13906 node dist/src/index.js` in `samples/agent/node/restaurant_finder`, then `GET http://localhost:13906/.well-known/agent-card.json`. The card's `capabilities` are `{"streaming": true}`, with no `extensions`. The rest of the card is `name` "Restaurant Agent (stub)", `protocolVersion` "0.3.0", `version` "1.0.0" and one skill, `find_restaurants`. The same card, captured on 2026-11-28, is the sdk's fixture `packages/sdk/js/test/fixtures/cards/node-restaurant-finder.json`.

### Fix

Declare an entry for each version the finder serves, under that version's URI, each naming that version's basic catalog id. `@a2ui/agent` would need a counterpart of `a2ui-a2a`'s `get_a2ui_agent_extension` for this.

A2UIVerse's card reader reads the finder's card as declaring no catalog (`readSupportedCatalogIds` gives an empty list on the fixture).

### Prior art

None reports it. I searched "restaurant finder agent card extension", "node restaurant agent card", "restaurant node" and "agent card", issues and pull requests, on 2026-11-29. Related: issue [#161](https://github.com/a2ui-project/a2ui/issues/161) (closed 2025-11-27) asked to have agents advertise supported catalogs in their agent cards; pull request [#2816](https://github.com/a2ui-project/a2ui/pull/2816) (merged 2026-09-26) added the sample.

---

## 49. A v1.0 catalog may reference any document named `common_types.json`, v0.9's among them, and any definition in it (web_core, Python core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 and `a2ui-core` 0.8.0 were released from.

1. `isSupportedV10Ref` in `typescript/core/web_core/src/catalog/schema_loader.ts` (line 1585). Its comment, at line 1580, allows `common_types.json` "by a relative or absolute URI".
2. `resolveProtocolRef` in the same file (line 92) resolves a reference by its definition name alone.
3. `_is_supported_v10_ref` in `python/a2ui_core/src/a2ui/core/catalog/catalog.py` (line 3502) does the same as `isSupportedV10Ref`.

**Severity:** a catalog written for v0.9, or pointing at any host's `common_types.json`, loads as a v1.0 catalog, and an agent and a renderer then judge v1.0 paints by it. The allowed-target list is not enforced either, so a v1.0 catalog may reference `ComponentCommon` or `Extensions`, which the protocol document leaves out of the list.

**Reported:** not filed.

### Issue

The v1.0 protocol document, "Catalog Schema Rules and Conventions", rule 3 (`specification/v1_0/docs/a2ui_protocol.md`, lines 583 to 601):

1. "External `$ref` targets MUST reference the standard types inside `common_types.json` using the relative target format (`common_types.json#/$defs/...`)."
2. The allowed targets are limited to fourteen schemas, from `ComponentId` to `FunctionCall`.
3. "Any other external `$ref` target, such as a reference into another catalog, makes the catalog invalid. Implementations MUST report a catalog error when the catalog is loaded."

The note under it (line 605) gives the reason: v1.0 catalogs use relative paths so that they need no change for later versions.

Both cores accept a reference whose document part ends in `/common_types.json`, whatever comes before it. The definition is then looked up by name in the shared superset of the v0.9 and v1.0 common types. Neither checks the name against the list.

### Reproduction

`@a2ui/web_core` 0.17.0 and `a2ui-core` 0.8.0, run on 2026-12-02. The catalog is `https://example.org/catalogs/label/v1.json` at `protocolVersion: "1.0"`, holding one component `Label` whose `text` is the `$ref` below. With web_core, each loaded catalog then took a `createSurface` and an `updateComponents` at `1.0`, under `STRICT_VALIDATION` with `targetVersion: '1.0'`.

| `text`'s `$ref` | `Catalog.fromJson(doc, '1.0')` | `Catalog.from_json(…, protocol_version="1.0")` |
| --- | --- | --- |
| `common_types.json#/$defs/DynamicString` | loaded; `'Hi'` and `{"@path": "/name"}` applied | loaded |
| `https://a2ui.org/specification/v0_9/common_types.json#/$defs/DynamicString` | loaded; `'Hi'` and `{"@path": "/name"}` applied | loaded |
| `https://evil.example/common_types.json#/$defs/DynamicString` | loaded | loaded |
| `common_types.json#/$defs/Extensions` | loaded | loaded |
| `common_types.json#/$defs/ComponentCommon` | loaded | loaded |
| `https://example.org/other.json#/$defs/Thing` | refused: `Unsupported external $ref … a v1.0 catalog may only reference its own components and functions (#/...) or common_types.json.` | refused, the same words |

The v0.9 basic catalog document (`catalogs/basic/v0_9/catalog.json`), whose 18 components reference `https://a2ui.org/specification/v0_9/common_types.json#/$defs/…`, loads with `Catalog.fromJson(doc, '1.0')` as a catalog at `1.0` under its v0.9 id.

### Fix

At `1.0` and later, accept as an external `$ref` only the relative `common_types.json#/$defs/<Name>`, with `<Name>` among the fourteen the protocol document lists. Refuse any other reference as a catalog error when the catalog loads, in both cores.

A2UIVerse's catalog gate (task-21.10 decision 14) compiles each component against the pinned v1.0 `common_types.json`, so it refuses a v0.9 absolute reference: `components/Label: can't resolve reference https://a2ui.org/specification/v0_9/common_types.json#/$defs/DynamicString from id https://a2ui.org/specification/v1_0/catalog.json`.

### Prior art

1. Pull request [#3575](https://github.com/a2ui-project/a2ui/pull/3575) (merged 2026-10-27) removed cross-catalog `$ref` resolution and added the check that refuses another catalog.
2. Issue [#2706](https://github.com/a2ui-project/a2ui/issues/2706) (closed) found the allow-list missing three schemas the basic catalog uses, and pull request [#2708](https://github.com/a2ui-project/a2ui/pull/2708) (merged 2026-09-20) added them and checked rule 3 in the harness.
3. Issues [#4348](https://github.com/a2ui-project/a2ui/issues/4348) and [#4346](https://github.com/a2ui-project/a2ui/issues/4346) (both open) report that `resolveProtocolRef` reads the superset whatever the catalog's version.

No issue or pull request reports an absolute reference to another version's common types, or a name off the list, loading at `1.0`. I searched "restricted $ref", "absolute ref common_types", "isSupportedV10Ref" and "external ref catalog v1.0", issues and pull requests, on 2026-11-29.

---

## 50. The v1.0 `catalog_definition.json` neither requires `protocolVersion` nor defaults it to `1.0`, so a v1.0 catalog that omits it validates and loads as v0.9 (spec, web_core)

**Component:** at `f30d0c1bf`:

1. `specification/v1_0/json/catalog_definition.json`: `protocolVersion` with `"default": "0.9"` and "Defaults to '0.9' if omitted" (lines 10 to 15), and `required` of `["catalogId"]` alone (line 82).
2. The same default in the protocol document (`specification/v1_0/docs/a2ui_protocol.md`, line 635) and the evolution guide (`specification/v1_0/docs/evolution_guide.md`, line 49).
3. `DEFAULT_PROTOCOL_VERSION = '0.9'` in `typescript/core/web_core/src/catalog/schema_loader.ts` (line 54), released in `@a2ui/web_core` 0.17.0, and `_DEFAULT_PROTOCOL_VERSION` in `python/a2ui_core/src/a2ui/core/catalog/catalog.py` (line 365), in `a2ui-core` 0.8.0.

**Severity:** the v1.0 schema cannot hold the rule the v1.0 text states. A v1.0 catalog that leaves out `protocolVersion` passes the v1.0 schema and is then read as a v0.9 catalog. A renderer refuses every v1.0 paint in it with a version mismatch, and nothing at load time says why.

**Reported:** not filed.

### Issue

Both texts say a catalog for v1.0 "MUST specify `"protocolVersion"`" and an omitted one defaults to `"0.9"`. The v1.0 `catalog_definition.json` is the schema of v1.0 catalogs: the v0.9 basic catalog fails it with 70 errors. Yet the v1.0 schema neither requires the field nor names `1.0` as its default. A document valid against it and silent on its version is a v1.0 catalog, which the SDKs then read by the schema's default as v0.9.

### Reproduction

Run on 2026-12-02. `catalogs/basic/v1/catalog.json` at `f30d0c1bf`, with `protocolVersion` removed, was validated with `jsonschema`'s `Draft202012Validator` against `catalog_definition.json` and `common_types.json` at `f30d0c1bf`, then loaded with `@a2ui/web_core` 0.17.0. The paint is a `createSurface` and a root `Text` at `1.0`, under `STRICT_VALIDATION` with `targetVersion: '1.0'`.

| Document | v1.0 schema | `Catalog.fromJson(doc)` | the v1.0 paint |
| --- | --- | --- | --- |
| v1 basic catalog as published | valid | `protocolVersion` `1.0` | applied |
| v1 basic catalog without `protocolVersion` | valid | `protocolVersion` `0.9` | refused: `A2uiCatalogError: Surface 's' catalog 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json' specification version (0.9) does not match message protocol version (1.0).` |
| v0.9 basic catalog | invalid, 70 errors, the first `'returnType' is a required property` | | |

### Fix

In the v1.0 `catalog_definition.json`, add `protocolVersion` to `required`, drop the `"0.9"` default and its sentence, and keep the backward-compatible default in the SDKs alone, for a document read against an older schema. The protocol document's line 635 and the evolution guide's line 49 then need no change.

A2UIVerse's catalog gate refuses such a document at pack, publish and install: `declares no protocolVersion; a catalog for A2UI 1.0 declares "1.0"`.

### Prior art

Pull request [#2111](https://github.com/a2ui-project/a2ui/pull/2111) (merged 2026-07-29) added the field with the `"0.9"` default. None reports the schema not requiring it. I searched "protocolVersion default 0.9", "catalog protocolVersion required" and "catalog_definition protocolVersion", issues and pull requests, on 2026-11-29.

---

## 51. `a2ui-agent-sdk`'s catalog provider gives a catalog that declares no `protocolVersion` the version its caller asks for, so a v0.9 catalog loads as v1.0 (a2ui-agent-sdk)

**Component:** at `f30d0c1bf`, the commit `a2ui-agent-sdk` 0.13.0 was released from:

1. `_settle_protocol_version` in `python/a2ui_agent/src/a2ui/processor/catalog_providers.py` (line 196). When the document declares none, it returns the provider's version (lines 232 and 233); when neither gives one, it refuses.
2. `_load_catalog_document` (line 140) and `CatalogConfig.from_path` in `python/a2ui_agent/src/a2ui/processor/catalog_config.py`, which build `FileSystemCatalogProvider`.
3. The load then goes through `a2ui-core` 0.8.0's `_is_supported_v10_ref` (finding 49).

**Severity:** an agent that asks for its catalogs at v1.0 can load a v0.9 document without a word. Its own checks then accept v1.0 paints against v0.9's components, which a v1.0 renderer holding the real v1.0 catalog may refuse. The provider also departs from the default both v1.0 texts give: it never reads an omitted version as `"0.9"`.

**Reported:** not filed.

### Issue

The v1.0 protocol document lists `protocolVersion` as "optional for backward compatibility; defaults to `"0.9"` if omitted, required for catalogs targeting `1.0` and beyond" (`specification/v1_0/docs/a2ui_protocol.md`, line 635; the same in the evolution guide, line 49). The provider reads an omitted version in two ways:

1. as the version the caller passes, `1.0` among them;
2. as an error when the caller passes none.

Neither is the specification's `"0.9"`. A v0.9 catalog document declares no version, since the field came after v0.9, so asking for `1.0` turns it into a v1.0 catalog. `a2ui-core` then takes its v0.9 absolute references (finding 49).

### Reproduction

`a2ui-agent-sdk` 0.13.0 and `a2ui-core` 0.8.0 on Python 3.14.3, run on 2026-12-02, with `catalogs/basic/v0_9/catalog.json` at `f30d0c1bf`. It declares no `protocolVersion` and its id is `https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json`. Each paint is a `createSurface` naming that id and a root `Text`, checked with `validate_payload([catalog], paint)`.

| `CatalogConfig.from_path(path, protocol_version=…)` | Load | Paint at `1.0`, `text: "Hi"` | Paint at `1.0`, `text: {"@path": "/name"}` | Paint at `v0.9` |
| --- | --- | --- | --- | --- |
| none | refused: `… declares no 'protocolVersion' and the provider was given none, so nothing states which protocol it is written against.` | | | |
| `"0.9"` | loaded at `v0.9` | refused: `Message 0 states version '1.0', but the catalogs target v0.9 …` | refused, the same | accepted |
| `"1.0"` | loaded at `1.0` | accepted | accepted | refused: `Message 0 states version 'v0.9', but the catalogs target 1.0 …` |

### Fix

Read an omitted `protocolVersion` as `"0.9"`, as the specification says, and refuse a provider version that differs from it, as the provider already does for a declared one. Or refuse a document with no version whenever the caller asks for `1.0` or later, since "catalogs targeting `1.0` and beyond" must declare it.

A2UIVerse's agent kit loads each app's catalog with `CatalogConfig.from_path(str(path))` and no version (`agent-kit/src/a2ui_agent_kit/catalog.py`, line 228). Each of those documents declares `"1.0"`, and the catalog gate refuses one that does not.

### Prior art

Pull request [#3072](https://github.com/a2ui-project/a2ui/pull/3072) (merged 2026-10-08) brought `CatalogProvider` and `CatalogConfig` to the Python SDK. None reports how it settles a missing version. I searched "CatalogProvider protocol_version", "v0.9 catalog loaded as v1.0" and "FileSystemCatalogProvider", issues and pull requests, on 2026-11-29. Related: finding 49, the `$ref` check the load goes through.

---

## 52. `a2ui-agent-sdk` refuses a payload for a reference in a component its tree no longer reaches, where the v1.0 specification makes neither a dangling reference nor an orphan an error (a2ui-agent-sdk, spec)

**Component:** at `f30d0c1bf`, the commit `a2ui-agent-sdk` 0.13.0 was released from:

1. `validate_payload` in `python/a2ui_agent/src/a2ui/utils/renderer_state.py` (line 1023). For a surface the payload creates, its docstring says "its components must be valid and reachable from the root, and their references must resolve once every message in the payload is applied" (lines 1033 to 1036).
2. The rule comes from `STRICT_VALIDATION` in `blueprints/modules/a2ui_core.blueprint.md`, `allowDanglingReferences: false` and `allowOrphanComponents: false` (lines 862 to 867), and from the conformance suite, which runs every validator case "in strict mode" (`conformance/README.md`, line 18; `test_v10_topology_dangling_child_reference_error` and `test_v10_topology_orphaned_component_error` in `conformance/core/validator_v1_0.yaml`, lines 213 and 259).
3. The specification text that has renderers carry on: `specification/v1_0/docs/a2ui_protocol.md`, lines 223 and 787.

**Severity:** an agent on the SDK refuses, and retries, a turn whose drawn tree is whole. The refusal rests on blueprint and conformance rules that no passage of the v1.0 specification states, and that the protocol document contradicts for renderers. The platform's validator, also built on upstream's strict rules, accepts the same turn, so the two A2UIVerse tiers disagree on it.

**Reported:** not filed.

### Issue

The v1.0 protocol document has renderers carry on past a reference that does not resolve:

1. "Because components may reference children or data bindings that do not yet exist, renderers should handle missing references gracefully by rendering placeholders (progressive rendering)." (line 223, under "`updateComponents`")
2. "Once a root component is defined, the renderer is responsible for rendering the tree in the best way possible based on the available data, skipping invalid references." (line 787, under "UI composition: the adjacency list model")

No passage of the protocol document, `sdks_spec.md` or the v1.0 JSON schemas requires every reference to resolve, or every component to be reachable. `sdks_spec.md` names "reference checks" among the core SDK's validation (line 27) without saying what they require. The protocol document's catalog rules have validators check "that parents reference existing children" (line 159) as the reason for typing references, not as a rule on payloads.

`validate_payload` judges every component a surface was sent in the payload, the last copy of each. So a component that a later message stopped referencing is judged as though it were drawn: its own references must resolve, and it must be reachable from the root.

### Reproduction

Linear's recorded beat 1, `linear/agent/recordings/beats/beat-1-my-issues.json` in the apps repo's `main` (converted to `1.0` at `3d2cacd`), checked against Linear's v1.0 catalog (`linear/linear-catalog/catalogs/v1.0/catalog.json`) on 2026-12-02. The beat is one turn with two paints of the surface `assigned-in-progress`:

1. The first paint lists through the template `issue_row`, a `ListItem` whose `leading`, `child` and `trailing` name `row_priority`, `row_id`, `row_status`, `row_title`, `row_link` and `row_updated`. None of these is ever sent.
2. The second paint replaces `list`'s `children` with `row_1`, `row_2` and `row_3`, each sent whole, so nothing reaches `issue_row` once the turn is applied.

| Check | Paint 1 alone | The whole turn |
| --- | --- | --- |
| A2UIVerse's sdk validator (`createA2uiValidator`, the platform's `main`, over `@a2ui/web_core` 0.17.0) | one finding: `Component 'issue_row' references non-existent component 'row_priority' in field 'leading[0]' (Dangling reference 'row_priority' in component 'issue_row')` | no findings |
| `a2ui-agent-sdk` 0.13.0, `validate_payload([catalog], turn)` | refused: `A2uiIntegrityError: Dangling reference: Component 'issue_row' references non-existent component 'row_title' in field 'child'` | refused, the same |
| `a2ui-agent-sdk` 0.13.0, the whole turn with `issue_row`'s six children sent as `Text` in paint 1 | | refused: `A2uiIntegrityError: Component 'issue_row' is not reachable from 'root'` |

The second paint alone, given the surface's catalog in `surface_catalog_ids`, is accepted.

### Fix

Make the specification and the strict rules say the same thing.

1. Either the v1.0 protocol document states what an agent's payload must satisfy: that every reference in a component the tree reaches resolves once the payload is applied. Then `validate_payload` judges the tree where the payload leaves it, leaving out a component a later copy of its parent stopped referencing.
2. Or it states the stricter rule the blueprint and the conformance suite hold, every reference resolving and every component reachable, as a rule for agents beside the renderer's placeholders.

Either way, the SDK's refusal and the text would agree. Pull request #4438, merged after `f30d0c1bf`, specifies the blueprint's default graph checks for streamed surfaces.

A2UIVerse's validator judges a surface's tree once, where the payload leaves it, and leaves out a component a later copy of its parent stopped referencing (the SPEC §14 row added in task 21.10). Beat 1 is kept as recorded: it is the one surface of task-21.17 decision 7 that `main` refused and v1.0 accepts. The agent kit checks each paint with `validate_payload` (`agent-kit/src/a2ui_agent_kit/catalog.py`, line 269), so a turn shaped like beat 1 would be refused by Linear's agent and accepted by the platform.

### Prior art

1. Issue [#3522](https://github.com/a2ui-project/a2ui/issues/3522) (closed 2026-10-23, as a P2 gap) reported `STRICT_VALIDATION` refusing a dangling reference during top-down streaming. Its last comment says `@a2ui/agent`'s `RendererState` streams under an in-progress config and "runs full topology checks at stream completion".
2. Pull request [#4438](https://github.com/a2ui-project/a2ui/pull/4438) (merged 2026-12-02, after `f30d0c1bf`) specifies the default graph checks for streamed surfaces in the core blueprint.

None reports a reference refused in a component the tree no longer reaches, or the gap between the specification text and the strict rules. I searched "dangling reference agent", "dangling reference placeholder", "orphan component strict", "allowDanglingReferences", "skipping invalid references", "not reachable from root" and "validate_payload dangling", issues and pull requests, on 2026-11-29.

## 53. The Python agent guide reads a renderer's capabilities under v0.9's key, `a2uiClientCapabilities`, so a v1.0 renderer's `a2uiRendererCapabilities` is never found (python/a2ui_agent docs)

**Component:** at `f30d0c1bf`, the commit `a2ui-agent-sdk` 0.13.0 was released from: `python/a2ui_agent/agent_development.md`. It names the key in prose (line 63) and in the section on calling remote A2A agents (line 665), and reads or writes `A2UI_CLIENT_CAPABILITIES_KEY` in five snippets: "4b. A2UI Extension Version Negotiation" (lines 240 and 247), and the snippets at lines 491 to 504, 621, 675 to 691 and 714 to 728.

**Severity:** documentation. An agent built from the guide for a v1.0 renderer finds no capabilities on any request and cannot create a processor. The SDK itself is right: `read_renderer_capabilities` reads `a2uiRendererCapabilities` for v1.0 and `a2uiClientCapabilities` for v0.8 and v0.9 (`python/a2ui_agent/src/a2ui/utils/renderer_capabilities.py`), and `a2ui-a2a`'s `renderer_capabilities_from_message` goes through it.

**Reported:** not filed.

### Issue

v1.0 renamed the metadata key a renderer sends its capabilities under: `a2uiRendererCapabilities` (`specification/v1_0/json/renderer_capabilities.json`, and the v1.0 A2A extension specification). `a2ui.constants` holds both, `A2UI_CLIENT_CAPABILITIES_KEY` for v0.8 and v0.9 and `A2UI_RENDERER_CAPABILITIES_KEY` for v1.0. The guide says the client sends its capabilities "under `a2uiClientCapabilities`" with no version named, and every snippet reads that key straight off the message metadata. Its examples are written for v0.9, but nothing tells a v1.0 reader to use the other key or the helper that picks it.

Upstream's site guide gets it right: "read `metadata.a2uiRendererCapabilities` (or `metadata.a2uiClientCapabilities` for `v0.9.1` clients)" (`docs/site/src/content/docs/guides/agent-integration.mdx`, section "Negotiate client capabilities").

### Reproduction

`a2ui-agent-sdk` 0.13.0, `a2ui-a2a` 0.5.0 and `a2a-sdk` 0.3.26 on Python 3.14.3, run on 2026-12-02. An A2A message carries `metadata = {"a2uiRendererCapabilities": {"1.0": {"supportedCatalogIds": ["https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json"]}}}`, as a v1.0 renderer sends it. The generator holds the v1.0 basic catalog.

1. The guide's step 4b, `(context.message.metadata or {}).get(A2UI_CLIENT_CAPABILITIES_KEY)`, gives `None`, and `generator.create_processor(None)` raises `A2uiCatalogError: Renderer capabilities are required to create a request processor.`
2. `renderer_capabilities_from_message(message, ProtocolVersion.V1_0)` gives `{"1.0": {"supportedCatalogIds": [...]}}`, and the processor is created.

### Fix

In `agent_development.md`, name both keys by version where line 63 names one, and read the capabilities with `renderer_capabilities_from_message(context.message, version)` in the snippets, as `a2ui-a2a` provides it, so the key follows the activated version. The remote-agent section writes the key for the version the sub-agent speaks: `A2UI_RENDERER_CAPABILITIES_KEY` for v1.0.

Weathervane, A2UIVerse's agent on LangGraph (`a2uiverse-apps/long-tail/weather/agent/`), reads them with `renderer_capabilities_from_message`.

### Prior art

Pull request [#4425](https://github.com/a2ui-project/a2ui/pull/4425) (merged 2026-12-01, after `f30d0c1bf`) aligns the `a2uiClientCapabilities` examples of the v0.9 and v0.9.1 protocol documents and the site's guides with the version-keyed schemas, and does not touch `python/a2ui_agent/agent_development.md`. Issue [#3494](https://github.com/a2ui-project/a2ui/issues/3494) (closed) reported the site's renderer guide naming `a2uiClientCapabilities` on its v1.0 tab. Issue [#2476](https://github.com/a2ui-project/a2ui/issues/2476) (open) is about the v0.9 format. None reports the Python agent guide. I searched "a2uiClientCapabilities" and "a2uiRendererCapabilities", issues and pull requests, on 2026-12-01.

---

## 54. The basic catalog's `Modal` is modal to the page, and a host that shows several surfaces has no way to scope it (web_core basic catalog)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from:
`typescript/core/web_core/src/universal/basic_catalog/components/Modal.ts`: the overlay in a native `<dialog>`
(line 154), opened with `showModal()` (line 137), the dialog fixed over the viewport (lines 63 to 65), a click
on the overlay closing it (line 161). At `7a776e7a4`, the commit 0.16.1 was released from, the same file: an
overlay fixed at `100vw` by `100vh` (lines 58 to 62), its content carrying `role="dialog"` (line 119).

**Severity:** design gap — on a page that shows several agents' surfaces side by side, one agent's open `Modal`
takes the whole page, the other agents' surfaces and the host's own UI with it.

**Reported:** not filed.

### Issue

`@a2ui/web_core` 0.17.0 opens the basic `Modal` in a native `<dialog>` through `showModal()` (issue
[#3807](https://github.com/a2ui-project/a2ui/issues/3807), pull request
[#3808](https://github.com/a2ui-project/a2ui/pull/3808)). The issue reports a host's side drawer painted over
an open modal and asks that it appear "above everything else in the page, whatever the host's layout". The
HTML standard blocks a document per modal dialog (section 6.3.1: "A Document document is blocked by a modal
dialog subject if subject is the topmost dialog element in document's top layer"), and CSS Positioned Layout
Level 4 gives the top layer one per document (section 3), the viewport the containing block of a fixed element
in it. So an open `Modal` sits over the whole page and makes everything else on it inert, whatever element the
host mounts the surface in, and no containing block, stacking context or layout containment the host sets
holds it.

That is right for a page that shows one surface. A host that shows several, each agent's surface in a region
of its own, has no way to make a `Modal` modal to its own surface: nothing in the renderer, the catalog or the
`Modal`'s API takes a scope. Neither the issue nor the pull request mentions such a host. The basic catalog's
implementation guide has a `Modal` render "over the main content". On 0.16.1 the overlay was a box the size of
the viewport anchored at its surface's corner, which a host could not scope either.

### Reproduction

Two regions on one page, each a `div` with the containing-block rules a composing host sets
(`contain: layout`, `display: flow-root`), each holding a basic `Modal` on a v1.0 surface, the trigger a
`Button`; a host overlay positioned fixed and a host `<dialog>` beside them. Chromium 151, real mouse and
keyboard input, on 0.16.1 and on 0.17.0.

On 0.16.1: the overlay is a box the size of the viewport anchored at its region's corner, so it covers the
neighbouring region and what lies below it; the first click on the other region's button is swallowed; focus
stays on the trigger and Tab leaves the modal; Escape does nothing; the host overlay draws over the modal.

On 0.17.0: the overlay covers the viewport exactly; a click outside the modal closes it and reaches nothing;
the two regions never hold a modal open at once; focus moves into the modal and stays there; Escape closes
it; the browser's accessibility tree exposes the dialog alone; the host overlay draws under the modal; a host
`<dialog>` opened with `showModal()` after it sits above it and makes it inert. Run on 2026-12-02 with
`@a2ui/web_core` 0.16.1 and 0.17.0.

### Fix

A seam the host supplies that scopes a `Modal` to the surface it belongs to: the dialog's behaviour kept
(focus held inside it, Escape, an accessible dialog), what it covers and what it makes inert narrowed to that
surface, the host deciding what draws over what. A host that shows one surface supplies nothing and keeps
today's page-wide modal.

A2UIVerse takes the basic `Modal` as 0.17.0 releases it, modal to the whole canvas (task-22.2 decision 6).

### Prior art

Issue [#3807](https://github.com/a2ui-project/a2ui/issues/3807) and pull request
[#3808](https://github.com/a2ui-project/a2ui/pull/3808) (merged as `524e4ea7a`) moved the overlay into the top
layer for the case of one surface under a host's layout. No issue or pull request names a host that shows
several surfaces.

---

## 55. The agent SDKs' comments spell a v1.0 message's version, and a capabilities key, `v1.0`, where their code takes `1.0` alone (typescript/agents/a2ui_agent, python/a2ui_agent)

**Component:** at `f30d0c1bf`, the commit `@a2ui/agent` 0.3.0 and `a2ui-agent-sdk` 0.13.0 were released from. In TypeScript, under `typescript/agents/a2ui_agent/src/utils/`: the doc comment of `validatePayload` in `validation.ts` (line 66), of `resolveCatalogs` in `catalog-resolver.ts` (line 254) and of `validateEnvelope` in `envelope-validation.ts` (line 106). In Python, `python/a2ui_agent/src/a2ui/utils/renderer_state.py`, lines 244 and 1063. Unchanged on `upstream/main` at `9c3b32bc9` (2026-12-03).

**Severity:** documentation. A message or a capabilities object written as the comments say is refused.

**Reported:** not filed.

### Issue

The v1.0 schemas spell the version `1.0`: a message's `version` and the key of `a2uiRendererCapabilities` (`specification/v1_0/json/agent_to_renderer.json`, `renderer_capabilities.json`). The SDKs write and read it so: `toWireProtocolVersion` in `typescript/agents/a2ui_agent/src/utils/protocol-version.ts` says "1.0+ protocol messages, capability objects, and catalogs all use bare semantic version strings (`1.0`)". Five comments say otherwise. `validatePayload`'s says each message must "state a `version` ... spelled as the specification spells it: `v0.9` or `v0.9.1` for v0.9 and v0.9.1, and `v1.0` for v1.0", and the Python `RendererState`'s two say the same. `resolveCatalogs`'s gives the capabilities as `{"v1.0": {"supportedCatalogIds": [...]}}`. `validateEnvelope`'s names `'v1.0'` as a wire version.

### Reproduction

`@a2ui/agent` 0.3.0 and `@a2ui/web_core` 0.17.0 on Node 22.23.5, and `a2ui-agent-sdk` 0.13.0 on Python 3.14.3, run on 2026-12-03, against the v1.0 basic catalog:

1. `validatePayload([basicCatalog], message)`, the message a `createSurface` with `"version": "1.0"`, accepts it. With `"version": "v1.0"` it throws `Message 0 states version 'v1.0', but the catalogs target 1.0, whose messages state '1.0'.` Python's `validate_payload` answers the same.
2. `resolveCatalogs([new CatalogConfig(basicCatalog)], {"1.0": {supportedCatalogIds: [basicCatalog.id]}})` gives one catalog. With the key `"v1.0"` it throws `The renderer capabilities have no '1.0' entry, which the registered catalogs read.`

### Fix

Spell the version `1.0` in the five comments, as `toWireProtocolVersion`'s does: "`v0.9` or `v0.9.1` for v0.9 and v0.9.1, and `1.0` for v1.0", and `{"1.0": {"supportedCatalogIds": [...]}}`.

Shelfmark, A2UIVerse's agent on Genkit (`a2uiverse-apps/long-tail/books/agent/`), reads the capabilities with `readRendererCapabilities(metadata, '1.0')`, which takes the right key.

### Prior art

Searched "validatePayload v1.0 version comment" and "a2ui_agent v1.0 spelled" in issues and pull requests on 2026-12-03: nothing reports the comments.

## 56. The universal contract fixes an entry's tag page-wide, so a host cannot draw two catalogs that give one tag (typescript/core/web_core/src/universal)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` and `@a2ui/react` 0.17.0 were released from: `registerUniversalElement` in `typescript/core/web_core/src/universal/register_universal_element.ts`, which `WebComponentNode` in `typescript/renderers/react/src/web_component_node.tsx` and `renderA2uiNode` in `typescript/core/web_core/src/universal/render-a2ui-node.ts` call before they create an entry's `tagName`. Unchanged on `upstream/main` at `53a931343` (2026-12-04).

**Severity:** a second catalog's surface is not drawn. Any host whose surfaces can name more than one catalog meets it: a surface holds a default catalog and other available catalogs, and two catalogs, or two versions of one catalog, can give the same tag.

**Reported:** not filed.

### Issue

A `WebComponentImplementation` pairs a component's schema with a `tagName` and an `element` class, and the host defines the element under that tag on the page's one custom element registry when it first draws it. `registerUniversalElement` defines a free tag, does nothing when the same class or a subclass of it holds the tag, and throws `Custom element tag name collision` when another class holds it. Nothing in the contract lets a host define an entry's element under a tag of its own choosing and have the catalog make its children by it: the guide to universal components (`docs/site/src/content/docs/guides/authoring-universal-components.mdx`) has a container create each child by `impl.tagName`, and gives no advice on choosing a tag that no other catalog gives. Two catalogs that each give `a2ui-stat-card`, or two builds of one catalog each evaluated as its own module, cannot both be drawn on one page.

### Reproduction

`@a2ui/web_core` 0.17.0 on Node 22.23.5 in jsdom 29.1.1, run on 2026-12-06:

```js
import {registerUniversalElement} from '@a2ui/web_core/v1_0';
class VendorAStatCard extends HTMLElement {}
class VendorBStatCard extends HTMLElement {}
registerUniversalElement({name: 'StatCard', tagName: 'a2ui-stat-card', element: VendorAStatCard});
registerUniversalElement({name: 'StatCard', tagName: 'a2ui-stat-card', element: VendorBStatCard});
```

The first call defines the tag. The second throws `Custom element tag name collision for "a2ui-stat-card": attempted to register VendorBStatCard, but tag name is already registered with VendorAStatCard.` `@a2ui/react` 0.17.0 makes the same call in `WebComponentNode` as it draws each entry, so the second catalog's surface throws as it is drawn.

### Fix

Let the host name the tag. A catalog gives each entry a tag and defines nothing; the host defines each entry's element under a tag of its own when it adds the catalog, and writes that tag on the entry; whatever makes an entry's element, the host or a container of the catalog, makes it by the tag the entry carries. A2UIVerse does this in its client (SPEC section 10; `apps/client/src/catalogs/buildTags.ts`): the tag the entry gave, a hyphen and eight hex characters of the build's digest. A2UIVerse's own reason is two builds of one catalog on one page, a canvas open across an update.

### Prior art

Searched "tag name collision", "scoped custom element registry" and "customElements.define tag name" in issues and pull requests on 2026-12-05: nothing reports it. Pull request 4601 (merged 2026-12-05) adds to the guide that `registerUniversalElement` throws `Custom element tag name collision` for unrelated classes, and proposes no way around it.

## 57. The no-Lit example of the guide to universal components waits for a `context` that `@a2ui/react` never assigns (docs/site, authoring-universal-components.mdx)

**Component:** at `f30d0c1bf`, `docs/site/src/content/docs/guides/authoring-universal-components.mdx`, its section on writing a universal component without Lit: `StatBadgeElement` has a `context` setter and no `node`. `@a2ui/react` 0.17.0's `WebComponentNode` (`typescript/renderers/react/src/web_component_node.tsx`) assigns `element.node = node` alone, and `A2uiWebComponentElement` in `@a2ui/web_core` marks `context` deprecated.

**Severity:** documentation. An element written as the example is drawn empty under `@a2ui/react`, though the guide says it "works across Lit, React, and Angular".

**Reported:** fixed upstream by pull request 4601, merged 2026-12-05 after the pin: the example takes `node`. Nothing to file.

### Issue

The example binds when its `context` setter is called, and `@a2ui/react` 0.17.0 never calls it: it assigns `node`, which carries the context. The element is created and connected, and its binder is never made.

### Reproduction

`apps/client/src/catalogs/universalCatalog.test.tsx`, "finding 57", in A2UIVerse, run on 2026-12-06: the example's element as the guide writes it, its schema cut to a label and a value, in a catalog drawn by `@a2ui/react` 0.17.0's `A2uiSurface` in jsdom 29.1.1. The element is assigned `node` and never `context`, and its text stays empty.

### Fix

The example takes the context from `node` too, as pull request 4601 has it. A2UIVerse's tag fixture (`packages/registry-snapshot/fixtures/tag-catalog/`) adds a `node` setter that hands the node's context to the guide's `context` setter.

### Prior art

Pull request 4601, "docs(web): update universal Web Components guide and React host docs", found on 2026-12-06 by searching "StatBadgeElement": its brief says the example "implemented only the deprecated `context` setter, which Lit, React, and Angular do not assign when mounting a `ComponentNode`". Its new example imports from `@a2ui/web_core/universal/host`, a subpath no release carries.

---

## 58. The guide to universal components names an import path and a function the 0.17.0 release does not give a catalog (docs/site, authoring-universal-components.mdx)

**Component:** at `upstream/main` `642b3e0be`, `docs/site/src/content/docs/guides/authoring-universal-components.mdx`, its section on writing a universal component without Lit: `StatBadgeElement` imports `effect`, `getValue`, `isComponentNode` and `ResolvedBinding` from the root of `@a2ui/web_core`, and `dispatchA2uiElementConnected`, `isWebComponentImplementation` and `registerUniversalElement` from `@a2ui/web_core/universal/host`. `@a2ui/web_core` 0.17.0, the latest release on 2026-12-08, has no `universal/host` export path: commit `9ffba640b` of 2026-12-02 added it, and no release carries it. 0.17.0 exports `dispatchA2uiElementConnected` from `@a2ui/web_core/universal` alone.

**Severity:** documentation ahead of a release. A catalog built by the guide on 0.17.0 cannot import from `universal/host`, and a container written as the example calls a function it cannot reach from the paths a host lends.

**Reported:** not filed.

### Issue

The guide's no-Lit example is written against `upstream/main`, and a vendor building on the latest release meets two gaps:

1. The import path. `@a2ui/web_core/universal/host` does not resolve on 0.17.0. The names the example takes from it, and from the package root, are exported by 0.17.0's `@a2ui/web_core/v1_0` as well, except `dispatchA2uiElementConnected`.
2. The function. Step 4 of the section has a container call `dispatchA2uiElementConnected(el)` for each child it creates, "so host renderers observe manually created children". On 0.17.0 the function is exported from `@a2ui/web_core/universal` and from no path a v1.0-only host need lend. Neither `@a2ui/react` 0.17.0 nor any renderer released with it listens for the event the function dispatches; on `upstream/main` the Angular renderer alone refers to it.

### Reproduction

Florin's catalog in `a2uiverse-apps` (`rates/rates-catalog/`), built on 2026-12-08 against `@a2ui/web_core` 0.17.0: `src/glue.ts` binds from `node` and makes a container's children as the example does, importing every name from `@a2ui/web_core/v1_0`. Importing `@a2ui/web_core/universal/host` from the package fails with `ERR_PACKAGE_PATH_NOT_EXPORTED` (Node 22.23.5), as 0.17.0's `exports` list `./universal` and `./v0_9/universal` alone; and `@a2ui/web_core/universal` is a path A2UIVerse's pack tool refuses, as the host lends a catalog `@a2ui/web_core/v1_0` alone. The container calls no `dispatchA2uiElementConnected`, and its children are drawn under `@a2ui/react` 0.17.0, which never listens for the event.

### Fix

Upstream: either a release carrying `@a2ui/web_core/universal/host`, or the guide saying which release the example needs and how to write it on the latest one, `@a2ui/web_core/v1_0` for the names it exports. A2UIVerse: Florin's catalog imports from `@a2ui/web_core/v1_0` and leaves the call out until a release it is built on exports the function on a path the host lends (task-23.2 decision 17).

### Prior art

Searched the issues and pull requests of `a2ui-project/a2ui` for "universal/host" and "dispatchA2uiElementConnected" on 2026-12-08. Pull request 4502, "fix(web_core,react): isolate Lit from React entry points", merged as `9ffba640b`, adds the `universal/host` path; pull request 4143, merged, adds the Angular renderer's hook for the event `dispatchA2uiElementConnected` dispatches; pull request 4601, merged, writes the guide's example against them. None names the gap between the guide and the latest release.

---

## 59. `formatDate` takes a TR35 pattern and writes `EEE` as the short weekday three times and a quoted literal as tokens (web_core, Python core, Dart core)

**Component:** at `f30d0c1bf`, the commit `@a2ui/web_core` 0.17.0 was released from: `DATE_TOKENS` (line 351) and `executeFormatDate` (line 571) in `typescript/core/web_core/src/common/basic_functions.ts`; the same token list in `python/a2ui_core/src/a2ui/core/basic_catalog/v1_0/function_impls.py` (line 336) and `dart/a2ui_core/lib/src/basic_catalog/locale_formatting.dart` (line 113). Unchanged at `09ef3e628` and on `upstream/main`.

**Severity:** a date drawn wrong. A pattern written by TR35, as the catalog describes it, draws `TueTueTue` for `EEE`, and the v1.0 basic catalog's own examples draw `'PMt'` where they write `'at'`.

**Reported:** filed by others: issue [#2937](https://github.com/a2ui-project/a2ui/issues/2937), open, with the fix in pull request [#3787](https://github.com/a2ui-project/a2ui/pull/3787), open. Nothing to file.

### Issue

The v1.0 basic catalog describes `formatDate`'s `format` as "A Unicode TR35 date pattern string" (`catalogs/basic/v1/catalog.json`, line 929), and its implementation guide asks a renderer to "interpret the Unicode TR35 `args.format` string" (`basic_catalog_implementation_guide.md`, line 297). TR35 reads `E`, `EE` and `EEE` all as the abbreviated weekday, `EEEE` as the wide one, `EEEEE` as the narrow and `EEEEEE` as the short; and it takes any text between single quotes, letters included, as literal text.

web_core expands the tokens of a fixed list, `yyyy|yy|MMMM|MMM|MM|M|EEEE|E|dd|d|HH|H|hh|h|mm|ss|a`, and copies every other character through. `EEE` matches `E` three times, and a quote is copied through as text while the letters inside it are still read as tokens. The catalog's token reference lists only `E` and `EEEE` for the weekday, so the gap is between the reference and the TR35 it names. The Python and Dart cores use the same list. Swift hands the pattern to `DateFormatter`, which reads it by TR35, so the same pattern draws differently there.

### Reproduction

`FormatDateImplementation` from `@a2ui/web_core` 0.17.0 on Node 22.23.5, run on 2026-12-11:

| `format`                         | value                 | result                                   |
| -------------------------------- | --------------------- | ---------------------------------------- |
| `E`                              | `2026-12-08`          | `Tue`                                    |
| `EE`                             | `2026-12-08`          | `TueTue`                                 |
| `EEE`                            | `2026-12-08`          | `TueTueTue`                              |
| `EEEE`                           | `2026-12-08`          | `Tuesday`                                |
| `EEEEE`                          | `2026-12-08`          | `TuesdayTue`                             |
| `EEE, MMM d`                     | `2026-12-08`          | `TueTueTue, Dec 8`                       |
| `EEEE, MMMM d, yyyy 'at' h:mm a` | `2026-06-10T14:30:00` | `Wednesday, June 10, 2026 'PMt' 2:30 PM` |
| `EEEE, MMM d 'at' h:mm a`        | `2026-06-10T14:30:00` | `Wednesday, Jun 10 'PMt' 2:30 PM`        |

The last two patterns are the basic catalog's own examples, `catalogs/basic/v1/examples/live-invitation-builder.json` (line 174) and `workout-summary.json` (line 130).

### Fix

Read `EE` and `EEE` as `E`, and a quoted run as literal text with `''` as an apostrophe, in each of the three cores, as pull request #3787 does; or narrow the catalog's description from TR35 to the tokens its reference lists. A2UIVerse: Florin's agent writes `E` for a weekday ("E d MMM", `a2uiverse-apps/rates/agent/app/knowledge/brand-guidance.md`).

### Prior art

Issue #2937, "formatDate breaks quoted literals and EEE since date-fns was removed" (opened 2026-10-01, P2), reports both. Pull request #3787, "fix(core): honor TR35 quoted literals and EEE in formatDate" (opened 2026-10-30, review required on 2026-12-11), fixes web_core, the Python core's v0.9 and v1.0 functions and the Dart core, and adds three conformance cases; its description cites the v0.9.1 copies of the two examples. Issue #4459 was closed on 2026-12-01 as a duplicate of #2937. Issue #4364 and pull request #4370, both open, report a letter outside the list (`YYYY`) copied through as text, and change Swift to read only the listed tokens.

---
