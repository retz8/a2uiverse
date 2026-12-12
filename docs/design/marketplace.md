# Marketplace: how an app gets published, found and kept current

This guide explains the **marketplace**: the process where a vendor publishes an app so that any A2UIVerse can find it and install it by name alone, and the checks that keep an installed app in step with what its publisher ships next. It's written for a frontend engineer meeting A2UIVerse for the first time. It starts with the ideas, follows one app from its publisher's machine into a running A2UIVerse, then opens up the algorithms and data structures, and ends with the design decisions and where the code lives.

One example runs through the whole guide: **Shop A**, a mock camera dealer called Aperture & Co, published under the publisher name `a2uiverse-apps` and installed from the marketplace into an empty registry. It's a real publish: the live apps launched with `--publish` on 2026-11-29 into a marketplace holding them at card `0.2.0` on A2UI v0.9.1, installed from there into an empty registry, and every id, hash and line below is a real one. Where the guide reaches a state Shop A never showed, it borrows from **Linear**, which was pushed through the others in the marketplace's acceptance sitting. You can repeat all of it yourself (see [Trying it without a model](#trying-it-without-a-model)).

[`app-install.md`](app-install.md) is the chapter before this one: what a catalog artifact is, how Stellify packs it, and every check the orchestrator's **install** runs over a card and an artifact handed from disk. This guide assumes that and adds what comes after: who may publish what, how an app is checked before anyone sees it, how a registry installs it by id, and what "update" means when a catalog id is a version. [`trusted-page.md`](trusted-page.md) is the chapter after: the Store, the App Library and Publish, the page where a person finds and looks after apps, and where a publisher who uses A2UIVerse publishes them.

## Problem it solves

After `app-install.md`, an operator can install an app on their own machine: pack the catalog, point at the agent's card, done. That's a workshop, not an ecosystem. For a stranger's app to reach a stranger's canvas, three more things have to hold:

1. **Someone other than the operator puts the app somewhere, and no one else can replace it there.** A2UIVerse knows an app by its **app id** (`shop-a`) and its catalogs by their **catalog ids**. If anyone could publish anything under `shop-a`, or hand a new build for the catalog Shop A paints in, installing by name would mean nothing.
2. **The app is checked before it's listed, by behaviour as well as by files.** The install gate proves everything the files can prove and nothing about what the agent does: whether it answers, whether its first screen is in the catalog it declares, whether it paints a password box. Install can't run the agent — it isn't the operator's. Something at publish has to.
3. **"Update" has to mean something.** A2UI versions a catalog by its id and nothing else: `…/catalogs/v1.0/catalog.json` is the whole version. Yet a publisher fixes a colour, adds a component, changes what the agent asks for at sign-in, and the installed copy is silently behind. And the card lives at the agent's URL, so it changes with no one told: there are three copies of it — live, in the marketplace, in each registry — and only the live one says what the agent does now.

A2UIVerse answers with one more local process and a handful of rules:

- The **marketplace** (port 10002) keeps the **index** of published apps — each one's card, with its skills embedded so words can find it — hosts their catalog artifacts, and runs the **publish step**.
- A **publisher** is a name plus a secret. An app id and a catalog id belong to the publisher who first published them.
- **Publish** runs the registry's install gate over the artifacts, then a **smoke test**: one real request to the agent, judged like the hub would judge a paint. What the agent painted is kept as the listing's **preview**.
- **Install by id** is the registry's ordinary install with the card URL and the files resolved through the marketplace; the record remembers it came from there.
- The orchestrator computes each installed app's **update state** by reading three things — its record, the index entry, the live card — and installs a newer build of a catalog by itself when nothing else changed.

```mermaid
flowchart LR
    subgraph pub["The publisher's machine"]
        AG["Shop A's agent<br/>serves its card"]
        ST["Stellify<br/>claim · pack · preview · publish"]
    end
    subgraph mk["The marketplace :10002"]
        LG["publishers.json<br/>who owns what"]
        IX["index<br/>one entry per app, embedded"]
        AR["artifacts/<br/>the registry's layout"]
    end
    subgraph orch["The orchestrator :10001"]
        RG["registry<br/>install by id"]
        UC["update check"]
    end
    ST -->|"claim"| LG
    ST -->|"publish: card URL + packed folders"| IX
    IX -.->|"smoke test: one A2A request"| AG
    IX --> AR
    RG -->|"entry, descriptor,<br/>the files it lacks"| mk
    RG -->|"the live card"| AG
    UC -->|"entry + live card"| mk
    UC -.->|"report: ahead of the Store"| IX
```

## Seven ideas to hold on to

### 1. A publisher is a name plus a secret

Before publishing anything, a publisher **claims** a name against the marketplace they'll publish to. The marketplace mints a **token** — 32 random bytes, spelled base64url — returns it exactly once, and stores only its SHA-256. Stellify keeps the token with the marketplace's address in the publisher's home directory, never in a checkout:

```bash
stellify claim a2uiverse-apps --marketplace http://localhost:10002
#   claimed a2uiverse-apps at http://localhost:10002 · token kept in ~/.config/stellify/publisher.json
```

From then on every publish carries that token as a bearer token, and the marketplace writes down what the publisher owns in its **ledger**, `publishers.json`:

```jsonc
// STATE_DIR/publishers.json, after the roster was published (the hash elided)
{
  "publishers": [
    {
      "name": "a2uiverse-apps",
      "tokenHash": "sha256-…",
      "claimedAt": "2026-10-25T07:57:16.168Z",
      "apps": ["shop-a", "shop-b", "calendar", "gmail", "circleci", "github", "linear"],
      "catalogs": [
        "https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-a/shop-a-catalog/catalogs/v0.9.1/catalog.json",
        "https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-a/shop-a-catalog/catalogs/v1.0/catalog.json"
        // …one per catalog this publisher first published an artifact for
      ]
    }
  ]
}
```

Two rules follow from the ledger, and they're the whole protection between publishers:

- **An app id belongs to the publisher who first published it.** Another publisher's publish of `shop-a` is refused before the marketplace fetches anything, and so is their unpublish.
- **A catalog id belongs to the publisher who first published an artifact for it**, and the marketplace keeps **one row per catalog id**. Another publisher's app naming Shop A's catalog on its card is refused whether or not it hands an artifact. The owner moves the row through any of their apps' publishes, and every app of theirs naming the id follows.

Who a publisher *is* isn't verified: that `a2uiverse-apps` is who it says is no more checked than a username. A lost token is a lost name — there's no recovery, only a new claim of a new name.

### 2. Index entry: one per app id

The marketplace serves one **entry** per published app, and lists them all in `index.json`. Here is Shop A's, as its latest publish left it:

```jsonc
// GET /apps/shop-a/entry.json (the card trimmed)
{
  "appId": "shop-a",
  "publisher": "a2uiverse-apps",
  "cardUrl": "http://localhost:12001/.well-known/agent-card.json",
  "card": {
    "name": "Shop A",
    "description": "Aperture & Co, a boutique camera dealer stocking hand-picked bodies with condition notes and staff ratings.",
    "supportedInterfaces": [{"url": "http://localhost:12001", "protocolBinding": "JSONRPC", "protocolVersion": "1.0"}, "…"],
    "version": "0.3.0",
    "capabilities": {"extensions": [{"uri": "https://a2ui.org/a2a-extension/a2ui/v1.0",
      "params": {"supportedCatalogIds": ["https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-a/shop-a-catalog/catalogs/v1.0/catalog.json"]}, "…": "…"}]},
    "skills": [{"id": "browse-cameras", "name": "Browse cameras", "examples": ["What cameras do you have?", "…"]}, {"id": "store-policy", "…": "…"}],
    "…": "the rest of the card, as its agent served it"
  },
  "catalogs": {
    "https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-a/shop-a-catalog/catalogs/v1.0/catalog.json": "sha256-Pb8tPxTq5aFJZgN6b4zAEHks1CF7qEjrWO2MiFImzbs"
  },
  "versions": ["0.1.0", "0.2.0", "0.3.0"],
  "publishedAt": "2026-11-29T05:10:08.692Z",
  "retired": ["https://github.com/retz8/a2uiverse-apps/blob/main/mocks/shop-a/shop-a-catalog/catalogs/v0.9.1/catalog.json"]
}
```

| Field | What it holds |
| --- | --- |
| `card` | The agent card as the marketplace fetched it at publish, as its agent served it, in the shape of the A2A version it was written in. The entry's contract requires nothing of it: a field is reached through the card's one reading ([`card.md`](card.md)) |
| `catalogs` | Catalog id → artifact id: which **build** of each catalog this app is published with |
| `versions` | Every card version this app id has published, in order; the last is the published version, the app's version |
| `retired` | Catalog ids this app once published and its card no longer names |
| `aheadOfStore` | Present only when the live card declares something the Store lacks (idea 7) |

Beside the entry sits the app's **preview**, `apps/shop-a/preview.json`, and under `artifacts/<artifactId>/` the catalog's files, in exactly the layout the orchestrator's registry serves: `artifact.json`, `index.js`, `catalog.json`, `dist/theme.css`. An install from the marketplace reads the same shapes it would read from its own disk.

### 3. Versions, at two levels

A2UI has one version for a catalog: its id. A2UIVerse keeps that and adds a level underneath:

```
catalog id      https://…/shop-a-catalog/catalogs/v1.0/catalog.json        the catalog's only version
  └ build       sha256-Pb8tPxTq…                                           one artifact for that id
card version    0.3.0                                                       the agent's version, on the card
```

- **A build is an artifact for a held id.** Shop A's publisher packed its catalog again, got a new artifact id, and published it under the same catalog id: the build above. The marketplace accepts the new build only when its schema is an **additive evolution** of the one held — nothing removed, no type changed, no constraint tightened. Removing a component is not a new build; it's a new catalog id. (The descriptor's `package.version`, `0.4.0` here, is shown and never enforced.)
- **The card's `version` is the agent's version.** A publish that changes the card must carry a version this app id has never published. Two cards are the same card when they are equal as read, how the agent is reached set aside: its interfaces and its signatures. A publish at a version already published must hand the same card, and builds may still move; the entry then stores the live card as served. A version published before and moved past is refused.
- **An app's version, as the index and a registry see it,** is the card's version plus each catalog id at its build. That's what the update check compares.

Retirement has no verb. The publisher's duty is A2UI's migration rule: keep the agent painting in every catalog id it has published while the hub advertises it. When they publish a card that no longer names an id, that **retires the line** for the app — the marketplace records it under `retired`, and the row goes once no published app names the id.

### 4. Smoke test: the agent is asked its first screen

At publish the marketplace sends the agent one real A2A request, built the way the orchestrator will build them after install:

- It advertises exactly the **entitlement** the app will have — the basic catalog and its declared catalog ids, one list under `1.0` — as the message's `a2uiRendererCapabilities`, as the orchestrator will advertise it after install.
- Its words are the card's own: **the first skill's first example**, else "Hello! Show me what you can do.". Shop A was asked _"What cameras do you have?"_.
- It waits for the task to end (60 seconds by default) and collects every A2UI message its messages carried.

Then it judges the answer as the hub judges a paint: the answer ended, and not as failed, canceled or rejected; every message is **stamped `1.0`**; the answer **creates a surface**; every surface's catalog id is **inside the entitlement**; each surface's tree **validates against its catalog's schema**; and **no credential input** is painted. The paint is stored as the listing's preview, **settled** as the check judged it: each surface's component updates collapsed into one, holding each component's last copy drawn from `root`, every other message as sent:

```jsonc
// GET /apps/shop-a/preview.json (trimmed)
{
  "appId": "shop-a",
  "version": "0.3.0",
  "words": "What cameras do you have?",
  "messages": [
    {"version": "1.0", "createSurface": {"surfaceId": "list", "catalogId": "https://…/shop-a-catalog/catalogs/v1.0/catalog.json", "sendDataModel": true}},
    {"version": "1.0", "updateDataModel": {"path": "/", "surfaceId": "list", "value": {"items": []}}},
    "…four more updateDataModel messages, the list growing as the agent streamed it…",
    {"version": "1.0", "updateDataModel": {"path": "/", "surfaceId": "list", "value": {"items": [
      {"price": 1899, "name": "Lumen Z6", "id": "lumen-z6", "rating": 4.4},
      {"price": 3299, "name": "Kestrel R5", "id": "kestrel-r5", "rating": 4.9},
      {"price": 1449, "name": "Lumen X100", "id": "lumen-x100", "rating": 4.8},
      {"price": 2199, "name": "Verity A7", "id": "verity-a7", "rating": 4.6}]}}},
    {"updateComponents": {"surfaceId": "list", "components": [{"id": "root", "child": "body", "component": "Card"}, "…"]}, "version": "1.0"}
  ],
  "capturedBy": "marketplace",
  "capturedAt": "2026-11-29T05:10:08.672Z"
}
```

It's plain A2UI, kept so the Store can draw it through the client's ordinary loader. No render and no screenshot happen at publish. The Store draws it one message at a time, so what it draws is what was judged: an agent that streams its tree, a half-written copy of a component before the whole one, is stored as its tree stood when the answer ended, not as the stream that brought it.

**An agent that needs sign-in** can't be tried this way: the marketplace holds no credential, and never will. So its publish is in two halves. The marketplace still sends the request, with no credential, and the agent passes by answering as the contract says — a refusal for sign-in, **HTTP 401** or the gRPC status `UNAUTHENTICATED`, or a task in `TASK_STATE_AUTH_REQUIRED`, `auth-required` from an agent on A2A 0.3, naming a scheme its card declares, in A2A 1.0's requirement shape or A2A 0.3's. The paint comes from the publisher instead: `stellify preview` runs the same smoke test on their machine, against their running agent, with a credential they supply in `STELLIFY_CREDENTIAL`, and writes a preview document marked `capturedBy: "publisher"`. Publish sends it beside the artifacts, and the marketplace checks it exactly as it checks a live paint — entitlement, schema, credential bar — and stores the paint as the check settled it, so a file from a Stellify older than the settling is stored settled too. The previews of the six apps that ask sign-in were captured this way, Shop B's with its key among them; Shop A's, which needs no sign-in, by the marketplace itself.

### 5. Install by id: the same install, resolved through the marketplace

The orchestrator's install takes a card URL and packed folders, or **the app id alone**:

```bash
pnpm --filter @a2uiverse/orchestrator registry install shop-a
# installed shop-a · card 0.3.0 · catalog sha256-Pb8tPxTq…
```

With the id alone the registry reads Shop A's entry from the marketplace, fetches the **live card** from the URL the entry names, reads each artifact's descriptor from the marketplace and fetches **only the files it doesn't already hold** — a file whose hash a held artifact lists is copied from disk. Then the ordinary install core runs: the same gate, the same coverage check, the same record, with one more field:

```jsonc
// registry.json, Shop A's record (the card trimmed)
{
  "id": "shop-a",
  "cardUrl": "http://localhost:12001/.well-known/agent-card.json",
  "card": {"name": "Shop A", "supportedInterfaces": [{"url": "http://localhost:12001", "protocolBinding": "JSONRPC", "protocolVersion": "1.0"}, "…"], "version": "0.3.0", "…": "…"},
  "catalogs": {"https://…/shop-a-catalog/catalogs/v1.0/catalog.json": "sha256-Pb8tPxTq5aFJZgN6b4zAEHks1CF7qEjrWO2MiFImzbs"},
  "entitlement": ["https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json", "https://…/shop-a-catalog/catalogs/v1.0/catalog.json"],
  "installedAt": "…",
  "source": "marketplace"
}
```

`source` says where the last install came by: `marketplace`, or `local` for a pack handed from disk. Only an app from the marketplace is ever moved by the index (idea 6). Install from the marketplace of an app already installed is the update: the same install-over as today, so composition over an app installed this way is unchanged from one installed by hand.

### 6. Update state: computed by the orchestrator from three things

Nothing pushes updates. The orchestrator **computes** each installed app's state whenever asked and at its boot, from the installed record, the marketplace's entry and the live card it fetches right then. There are eight states, decided in this order, the first that matches:

| State | When | Shop A or Linear showed it as |
| --- | --- | --- |
| `unknown` | the marketplace couldn't be reached, or its entry didn't parse | `shop-a  unknown  0.1.0` with the marketplace stopped |
| `not-published` | the marketplace answers 404 | `shop-b  not published  0.1.0` after `stellify unpublish shop-b` |
| `ahead-of-store` | the live card declares a catalog or a version the entry lacks | `shop-a  ahead of the Store  0.1.0  the Store lacks catalog …/v2/catalog.json and version 0.2.0` |
| `update-required` | a catalog id installed is no longer on the published card | `shop-a  update required  0.2.0 → 0.3.0  retired …/v0.9.1/catalog.json` |
| `major-update` | the published card names a catalog id the installed one doesn't, the installed ones kept | `shop-a  major update  0.1.0 → 0.2.0  new catalog …/v2/catalog.json` |
| `card-update` | the version moved with no id added or dropped; what it newly asks is read from `securityRequirements` | `linear  card update  0.1.0 → 0.2.0  asks signIn: issues.write` |
| `newer-build` | only a build moved | `linear  newer build  0.1.0  catalog …/linear-catalog/catalogs/v1.0/catalog.json sha256-JvcQSoor… → sha256-zJbZyJNl…` |
| `up-to-date` | nothing differs | `shop-a  up to date  0.1.0` |

One state installs itself. A **newer build** of a held catalog, the card unchanged, is the publisher fixing their own code under the same contract, so the orchestrator installs it over at once — at boot before the client preloads, and whenever the check runs — journaled as `automatic`. It touches only apps whose `source` is `marketplace`, and never when the row's move would carry along an app installed from a local pack; that move is the person's, by an install by id, which carries the followers and names them. Every other state — a new catalog, a changed card, a retired line — is reported and waits for the person: the App Library shows each in plain words with its Update ([`trusted-page.md`](trusted-page.md#update-states-shop-b-never-showed)), and `registry updates` prints them.

### 7. Ahead of the Store: the live card is the only one that's true

The card exists in three copies: at the agent's URL, in the marketplace's entry, in each registry's record. Only the live one says what the agent does now, and it changes with no one told — a publisher restarts their agent with a new catalog id, or a new version asking a new scope, and hasn't published yet. A2UIVerse detects this from the live card and names it; it never prevents it.

An app is **ahead of the Store** when its live card names a catalog id the entry has no artifact for, or carries a version not among the published ones. Three parties see it:

- **The marketplace** refetches every published card at its own boot and sets the entry's `aheadOfStore` flag when it sees drift (`shop-a is ahead of the Store: catalogs …/v2/catalog.json and version 0.2.0`), clears it when the card is back in line (`shop-a is no longer ahead of the Store: its live card is covered`), and leaves it when the card can't be fetched.
- **The orchestrator** sees it from the live card in the update check and **reports** it — the app id and nothing else. The marketplace treats the report as a nudge: it refetches the card itself and sets its flag only when it sees the drift too. An install by id of such an app is refused in words that say the Store is behind, never that the app is broken. Publish's listings run the same test over each of the publisher's own apps, so the notice shows the first time Publish is opened, installed anywhere or not.
- **Stellify** tells the publisher at their next contact, on every verb, from the flag on their own entries: `notice: shop-a is ahead of the Store: its card declares catalog …/v2/catalog.json the Store has no artifact for, and version 0.2.0 the Store does not know; publish it`.

## One app, publish to install

```mermaid
flowchart TD
    C["1. Claim a name, once<br/>stellify claim"] --> P["2. Pack the catalog<br/>stellify pack"]
    P --> PB["3. Publish: the live card fetched,<br/>the gate, the smoke test, the commit"]
    PB --> S["4. Found: the index searched by words"]
    S --> I["5. Install by id: entry, live card,<br/>only the files the registry lacks"]
    I --> Q["6. A question composes Shop A,<br/>exactly as a local install would"]
    Q --> U["7. The update check: up to date,<br/>until the publisher ships again"]
```

This is Shop A's publish in the launch of 2026-11-29, which took it from card `0.2.0` on A2UI v0.9.1 to card `0.3.0` on v1.0, and its install by id into an empty registry. [The entry above](#2-index-entry-one-per-app-id) is what that publish left.

**1. The publisher claims a name.** Once per marketplace. In the launch of 2026-10-25 the launcher did it for the roster — `dev:agents — claimed a2uiverse-apps at http://localhost:10002` — and the marketplace's log said `claimed a2uiverse-apps`. The token went into the launcher's own publisher file; a person's would go into `~/.config/stellify/publisher.json`.

**2. The publisher packs the catalog**, as in `app-install.md`: in `shop-a-catalog`, `pnpm build` then `stellify pack`, which writes `dist/artifact/` — the descriptor over `catalog.json`, `dist/theme.css` and `index.js`, whose id is `sha256-Pb8tPxTq…`.

**3. Publish.** With Shop A's agent running on port 12001:

```bash
stellify publish shop-a http://localhost:12001/.well-known/agent-card.json ../shop-a-catalog/dist/artifact
# republished shop-a · card 0.2.0 → 0.3.0 · catalog …/v0.9.1/catalog.json gone · catalog …/v1.0/catalog.json new at sha256-Pb8tPxTq…
```

Stellify posts `{appId, cardUrl, catalogs: [{files}]}` to `POST /publish` with the token — the same body the registry's install takes, each file as base64. The marketplace, in order:

1. Looks up the publisher by the token's hash; refuses 401 when none matches.
2. Checks **who owns `shop-a`**: `a2uiverse-apps`, the token's own publisher, so on. Another publisher's token would be refused here, alone, before anything is fetched.
3. **Fetches the live card** from the URL given (10 seconds), reads it through the card's one reading, reads its A2UI declaration for v1.0, and requires on it a `version`, a `description` and an interface the platform speaks.
4. Reads the catalog ids the card declares and checks **who owns each**. Shop A's v1.0 id is unclaimed, so on.
5. Runs the **static gate** over the artifact — descriptor, every file at its hash, host interface `0.18.0-v1.0`, the schema an A2UI v1.0 catalog document under its own id — and checks **coverage both ways**: every declared id handed, public, or already held by the marketplace for this publisher at a build packed for `0.18.0-v1.0`; every artifact handed for a declared id.
6. Applies the **version rule**: `0.3.0` is a version `shop-a` has never published, so the changed card may land.
7. Applies the **preview rule**: Shop A's card requires no sign-in, so no preview may be handed — the marketplace will capture it.
8. Runs the **smoke test**: one request, _"What cameras do you have?"_, advertising `[basic, shop-a's catalog]`. The agent answers with the `list` surface above and completes. Every check over the paint passes.
9. **Commits**: the artifact written under its id; the ledger gaining Shop A's v1.0 catalog id for `a2uiverse-apps`; the v0.9.1 id, which the card no longer names, retired for `shop-a`; the entry and the preview written; the card **embedded** for search; `index.json` regenerated.

It answers with the summary line and the **notes** the commit produced — here `catalog "…/shop-a-catalog/catalogs/v1.0/catalog.json" is now a2uiverse-apps's` and `catalog "…/shop-a-catalog/catalogs/v0.9.1/catalog.json" retired for shop-a`. Stellify prints each under the summary as `note: …`, word for word. The marketplace's log has two lines for it, each opening with its instant as `Date#toISOString` writes it: `the hello-fragment smoke test of shop-a took <n> ms: ended TASK_STATE_COMPLETED` once the smoke request settles, then `republished shop-a · card 0.2.0 → 0.3.0 · catalog …/v0.9.1/catalog.json gone · catalog …/v1.0/catalog.json new at sha256-Pb8tPxTq… (by a2uiverse-apps)`.

Every finding after step 4 is collected and answered together, as install answers, so a publisher sees everything to fix in one go; a refusal prints `refused shop-a:` and each finding indented, and exits 1.

**4. Found.** The index is searchable by words, ranked the way the Router ranks installed apps:

```bash
pnpm --filter @a2uiverse/marketplace marketplace search "camera prices"
# shop-b  Shop B  0.408
# shop-a  Shop A  0.399
```

The apps that match come back with their scores, an app the words name first. The Store calls this route through the orchestrator ([`trusted-page.md`](trusted-page.md#search-and-the-lists-the-store-holds)), and so does the Planner's search ([Store loop](#store-loop-the-planners-search) below).

**5. Install by id.** From any machine running an orchestrator pointed at this marketplace:

```bash
pnpm --filter @a2uiverse/orchestrator registry install shop-a
# installed shop-a · card 0.3.0 · catalog sha256-Pb8tPxTq…
```

The command posts `{appId: "shop-a"}` and nothing else to `POST /registry/install` with the write token. The registry reads the entry, fetches the live card from `http://localhost:12001/.well-known/agent-card.json`, finds no drift between the two, fetches the artifact's descriptor and then each of its three files — none held yet in an empty registry — and runs the install core with `source: "marketplace"`. The journal gets its line:

```json
{"kind":"registry","at":"2026-11-29T05:10:08.917Z","operation":"install","appId":"shop-a","cardUrl":"http://localhost:12001/.well-known/agent-card.json","catalogs":[{"catalogId":"https://…/shop-a-catalog/catalogs/v1.0/catalog.json","artifact":"sha256-Pb8tPxTq5aFJZgN6b4zAEHks1CF7qEjrWO2MiFImzbs"}],"outcome":"installed","source":"marketplace","by":"token"}
```

Every byte of the artifact in the registry is identical to the marketplace's: the same hash tree, checked at both ends.

**6. Composed.** _"Compare camera prices at Shop A and Shop B."_ dispatches to Shop A and Shop B, each paints in its own catalog, and the merged view joins them — Lumen Z6 Shop A's alone, Orbit GM3 Shop B's alone, the rest matched across both. Nothing about composition knows where an app was installed from; that's the phase's invariant, and the sitting checked it on all three compositions.

**7. Kept current.** `registry updates` runs the check and prints `shop-a  up to date  0.3.0`. The next time the publisher ships, the line changes — the states and what moves by itself are idea 6, and [Update check](#update-check-eight-states-one-operation) below has the algorithm.

## Inside the machinery

### Claim, token and the ledger

`apps/marketplace/src/marketplace.ts` (`claim`, `publisherOf`) and `store.ts`.

- **The name** has the app id's grammar: lowercase letters, digits and hyphens, starting with a letter, `shell` reserved. A taken name answers `409`; one the grammar refuses, `422`.
- **The token** is minted with Web Crypto (`mintPublisherToken` in the sdk): 32 random bytes, base64url, no padding, so it's 43 characters and safe in a header. The marketplace stores `hashPublisherToken(token)` — SHA-256 in the artifact hashes' `sha256-<base64>` form — and never the token.
- **Checking a token** hashes what was presented and compares it against every publisher's hash with `timingSafeEqual`, so a wrong token costs the same time as a right one. The guard on `publish` and `unpublish` answers `401` when no publisher matches.
- **The ledger**, `publishers.json`, is written owner-only (`0600`), whole, through a temporary file and a rename. It holds, per publisher, the `apps` and `catalogs` they first published, and `unpublished`: for each app id they've taken down, the versions it published and its last card, so a later publish of that id still obeys the version rule ([Unpublish](#unpublish-the-names-stay) below).

Owner-only is checked at three points in a publish, each answering `403` with one finding and nothing else: the app id before the card is fetched; each catalog id the card declares after it's read; each catalog id an artifact was handed for after the gate. The ledger's owner of a catalog id is whoever first published an artifact for it, which is why a publish can be refused for a catalog id the card names even when no artifact was handed.

### Publish, in order

`Marketplace.#publish`. The order matters, because two kinds of answer come out of it:

```mermaid
flowchart TD
    T["token → publisher"] -->|"none"| R401["401"]
    T --> O1{"app id owned by another?"}
    O1 -->|"yes"| R403["403: one finding alone"]
    O1 -->|"no"| F["fetch the live card, and read it"]
    F -->|"does not read"| R422
    F --> O2{"a declared or handed catalog id<br/>owned by another?"}
    O2 -->|"yes"| R403
    O2 -->|"no"| CK["collect findings: gate · coverage ·<br/>additive evolution · version rule · preview rule"]
    CK -->|"any"| R422["422: every finding"]
    CK -->|"none"| SM["smoke test"]
    SM -->|"findings"| R422
    SM -->|"passes"| CM["commit"]
```

**Forbidden answers alone.** Another publisher's name is a question of ownership, not of the app's quality; the publisher gets that one line and no more.

**A card that doesn't read answers alone too.** The fetched card goes through the card's one reading (`readCard` in the card package, `packages/card`), and one that doesn't read answers `422` with one finding, `the card at <card URL> could not be read:` followed by the A2A SDK's own message. A thing that is not a card reads `not an agent card`, or `not an agent card: no name`. Nothing else runs, and no smoke request is sent.

**A signed card is checked as it is fetched.** The fetch is the card package's, and it checks a card that carries signatures against the key set its signature names on the card URL's own origin ([`card.md`](card.md#checking-a-signed-card)). One that does not pass answers `422` alone too, `the card at <card URL> could not be confirmed:` and why, with nothing else run and no smoke request sent. One that passes is published as any card is, the pass a note on the answer: `the card's signature passed: key "…" (ES256) in the key set at …`. At the drift check a refused card is one the marketplace could not take: the flag stays as it was and the listing as published.

**A card on another A2UI version answers alone.** Right after the card reads, and before who owns its catalog ids is checked, a card whose A2UI entries are all for versions other than v1.0 is refused with one finding, in the words the sdk's card read writes: `the card declares A2UI v0.8 and v0.9, which A2UIVerse no longer supports: A2UIVerse speaks A2UI v1.0`. A card declaring only a newer version reads `the card declares A2UI v1.1, which is newer than this A2UIVerse supports: A2UIVerse speaks A2UI v1.0`, and one declaring an older and a newer one names the newer: `the card declares A2UI v0.9 and v1.1, not v1.0: v1.1 is newer than this A2UIVerse supports, and A2UIVerse speaks A2UI v1.0`. Nothing else is judged and nothing is sent to the agent. The registry prints the same line when it refuses the app at install. A card with no A2UI entry, as upstream's Node restaurant finder serves, declares nothing and is published on the basic catalog.

**Everything else is collected**, in this order, and answered as one `422` list:

1. The card's own facts: a `version`, a `description`, an interface the platform speaks, and a v1.0 declaration that reads — its params flat, never keyed under a version, and valid against v1.0's `agent_capabilities.json`. A card listing none says what it lists and what the platform speaks (`the card lists no interface A2UIVerse speaks: it lists ACME-RPC at A2A 1.0; A2UIVerse speaks JSONRPC, HTTP+JSON and GRPC at A2A 0.3 and 1.x`), or `the card lists no interface` when it lists none at all, and nothing is sent to the agent.
2. The static gate over each handed artifact — the sdk's `gateArtifact`, the same function the registry's install runs, so both refuse the same files for the same reasons.
3. No two artifacts for one id; none for the basic or the shell catalog, which the client provides.
4. Coverage both ways — `checkCoverage(declared, handed, public ∪ ownedHeld)`. The third set is what makes a card-only publish possible: a catalog id the marketplace already holds a row for, owned by this publisher, counts as covered. A publish that changes the card alone hands nothing, and its note says `catalog "…": the held build counts as covered`. A held row covers only when its build is packed for a host-module interface the platform supplies. One packed for another, as every row packed before the runtime moved to 0.18.0 is, is a finding of its own when no artifact is handed for its id: `the card declares catalog "…" but no artifact for it was handed, and the build the marketplace holds for it is packed for host interface "0.17.0-v1.0", while the platform supplies "0.18.0-v1.0"`. Nothing held is rewritten or removed for it.
5. For each handed artifact whose id already has a row at another build, `checkAdditiveEvolution(heldSchema, newSchema)` ([below](#additive-evolution-what-a-build-may-change)).
6. The version rule against this app id's history — its entry, or its `unpublished` record when it has none: at the last published version, the card must be the same card as read, its interfaces and signatures set aside (`sameCard` in the card package; otherwise `the card changed, but version "0.1.0" is already published: …`); a version in `versions` but not the last, refused (`version "0.1.0" was published before and moved past: …`); a new version, accepted.
7. The preview rule: a card that requires sign-in — an OR of ANDs in its sign-in requirements, every alternative non-empty — must hand a preview, captured by the publisher, for this app id, at this card version; a card that doesn't must hand none.

**The smoke test** then runs ([below](#smoke-test-one-request-judged-like-a-paint)). For an open app the paint `checkPaint` hands back becomes the preview; for a sign-in app the handed preview is checked with `checkPaint` and stored as it hands it back, while the live answer is checked with `checkSignInAnswer`.

**The commit** writes in an order that leaves the marketplace consistent at every step: the card embedded first; each artifact written under its id (skipped if already there); the ledger updated; each catalog row resolved — the handed build, or the held build; every other entry of this publisher naming a moved id pointed at the new build (`catalog "…" moved to a new build, followed by: linear-admin`); the lines retired computed with the sdk's `retiredLines(previousIds, nowIds)` and noted (`catalog "…/v0.9.1/catalog.json" retired for shop-a`); the entry assembled — its `card` the live card as served, `versions` extended when the version is new — and written, then the followers' entries, the preview, the ledger; `index.json` regenerated; every artifact no entry names any more removed.

**The summary** (`publishSummary`) is a diff of the old entry and the new, joined by `·`: `published` or `republished`, the card version (`0.1.0 → 0.2.0` when it moved), each catalog's build (`old → new` when it moved, `<id> new at <build>`, `<id> gone`), or `basic catalog` for a card declaring none.

### Smoke test: one request, judged like a paint

Two pieces: a **transport** that sends the request and reports what it saw, and the sdk's **checks** that judge it. Stellify's `preview` runs the same transport and the same checks; the judgement between the two is each caller's, in its own words.

**The transport** lives once, in a workspace package of its own that the marketplace and Stellify share (`packages/smoke-transport`, which also holds the dial the orchestrator's dispatch uses). Its runner (`src/smokeRunner.ts`) is handed the card read and sends through the dial, which walks the interfaces the platform speaks in the card's order, JSON-RPC, HTTP+JSON or gRPC on A2A 0.3 or 1.x, and moves to the next only from one never reached, opening a connection given 10 s for each ([`card.md`](card.md) has the walk). It sends one streaming message: a text part with the words, `a2uiRendererCapabilities` set to the entitlement as one list under `1.0`, and the A2UI extension's v1.0 URI activated, as the orchestrator activates it. It can carry a credential header; Stellify gives it one, and the marketplace never does. It reads the stream until the body ends and reports one of five things, each but the last two beside the interface the request went to and each one passed over before it:

| Observation | When |
| --- | --- |
| `unauthorized` | the agent refused the request for sign-in: HTTP 401, or `UNAUTHENTICATED` on gRPC |
| `ended` with a state | the task reached auth-required, or the stream closed after a `message`, or with its task's last state terminal (completed, failed, canceled, rejected) or interrupted (input-required, auth-required) — with every A2UI message its messages carried, the text of the message it ended on, and its auth-required data part when it had one |
| `unfinished` | the stream closed any other way, with the last state it carried, or none when it carried nothing |
| `unreached` | the walk reached no interface the card lists, with each one it tried |
| `error` | the request failed once sent, 60 seconds passed, or the card lists no interface the platform speaks |

An answer ends by its task's state, as a dispatch does in the orchestrator, and `final`, A2A 0.3's mark on a status update, is not read. Two cases follow. A status update marked `final` while its task is still working ends nothing, and a stream that closes after it never finished. A stream that closes on auth-required, set by an update not marked `final`, has ended asking to sign in. An answer that reaches auth-required has ended when the state arrives, whether or not the agent closes its stream: A2A 1.0 asks an agent that waits for a credential to keep it open, so the runner stops reading there and leaves the stream. An agent that holds its stream open after any other last event runs into the 60 seconds. A2UI is read from the answer's messages and never from an artifact, one message or a list in a part, bare or still wrapped by an A2A 0.3 layer, whatever the part is marked with ([`a2ui-on-a2a.md`](a2ui-on-a2a.md)). The observation spells a state in lowercase, A2A 0.3's name for it, as in `auth-required`, for an agent on either A2A version.

A card the A2A SDK's reader refuses never reaches the transport: publish and `preview` answer with the one finding above, in the SDK's own words. For a card written for A2A 0.3 that is a card with no `capabilities`, `defaultInputModes`, `defaultOutputModes` or `skills`, a skill with no `tags`, a sign-in scheme of an unknown `type`, or an OAuth scheme that names no flow.

**The judgement** differs by the card. Each interface passed over is a note on an accepted publish, `GRPC at A2A 1.0 (grpc.shop-b.example:443) was not reached: no connection could be opened; the request went to JSONRPC at A2A 0.3`, and `unreached` is one finding in place of the smoke request's, naming each interface tried and why. For an **open app**: `unauthorized` is a finding (`the agent answered 401, but its card requires no sign-in`, `UNAUTHENTICATED` in place of 401 on gRPC), `unfinished` and `error` are findings, `ended` as failed, canceled or rejected is a finding carrying the agent's own words, and anything else hands its messages to `checkPaint`. For a **sign-in app**: `checkSignInAnswer` passes a refusal for sign-in, or an auth-required answer whose security requirement, read in either A2A version's shape, names only schemes the card declares, and refuses everything else with what it saw instead.

**`checkPaint`** (`packages/sdk/js/src/smoke.ts`) judges the stamp first. A paint with any message stamped other than `"1.0"` is one finding per stamp, quoted as the agent wrote it, by what it reads as, and nothing else of it is judged:

| The stamp | The finding |
| --- | --- |
| below 1.0 | `the answer is stamped A2UI "v0.9", an older version A2UIVerse no longer supports: A2UIVerse reads only what is stamped "1.0"` |
| above 1.0 | `the answer is stamped A2UI "1.1", a newer version than this A2UIVerse supports: A2UIVerse reads only what is stamped "1.0"` |
| no version | `the answer is stamped "abc", which is no A2UI version: A2UIVerse reads only what is stamped "1.0"` |

A v0.8 message carries no `version` and is not read as A2UI, so an answer in v0.8 paints nothing. Then `checkPaint` groups the messages by surface and refuses any of: no `createSurface` at all; a catalog named outside the entitlement in any of the four places the entitlement rule the hub shares reads (`createSurface.catalogId`, a component's `@catalogId` or bare `catalogId`, a function call's `catalogId`), the finding naming the place; a catalog whose schema the checker doesn't hold; a tree that fails the sdk's A2UI validator over the app's entitled catalogs, each component against its own; a credential input in any `updateComponents`, found by the same `credentialInputIn` the hub uses. An agent's paint is held to the validator alone, never to the schema-form check the platform's own paints pass, so the Store accepts what the canvas draws.

One detail makes the validator fair to a streaming agent. An agent on the kit streams its tree as it writes it: several `updateComponents`, each sending the whole tree so far, a component half-written until a later copy completes it. Validating each message alone would refuse every honest first copy. So `settled()` collapses a surface's `updateComponents` into one, keeping the **last copy of each component by id** and only those reachable from `root`, in place of the first update — the tree **as it stands when the answer ends**, which is what the client draws.

`checkPaint` hands that **settled paint** back beside its findings, and it is what both paths store: each surface's collapsed update in its place, every other message as sent, in the order sent. A surface created again stands from its last creation, and a message for no surface created before it is left out, since nothing judged it. A paint sent whole comes back as it was; a tree sent in disjoint pieces, as Shop A's mock sends its four, comes back as one update holding the same components.

### Additive evolution: what a build may change

`packages/sdk/js/src/evolution.ts`, `checkAdditiveEvolution(held, next)`. It's a fixed structural walk of the held schema against the new one — the two files as the gate read them, a `$ref` compared as a string and never resolved — never a semantic subsumption of two JSON Schemas. That keeps it predictable: a publisher can read the list and know what will pass.

| Refused | Accepted |
| --- | --- |
| a component, a function or a `$defs` entry removed | a component, a function or a property added |
| a property removed, or a property becoming required | a property no longer required |
| an enum value removed; an enum added where there was none | an enum value added |
| `type`, `$ref`, `const` or a function's `returnType` differing, added or removed at any node | annotations (`description`, `title`) changing freely |
| a constraint tightened: `minLength` up, `maxItems` down, a `pattern` changed, `additionalProperties` closed, `uniqueItems` added | a constraint loosened or dropped |
| an `anyOf`/`oneOf` added, or either losing an entry; an `allOf` gaining an entry | any other keyword, ignored |
| a function's `allowedCallers` narrowed or its `requiresUserActivation` turned on; a component's `allowedParents` or `allowedChildren` added or narrowed | the same widened, or turned off |

One finding comes before the walk. When the held document of an id is not a v1.0 catalog document and the handed one is, the check answers `the Store holds this catalog id as a catalog for an older A2UI version, and a catalog on v1.0 takes a new catalog id`, and does not walk: a catalog moves to v1.0 under a new id. The marketplace says it at publish and the registry at install.

Each finding names the component or function and the path, which is how the sitting's refusals read: `components/Video: removed`, `components/Avatar/properties/size/enum: "large" removed`, `components/PriorityIcon: removed`.

It runs at two places with two conditions. **At publish, always**, whenever a handed build moves a row held at another build — because the row is the marketplace's promise to every app of that publisher naming the id. **At install, when the move would carry another installed app with it** — an app alone on its row moves it freely, since its own install-over is the operator's act; the refusal then names the apps that render in the held build.

One consequence to know: an additive change, once published at a catalog id, can't be taken back by publishing the earlier schema again — to the marketplace that's a removal. The sitting hit this reverting Linear's probe build, and reset the marketplace instead.

### Index: embedding and search

Searching the marketplace and routing a question on the orchestrator are **one mechanism over two indexes**, and they share their code in `packages/embedder`:

- **The corpus document** (`corpusDoc`) turns a card into one text: its name, its description, then each skill's name, description, tags and examples, one per line. The Router embeds an installed card this way; the marketplace embeds a published one the same way, so a question ranks the same against both.
- **The embedder** is a small sentence-transformer (`Xenova/all-MiniLM-L6-v2`, about 23 MB) run in-process; the first boot downloads it into `STATE_DIR/models`. The orchestrator keeps its own copy.
- **Ranking** is cosine similarity against every entry's vector, highest first. The search answers only the apps that match: first an app whose name every searched word starts, in any case (`"goog"` finds Google Calendar); then the apps scoring at least 0.15 (`SEARCH_FLOOR`) and within 0.095 of the best score (`SEARCH_MARGIN`), in rank order. A search no app reaches answers none. `"failing builds"` answers CircleCI alone, at 0.371.
- **The two numbers are fitted**, with the same model, on labelled searches over the seven cards the Store's recordings hold (`test/fixtures/store-searches.json`, 56 searches): for each, the apps whose card says they do what it asks are expected, the apps whose card only touches it allowed, and twelve expect none. The floor and the margin are the pair that misses the fewest expected apps and shows the fewest unexpected ones. At the cut one expected app is missed, Linear for `"tickets"`, which the model ranks below Calendar. `test/search.live.test.ts` holds the cut against the real model, over the Store's captures recorded from the cards as published, in the second person: on those, CircleCI sits at the floor for `"continuous integration"`, between 0.145 and 0.164 across runs, a known miss, and the cut may show 19 apps it shouldn't across the labelled searches.

Vectors live in memory only. The marketplace embeds every card at boot and each one again at its publish; nothing on disk holds an embedding, so a change of model is a restart, not a migration.

### Store on disk

`apps/marketplace/src/store.ts`. The served subtree **is** the truth: the process boots from it alone, and a plain directory in the same layout answers every read route with no marketplace running.

```
STATE_DIR/
  public/                           served at the root of the port
    index.json                      every entry, regenerated after each write
    apps/shop-a/entry.json
    apps/shop-a/preview.json
    artifacts/sha256-Pb8tPxTq…/     artifact.json, index.js, catalog.json, dist/theme.css
  publishers.json                   the ledger, owner-only, never served
  models/                           the embedding model's cache
```

- **Every write is a temporary file or directory renamed into place**, and writes run one at a time through a promise chain (`#serial`), as the registry's do. A crash leaves the old state or the new, never half.
- **The boot verifies everything**: each entry and preview through the sdk's validators, the entry's `appId` against its directory name, every artifact's files re-hashed against its descriptor, the ledger's shape. Every stored card is read once, an entry's and an unpublished id's, and each entry's card version is checked against the last of its `versions`. A damaged file stops the boot naming its path, and a stored card that doesn't read stops it naming the app and the reading's reason. An empty directory is a valid, empty marketplace.
- **The card refresh runs after the port is up**, in the background, so a publisher's agent being down never delays a read.

### Ahead of the Store: detect, report, flag, tell

The drift test is one sdk function, `aheadOfStore(entry, liveCard)`: the live card's declared catalog ids that are neither in `entry.catalogs` nor public, and its version when it isn't in `entry.versions`. A live agent *behind* the index is not ahead of it. A malformed declaration is a finding, not drift, and so is a card that declares A2UI and not v1.0.

```mermaid
sequenceDiagram
    participant A as Shop A's agent
    participant O as Orchestrator
    participant M as Marketplace
    participant S as Stellify
    Note over A: restarted with catalog v2 and version 0.2.0
    O->>A: update check: the live card
    O->>O: drift → state ahead-of-store
    O->>M: POST /report {appId: "shop-a"}
    M-->>O: 202, at once
    M->>A: refetch the live card
    M->>M: drift seen too → flag set, logged
    S->>M: any verb: GET /index.json
    S-->>S: notice: shop-a is ahead of the Store … publish it
```

**The marketplace's half** (`Marketplace.report`, `refreshCards`): a report is accepted at once (`202`) from anyone, carrying the app id and nothing about the person. One refetch is kept in flight per app id, so a burst of reports costs one fetch. `#verify` fetches the card, runs the drift test, and changes the flag only inside the serial queue: set, changed, cleared, or left — a card that can't be fetched, or doesn't read, leaves the flag as it was, and a card that reads is judged whatever interfaces it lists. A live card that declares A2UI and not v1.0 leaves the flag as it was too, and the log says so: `the live card of shop-a declares A2UI v0.9 and not v1.0: its ahead-of-the-Store flag is left as it was`. A listing from before v1.0 boots as it is, no file rewritten and no listing hidden, and crosses by being published again. The boot's refresh is the same call over every entry. What it did is logged as a line only when something is to say: the flag it stands at, or its clearing.

**The orchestrator's half** (`UpdateCheck`): an app whose live card shows drift is reported on every check. So is an app the Store still **flags** while this run's live card shows **no** drift — the agent moved back, or the publisher published from another machine — so the marketplace looks again and clears a flag it no longer bears out; the boot log says `the Store flags shop-a as ahead, its card no longer — reported to the marketplace to look again`. An install by id of a drifted app is refused on either half of the drift with `storeBehind`: `the Store is behind shop-a: its card now declares catalog … and version 0.2.0 that the Store does not have yet; the publisher is told at their next contact with the Store, and the install can be tried again once they have published`. The marketplace's flag alone never refuses an install — the orchestrator judges from the card it fetched itself. Publish reads its listings through `listings.json?publisher=<name>`: each of that publisher's entries has its app's live card fetched again, given five seconds, and the drift test run; the listing carries the drift as the card shows it now, and where that differs from the Store's flag the marketplace gets the report, so its own flag catches up for every reader. A card that doesn't answer in time leaves the Store's flag.

**Stellify's half** (`notices.ts`): every verb that reaches the marketplace first reads `index.json`, keeps the entries whose `publisher` is its own and whose `aheadOfStore` is set, and prints one notice per app to stderr before doing anything else. `list` prints the same inline.

### Install by id, inside the orchestrator

`Registry.installFromMarketplace` in `apps/orchestrator/src/registry/registry.ts`, over `MarketplaceClient` in `registry/marketplace.ts`. [`orchestrator.md`](orchestrator.md#registry-whats-installed) places it among the orchestrator's operations; here is its path:

1. The app id is checked (`checkAppId`), and a marketplace must be configured — `MARKETPLACE_URL`, `http://localhost:10002` by default, every request under `A2UIVERSE_MARKETPLACE_TIMEOUT_SECONDS`, 10 by default.
2. The **entry** is read. Four outcomes: `entry`; `not-published` (404 → `app "shop-b" is not published on the marketplace at http://localhost:10002`); `unreached` (no answer, a timeout, or an unexpected status → `the marketplace at http://localhost:10002 could not be reached: ECONNREFUSED`); `malformed` (not an entry by the sdk's schema, or another app's).
3. The **live card** is fetched from `entry.cardUrl` — the registry's own fetch, the same one install from disk uses, given ten seconds — and read. A card that lists no interface the platform speaks refuses the install under the `no-interface` cause, with the finding publish gives for it, and a signed card none of whose signatures passes refuses it under the `unconfirmed` cause.
4. **Drift** is tested; any refuses with the Store-behind words and posts a report.
5. Each artifact the entry names is **resolved**. One already held is read whole from disk. Otherwise its descriptor is fetched and parsed, and then file by file: the registry keeps a map from **file hash → a held artifact and path** (`#heldFiles`), so a file an earlier build also shipped is copied from disk and only the rest is fetched. A rebuilt `index.js` is fetched; an unchanged `catalog.json` or stylesheet is not.
6. The ordinary `#install` runs with the card already fetched, `source: 'marketplace'`, and `automatic` when the update check is the caller.

Every refusal along the way is journaled as a `registry` line with `outcome: "refused"` and `source: "marketplace"`, so a Store-behind refusal shows in the journal like any other.

The journal's registry line carries three fields for this: `source`, where the install came by; `followed`, the other installed apps whose row this install moved; and `automatic: true` when the update check did it. The install summary names followers too: `updated linear · card 0.1.0 · catalog sha256-JvcQSoor… → sha256-zJbZyJNl… · linear-admin followed`.

### Update check: eight states, one operation

`apps/orchestrator/src/registry/updates.ts`. Behind `GET /registry/updates.json` (no token) and the boot; concurrent calls join the one in flight. [`orchestrator.md`](orchestrator.md#registry-whats-installed) has the full account; the shape of one run:

1. **Fetch, in parallel**: one entry per installed app from the marketplace, and every app's live card again (`Registry.refetchLiveCards` — a card that answers replaces the one held and its search vector is recomputed when it changed; one that doesn't answer leaves the one held). The states are judged on the card the agent serves *now*, never one fetched at boot.
2. If any entry lookup was `unreached`, every state is `unknown` and the run says why. The boot prints it once: `marketplace at http://localhost:10002 unreached (ECONNREFUSED) — update states unknown until the next check`.
3. Per app, `updateStateOf(installed, lookup, liveCard)`, the installed record with its stored card read, walks the precedence of idea 6. Every card is compared as read, so a change of A2A version or bindings alone moves no state, and an entry whose published card doesn't read is `unknown`. Two sdk functions do the comparing: `aheadOfStore` over the live card, and `retiredLines(installedIds, publishedIds)` — the installed card's declared ids as the earlier list, the published card's as the later — whose non-empty result is `update-required`. `major-update` is a published id not among the installed; `card-update` is a version that moved with neither; its `newScopes` are read from the two cards' sign-in requirements, per scheme, the way the vault reads consent — every scope of a scheme the installed card never named. `newer-build` is any catalog whose artifact id differs.
4. **Side effects**, each once per app: `ahead-of-store` posts a report; flagged-but-clear posts one too; `newer-build` on a `marketplace`-sourced record either installs over through `installFromMarketplace(id, {automatic: true})` — the state then recomputed over the new record — or, when `localFollowers` finds an app from a local pack on the moving row, is left in place and named (`automatic update of linear-admin left undone: it would move linear, installed from a local pack — install linear-admin by id to move them together`). A failed automatic install leaves the build and the state, named with its findings, tried again next time.
5. The states come back sorted by app id.

A GET with a side effect is deliberate: the one thing it does is converge the registry to where the next check would take it anyway, every move journaled, so the App Library can ask for fresh states from the browser with no token.

### Unpublish: the names stay

`Marketplace.unpublish`. The owner's token, the whole app: `404` when not published, `403` for another's. The app's directory goes — entry and preview — and so do its vector and any artifact no remaining entry names. The index is regenerated. Registries that installed the app keep it; their update check reads `not-published` from the 404.

What stays: the app id and the catalog ids remain the publisher's in the ledger, and the ledger's `unpublished` keeps the id's `versions` and its last `card`. A republish of the same card at the last version is accepted (`shop-b is listed again`); a changed card at that version is refused as a changed card always is; an earlier version is refused as moved past. Without this, an unpublish would reset the id's history and let a changed card reuse a version a registry already holds.

### Stellify's side

Stellify's four marketplace verbs and `list` are plain functions (`packages/stellify/src/verbs.ts`), each taking the marketplace's address and the token **explicitly** and returning the marketplace's answer or its findings, never throwing on a refusal. Only the command line reads the publisher file (`publisher.ts`): `publisher.json` under `stellify` in the XDG configuration directory, or wherever `STELLIFY_HOME` points, written `0600` through a rename, one publisher per machine, `--replace` to claim another name. The launcher uses the functions with a token of its own and never touches that file.

`preview` (`preview.ts`) is the smoke test moved to the publisher's machine: it fetches the live card and reads it, answering a card that doesn't read or lists no interface the platform speaks with the finding publish gives for it and sending nothing, picks the header the credential rides in from the card's sign-in requirements and schemes as the orchestrator will after install (a bearer `Authorization` header for OAuth, OpenID Connect and a bearer token; the named header for an API key), gates each handed artifact so a folder that would fail at publish fails here first, fetches from the marketplace the schema of any declared catalog it already holds for this publisher, sends the same request through the same transport with the credential's header, judges it as the marketplace judges a live paint — a refusal for sign-in or an auth-required answer with the credential sent is a finding — and runs `checkPaint`, keeping the settled paint it hands back. The document it writes is the one `publish` hands over, `capturedBy: "publisher"`. For a card that needs no sign-in it still runs, with no credential, so a developer sees the screen the Store will show.

### Publish on the page

A publisher who also runs A2UIVerse publishes from the trusted page's Publish instead of the command line. The orchestrator holds the publisher's name and token in its state directory and relays the claim, the sign-in check, publish and unpublish to the marketplace with the token attached; the page sends Stellify's own publish body, read from the folders `pack` wrote and the file `preview` captured, so the marketplace can't tell the two apart. Publish's listings read each app's live card again, so an app ahead of the Store says so the first time they're opened. [`trusted-page.md`](trusted-page.md) follows Shop B through it.

### Store loop: the Planner's search

The orchestrator's Planner reads the marketplace too, when a question needs something no installed app can do: its tool `search_store` asks the search route with words of the Planner's own, through the orchestrator's marketplace client and within its limit for each request to the Store, and answers the apps found, the installed ones left out, each as its card's name, description and skills with the publisher. The model sees the marketplace only through that answer, never its index, and a plan that never searches never waits on it. The slot that needs the app offers what the Planner chose, drawn from these entries, and an install there is the install by id. So a published app's card text reaches the Planner whenever it searches, and the marketplace learns the words of every question's missing capability, sent with no press from the person (SPEC §16). [`store-loop.md`](store-loop.md) follows one search to an install and an update.

### Dev harness: the launcher under `--publish`

`scripts/dev-agents.mjs` with `launch-marketplace.mjs` and `launch-preview.mjs`. `pnpm dev:all --publish` (`--tier default,mocks` to run both tiers in one launch) puts every roster app through the marketplace instead of installing from the checkout:

- **The dev publisher** is one fixed name, `a2uiverse-apps`, kept in the launcher's own file, `scripts/.state/stellify/publisher.json`, in the shape of Stellify's. Before any publish it's **established**: no file, the name is claimed; a file, the token is probed with an unpublish of the reserved id `shell` — a `401` means the marketplace no longer knows the token (its state was wiped), so the name is claimed again and the file rewritten (`claimed a2uiverse-apps again … it no longer knew the token`); a `409` means the name is held under a token the launcher doesn't have, and the marketplace path stops with words saying so.
- **Each app**, once its card answers: a card that requires sign-in is previewed first, with a credential the launcher obtains from the kit's preview credential command — under `--mode live`, from a deterministic instance of the same checkout on a free port, since the kit issues no credential against a live agent; then published against the live card; then installed by id. A refused preview, publish or install leaves that app out, named with its reason.
- **An app built without the kit** names on its roster entry the command that prints its preview credential, run in its agent's folder against the agent the launch started, under every mode. Shop C's is its store's own `go run . token --member mara --url http://localhost:12003`, which signs in its trade member by device code with no browser. What the command prints is that one preview's credential, held in memory, never written or logged; a reason the app is left out quotes the command and the last line of its errors, never what it printed. The sign-in leaves a registered client and a token in Shop C's state directory. An app with no catalog package, Shop C and Weathervane, is previewed and published with nothing packed; Weathervane asks no sign-in, so the marketplace takes its preview itself.
- **`--leave-uninstalled <ids>`** publishes those apps and leaves them uninstalled, in the Store for a slot to offer: `pnpm dev:all --tier mocks --only shop-a,shop-b --publish --leave-uninstalled shop-b` sets up the store loop's camera question. An install of one an earlier launch left is taken out.
- The launcher never unpublishes; the reconcile stays the registry's. The notices for the dev publisher's apps this launch didn't publish print at the end.

## When things go wrong

| What happened | What you see |
| --- | --- |
| Another publisher's app id or catalog id | `refused aperture-copy:` then one line, `catalog "…" belongs to publisher "a2uiverse-apps"`; `403`; nothing fetched or stored |
| The card can't be fetched at publish | `the card at … could not be fetched: …`, with everything else found, `422` |
| The card was fetched and doesn't read | `the card at … could not be read: …`, the A2A SDK's own message, alone, `422`; no smoke request sent |
| The card is signed and none of its signatures passes | `the card at … could not be confirmed: …`, alone, `422`; no smoke request sent |
| The card lists no interface the platform speaks | `the card lists no interface A2UIVerse speaks: it lists … ; A2UIVerse speaks JSONRPC, HTTP+JSON and GRPC at A2A 0.3 and 1.x`, `422`; nothing sent to the agent, the app never listed |
| A sign-in app published with no preview | `the card requires sign-in: publish needs the preview `stellify preview` captures with your own credential` |
| A preview handed for an open app, or at another version | `a preview is only taken for an app whose card requires sign-in …`; `the preview was captured at version "0.1.0", the card is at "0.2.0"` |
| A build removes something | `catalog artifact 1 (…): components/Video: removed`; the row stays where it was |
| A build packed for another host interface | `catalog artifact 1 (…): host interface "0.17.0-v1.0" is not one the platform supplies (it supplies "0.18.0-v1.0")`, `422`; Stellify 0.16.0 packs for `0.18.0-v1.0` |
| A card declaring only a held id whose build is packed for another host interface | `the card declares catalog "…" but no artifact for it was handed, and the build the marketplace holds for it is packed for host interface "0.17.0-v1.0", while the platform supplies "0.18.0-v1.0"`, `422` |
| A v1.0 build handed for an id held as an older-version catalog | `catalog artifact 1 (…): the Store holds this catalog id as a catalog for an older A2UI version, and a catalog on v1.0 takes a new catalog id`, `422` |
| The card declares A2UI and not v1.0 | `the card declares A2UI v0.8 and v0.9, which A2UIVerse no longer supports: A2UIVerse speaks A2UI v1.0`, alone, `422`; nothing sent to the agent |
| The agent paints in another A2UI version | `the answer is stamped A2UI "v0.9", an older version A2UIVerse no longer supports: A2UIVerse reads only what is stamped "1.0"`, one per stamp |
| The card changed at a published version | `the card changed, but version "0.1.0" is already published: a changed card carries a version this app id has never published` |
| The agent never finishes, fails, or paints nothing | `the agent never finished: the stream ended with its task still working`, naming the last state the stream carried, or `… the stream ended before any answer` when it carried nothing; `the agent ended the task as failed: …`; `the answer paints nothing: no createSurface` |
| The agent paints outside its entitlement | `surface "list": its createSurface names catalog "…", outside its entitlement (/0/createSurface/catalogId)`, naming the place |
| The token isn't one the marketplace knows | `401`; Stellify says the name was claimed elsewhere or the marketplace was reset, and to claim again with `--replace` |
| The marketplace is down at install or check | `registry install` refused: `the marketplace at http://localhost:10002 could not be reached: ECONNREFUSED`; `registry updates` prints every app `unknown`; the boot says so once |
| The app isn't published | `app "shop-b" is not published on the marketplace at http://localhost:10002`; the check reads `not published` |
| The live card is ahead of the Store | The install refused in the Store-behind words; the report sent; the publisher sees the notice on their next verb |
| An automatic update would carry a local-pack app | Left undone, the boot naming the apps it would move; install by id moves them together |
| The marketplace's state directory is damaged | The boot stops, naming the file and the problem |

## Design decisions

| Decision | What it buys | What it costs |
| --- | --- | --- |
| **A publisher is a name plus a secret, claimed once** | Publishing needs no account system; owner-only follows from the ledger alone | Identity is not verified; a lost token is a lost name |
| **App ids and catalog ids are owner-only; one row per catalog id** | No publisher replaces another's app or the catalog it renders in; a shared catalog has one owner who moves it for all their apps | A second publisher can't build on another's catalog id; a name can't be transferred |
| **The gate is the sdk's, run at publish and at install** | The marketplace and every registry refuse the same files for the same reasons | A change to a check changes both processes at once |
| **Behaviour is checked at publish, with one real request** | An app that doesn't answer, paints outside its catalog, or paints a password box is never listed; the preview comes for free | One request proves one screen; the marketplace must reach the agent at publish |
| **The preview is the paint as the check judged it, settled** | The Store draws exactly what passed; a streamed tree is shown as it ended, a half-written copy never reaching the sample | The preview is the answer's end state, not a replay of how it arrived |
| **A sign-in app's paint is captured by the publisher** | No credential ever reaches the marketplace; the paint passes every check a live one does | The paint is verified offline, so a publisher could capture one their agent never made |
| **A catalog id is the catalog's only version; a build within it must be additive** | A fix to a catalog is one publish, and nothing an installed app renders in is removed under it; the client refuses an invalid tree rather than degrading, so the rule must hold | A breaking change is a new catalog id and a migration; a published addition can't be taken back at the same id |
| **The card's `version` is the app's, and a changed card needs a new one** | A registry can tell a changed card from the same one by one string; an unpublished id's history still holds | A publisher must bump the version for any card change, a description's typo included |
| **Retirement by publish, no verb** | A2UI's migration rule becomes a recorded fact the update check reads as `update-required` | The marketplace records the line retired; it cannot make the agent keep painting in it |
| **Artifacts hosted in the registry's layout, immutable** | An install fetches only the files it lacks, and a plain directory stands in for the process | Every artifact lives twice, in the marketplace and in each registry |
| **One embedder and one corpus document for both indexes** | A question ranks the same against the Store and the registry; the Planner's search of the Store needs no second tuning | A change of model re-ranks both at once; a 23 MB download per process |
| **The update state is computed by the orchestrator, from three things** | No push channel, no subscription; each registry judges on the card the agent serves now | A check costs one fetch per app at the marketplace and one at each agent |
| **A newer build installs itself; everything else waits for the person** | The publisher's own fix under the same contract lands with no one asked; a new catalog, a new scope or a retired line is never applied behind the person's back | A read with a side effect; an app from a local pack is never moved, nor carried |
| **Ahead of the Store is detected from the live card, reported, verified, and told — never prevented** | An agent that moved without a publish is named within one check, the Store refuses to hand a stale build, and the publisher is told where it matters | The listing waits on the publisher; nothing stops them changing the agent |
| **The marketplace's state is files, every write a rename, the served subtree the truth** | Nothing runs beside the process; the boot verifies all of it; a static directory answers the reads | One marketplace per state directory; embeddings are rebuilt at every boot |

## Known limits

- **Identity is not verified.** That the publisher `github` is GitHub is nobody's claim but theirs; lookalike review and publisher verification are out of scope ([SPEC.md](../../SPEC.md) §16, §17).
- **A sign-in app's preview is trusted.** The marketplace checks a publisher-captured paint as it checks a live one, but it can't know the agent painted it.
- **One request, one screen.** The smoke test proves the agent's first answer in its catalog; it says nothing about the second.
- **A published addition can't be undone at the same id**: the marketplace reads the earlier schema as a removal. The way back is a new catalog id, or a reset marketplace.
- **The flag can lag the agent.** The marketplace sees drift at its boot and on reports; an agent that moves while no registry checks is flagged only at the next check or boot.
- **No pagination.** `index.json` lists every entry; fine for a roster, not for a thousand apps.
- **The search's cut is fitted to one model and seven cards.** A new embedding model, or a roster unlike this one, wants the labelled searches run again; `"tickets"` already misses Linear, and CircleCI sits at the floor for `"continuous integration"`.
- **Unpublish takes the whole app.** One version alone can't be unpublished (SPEC §17).

## Trying it without a model

Publishing and installing need no model; the kit apps' deterministic mode and Shop C answer the smoke test from their scripted data. Weathervane, in the long-tail tier, calls Claude on every question, so it is left out here. The embedding model (not a language model) is downloaded once per process.

- **The default and mock tiers, through the marketplace.** `pnpm dev:marketplace` in one terminal, then `pnpm dev:all --publish --tier default,mocks`. Read: the claim, each app's `published … · card … · catalog …` and `installed … · card … · catalog …` at the same build, Shop C's `· basic catalog` with nothing packed, then `pnpm --filter @a2uiverse/orchestrator registry list` (every source `marketplace`) and `registry updates` (all `up to date`). For a fresh marketplace, stop it and wipe `apps/marketplace/.state` but keep its `models/`; the launcher's publisher file in `scripts/.state/stellify/` can stay — the launch claims the name again.
- **One app by hand.** With Shop A's agent up and `STELLIFY_HOME` pointed at the launcher's publisher directory (or a name of your own claimed first): in `../a2uiverse-apps/mocks/shop-a/shop-a-catalog`, `pnpm build && pnpm exec stellify pack`, then `pnpm exec stellify publish shop-a http://localhost:12001/.well-known/agent-card.json dist/artifact`; `pnpm exec stellify list`; `curl localhost:10002/apps/shop-a/entry.json` and `…/preview.json`; `pnpm --filter @a2uiverse/marketplace marketplace search "camera prices"`; `registry install shop-a`; `registry updates`.
- **Each update state.** Change Shop A's `version` in its agent config (`mocks/shop-a/agent/app/config.py`) and restart the agent: `registry updates` reads `ahead of the Store`, `registry install shop-a` is refused in the Store-behind words, `stellify list` prints the notice. Publish at the new version: `card update`. Install by id: `up to date`. A visible change to the catalog's implementation, packed and published at the same version: `newer build` for an app from a local pack, `up to date` with an automatic journal line for one from the marketplace. `stellify unpublish shop-b`: `not published`, and the search without it. Stop the marketplace: every app `unknown`.
- **The tests.** The marketplace's (`pnpm --filter @a2uiverse/marketplace test`) stand up scripted A2A agents in-process, one on A2A 0.3 (`test/fakeAgent.ts`) and one on A2A 1.0 (the smoke-transport package's), and drive every route and refusal through them — `marketplace.test.ts` for the publish order and its findings, `store.test.ts` for the boot's verification. The transport and the dial are tested in their own package (`pnpm --filter @a2uiverse/smoke-transport test`) against the same agents, which that package holds for the four suites that use them, the orchestrator's and Stellify's beside these two (`src/testing/fakeAgent.ts`): the server of `@a2a-js/sdk` 0.3.14, an agent on A2A 0.3 on JSON-RPC, HTTP+JSON and gRPC. Beside it the package holds an agent on A2A 1.0 (`src/testing/fakeAgentV1.ts`), the server of `@a2a-js/sdk` 1.x answering both A2A versions on the three bindings, the six paths. The card's reading, its fetch and the interface taken are tested in the card package (`pnpm --filter @a2uiverse/card test`), over cards captured from real servers. The orchestrator's `test/registryMarketplace.test.ts` and `test/updates.test.ts` install by id and compute every state against a fake marketplace (`test/fakeMarketplace.ts`). Stellify's `test/verbs.test.ts` and `test/preview.test.ts` drive the verbs against its own fakes and assert on the wire. The sdk's `evolution.test.ts`, `drift.test.ts`, `retirement.test.ts` and `smoke.test.ts` pin the rules, and `marketplace.contract.test.ts` holds the schemas equal to the JSON in `packages/sdk/contracts/`.

## Where the code is

| Concern | sdk (`packages/sdk`) | Marketplace (`apps/marketplace/src`) | Orchestrator (`apps/orchestrator/src`) | Stellify (`packages/stellify/src`) · scripts |
| --- | --- | --- | --- | --- |
| The contracts: routes, entry, preview, bodies, update states | `contracts/marketplace.json`, `marketplace-entry.schema.json`, `marketplace-preview.schema.json`; `js/src/marketplace.ts` | | | |
| Publisher name and token | `js/src/marketplace.ts` | `marketplace.ts` (`claim`, `publisherOf`), `store.ts` (`publishers.json`) | | `publisher.ts` · `scripts/launch-marketplace.mjs` |
| Publish, in order; the summary; unpublish | | `marketplace.ts` (`#publish`, `publishSummary`, `unpublish`) | | `verbs.ts`, `marketplace.ts` |
| The gate and coverage | `js/src/gate.ts`, `catalog.ts` | | | |
| Additive evolution | `js/src/evolution.ts` | | `registry/registry.ts` (`#install`) | |
| Retirement | `js/src/retirement.ts` | | `registry/updates.ts`, `registry/registry.ts` (`#commit`) | |
| Smoke test: words, paint check, sign-in check | `js/src/smoke.ts`, `credential.ts` | `marketplace.ts` (the judgement) | | `preview.ts` (the judgement), `credential.ts` |
| The smoke request's transport and the dial | `packages/smoke-transport/src/` (`smokeRunner.ts`, `dial.ts`) — the transport shared by the marketplace and Stellify, the dial by them and the orchestrator | | | |
| The card: its reading, the fetch of the live card, the interface taken, when two cards are the same | `packages/card/src/` (`readCard.ts`, `liveCard.ts`, `interfaces.ts`, `sameCard.ts`) — shared by the orchestrator, the marketplace, Stellify and the client; see [`card.md`](card.md) | | | |
| Embedding and search | | `marketplace.ts` (`search`) | `router/router.ts` | |
| The embedder, the corpus document, cosine | `packages/embedder/src/` — shared with the orchestrator | | | |
| Ahead of the Store | `js/src/drift.ts` | `marketplace.ts` (`report`, `refreshCards`), `api.ts` (`reportLine`) | `registry/updates.ts`, `registry/registry.ts` (`storeBehind`) | `notices.ts` |
| Routes and the state directory | | `api.ts`, `store.ts`, `app.ts`, `config.ts`, `index.ts` | | |
| Install by id | | | `registry/marketplace.ts`, `registry/registry.ts` (`installFromMarketplace`), `registry/api.ts`, `registry/command.ts` | |
| The update check and the automatic build update | | | `registry/updates.ts`, `app.ts` (the boot's check), `index.ts` (its lines) | |
| The launcher under `--publish` | | | | `scripts/dev-agents.mjs`, `launch-marketplace.mjs`, `launch-preview.mjs` |
| Tests and fakes | `js/src/*.test.ts`; `packages/smoke-transport/src/*.test.ts`, `testing/fakeAgent.ts`, `testing/fakeAgentV1.ts`; `packages/card/src/*.test.ts` | `../test/marketplace.test.ts`, `api.test.ts`, `store.test.ts`, `fakeAgent.ts` | `../test/registryMarketplace.test.ts`, `updates.test.ts`, `fakeMarketplace.ts` | `../test/verbs.test.ts`, `preview.test.ts`, `fakeMarketplace.ts`, `fakeAgent.ts` |

## Words used in this guide

| Word | Meaning |
| --- | --- |
| **Marketplace** | The process that keeps the index, hosts the artifacts and runs the publish step; port 10002 |
| **Store** | What the person browses on the trusted page; in the words the platform prints, the marketplace as seen from a registry |
| **Publisher** | A name plus a secret: the token minted at the claim, kept in the publisher's home directory |
| **Claim** | Registering a publisher name once; the token is returned once and stored as its hash |
| **Ledger** | `publishers.json`: each publisher's token hash and the app ids and catalog ids they own |
| **Owner-only** | An app id or a catalog id may be published over only by the publisher who first published it |
| **Index** | Every published app's entry; `index.json` lists them, each embedded for search |
| **Entry** | One app's listing: its card as published, each catalog at its build, its versions, its retired lines, its flag |
| **Build** | One artifact for a catalog id, named by its artifact id |
| **Additive evolution** | What a new build may change: nothing removed, no type changed, no constraint tightened |
| **Card version** | The card's `version`: the agent's version, which must move when the card changes |
| **Retired line** | A catalog id an app once published and its current card no longer names |
| **Row** | The marketplace's one build per catalog id; moved by its owner, followed by every app naming the id |
| **Smoke test** | The one A2A request sent at publish, with the app's entitlement and the card's own words, judged like a paint |
| **Preview** | The smoke test's paint, settled, kept beside the entry for the Store; captured by the marketplace or by the publisher |
| **Settled paint** | A paint as it stands when the answer ends: each surface's component updates one, each component at its last copy drawn from `root`, every other message as sent |
| **Coverage** | Every catalog the card declares is handed, public or already held for this publisher; every artifact handed is declared |
| **Install by id** | The registry's install with the card URL and the files resolved through the marketplace |
| **Source** | On an installed record, where its last install came by: `marketplace` or `local` |
| **Update state** | One of eight, per installed app, computed from the record, the entry and the live card |
| **Automatic update** | The orchestrator installing a newer build over an app from the marketplace by itself, journaled |
| **Live card** | The card at the agent's URL now; the only copy that says what the agent does |
| **Ahead of the Store** | A live card declaring a catalog id or a version the entry lacks |
| **Report** | A registry telling the marketplace an app may be ahead; a nudge the marketplace verifies itself |
| **Flag** | `aheadOfStore` on an entry: what the Store lacks and when it saw it |
| **Notice** | What Stellify prints at every contact for the publisher's own flagged apps |
| **Dev publisher** | `a2uiverse-apps`, the name the launcher claims and publishes the roster under |
