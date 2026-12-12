# Client: how the canvas works

This guide explains `apps/client`, **the canvas**: the page where you ask a question in words and get back a full screen of UI, composed from several apps, each in its own design system. It's written for a frontend engineer meeting A2UIVerse for the first time. It starts with the ideas, follows one question from the palette to the finished screen, then opens up the structures and algorithms inside, and ends with the design decisions and where the code lives.

Three recorded sessions run through the guide, and you can replay each one yourself (see [Trying it without a model](#trying-it-without-a-model)):

- `?beat=9`: _"what's the status of what I'm working on?"_, answered by Linear, GitHub and CircleCI, with a merged table on top.
- `?beat=trail`: four questions on two branches, for the trail.
- `?beat=26`: CircleCI's slot through a run and its failing job, back to the runs list, the run again, and back past it to the job left behind.

<p align="center">
  <img src="../images/composing-join.gif" width="720" alt="One question composed: the layout lands, Linear, GitHub and CircleCI fill their slots, and the merged table joins them">
  <br>
  <em>The first session, replayed with its waits shortened. The layout lands first, each app fills its slot as it answers, and the merged table lands last.</em>
</p>

## Problem it solves

A normal web app renders UI its own team wrote, from its own components, with its own CSS. The canvas renders UI it has never seen before: written on the fly by several agents, each in a different design system, arriving over a stream, piece by piece, while you keep clicking. That raises four problems:

1. **Many design systems on one page.** GitHub's answer is built on Primer, Gmail's and Calendar's on Material 3, CircleCI's and Linear's on catalogs of their own in each product's design language. CSS is global by nature: one catalog's `:root` variables or class names can quietly restyle another's. Nothing throws; the page just looks wrong.
2. **UI that arrives in pieces, from many places.** The layout comes first, then each app's answer as it's ready, then the merged view. The screen must show progress as it happens, but never a half-built or broken paint.
3. **Answers you can go back to.** Asking a new question shouldn't throw the last answer away. Every answer should stay open and working, like a browser tab, and each app's own screens should have a back button.
4. **Honesty about what's happening.** Apps are slow, fail, or answer late. The screen has to say where things stand, in words the client can stand behind.

The client solves these with a small set of ideas: an **answer** kept for every question, **surfaces** routed by a **stamp**, a **boundary** around every app's UI, **turns** and **streams beside the turn**, a **trail** of answers, and a **history** of screens per app. The next section takes them one at a time.

## Six ideas to hold on to

### 1. Every question gets an answer of its own

Every question you ask gets a new **answer**: its own screen, its own state, its own connection to the orchestrator. The client keeps every answer for the session. The one on screen is mounted; the others keep running unmounted: their apps' replies still arrive, their merged views still compute, their buttons still finish what they started. Nothing is saved: a reload starts fresh.

On the wire, an answer is an **A2A context**. Its first message is sent with no context id; the orchestrator mints one, and every later message in that answer carries it, so the orchestrator knows which answer a click belongs to. What the orchestrator holds for an answer, it calls a **composition**.

The wire is A2A 1.0 over JSON-RPC, spoken through the A2A SDK (`@a2a-js/sdk`), and the client is its only caller. A stream opens with the orchestrator's task. After it, everything arrives as a working status update of that task, in the state `TASK_STATE_WORKING`, the layout's paints and the apps' alike, an app's artifact update relayed as it is, until one last status update ends the stream with the turn's outcome. The client never sees an app's own task or the state its answer ended on. It reads A2UI from each event's status message, and from a bare message, never from an artifact update. A part is A2UI by what its `data` holds, one message or a bare list of them, whatever MIME type the part is marked with; [`a2ui-on-a2a.md`](a2ui-on-a2a.md) is the guide to that part.

### 2. Surfaces, slots and the stamp

In A2UI, an agent answers by painting a **surface**: a tree of components from the catalogs it paints in, plus a JSON **data model** those components bind to. An answer holds several surfaces at once:

- **`shell:main`**, the **layout**, painted by the orchestrator in the shell's own catalog. It holds a `Slot` for each app, and one for the merged view.
- One surface per app, its **fragment**, painted by that app in its own catalog, which fills that app's slot.
- **`shell:synthesis`**, the merged view, which fills the merged view's slot.

Every event the orchestrator relays carries a **stamp** in its metadata: which app it came from (`source`) and what it is (`role`). The stamp is how the client knows where a surface goes:

```jsonc
{"source": "linear", "role": "fragment"}   // a Linear surface: it fills the slot whose source is "linear"
{"source": "shell",  "role": "shell"}      // the layout itself
{"source": "linear", "role": "fragment", "settled": true}   // Linear's answer has ended
{"source": "linear", "role": "fragment", "refused": true}   // take down what Linear's answer showed
```

The last one comes from the orchestrator's credential bar: when an app paints a password, code or card field, the orchestrator never passes that event on, and if the answer had already shown surfaces it sends one event stamped `refused`, carrying a `deleteSurface` for each. The runner takes them down. A surface filling its slot leaves the slot, which shows what it did before, loading, until the app's second try lands or the slot fails. A surface still in staging, answering a click inside the app's screen, leaves staging, so the screen you were looking at stays.

Placement is by `source`. The stamp names no slot, and no component tree points at another surface: the `Slot` whose `source` is `"linear"` is where Linear's surface belongs. A source is the app and the account it painted under: `linear` for an app that needs no sign-in, `gmail.1` and `gmail.2` for two Gmail accounts side by side, each its own slot. The client never parses one; it keys everything by the whole string. Surface ids are namespaced by the orchestrator as `<source>:<surfaceId>` (Linear's `linear-1` arrives as `linear:linear-1`), so two sources can never collide on a name.

Inside the event, each A2UI message names its own version, its stamp: the client draws a message stamped `1.0`, A2UI v1.0, and passes over every other with nothing said, an entry of a list judged like a message alone, by the sdk's one reading of a stamp (`readA2uiStamp`). Everything the client sends is stamped `1.0` too, one message per part, with the catalogs it can draw under `a2uiRendererCapabilities`, keyed `1.0`, and the data models of the surfaces that ask for them under `a2uiRendererDataModel` (`a2a/messages.ts`).

### 3. Shell owns the container, the app owns the interior

The **shell** is A2UIVerse's own UI: the question heading the canvas, the progress line, the palette, Back and Trail, the layout, and each app's name above its slot. It's drawn in Radix Themes. Everything inside a slot belongs to the app, and the shell never reaches in.

Every app's surface mounts inside a **fragment boundary**: one real `<div>` the shell owns, with the app's own catalog Provider inside it. The Provider brings that design system's styles and tokens, scoped to the boundary. The app's name above the slot, its **attribution**, is painted by the orchestrator into the layout, outside the boundary, where the app can't hide or restyle it. The boundary itself draws nothing: no border, no background. A region is its attribution, the app's own pixels, and the white space around them.

### 4. Turns, and streams beside the turn

A **turn** is one request and the stream that answers it. There are two kinds:

- An **utterance turn**: you ask a question. It opens a new answer.
- An **action turn**: you click something inside an app's slot, like opening an issue. It goes to that app alone.

Everything else the canvas sends travels on a **stream beside the turn**: not a turn, so it never cancels one and never adds to the trail. That covers the reader's **presses** on the merged view and slots (Retry, Include, Try again), a **step** back or forward in an app's slot, a report that an app's paint couldn't be drawn, a report of a shell action like opening the Store, and the answer to an app's **renderer function call**. Several can be open at once. Each is one data part the platform sdk builds: a press inside a fragment and a report are A2UI parts, one message marked `application/a2ui+json`, and a press on the merged view or a slot is the A2UIVerse extension's `operation` part, marked `application/a2ui-shell+json`. Each mark is in the part's metadata and in its `mediaType`.

### 5. Trail: every question, kept

The answers form a tree. A question you ask while viewing an older answer becomes a **child** of that answer. The **trail** draws the tree flat, newest first, with the branches marked. The newest question's answer is **live**; any other answer you go back to is a **past answer**, and it's still a working tab: clicks, presses and sorts land in it, and its apps' replies still arrive.

<p align="center">
  <img src="../images/trail-branches.png" width="276" alt="The trail drawer: four questions on two branches">
  <br>
  <em>The trail from <code>?beat=trail</code>: four questions on two branches. The newest is live; "Camera prices" is the one on screen.</em>
</p>

### 6. A history of screens per app

Inside an answer, clicking into something inside an app (a CircleCI run, say) makes that app paint a new screen in its slot. Each app keeps every screen it painted in this answer and the list of screens you **visited**, with back and forward arrows beside its name, each named after the screen it goes to. Nothing you opened is dropped: open a run, then its failing job, go Back twice to the runs list and open another run, and Back takes you to the list, then on to the job you left behind. Each app's history is separate from the other apps' and from the trail. When an app moves, the merged view follows: the orchestrator and the client both remember the merged view's wiring for every combination of screens they've seen, so going back to a screen already seen restores the merged view with no model call. [`synthesis.md`](synthesis.md#going-back-the-remembered-wiring) explains that memory.

## One question, end to end

Here is what happens when you type _"what's the status of what I'm working on?"_ and press Enter.

```mermaid
flowchart TD
    A["You press Enter in the palette"] --> B["Wiring opens an answer:<br/>a runtime, and a trail entry that's live and on screen"]
    B --> C["The runtime sends the question<br/>with no context id, naming its parent"]
    C --> D["First event: the context id,<br/>and the Planner's title for the trail"]
    D --> E["The layout arrives, stamped shell:<br/>slots drawn waiting, skeleton merged table"]
    E --> F["Each app's surface arrives, stamped fragment:<br/>it fills its slot, the progress line ticks"]
    F --> G["The merged view arrives with its formulas:<br/>evaluated, then rendered"]
    G --> H["The stream ends: the turn is over,<br/>the answer stays live"]
```

**1. An answer opens.** The palette calls the wiring's `sendUtterance`. It mints an id for the answer, creates a **runtime** for it (everything one answer owns, below), and enters it in the trail as live and on screen. The answer that was on screen becomes its **parent**; only the session's first question has none.

**2. The question goes out.** The runtime's `open` sends the question as an A2A message with **no context id**. If the answer has a parent, the parent's context id rides along under the stamp key, so the orchestrator's Planner can read the answer the question was asked from.

**3. The first event names the answer.** The orchestrator answers at once with the context it minted. The runtime records it, the trail entry takes it, and every later message in this answer carries it. With the layout, a `paintMeta` part, read by its `paintMeta` key whatever it is marked with, names `shell:main` with the Planner's short title for the answer ("Status of current work" here, the live entry in the trail above), which replaces the truncated question as the trail entry's label. The question itself stays the answer's heading.

**4. The layout lands.** An event stamped `role: "shell"` creates `shell:main`: a `Column` with a `Slot` for the merged view and, under a `Row`, an `Attribution` around each app's `Slot`. The slots are all `pending`, so the screen shows three waiting regions and, for the merged view, the planned column headers over skeleton rows. The progress line shows a spinner beside each app's name, then "Joining Linear issues to GitHub PRs and CircleCI runs".

**5. The apps fill their slots.** Each app's events arrive stamped `role: "fragment"` with its `source`. The first `createSurface` from Linear claims Linear's slot: the client records `linear → linear:linear-1` in the **placement map**, and the slot renders the boundary, Linear's Provider, and the surface. Its step on the progress line ticks as soon as its surface is placed, and its `settled` marker, when its stream ends, is where the client judges whether its paint could be drawn. The apps arrive in whatever order they finish. A surface in a catalog the page hasn't loaded yet waits at the **catalog gate** first, its slot loading, until the catalog has loaded.

**6. The merged view lands, row by row.** The last fragment is stamped `source: "shell"`: `shell:synthesis`, the merged view's tree as ordinary A2UI, with its formulas riding beside the stamp on the same event. The client hands the formulas to the answer's **synthesis session**, which evaluates every cell before React renders, so the table's first frame already has its values. A question's first merged view doesn't arrive whole: its tree comes with the formulas marked `partial`, its lists still empty, then each row rides an event of its own with no A2UI in it, and the formulas as accepted come last with no mark. Each is evaluated the same way, so a row lands at its sorted place as it arrives; meanwhile the merge line keeps "Joining Linear issues to GitHub PRs and CircleCI runs", the view stays busy, and the table keeps a skeleton row below its last. Once the accepted formulas land the progress line settles on "Joined Linear issues to GitHub PRs and CircleCI runs".

**7. The stream ends.** The turn is over; the answer is live and stays so. Everything from here on (a click inside Linear's slot, a sort, a step back) happens inside this answer.

## Inside the machinery

### Runtime graph

The client is a Vite and React single-page app, and most of its logic lives outside React. Here is what gets built, and by whom:

```mermaid
flowchart TD
    E["canvas.tsx, the entry"] --> R["hostRelay"]
    E --> HOST["host-module interface"]
    E --> CAT["catalog loader:<br/>the registry's catalogs at runtime"]
    E --> APP["CanvasApp"]
    APP --> W["createCanvasWiring, built once per page"]
    W --> TS["trail store"]
    W --> RT["runtimes, a Map by answer id"]
    W --> SR["sender resolver"]
    RT --> ONE["createCanvasRuntime, one per answer"]
    ONE --> ST["canvasStore"]
    ONE --> MP["live MessageProcessor"]
    ONE --> TR["turn runner"]
    ONE --> SS["synthesis session"]
    ONE --> FH["fragment history"]
    ONE --> BI["binding index and navigator"]
```

- **The entry** (`canvas.tsx`) registers the **host-module interface**, builds the client's own two catalogs (the shell catalog, with the **host relay** below, and the standard basic catalog), and creates the **catalog loader** over the orchestrator's registry. It starts the loader's preload and renders at once, without waiting for it. This happens once, before any answer exists.
- **The wiring** (`canvas/createCanvasWiring.ts`) is the page's graph: the trail store, the map of runtimes, and the page-level handlers (ask, ask again, view, return to live, close, press). It's plain TypeScript, lifted out of React so the component reads as layout and the wiring reads as wiring.
- **A runtime** (`canvas/canvasRuntime.ts`) is everything one answer owns: its store, its A2A session (the context id), its live `MessageProcessor`, its turn runner, its synthesis session, its fragment history, its binding index and navigator. It runs whether or not it's on screen, and only its close ends it.

**One `MessageProcessor` per answer, over a catalog list of its own.** A2UI's processor is the renderer's model: it applies messages and holds surfaces. Each surface names a default catalog, and each component may name a catalog of its own (`@catalogId`); the stock library resolves both, so one processor can hold a Primer surface beside a Material 3 surface beside the shell's own, and one surface can hold components of several catalogs. A surface takes the catalogs the processor holds when it's created, and keeps them. Every answer's processor is built at `1.0` over a list of its own, copied from the catalogs the page holds when the answer opens. The builds a create is drawn in are put in that list just before the create: a catalog the list doesn't hold comes in through web_core's `addCatalog`, so an answer opened before an install still draws the new catalog; another build of one it holds takes the held one's place in the processor's own list, since `addCatalog` refuses an id the processor holds. The processor is also the **live registry**: exactly what the agents may see of the answer when the client sends its data models back.

**The stores are hand-rolled external stores.** The answer's store (`canvas/canvasStore.ts`) and the trail store are closures with `getState`, `subscribe` and small setters, read by React through `useSyncExternalStore`. They're written from non-React code (the turn runner, the A2A callbacks, the replay driver), which is why they aren't component state. The answer's store holds one answer's state: which surface is on stage, the placement map, the question, the progress facts, the presses in flight. The trail store holds only which answers exist, which is live, and which is on screen.

### Late binding: the host relay

The shell catalog needs handlers from its host: what to do on a shell action (open the Store), a navigation (a click on a merged cell), a press (Retry), a sign-in (Sign in, Allow, Cancel), and how to name an app. But the catalog is built at startup, before any answer exists, and later the handlers must reach **whichever answer is on screen at that moment**.

`canvas/hostRelay.ts` solves this with a **relay**: a stable object whose methods forward to a target bound later.

```ts
host: {
  onPress: press => {
    if (target) target.onPress(press);
    else console.warn('press raised before the canvas mounted', press);
  },
  // …onShellAction, onNavigate, onSignIn, sourceName the same way
},
bind: next => { target = next; return () => { if (target === next) target = null; }; },
```

`CanvasApp` binds the wiring's host while it's mounted, and the wiring's host forwards each call to the answer on screen. A raise with nothing bound is warned and dropped. With no host at all, the catalog still validates and renders (actions land nowhere, cells aren't clickable, app ids stand in for names), which is exactly what a test or a replay needs.

### Turn runner: validate, then show

`canvas/turn/canvasTurn.ts` is the biggest piece of the client. Every turn's paints enter the answer through it: the turn begins, applies batches, and ends. Its job is to show paints as they stream, without ever showing a broken one. It works in one of two modes, fixed when the turn starts:

- **Progressive mode**, on an empty stage: messages apply straight to the live processor, so the paint streams onto the screen as it's written.
- **Staged mode**, when something is already on screen: the turn gets a fresh **staging processor**, a throwaway copy that acts as the validator. The turn's new surfaces are built there, off screen, and their messages are buffered. At the end, the **net-effect rule** decides: a surface that survives is replayed into the live processor and swapped in whole; a turn whose new surfaces were created and deleted again is discarded, and the screen holds what it had.

This is **hold-and-swap**: validate off screen, then replay. The replay takes the same path as any live paint, so a swapped-in surface is exactly as live as one that streamed.

Two rules adapt it to composition:

- **A composed turn goes progressive.** A composition's whole point is that the layout lands before the apps answer. So the moment a turn's stamped shell `createSurface` arrives, the runner retires the old composition and switches to progressive mode; the slots then fill in place. Only a create does this: a shell repaint that merely flips one slot to failed targets the live layout and must not tear the answer down.
- **An app swaps in when it settles.** In an action turn (staged, since the stage is occupied), each app's new paint is held **per app, not per turn**: the app's `settled` marker swaps in what survives of its paint, so a drill-down shows as soon as that app answers rather than when the whole turn ends. While that happens inside a live composition, the merged view **holds** its last values, its line working, until the re-synthesis it's waiting for lands. Otherwise it would briefly evaluate its formulas over a screen they weren't written for.

**Deferred validation.** An agent streams a component as it's generated, and the processor validates every batch, so an early batch carrying a half-written component fails validation. Those failures are held back and judged when the surface settles, each component against the catalog it's drawn in: a paint whose final state validates reports nothing; one that doesn't reports its last failure. Failures that can never heal are reported at once. A surface in a catalog the client doesn't hold never reaches the runner unloaded: the catalog gate (below) loads it first.

### Catalogs arrive at runtime

The client compiles no vendor catalog in. Its own two, the shell catalog and the standard basic catalog, are built at startup; every other catalog is a **catalog artifact** the orchestrator serves under `/registry`: a descriptor (`artifact.json`), the catalog schema, one ES module and its stylesheets and fonts, packed from the vendor's catalog package by Stellify. [`app-install.md`](app-install.md#loading-in-the-client) follows one from GitHub's install to its first paint. In brief:

- **The host-module interface** goes on the page first (`catalogs/host.ts`): one global object, `__a2uiverse_host__`, versioned by the release of `@a2ui/web_core` it lends, `@a2ui/react` 0.17.1 beside it, and the A2UI version it speaks, `0.18.0-v1.0`, carrying the client's own React, react-dom, A2UI runtime at v1.0, web_core's v1 basic catalog and zod, which an artifact reads instead of bundling its own, so the page has one of each, and `loadStylesheet`, which the artifact's rewritten stylesheet imports call. A sheet inside an artifact is read as text, its relative addresses made whole, and its rules wrapped as written in an `@scope` rooted at the frames marked with that build — `SurfaceFrame` marks each surface of a loaded build with `data-catalog-build="<artifact id>"` on a box-less element around the Provider — and ending at the frame of any other catalog inside it, `[data-catalog-frame]:not(…)`, then adopted onto the document in call order. Fonts, keyframes, registered properties (`@property`) and a layer order stay at the top; a rule aimed at `:root`, `html` or `body` lands on the build's frame ([below](#many-design-systems-on-one-page)). So two builds of one catalog on the page never style each other's surfaces, and no catalog's look reaches another's, a component of another catalog inside a surface included. Any other sheet, or a browser without `@scope`, gets one `<link>` per URL in call order.
- **The loader** (`catalogs/loader.ts`) reads the catalog table, past the browser's cache, since it changes with every install. For each artifact it reads the descriptor, imports the entry from its served URL (never a blob: the entry's own URL is the base its stylesheets resolve against), checks the running code (the module exports `CATALOG` with the id the table listed, and at most one `Provider`), defines the build's own custom elements under the build's tags (below), and keeps the build by its artifact id.
- **The preload** loads every artifact the table lists, in the background from boot. A catalog the table doesn't list sends the loader back to the table once, so an install made while the page is open is found without a reload. A build is loaded once for the page, by its artifact id, with one load in flight per build; a failed load isn't kept, so the next arrival tries again. Each catalog a paint uses is drawn in the build its stamp names (`builds`, the build the registry held when the orchestrator relayed it) when the surface first uses it, else the one the table names as last read: the gate loads it and assigns it to the message (`catalogs/paintBuilds.ts`), and the answer's processor takes it into its own list just before the create, so a surface on screen keeps the build of each of its catalogs beside a newer one, and the next paint after an install-over takes the new build with no reload. A change to a surface's components assigned a newer build of any of its catalogs moves the surface there, re-created with its tree and data; a paint the way back returns to is restored with each component in its catalog and each catalog in its own build. [`app-install.md`](app-install.md#loading-in-the-client) has the structures.
- **Every request of a load is bounded.** A request with no answer in 10 seconds, 30 for the entry, is asked once more, then the load fails. A stylesheet or an entry asked again goes under a URL of its own, `?attempt=N`, since the browser would answer the same URL from a request still unanswered or a module that already failed.
- **The trusted page's requests are bounded too** (`orchestratorApi.ts`). A read with no answer in 10 seconds is asked once more, then counts as the orchestrator unreached. A write is never sent twice: with no answer in 60 seconds, 190 for a publish, the page reads back what it was changing — the installed record against the Store's entry, the accounts, who is signed in to Publish, the publisher's listings — and answers as the write would have: done; not done — "That didn't go through, so nothing was installed.", with Try again; or, when the read-back itself gets no answer, not reached. What only the lost answer knew stays unsaid: the apps that followed an update, whether an account's access was cancelled at its app, a claim's secret.

**The catalog gate** (`catalogs/catalogGate.ts`) sits in front of each answer's turn runner. It reads every place a batch names a catalog: the create, each component's `@catalogId` and each function call's `catalogId`. A batch whose catalogs are all held passes straight through. A batch that names a catalog not held yet is held, with everything the answer receives after it, on the turn or a stream beside it, in order, until the catalog loads. Meanwhile the fragment hasn't claimed its slot, so the slot shows its loading state, and the fragment's tick on the progress line waits too. A create whose own batch names a second catalog is drawn once, with both; a later batch that first names one on a surface already on screen re-creates that surface in place, its tree and data carried over, and counts as no new paint. If a catalog a surface's components need can't be loaded, the gate drops the batch that names it and every later message for that surface, and the answer reports a **catalog load failure** to the orchestrator, naming that catalog, which fails the slot with the `load` cause: "Something went wrong loading this.", with Retry. A function call whose catalog can't be loaded goes through all the same, for the release to answer with its own error.

**What the client advertises.** The orchestrator is the agent the client talks to, and it paints only the shell's own surfaces, so every message carries the basic catalog and the shell catalog as the client's supported catalogs. What each app may paint in, its entitlement, is the orchestrator's to tell that app.

### Routing by the stamp

For every batch, the turn runner reads the stamp and routes:

| Stamp                  | What it means                                    | What the runner does                                                         |
| ---------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `role: "shell"`        | the layout, or a repaint of it                   | paints the stage; reads the roster, the slot states and the merged view's facts off it |
| `role: "fragment"`     | an app's surface                                 | registers it in the placement map under `source`; it never contends for the stage |
| `settled: true`        | that app's stream has ended                      | swaps in its held paint, judges its fragments, ticks its step               |
| `builds`               | each catalog's build the registry holds           | the gate draws the paint in that build                                      |
| no stamp               | an ordinary single-surface stream                | paints the stage, the pre-composition behavior                              |

The runner holds three things of a composition: two **projections** of the layout paint, and the words of a source that answered without painting.

- **The placement map** says which surface filled which slot, but only once one has, and in the order they filled.
- **The roster** (`canvas/composition/roster.ts`) is the complement: every source the layout reserved a slot for, in **slot order**, each with its one name: the app's display name the orchestrator painted on the `Attribution`, with the account's label beside it when the app has more than one account (`Gmail · alice@example.com`). The progress line, the notices, and every name the shell catalog asks the host for (`sourceName`, by the full source) read it there. The orchestrator wraps every app's `Slot` in an `Attribution` whose `child` names that slot, and `shellPaintSlots` pairs them by that link, never by where either sits in the tree. The merged view's `Slot` pairs with no attribution and carries the join's nouns (`{"linear": "issues", "github": "PRs", "circleci": "runs"}`) for the progress line.
- **The words of a source that answered without painting** (`prose` in `canvas/canvasStore.ts`), like Calendar answering in a sentence beside the entity join. The orchestrator paints that app's slot collapsed, and the slot rests on the words, the shell quoting the app in grey. Like the placement map and the roster, they are kept across the presses inside the composition: a press in CircleCI's fragment leaves Calendar's sentence where it stood. An app's words go when a repaint paints its slot loading again, as its Retry does, so the slot shows loading over nothing. They go too when the app's fragment takes its slot, and what an app says while its fragment holds the slot is kept for the notice line only. The words of every app go when the composition retires. The notice line is a different thing: it shows what each app says during one turn, each line fading six seconds after its last word, and a new turn starts it empty.

The roster enforces the shell's one promise to an app: **a fragment never renders unattributed**. If a layout paint leaves an app's slot without its `Attribution` (a bug in the orchestrator's painter), that app's surfaces are refused: not mounted, reported as undrawable, and the orchestrator fails the slot.

### Streams beside the turn

A press is an operation on the answer's composition, `{kind, sources}`:

```jsonc
{"kind": "retry",   "sources": ["circleci"]}
{"kind": "include", "sources": ["gmail"]}
{"kind": "step",    "sources": ["circleci"], "step": 0}   // the paint CircleCI now shows
```

The runtime sends it on the answer's context and answers it on a **side stream** (`runner.beginSideStream()`). What arrives on a side stream is routed by the stamp exactly as a turn's batches are, straight into the live composition. It never touches the stage or the turn in flight. A line's "Retry all" is sent as one Retry per app, each on its own stream.

A press moves through a small set of states in the answer's store, so the UI can show it before any reply arrives:

```mermaid
stateDiagram-v2
    [*] --> sent: click
    sent --> running: first shell repaint on its stream
    sent --> unreached: no first event
    running --> [*]: stream ends
    sent --> [*]: stream ends
    running --> lost: stream broke after answering
```

`sent` draws the pressed state at the click (the failure tile gives way to "loading", the row says "Including Gmail…"). `unreached` and `lost` stay until the next press of the same kind, so the slot can say what happened in place. A Retry left standing also goes at Not now or at a click inside its app's fragment, the two acts at which the orchestrator drops the press it kept for the slot, so a later request for more access on that app is not read as this one. A refused press ends quietly: the paint already shows what won.

**One press at a time into a fragment.** A click inside an app's fragment is held back, never sent, while something on that app could still send the same write, and the notice line says why in plain words. While a turn is in flight on the answer, it says "This screen is still loading. Try again once it has finished." — or, when the app clicked in is itself still redrawing from an earlier click in it, "Google Calendar is still working on that. Try again once it has finished."; an app whose own stream has ended while the turn runs on is done, so a click in it gets the screen line. While a press on that app beside the turn, a Retry or Allow's resume, is `sent` or `running`, it says the same busy line (`pressBusy` in `canvas/turnProgress.ts`). The orchestrator holds the same rule on its side.

The two **reports** use side streams too: a fragment the client couldn't render (`VALIDATION_FAILED`), and a shell action like opening the Store, reported for the orchestrator's journal. Neither is a turn, so neither can cancel what you're doing.

### Renderer function calls

A v1.0 agent can ask the renderer to run one of its catalog's functions and send the result back: a `callRendererFunction`. The orchestrator carries it to the canvas with its ids namespaced (`gmail.1:call-1`), and the answer goes back the same way ([`orchestrator.md`](orchestrator.md)).

```jsonc
{"version": "1.0", "callRendererFunction": {"surfaceId": "gmail.1:inbox", "functionCallId": "gmail.1:call-1",
  "callFunction": {"@call": "greet", "catalogId": "…", "args": {"name": {"@path": "/name"}}}}}
// the client's answer, on a stream beside the turn:
{"version": "1.0", "rendererFunctionResponse": {"functionCallId": "gmail.1:call-1", "value": "Hello, Ada"}}
```

1. **It runs in its place in the stream**, after the paints that arrived before it, so a call can read a surface its own batch just painted. The catalog gate treats it like any batch: it waits behind what's held, and its catalog is loaded first.
2. **It runs against the processor that holds what it names.** A call naming a surface created in this answer and still staged runs in the turn's staging processor; any other, and one naming no surface, in the answer's live processor. It's never buffered with the staged paint, so the swap doesn't call it again.
3. **It's never the person's gesture.** The client hands every agent call to the release as not user-activated, so the basic catalog's `openUrl`, or any function a catalog marks `requiresUserActivation`, gets the release's refusal as its answer, and nothing opens.
4. **The answer goes out at once, beside the turn.** The processors are built with an outbound listener: what the release returns, a value or its own error, is sent the moment the function returns, as one A2UI part carrying the call's id as received, on a stream of its own on the answer's context. The rule of one press at a time doesn't hold it back, it draws nothing and moves no progress line, and what the agent replies on that stream lands as any paint does. A past answer answers on its own processors, running in the background.
5. **A component's agent function call is sent on.** When a component calls one of its agent's functions, the release emits a `callAgentFunction` through the same listener, and the client sends it as emitted. The orchestrator journals it and doesn't route it, so the call fails in the component at the release's own timeout.

### Sending reliably: one resend under the same id

`a2a/client.ts`'s `sendAndApply` sends one message and applies each event as it arrives. It also guards against a request lost in transit, which happens through the dev tunnel: a request sometimes never reaches the orchestrator at all.

```mermaid
flowchart LR
    S["Send"] --> RACE{"First event<br/>within 10 s?"}
    RACE -->|"yes"| READ["Read the stream<br/>to its end"]
    RACE -->|"no, first try"| AGAIN["Abort, send the same message<br/>under the same id"]
    AGAIN --> RACE2{"First event<br/>within 10 s?"}
    RACE2 -->|"yes"| READ
    RACE2 -->|"no"| FAIL["The orchestrator did not answer."]
```

It's a `Promise.race` between the stream's first event and a 10 second timer (`FIRST_EVENT_TIMEOUT_MS`). The resend reuses the **same message id**, and the orchestrator refuses an id it has already taken in, so a first send that was only slow never runs twice: the resend is **idempotent**. The timeout covers the first event only; once a stream has answered it may go quiet as long as a model takes, and the orchestrator sends an empty heartbeat event every 30 seconds so no proxy cuts it for being idle.

**An app's reply, said once.** `sendAndApply` also hands on each app's words for the notice line, piece by piece as they stream, and the notice joins them as they come. Some agents say every reply twice: ADK's streaming hands a reply over in pieces and then whole, and an agent that reads both sends both, as upstream's restaurant finder does, so its confirmation read "Your reservation has been confirmed!Your reservation has been confirmed!". A paint from an app ends its reply so far, and words that open a reply and repeat, whole, one the same app already gave in this answer aren't handed on. What it costs: an app that truly says the same reply twice in one answer is heard once.

When a turn still fails, the canvas says so in the client's own words, at the end of its progress line: "That didn't reach A2UIVerse. Ask again." when it never arrived, "Lost the connection to A2UIVerse. Ask again to see where this stands." when it broke after answering, and "That action failed." with the reason for an action.

### Sign-in: a window, a poll, a resume

Sign-in is explained end to end in [`authority.md`](authority.md). The client's part in brief: the orchestrator paints a slot that needs sign-in as the **authority tile**, the shell catalog draws it, and everything after the press is the client's, in `canvas/signIn.ts`, one for the page, built with the wiring.

**The click opens the window, nothing else can.** The browser allows a popup only inside your click, so the shell catalog calls the sign-in handler synchronously, and the client opens the orchestrator's start route right there. The address names an **attempt** id the client just made (24 random bytes), the answer's A2A context and the source; add-account names the bare app id, `source=gmail`, and the orchestrator picks the next account. The window is opened with `noopener,noreferrer`, and only on https, localhost exempt, so `window.open` gives the client nothing back: no handle, no way to see the window close, no message from it. The outcome comes only from the orchestrator, by polling the attempt every second.

**While the window is open, the slot waits**, and the progress line says "Gmail signing in" ("Shop B connecting" for a pasted key). The waiting form stays until the sign-in ends, you press Cancel, or the attempt expires, as the orchestrator says: after ten minutes, or for a code given on the app's own page when its server says the code has run out. The client sets no limit of its own on an attempt the orchestrator has answered for. The window may have opened as a tab hiding the canvas, so the canvas getting the focus back says nothing about it. **Open the sign-in again** opens a new window on a new attempt, and whichever finishes is the outcome. Cancel puts the tile back but keeps polling, so a sign-in finished afterwards still resumes the slot. An attempt the orchestrator doesn't know yet is asked again: through the tunnel, the window can reach the start route after the first poll. One it has never answered for is let go after eleven minutes. Failed or expired, the tile goes back as it was; the window is the place that says what went wrong. Three failures are said on the canvas too, on the progress line, until a sign-in on that slot succeeds: more access signed in as a different account, "That was a different Gmail account. Press Allow again and sign in as work@example.com."; an account another one holds, "bob@example.com is already added to Gmail. Sign in with a different account."; and a key another account holds, "That key is already added to Shop B, as Shop B · connected Oct 17. Connect with a different key."

**Only the pressed slot resumes**, on the answer it was pressed in, on screen or not: signed in, the client sends that slot's `retry`. The source is then **remembered for the page load**: another slot's Sign in for `gmail.1`, on this answer or another, sends `retry` at once and opens no window, until a tile the orchestrator paints for that source makes the client forget it. **Allow**, on a "Needs access" chip, always opens the window, since it asks for scopes the account doesn't hold; **Not now** is a plain `dismiss` press. An account added is said on the progress line of the answer it was pressed in, "Added you.personal@example.net to Gmail.", and an account signed in again as another identity, "Signed in to Linear as …".

**A resume that never arrives** leaves the sign-in done and the orchestrator still holding the press that asked. The slot says so in place of the request, and its **Try again** sends the same `retry` with no window: the tile reads "You're signed in to Gmail." over "That didn't reach A2UIVerse.", and the "Needs access" chip turns to "Not sent", its card "Gmail has the access now.". The progress line shows the app with the failed mark and no words, and a merged view's column for it reads unavailable (`retryUnanswered` in `canvas/composition/columnState.ts`). A resume whose stream broke after answering says the connection was lost, with no press.

**Every message names the page load and the person's clock.** `a2a/pageSession.ts` makes one id when the page loads, and every message carries it under the stamp key, beside the person's local time as the message is sent (`now`, RFC 3339 with its offset) and their IANA time zone (`timeZone`), read by `a2a/clock.ts`. Together they are the contract's `clientSession`; the clock is read whole or not at all. The orchestrator remembers by the id that Gmail's full tile was already shown, so the next slot for Gmail is the quiet "Not signed in · Sign in" line. A reload is a new session, and the full tile comes back. From the clock it tells each app what "now" is ([`orchestrator.md`](orchestrator.md#one-question-end-to-end), step 5).

### Trail store and the spine

`canvas/trail/trailStore.ts` holds the trail as a flat list of entries:

```ts
interface TrailEntry {
  id: string;          // client-minted when you ask
  contextId?: string;  // the orchestrator's, from the first event
  question: string;    // your words, verbatim
  askedAt: number;
  title?: string;      // the Planner's title, once it arrives
  parent?: string;     // the answer it was asked from
  loading: boolean;
}
```

plus `live` (the newest question's answer) and `viewing` (the past answer on screen, or null). The tree is implicit in the `parent` links. Small pure functions read it:

- **`backTarget`**: Back goes **up the branch**, to the answer the one on screen was asked from, not to the one asked just before it.
- **`isBranch`**: an entry is a branch when its parent isn't the entry just before it in time, meaning it was asked from a past answer.
- **`newestFirst`**: a sort by `askedAt`, newest first, two questions asked in the same millisecond ordered by which was opened later.
- **`close`**: removing an answer **re-parents its children to its own parent**, the way deleting a node from a tree links its children to their grandparent. Back keeps working through the gap.

**The spine** (`canvas/trail/spine.ts`) is the git-graph line beside the trail's entries. Laying it out is a **lane allocation** problem, like drawing `git log --graph`: each entry gets a lane (a column), and each entry's line runs down to its parent without crossing another entry's node.

```
for each entry, oldest first:
  a root, or a parent not in this list  → lane 0
  otherwise, the parent's lane if nothing occupies it between the two rows,
             else the first lane from 1 up that's free all the way down
  mark that lane busy from this row down to just above the parent
connectors: straight down in one lane, or a curve into the parent's lane
```

Each lane's busy rows are a `Set<number>`, so "is this lane free between rows a and b" is a short loop. Going oldest first means a parent's lane is always known before its children ask for theirs. In the trail session above, "Needs attention today" is the root in lane 0; "what apps do I have?" was asked from it right after and runs straight in lane 0; "Camera prices" was also asked from the root, but lane 0 is busy in between, so it takes lane 1 and curves into the root; the live question, asked from "Camera prices", runs straight up lane 1. The layout is pure geometry over row numbers (56px rows, lanes 16px apart), so it's tested without a DOM.

**The rail** is the drawer the trail opens in: entries under day headers, "Live" and "Viewing" marks, a quiet mark on an answer still loading, and on a branch a glyph naming the answer it was asked from. Hovering an entry shows a **preview**: that answer's layout surface mounted a second time from its own runtime, laid out at 1120px and scaled to 25%, marked `inert` with pointer events off, and registered under a binding index of its own so a navigation never lands in the copy.

<p align="center">
  <img src="../images/trail-hover-preview.png" width="560" alt="The trail drawer with its live entry hovered, previewing that answer's layout">
  <br>
  <em>Hovering the live entry in <code>?beat=trail</code>: that answer's layout, mounted again from its own runtime and scaled down, with its progress line under it.</em>
</p>

### A past answer is a tab

Because each answer is its own runtime, a past answer needs no special code to keep working. Its streams arrive, its synthesis session evaluates, its presses finish. When you view it, `CanvasView` mounts it; when you leave, it unmounts and keeps running.

<p align="center">
  <img src="../images/past-canvas.png" width="720" alt="A past answer under its Parked band">
  <br>
  <em>A past answer: parked, stamped with when it was asked, with Ask this again now and Return to live.</em>
</p>

A band over a past answer reads "Parked · asked at 09:28", the question's time and the answer's only time. "Ask this again now" sends the same question as a new answer, asked from this one, and leaves this one as it was. "Return to live" goes to the newest question. The palette reads "Ask from this view", because whatever you ask becomes this answer's child.

### Header and the progress line

The question heads the canvas, verbatim. `QuestionHeader` measures it before the browser paints (`useLayoutEffect`): one line is set at display size; a longer question goes in a fixed four-line box, and past four lines the fourth fades and "Show all" opens the whole question over the page. The box's height is settled at Enter, so nothing below it jumps.

When the heading scrolls out of view, `CompactHead` shows a one-line bar at the top with the question and a compact progress line. It watches the heading with an `IntersectionObserver` rooted at the page's scroller, and hangs the bar from a **zero-height sticky anchor**, so showing the bar moves nothing on the page.

**The progress line is computed, never a model's words.** `canvas/turnProgress.ts` is a pure function from the answer's store to what the line says: "planning" while nothing is planned; a step per app in slot order (a spinner while loading, ✓ once placed, ✕ once failed, a lock while it waits on a sign-in, a circled question mark while its fragment asks you something); then the merge, in sentences built from what the client holds:

| Moment in the example                   | The line                                                         |
| --------------------------------------- | ---------------------------------------------------------------- |
| waiting for all three apps              | Joining Linear issues to GitHub PRs and CircleCI runs            |
| Linear and GitHub in, CircleCI loading  | Joining Linear issues to GitHub PRs · CircleCI runs still loading |
| the merged view landed                  | Joined Linear issues to GitHub PRs and CircleCI runs             |

An app waiting on a sign-in says which way: "Gmail not signed in", "Shop B not connected", "Gmail signing in" while its window is open, "Calendar sign-in expired", "Acme Wiki not supported here", "GitHub needs more access". It never holds up the merge, which names only what it merged: "Joined GitHub and Calendar". An account added from the answer is said at the end of the line. An app whose fragment asks you a question says "Google Calendar needs your answer", from the paint until you press something inside it. An app on the update tile says its line's short words, "Shop B needs an update" or "Shop B waiting on its publisher", "Shop B updating" while its Update runs, and "Shop B updated" once the page holds the app at a newer version than the line was drawn from, as the tile itself then says "Shop B is updated.". What the app said in words while its slot takes the update tile leaves the notices: the tile already says why, in the shell's words.

A source named by its account says its app and its noun, the label after them in parentheses: "Joined Linear issues to GitHub PRs and CircleCI runs (work@example.com)". Each step and each attribution still names the source by its one name, `CircleCI · work@example.com`.

The only model words in it are the join's nouns ("issues", "PRs", "runs"), which the Planner wrote into the layout. An action inside an app names no action of its own: that app's step spins again until its reply lands, its name alone, whatever it was waiting on you for before. A Retry, or the resend after a sign-in or an update, spins it the same way, even while the answer it showed before is still on the canvas under its tile. The press is the latest thing that happened, so it outranks a request for more access or a question on that app. When the press ends, the step says what still waits on you, or that it's done. Only a sign-in window open outranks a press: the step still says signing in. And an error for the whole answer, like a request that never arrived, closes the line in the danger tone.

### Navigation: from a merged cell to the element

Clicking a value in the merged view scrolls to where it came from in the app's slot and highlights it. The cell knows its **target**, a ref like `{app: "github", surface: "github:notifications-1", pointer: "/prs[repository=\"retz8/a2uiverse\",number=6]/number"}`. The problem: which element on the page shows that value? A vendor's components aren't the shell's to edit.

The answer is a **reverse index** from data paths to the components that render them, `canvas/navigation/bindingIndex.ts`, read from the page at the moment of the tap:

1. **Every fragment's boundary registers while it's mounted.** `FragmentBoundary` registers its element in the answer's binding index with the surface it holds, and unregisters on unmount. The merged view sits in no boundary: refs only point into apps' data.
2. **The components are read off the page.** Inside a boundary, the renderer hosts each component in an element of its own and sets the component's resolved node on it: web_core's `A2uiWebComponentElement` contract. At a tap the index reads every such element inside the surface's boundaries, in the order the page draws them, and takes each one's node from the element: its component id, and its data path, the component's base path. What the component binds is read from the surface's component model by that id, because the node's resolved props keep the path of a property bound directly and none inside a function call's arguments or of a template list. A React component of a vendor's catalog and a custom element of the basic catalog are read alike.

   The page is read as it is drawn, which CSS calls the flat tree. A catalog of custom elements may draw inside shadow roots: Redletter's elements each draw in one of their own, and a container may put its children inside its shadow root rather than beside it. So the walk goes through an element's open shadow root instead of the element's own children, which the page shows only where a slot of that shadow root takes them, and through a slot to the elements assigned to it. The same walk decides which component is a row's parent, where a box is looked for, and which element is first. A closed shadow root can't be told from none, since `element.shadowRoot` is `null` for both, so its host is read as an element with no shadow root and a component inside it isn't found: the tap lands on the nearest bound ancestor the walk did find.
3. **"Is this component bound to that path?" is read when asked, never stored.** A component is bound to a path when one of its properties binds exactly that path (a `{"@path"}` inside a function call's arguments counts), when it's the root of a template instance over it, or when it owns a template list over it, whose `path` v1.0 writes plain. A repaint can change a component's properties, so nothing is cached.
4. **The target is located now.** The target's key-based pointer is turned into today's positional path with the sdk's `locatePointer`: `/prs[…number=6]/number` becomes something like `/prs/2/number`. A position is only read at the moment it's needed.
5. **`nearest` walks up the path.** It tries the exact path, then drops the last segment and tries again (`/prs/2/number`, `/prs/2`, `/prs`), taking the first bound element as drawn. The element a component is hosted in may draw no box of its own (`display: contents`), so where the component is on the page is that element when it draws a box, else the first element drawn inside it that does, inside its shadow root where it has an open one.
6. **It degrades gracefully**: the bound element, else the app's fragment boundary, else the app's slot, else a warning.

**Nothing of the shell's in the vendor's DOM.** A vendor's stylesheet is written against its own DOM: child selectors, `:first-child`, `:only-child`. Any extra element of the shell's in there would change what those match. The index adds none: it reads the elements the renderer already hosts each component in, at the tap, so the vendor's DOM is the vendor's alone.

**Landing.** The element is scrolled to the middle of the view (instantly under reduced motion), inside a shadow root as outside one. Focus has to wait for the scroll, because focusing during a smooth scroll cancels it where it stands, so the navigator listens for `scrollend`, with a 700 ms timer as the other way out. The element gets `tabindex="-1"` only while it holds focus. A ring drawn in the shell's own layer follows the element's box with `requestAnimationFrame` for 1.5 s. Nothing is sent to the orchestrator: navigation is client-local.

### Way back: screens and visits per app

`canvas/history/fragmentHistory.ts` keeps two things per app on the client: every screen the app painted, numbered by **paint id**, and the **visits**, the paint ids you went through in order. Both sides count paints the same way, so paint 2 means the same screen to the client and the orchestrator; the visits are the client's alone. Here is CircleCI after you open a run, then its failing job, go Back twice to the runs list, and open another run:

```
paints   0 Recent runs    1 Run    2 Failed step    3 Another run

visits   0 · 1 · 2 · 0 · 3
                         └── on screen
Back:    3 → 0 (the list, visited again) → 2 (the job left behind) → 1 → 0
```

- **The count runs at the wire.** Every `createSurface` an app sends is a paint of that app the moment it arrives, before the runner decides anything about it, and is visited at once. A create that never reached the screen, one the client couldn't draw, one the orchestrator took down as refused, or a question each still take their paint id, as **placeholders** with nothing to return to. The arrows skip placeholders when they look for the nearest earlier or later visit.
- **A new paint after a Back visits where you landed, then the new paint.** You were on the runs list when the other run arrived, so the list is visited again before it; the run you passed through on the way back to the list isn't. Nothing is dropped, so the job is still two Backs away.
- **A screen is copied only when you move off it.** The screen on screen is the live surface itself. Just before a new paint or a swap destroys it, the runner calls `leaving`, and only then is it copied: its component tree and its data model, with every update the app pushed into it, as plain JSON (`canvas/history/paintCopy.ts`). A copy costs nothing until you actually leave a screen, and a screen visited twice has one copy, taken when you last left it.
- **A restore takes the same path as a live paint.** `rebuildMessages` turns a copy back into three A2UI messages (create, the whole tree, the whole data model), each component naming its catalog when it isn't the surface's default, and applies them through the processor in the builds the copy was drawn in, so a restored screen gets catalog resolution, data binding and action handling exactly like a fresh one. There's no second way to construct a surface.
- **An arrow names a visit; the orchestrator hears a paint.** Back and Forward go to the nearest visit either way that holds a copy and isn't the screen already showing. Both can lead to the same screen: in Gmail, after `0 · 1 · 0 · 2`, standing on thread 1, Back and Forward both lead to the list, one to the visit before and one to the visit after. So the arrow reports its visit, and the runtime sends the paint id that visit holds.

**A step, click to finish:**

1. The arrow raises `{kind: "step", sources: ["circleci"], step: 3}`, the visit it goes to.
2. The runtime moves to that visit and restores its paint's copy into the slot **at once**.
3. The merged view follows: the wiring remembered for the new combination, or one that covers it, puts the merged view back as it was accepted, its tree painted back and its values re-accepted by the synthesis session, with no model call. A section a later re-synthesis added leaves with it, and returns with a step forward. If there's neither, the merge line works until the orchestrator answers.
4. The step goes to the orchestrator on a side stream as `step: 0`, the paint visit 3 holds, carrying the answer's data models, so the orchestrator's copy of the app's data matches what you see. Where the Synthesizer declined, or couldn't make, the merge over the combination in between, the orchestrator repaints the layout with the merged view's slot as an accept leaves it, so the restored view shows again.
5. If the orchestrator's answer carries no new merged view, the client files the current wiring under this combination, with the merged view's tree as it stands, so both sides' memories agree.

Only the latest step owns the merge line: a later step ends the "working" an earlier one left.

<table>
  <tr>
    <td align="center" valign="top"><img src="../images/way-back-branch-circleci.gif" width="260" alt="CircleCI's slot: a run, its failing job, Back twice to the runs list, the run opened again, then Back twice to the list and on to the job"></td>
    <td align="center" valign="top"><img src="../images/way-back-branch-merged.gif" width="500" alt="The merged table's CI column, empty while a run or a job is open and filled again on the runs list"></td>
  </tr>
  <tr>
    <td align="center"><em>CircleCI's slot in <code>?beat=26</code>: a run, its failing job, Back twice, the run opened again, then Back twice: the runs list visited again, and the job left behind.</em></td>
    <td align="center"><em>The merged view at the same moments, restored with no model call.</em></td>
  </tr>
</table>

**Holding your place.** A step changes what sits above the slot: the merged view may change height, a "late" row may appear. The browser's own scroll anchoring can't help, because the slot's surface itself is replaced. So `useStepHold` records where the pressed row sat, then absorbs every change by scrolling: a `MutationObserver` and a `ResizeObserver` on the scroller compare the row's position with the recorded one and adjust `scrollTop` by the drift, with the browser's `overflow-anchor` turned off meanwhile. The hold ends when the step does, when you scroll yourself, or after a second if no step began.

### Many design systems on one page

**The boundary is a real element.** `FragmentBoundary` is a `<div>`, never a React fragment or `display: contents`, because CSS `@scope`, a portal root and the collision detector all need something to attach to. It carries `data-a2ui-fragment` with the source and no role or name of its own: the attribution wrapper around it is the app's region for a screen reader, named by the marker's words ([`shell-catalog.md`](shell-catalog.md)), so the source's id is never read aloud. It's `display: flow-root`, so an app's top margin stays inside it instead of collapsing through; its box is what navigation lands on and what neighbouring slots align by.

**An app's dialog opens over its own slot.** A design system may fix a dialog and its backdrop over the viewport, as Primer's `Dialog` does. The boundary carries `contain: layout`, CSS layout containment, which makes it the **containing block** of whatever the app positions `fixed`: the backdrop and the dialog cover that app's slot alone, and several apps can each hold one open at once. Layout containment clips nothing, so a menu still reaches past the slot's edge. The slot you're working in (`:focus-within`) paints above its neighbours, so a menu or a dialog it opens isn't drawn under the next slot.

This holds for a dialog the app positions `fixed`. The basic catalog's `Modal` is not one. `@a2ui/web_core` 0.18.0 opens it in a native `<dialog>` through `showModal()`, in the page's **top layer**, which no containing block holds. An open `Modal` covers the whole page. A click outside it closes it and reaches nothing, and focus stays inside it. While it is open the other apps and the shell are inert, so two apps never hold one open at once ([finding 54](../../_dev/a2ui-findings.md)).

**Each catalog brings one Provider and one CSS setup**, both scoped to the boundary. The loader takes each artifact's catalog and its Provider, and the client wraps that catalog's components only (`catalogs/CatalogContext.tsx`, `catalogs/catalogFrame.tsx`). It registers nothing at the app root and does no per-vendor CSS setup of its own, so installing an app is a table entry, not a shell change.

**The frame is the catalog's document.** A design system writes its theme where it expects the page's root to be. Florin's catalog, built on Spartan UI and Tailwind 4, writes `:root { --radius: .625rem; … }` and `:root.dark { color-scheme: dark; … }`, and Tailwind writes `--spacing` on `:root, :host` inside `@layer theme`. On the client's page that would mean every catalog shares one `<html>`, and the last one loaded wins. So the loader (`catalogs/documentSelectors.ts`) reads `:root`, `html` and `body` as the build's frame, wherever they stand in a selector and at any depth of the sheet, inside an `@layer`, an `@media` or a nested rule:

```
:root { --radius: .625rem }        →  :where(:scope):is(:root, *) { --radius: .625rem }
:root.dark { color-scheme: dark }  →  :where(:scope:is(.dark, :root.dark *)):is(:root.dark, *) { color-scheme: dark }
html [type='button'] { … }         →  :where(:scope):is(html, *) [type='button'] { … }
```

Inside the build's `@scope`, `:scope` is the frame. The `:where()` part picks the frame and adds no specificity; the `:is(…, *)` part matches every element and carries the specificity the rule was written with, so the rule keeps its place in the cascade. A rule that asks state of the root, `.dark` here, holds when the frame carries it, or when the real `<html>` does, as a page-wide dark switch sets it; its declarations still land on the frame alone. A catalog may put classes and attributes of its own on its frame, the nearest ancestor of what it draws that carries `data-catalog-build`, which is how Florin follows the person's dark setting. `html body` is one frame, and `:host` is left as written. A rule with no document selector keeps its text as written.

The frame is `display: contents`, so a custom property or an inherited property set on it (a colour, a font, `color-scheme`) reaches everything inside, and a box property (a margin, a height, a page background) does nothing. `rem` is still the real root's.

**A surface that mixes catalogs gets a frame at every change of catalog.** A component whose catalog differs from the one around it is drawn inside its own catalog's Provider, in a box-less mark naming the catalog, `data-catalog-frame`, and its build when it has one; the basic catalog takes the mark and no Provider. The enclosing catalog's stylesheet stops at that mark, and a run of components from one catalog shares one frame. Here is a Gmail surface with a basic catalog `Column` holding a Calendar card that holds a Gmail label:

```
SurfaceFrame       data-catalog-build="sha256-gmail"  → Gmail's Provider
  Column (basic)   data-catalog-frame="…basic…"        → no Provider
    Event (Calendar) data-catalog-frame="…calendar…" data-catalog-build="sha256-cal" → Calendar's Provider
      Label (Gmail)  data-catalog-frame="…gmail…" data-catalog-build="sha256-gmail"  → Gmail's Provider again
```

Which catalog surrounds a component is carried through React context: the surface's frame sets it to the default catalog, and every entry of a resolved catalog drawn in React is wrapped, when the client resolves the catalog, so that it frames itself when the catalog around it is another and passes its own on. A basic catalog component is drawn as a web component and can't frame itself, so the React component that builds it frames it, or the surface's frame does when it's the root. A web component built by another catalog's web component gets no frame: the release builds the child from its tag name with no step the client can wrap, so a basic catalog component inside a Shop A or Shop B component, or one store's inside the other's, is drawn under the outer catalog's `--a2ui-*` tokens. A surface painted in one catalog draws no frame inside it, so it looks as it did before mixing existed.

**The client names each build's custom elements.** An entry of a catalog may be a custom element of the catalog's own instead of a React component: it carries an element class and a tag name, as upstream's universal contract has it. The page has one custom element registry, and a tag is defined once, so two builds of one catalog on one page, a canvas open across an update, would collide, and so would two catalogs giving one tag. So the catalog defines nothing. As the last step of a build's load, the client (`catalogs/buildTags.ts`) defines each entry whose class the host doesn't lend under the tag the entry gave, a hyphen and the first eight characters of the build's digest in lowercase hex, and writes that tag on the entry. The tag fixture's `Stat`, which gives `tag-stat`, is `<tag-stat-dad80286>` in one build and `<tag-stat-e53a7597>` in the other. `@a2ui/react` makes the element by the tag on the entry, and so does a container of the catalog making its children, so a catalog that selects its elements by `:host` inside a shadow root, or by a class or an attribute it puts on itself, never sees the difference. The basic catalog's entries keep their tags, and entries drawn in React are left untouched. A build with any fault among its own entries (a class already defined, a tag already taken, two classes giving one tag, one class given two tags, a tag that isn't a valid custom element name, an entry the tag can't be written on) fails its load with nothing defined, its reason naming every fault, and its slot fails as any failed load does. An element a library bundled in the build defines for itself, like Primer's `live-region`, stays page-wide under the library's own name.

**Body text renders its Markdown, and only the safe part.** `SurfaceFrame` hands every surface the page's one Markdown renderer (`catalogs/markdown.ts`) through `@a2ui/react`'s `MarkdownContext`. `A2uiSurface` also passes it to web_core, which keeps it for the whole page, so the basic catalog's custom-element `Text` renders through it too. It draws what the basic catalog's `Text` promises: emphasis, lists and paragraphs, with raw HTML escaped, a link drawn as its text and an image as its alt text. So `**Free** shipping` reads bold, and nothing a vendor's string carries reaches the page as markup. A text that is one paragraph comes back inline, so it sits exactly as a plain text does; web_core gives a paragraph inside its `Text` a size and line height of its own, which would make a row of one-line texts taller. Several paragraphs, or a list, come back as blocks.

**The collision detector** (`canvas/composition/collisionDetector.ts`) catches the ways CSS can collide silently. The loader holds every rule to its build's frames, so what is left is what the page shares whatever a rule is held to. It checks six rules across every installed catalog:

| Rule                  | The problem                                                                              |
| --------------------- | ---------------------------------------------------------------------------------------- |
| unsatisfied read      | a catalog's own stylesheets read a variable none of its sheets defines, without a fallback, so it looks right only by accident of what else is installed |
| duplicate class       | two catalogs ship the same class name                                                    |
| duplicate keyframes   | two catalogs ship the same `@keyframes` name                                             |
| duplicate font face   | two catalogs declare the same `@font-face` family; a `@font-face` rule has no selector to scope it, so the last catalog loaded draws the other's text |
| property registration | two catalogs register one `@property` name with a different `syntax`, `inherits` or `initial-value`; the page keeps one registration, the last in document order |
| layer order           | two catalogs establish two layers in opposite orders; the page orders layers by where each first appears, so whichever loads first turns the other's cascade over |

The rules are prefix-agnostic: two design systems can both ship `--text-primary` meaning different colors. Sharing a name is fine, since scoping is exactly for that, and so is sharing a registration or a layer order that agrees. It runs in tests, in three layers, split by what each can see: a static scan of every stylesheet each artifact of the **registry snapshot** carries, a jsdom mount of all the snapshot's catalogs together, loaded through the loader, and a Playwright spec for the real cascade, over a preview server serving the snapshot. The registry snapshot is the catalog table plus the packed artifacts of the ten catalog packages at one pinned commit of the apps repo, generated by `packages/registry-snapshot` at build and never committed.

### Questions

An app can paint a surface that asks you something it can't go on without, like which of two threads you mean. It declares that with a `paintMeta` part marked `kind: "question"`; the client reads nothing from a surface's shape. **A question is drawn like any other paint**: a fragment in its slot, or a paint on the stage when nothing is composed. Nothing is raised, nothing is dimmed, and nothing is put over the canvas, so one app can never block a screen it shares. Two things treat it differently:

- **The progress line says it.** The app's step reads "Google Calendar needs your answer", with a circled question mark, from the paint until you press something inside it, or its slot fails or leaves. The answer's store keeps the sources asking in a set, `asking`.
- **The way-back arrows skip it.** A question's paint takes its paint id like any other, but as a placeholder with nothing to return to, so Back from the screen after a question lands on the screen before it ([Way back](#way-back-screens-and-visits-per-app)).

A write an app drafts for you to confirm, like a new calendar event with Create event and Discard, is a proposal, not a question: the agent kit asks every app to paint it as ordinary UI ([`agent-kit.md`](agent-kit.md#prompt-the-apps-prose-and-three-rules-every-app-gets)).

### Teardown

`retireStage` is the one place a composition leaves its answer. It deletes the layout **and** every fragment from the answer's processor, clears placement and the questions waiting on an answer, retires the synthesis session, the fragment history and the composition's store state, and ends the side streams. Without that cascade, old fragments would stay in the live registry and ride back out to their apps, as stale data, the next time the client sends its data models. Closing an answer does all of this and then drops the runtime: every stream is cancelled, and the orchestrator is told on the answer's context so it can cancel the apps' work too.

## Trusted page on the client

The Store, the App Library and Publish are explained end to end in [`trusted-page.md`](trusted-page.md). The client's part in brief: `TrustedPageOverlay` is one dialog drawn over the canvas, which stays mounted beneath it, opened by the Apps button under Back and Trail, by a shell action from an answer (the wiring's `onShellAction` maps `openStore`, `openAppLibrary` and `openPublish` to a destination), or by an address carrying `page`. Its state lives in the trail store (`trustedPage`), and `canvas/trustedPage/history.ts` binds it to the browser's history: opening the page pushes an entry, an app's view opened from its list pushes another over it, and every other move replaces the one on screen, so Back returns from a view to its list and from a list to the canvas. Every read and write of the page goes through `orchestratorApi.ts`, bounded as above. A card arrives there as its agent served it, an installed app's and a Store listing's alike, and is read there through the card's one reading (`readCard` in the card package, `packages/card`; [`card.md`](card.md)), so everything past that file holds read cards. A Store sample draws in a `MessageProcessor` of its own, over the builds its listing names, loaded through the same loader by artifact id, so no canvas meets a build it didn't load.

## Store loop on the client

An app offered, installed and updated in the slot that needs it is explained end to end in [`store-loop.md`](store-loop.md). The client's part in brief:

- **One holder of the installed apps** (`canvas/installedApps.ts`): each installed app's version and name, read from the registry, and the apps a press holds. The slots, the Store and the App Library read it, so one install or update of an app runs at a time, anywhere, and every other Install, Update or Show it here for that app waits.
- **A slot's presses** (`canvas/slotActs.ts`): the shell catalog raises Install, Update and Show it here inside the click, with the pressed button. Install reads the app's Store entry again and opens the Store's consent card floating over the slot, anchored to that button (`SlotConsentCard`); Update goes straight through unless it asks for more. Confirmed, the install goes over `orchestratorApi`; landed, the installed apps and the catalog table are read again, and the press that fills the slot is sent: `useApp` naming the app and the gap on an offer, the slot's Retry on an update tile. A refusal stays on its row, in the Store's words. Apps that followed onto a new build are named in the notice line: "Shop B is installed. Also updated along with it: Shop A."
- **The Store page tied to its slot**: a shell action from an offer opens the page with the slot it came from (`openedFrom` in the trail store), and an install there of an app the slot offered fills that slot beneath the page while it is still an unfilled offer.
- **A failed slot's fragment leaves as a copy**: a Retry the app answers on that surface rather than a fresh one brings it back from the copy into its slot (`turn/canvasTurn.ts`).

## Merged view on the client

The merged view is explained end to end in [`synthesis.md`](synthesis.md). The client's part in brief: the merged view's slot renders its surface as **shell content**, in a bare element with no boundary and no attribution, because it's the shell writing on its own page. When `shell:synthesis` arrives, the turn runner hands its formulas to the answer's **synthesis session** once the surface is live. The session validates them, subscribes to every app surface they read, and runs the pure **BindingEvaluator**, writing the whole result in one write before React renders. A column planned for an app the merge doesn't include yet stays reserved, and its cells are drawn from that app's slot state (`canvas/composition/columnState.ts`): loading, unavailable, not signed in, or waiting for Include.

**A view drawn as it's written.** A question's first merge streams in: the tree's event carries formulas marked `partial`, each row after it an event with no A2UI messages and the formulas as far as they've passed, the accepted formulas one more event with no mark. The transport applies an event for its payload even with no messages in it, and the runner hands every payload to the session, which evaluates it as it would the final one; the store's `mergeStreaming` is true from a partial payload until one with no mark, read by the progress line (the merge step keeps working) and handed to the shell catalog as `SynthesisStreamingContext` (the slot stays busy, `Table` keeps a skeleton row below its last). A partial payload is never filed in the fragment history: only the accepted wiring is. A half-drawn view that lands nothing is taken down by the orchestrator with a `deleteSurface` after the slot's collapse line is painted; the runner empties the merged view's placement and tells the session to discard its payload, keeping the reader's sort choices for the view Try again may bring back.

## Design decisions

| Decision | What it buys | What it costs |
| --- | --- | --- |
| **A runtime per answer, kept for the session** | A past answer is a working tab with no special code; closing one is dropping it | Memory grows with every question until a reload |
| **One processor per answer, over every catalog** | Per-surface and per-component catalog resolution is stock library behavior; no dispatch of our own | A catalog loaded later joins through web_core's `addCatalog`, which refuses a held id, so a second build of a held catalog is swapped into the processor's private list by the client; a surface keeps the catalogs it was created with, so a catalog it first names later re-creates it |
| **A frame at every change of catalog** | A component of a second catalog is drawn in its own design system wherever it sits, and neither catalog's sheet styles the other's components | Every React entry of a resolved catalog is wrapped; a basic catalog component is framed by the React component or surface that builds it, and a web component built by another catalog's web component is not framed |
| **No vendor catalog compiled in** | Installing an app needs no client build; the client names no app | Every vendor catalog is a network load, and a reload loads them again |
| **A catalog gate in front of each answer's runner** | The turn runner stays synchronous; ordering across the turn and its side streams is kept whole | While one catalog loads, everything after it in that answer waits |
| **The client names each build's custom elements** | Two builds of one catalog, and two catalogs giving one tag, are drawn side by side | A catalog never names the tag it gave in its styles or code; a library's own elements stay page-wide |
| **The frame is the catalog's document** | A theme written on `:root`, at the top or inside a block, reaches its own catalog and no other; two builds each keep their own; nothing a catalog writes reaches the page | `rem` stays the page's; a box property aimed at the document does nothing; the canvas colour and the scrollbars don't follow a catalog's `color-scheme`; state a vendor puts on the real `<html>` reaches every catalog that reads it |
| **A paint drawn in the build the registry holds when it arrives, its stylesheets scoped to its own surfaces** | Nothing on screen changes its look when an update moves the catalog; the next paint takes the new build on any canvas; no catalog's sheet styles another's | Each artifact sheet is read as text and adopted, not linked; a rule a sheet aims at the whole page reaches only its own surfaces |
| **Every request of a catalog load bounded** | A request nothing answers fails its slot, with Retry, instead of leaving it loading for good | A load through a very slow link can fail where waiting longer would have worked |
| **The render waits for nothing** | The shell paints at once, registry up or not | A fragment can show loading while its catalog arrives |
| **Placement by the stamp's `source`** | No component tree points into another surface; a slot and its fragment meet by name | The orchestrator must stamp every event |
| **Only what is stamped `1.0` drawn, `1.0` written on everything sent** | One wire, read and written one way, with no code serving two | An agent on an older version draws nothing; the orchestrator fails its slot before it reaches the canvas |
| **A renderer function call answered by the processor holding what it names, at once, beside the turn** | A call reads the surface as the person sees it, or as it's being built; its answer never waits on the turn or a press | An answer goes out on a stream of its own for every call |
| **An agent's call never the person's gesture** | No agent can open a page or do what needs a click without one | A function that needs a gesture can't be called by an agent at all |
| **Hold-and-swap, with a staging processor as the validator** | A broken or half-built paint never replaces a good one | A staged paint shows only when it's complete |
| **A composed turn goes progressive** | The layout lands before any app answers, and each slot fills in place | A failing app shows as a failed slot, not a held screen |
| **Stores outside React, read with `useSyncExternalStore`** | Non-React code (the runner, the network) writes state directly; React only reads | Two kinds of state to keep in mind |
| **A relay between the shell catalog and the answer on screen** | The catalog is built once at startup, and its handlers still reach whichever answer is on screen | A raise with nothing bound is dropped |
| **Side streams for presses and reports** | A press or a report never cancels your turn or touches the trail | Several streams per answer to track |
| **One resend under the same message id** | A request lost in transit is sent again without ever running twice | A request lost twice fails |
| **Navigation reads the page at the tap** | Any component is found, a vendor's React component, the basic catalog's custom element or a custom element inside another's open shadow root, with nothing of the shell's in the vendor's DOM | Each tap reads every element inside the surface's boundaries, through every open shadow root; it rests on the renderer hosting each component in an element that gives its node back, under web_core's `A2uiWebComponentElement` contract, and finds nothing inside a closed shadow root |
| **A screen copied only when you leave it, restored through the processor** | Nothing is copied for screens you never leave; a restored screen is fully live | A copy is taken just before a surface is destroyed, and must not be missed |
| **A real element as the fragment boundary, and nothing drawn** | Scoping, portals and the detector have an anchor; the page reads as one screen, not tiles | Separation comes from attribution and white space alone |
| **Questions declared, never inferred** | The shell holds no vendor component names; any design system can ask | An app that doesn't declare a question paints an ordinary surface |
| **A question drawn like any other paint** | No app can block a screen it shares; a question reads in its app's own design | A question stands out only by the progress line's words and the app's own pixels |
| **The fragment boundary contains what an app fixes** | An app's dialog covers its own slot alone; several can be open at once; nothing is clipped | Anything an app pins to the window, a toast in a corner say, is pinned to its slot instead; the basic catalog's `Modal`, in the page's top layer, isn't held |
| **One press at a time into a fragment** | A second click never sends a write twice | A click made while another runs is held back, and has to be made again |
| **Progress in the client's words** | Every sentence is computed from what the client holds, so it can't claim what didn't happen | The phrasing is the client's, not the app's |
| **A partial payload evaluated like the final one, never filed** | A streamed row lands sorted and live at once, through the one evaluator; the history holds only wiring that was accepted | Every row re-evaluates the whole view; a step during the stream finds nothing filed for it |
| **A sign-in window with `noopener`, its outcome polled** | The app's sign-in page gets no handle on the canvas; nothing passes between windows | The client can't see the window close or be blocked, so the slot waits until the sign-in ends, Cancel or the attempt expires, and polls once a second |
| **Sources remembered for the page load** | A second slot of an app just signed in loads with no window, as the press is made inside the click | A sign-in from another tab isn't known; its press opens a window the orchestrator closes as signed in |

## Known limits

- **A vendor's dialog can still declare `aria-modal`.** Its backdrop covers only its own slot, but a dialog that declares itself modal hides the rest of the canvas from assistive technology.
- **The basic catalog's `Modal` is modal to the page.** It opens in the page's top layer through `showModal()`, over every app and the shell, which it makes inert until it closes. The client takes it as the release has it, with no way to scope it to its slot ([finding 54](../../_dev/a2ui-findings.md); task-22.2 decision 6).
- **Test setup is shaped around Primer.** `setupTests.ts` shims exist because `github-catalog`'s Primer components need them under jsdom.
- **A message in a version the client doesn't speak is dropped.** A relayed message stamped anything but `1.0` is passed over with nothing said, and its slot is left as the rest of the answer leaves it.
- **A component's agent function call fails.** The client sends a `callAgentFunction` on as the release emits it, the orchestrator doesn't route it, and the call fails in the component at the release's own timeout.
- **A second catalog that doesn't load takes its surface down by the orchestrator's repaint.** The gate drops the batch that names it and reports it; the surface already on screen leaves when the orchestrator answers by failing the slot.
- **A loading catalog holds its whole answer.** The gate keeps order by holding everything the answer receives after a batch whose catalog is loading, so other apps' fragments wait behind it too, until the load lands or fails.
- **Through the tunnel, a reload loads every artifact again.** The tunnel adds its own `Cache-Control: no-cache,no-store` beside the orchestrator's immutable header, so the browser keeps no artifact across reloads there; within a page, each is loaded once.
- **A design system's own sheets aren't held to the read rule.** They read variables their components set inline through `style`, which a static scan can't see, so the read rule checks only a catalog's own sheets; the other rules check every sheet an artifact carries.
- **A component inside a closed shadow root isn't found.** A tap that names it lands on the nearest bound ancestor the index found, or on the fragment's boundary, and says nothing about it.
- **The step hold doesn't see inside a shadow root.** Its `MutationObserver` reports nothing from there, so a change inside a shadow root is absorbed only where it changes the size of one of the scroller's children.
- **A catalog's stylesheet doesn't reach inside its elements' shadow roots.** The loader adopts an artifact's stylesheets on the document; a custom property set on the frame does reach in, so a catalog whose elements draw in shadow roots carries their styles there.
- **jsdom applies no artifact stylesheet.** The tests' host records each stylesheet an artifact asks for and resolves; the cascade is the Playwright layer's.
- **Nothing is drawn where the renderer can't draw.** A child not yet arrived, an unknown component type and a child reference `@a2ui/react` can't resolve each draw nothing, and the rest of the fragment stands. The last two are reported only through the surface's `onError`, which the client writes to the browser console. A stand-in of the client's own waits on upstream's API for a host to draw its own ([a2ui-project/a2ui#2013](https://github.com/a2ui-project/a2ui/issues/2013)).
- **The merged view round-trips.** `shell:synthesis` rides back to the orchestrator in the client's data models, which the orchestrator ignores.
- **A request can be lost twice.** The resend covers one loss; a request lost on both tries fails with "The orchestrator did not answer."
- **A blocked sign-in window isn't seen.** With `noopener` the browser answers the same whether the window opened or not, so the waiting form stays until you press Cancel, or for eleven minutes, the attempt never having reached the orchestrator. The browser's own blocked-popup sign shows what happened.
- **Equal weights can squeeze a slot.** Three weighted slots on one row at about 870px give each a third, and the Planner doesn't know an app's minimum width.

## Trying it without a model

Start the client and open `?beat=<name>`; add `&instant` to skip the recorded pacing. A beat replays a recorded or hand-built session through the whole canvas, with no apps and no model. A beat's presses fire through the same handler the buttons call, answered from the beat itself. A replay starts once the loader's preload has settled, so its fragments land as recorded. A recorded beat names the build each paint was drawn in as the registry held it when the beat was recorded; a build the registry it replays over can't load is taken as the build that registry's table names for the catalog (`beats/recordedBuilds.ts`), and the recording is left as it is.

The catalogs still come from a registry. In dev that's the live orchestrator, with the apps' catalogs installed; without one, `pnpm --filter @a2uiverse/client preview:snapshot` builds the page against the preview's own origin and serves the registry snapshot there, as e2e does, on `http://localhost:4173`.

| Replay | What it shows |
| --- | --- |
| `?beat=9` | This guide's session: Linear, GitHub and CircleCI with the merged view |
| `?beat=trail` | Four answers on two branches: every mark of the rail, and the band on a past answer |
| `?beat=23`, `?beat=24` | A step back to a screen seen before (restored, no call), and to one never seen |
| `?beat=26` | Back past a new run: the runs list visited again, then the failing job left behind, every arrow named |
| `?beat=27` | Gmail, GitHub and Linear on one timeline: the root README's GIF |
| `?beat=19` to `?beat=25` | The trail's cases: a tab finishing in the background, an action in a past answer, Ask this again now, add and drop, closing a loading answer |
| `?beat=10` to `?beat=18` | Slow and failing apps: Retry, Include, a home source straggling or failing, too few answers |
| `?beat=4`, `?beat=6`, `?beat=7` | Two apps side by side with no merge, a question about A2UIVerse itself, a capability gap |

Recorded beats live in `apps/client/recordings/beats/`, taken through the orchestrator by `scripts/record-beats.ts`; hand-built ones in `src/beats/`. The client README lists them all. The tests replay them too: `tests/` replays every beat through the wiring, and the Playwright specs in `e2e/` take screenshots of where each one lands.

## Where the code is

| Concern | Where (`apps/client/src`) |
| --- | --- |
| The entry, catalogs | `canvas.tsx`, `catalogs/clientCatalogs.ts`, `catalogs/host.ts`, `catalogs/loader.ts`, `catalogs/buildTags.ts`, `catalogs/catalogGate.ts`, `catalogs/paintBuilds.ts`, `catalogs/CatalogContext.tsx`, `catalogs/catalogFrame.tsx`, `catalogs/markdown.ts`, `orchestratorApi.ts` |
| The page's wiring | `canvas/createCanvasWiring.ts`, `canvas/hostRelay.ts`, `canvas/CanvasApp.tsx` |
| One answer | `canvas/canvasRuntime.ts`, `canvas/canvasStore.ts`, `a2ui/surfaceErrors.ts` |
| Turns, staging, routing | `canvas/turn/canvasTurn.ts`, `canvas/turn/turnMessages.ts`, `a2ui/applyMessages.ts` |
| The layout's projections | `canvas/composition/roster.ts`, `canvas/composition/slotContent.tsx`, `canvas/composition/columnState.ts` |
| Sending, the stamp | `a2a/client.ts`, `a2a/messages.ts`, `a2a/streamUserMessage.ts`, `a2a/pageSession.ts`, `a2a/clock.ts` |
| Sign-in | `canvas/signIn.ts`, `orchestratorApi.ts` |
| The trail | `canvas/trail/trailStore.ts`, `canvas/trail/spine.ts`, `canvas/components/TrailChrome.tsx`, `canvas/components/TrailPreview.tsx` |
| The trusted page | `canvas/components/TrustedPageOverlay.tsx`, `canvas/trustedPage/` (its address, history, Store, App Library and Publish) |
| The header, the progress line | `canvas/components/QuestionHeader.tsx`, `canvas/components/CompactHead.tsx`, `canvas/turnProgress.ts`, `canvas/components/ProgressLine.tsx` |
| Navigation | `canvas/navigation/bindingIndex.ts`, `canvas/navigation/landing.ts`, `canvas/composition/FragmentBoundary.tsx` |
| The way back | `canvas/history/fragmentHistory.ts`, `canvas/history/paintCopy.ts`, `canvas/components/useStepHold.ts` |
| Isolation | `canvas/composition/FragmentBoundary.tsx` (its containment in `canvas/CanvasApp.css`), `canvas/composition/collisionDetector.ts` |
| The merged view | `canvas/synthesis/synthesisSession.ts`, `canvas/synthesis/bindingEvaluator.ts`, `canvas/synthesis/intake.ts` |
| Replays | `beats/`, `canvas/replayBeat.ts`, `canvas/replayTransport.ts`, `../recordings/beats/` |

## Words used in this guide

| Word | Meaning |
| --- | --- |
| **Canvas** | The client's UI: where you ask, and where every answer is drawn |
| **Answer** | One question's screen, with its own runtime, kept for the session. On the wire, an A2A context |
| **Live** | The newest question's answer |
| **Past answer** | Any older answer you go back to; still a working tab |
| **Trail** | Every answer of the session, drawn flat by time with its branches |
| **Runtime** | Everything one answer owns: store, processor, turn runner, synthesis session, history |
| **Shell** | A2UIVerse's own UI, drawn in Radix Themes |
| **Surface** | One A2UI screen: a component tree and its data model |
| **Layout** | `shell:main`, the orchestrator's surface holding the slots |
| **Slot** | A region of the layout for one app, or for the merged view |
| **Fragment** | One app's surface, mounted in its slot |
| **Fragment boundary** | The shell's `<div>` around a fragment, with the app's Provider inside |
| **Attribution** | The app's name above its slot, painted by the orchestrator |
| **Stamp** | The metadata on every relayed event: `source`, `role`, and `settled` at a stream's end |
| **Placement map** | Which surface fills which app's slot |
| **Roster** | Every source the layout reserved a slot for, in slot order, with its name |
| **Turn** | One request and the stream that answers it: an utterance or an action |
| **Side stream** | A stream beside the turn, for a press or a report |
| **Press** | The reader's Retry, Include or Try again |
| **Authority tile** | A slot's "Sign in to <App>" tile, painted by the orchestrator when the app needs a sign-in it can't meet; after the first one per app, the quiet "Not signed in · Sign in" line |
| **Sign-in attempt** | One sign-in window's attempt: an id the client makes, opened on the orchestrator's start route and polled until it ends |
| **Page session** | The id one page load names on every message, beside the person's local time and time zone; a reload is a new one |
| **Step** | A back or forward move in one app's slot |
| **Paint id** | An app's screens numbered in the order they arrived, the same on both sides |
| **Visit** | One entry in an app's history: the paint id you were on, in the order you went |
| **Hold-and-swap** | Build a paint off screen, then swap it in whole |
| **Staging processor** | The throwaway processor a staged turn builds its paint in |
| **Question** | A paint an app declares as asking you something it can't go on without: drawn like any other, said on the progress line, skipped by the way-back arrows |
| **Beat** | A recorded or hand-built session the canvas can replay |
| **Catalog artifact** | A catalog packed for runtime loading: its descriptor, its schema, one ES module, its stylesheets and fonts, served by the orchestrator |
| **Host-module interface** | The global object an artifact reads the page's React, A2UI runtime and zod from, and loads its stylesheets through |
| **Catalog loader** | What reads the registry's table and turns each artifact into a catalog the processors can use |
| **Catalog gate** | The holder in front of an answer's turn runner: a batch waits there while a catalog it needs loads |
| **Frame** | The mark and Provider a component is drawn in where its catalog differs from the one around it |
| **Renderer function call** | An agent's request that the renderer run one of its catalog's functions; answered on a stream beside the turn |
| **Stamp (of a message)** | The A2UI version a message names; the client reads and writes `1.0` alone |
| **Catalog table** | Each catalog id and where it comes from: the client itself, or an installed artifact |
| **Catalog load failure** | The client's report that a catalog couldn't load, which fails the app's slot with the `load` cause |
| **Registry snapshot** | The catalog table and the packed artifacts the tests and e2e load, generated from the apps repo at one pinned commit |
