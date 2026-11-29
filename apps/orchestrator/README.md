# @a2uiverse/orchestrator

The hub: an A2A agent server, and the only server the client talks to. It finds the apps that can answer a question — searching the Store for what no installed app can do — plans where their answers will sit, asks them in parallel, and relays what comes back as one composed screen; when the answers can be merged, a second model call writes the merged view. It keeps the registry of installed apps, their sign-ins and the journal, and relays the client's Store and Publish to the marketplace, holding the publisher's secret.

<p align="center">
  <img src="../../docs/images/composed-join.png" width="640" alt="One question answered by Linear, GitHub and CircleCI on one screen">
  <br>
  <em>One question, answered by Linear, GitHub and CircleCI, each in its own slot and look. The table on top is the merged view.</em>
</p>

```mermaid
flowchart LR
    C["Client"] <-->|A2A| O["Orchestrator"]
    O <-->|A2A| L["Linear agent"]
    O <-->|A2A| G["GitHub agent"]
    O <-->|A2A| CI["CircleCI agent"]
    O -.->|model calls| M["Gemini or Claude<br/>Planner and Synthesizer"]
    O -.->|the Store's search,<br/>install by id| MK["Marketplace"]
```

To the client it's one A2A agent that answers every question and every click; to each app it's an A2A client with a request. The client and the apps never talk to each other.

## Running it

```bash
echo "ANTHROPIC_API_KEY=<your key>" > apps/orchestrator/.env  # the Planner, on Claude Sonnet 5.5 by default
echo "GOOGLE_API_KEY=<your key>" >> apps/orchestrator/.env    # the Synthesizer, on Gemini by default
pnpm dev:orch                                               # from the repo root; port 10001
pnpm --filter @a2uiverse/orchestrator build | typecheck | test | lint
```

It starts from whatever its registry holds — nothing, on a fresh state directory, which is a valid platform with only A2UIVerse's own card to answer. `pnpm dev:all` from the root starts it with the client, the marketplace and the apps, installed.

### Installing apps

With the app's agent running:

```bash
pnpm --filter @a2uiverse/orchestrator registry install github http://localhost:11001/.well-known/agent-card.json ../a2uiverse-apps/github/github-catalog/dist/artifact
pnpm --filter @a2uiverse/orchestrator registry install github     # from the marketplace, by id alone
pnpm --filter @a2uiverse/orchestrator registry uninstall github
pnpm --filter @a2uiverse/orchestrator registry list               # each app: its card URL, catalogs, and where it came from
pnpm --filter @a2uiverse/orchestrator registry updates            # each app's update state
```

| Verb                                            | What it takes                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `install <app-id> <card-url> [<artifact-dir>…]` | The id, the card's full URL, and a folder per catalog the card names other than the basic catalog, as `stellify pack` wrote it. An id already installed is replaced. Refused when the card cannot be read, lists no interface the platform speaks, or declares A2UI only in a version older or newer than v1.0  |
| `install <app-id>`                              | From the marketplace: the entry read, the card fetched from the URL it names, only the artifact files not already held fetched. Refused in words that say the Store is behind the app when its live card declares a catalog or a version the Store lacks, and as no longer in the Store when it isn't published |
| `uninstall <app-id>`                            | The app's record and accounts go; an artifact goes once no installed app names it                                                                                                                                                                                                                               |
| `list`                                          | Each installed app with its card URL, its catalogs, and `marketplace` or `local`                                                                                                                                                                                                                                |
| `updates`                                       | Runs the update check and prints one line per app: the state, the installed and published versions, and the details                                                                                                                                                                                             |

Install prints what it changed in one line; a refusal prints every finding and exits 1. A new build for a catalog other installed apps render in moves them with it, named on the line:

```text
installed github · card 0.1.0 · catalog sha256-o0lcA0wt…
updated github · card 0.1.0 · catalog sha256-o0lcA0wt… → sha256-bYxc_jOA…
reinstalled github · nothing changed · card 0.1.0 · catalog sha256-o0lcA0wt…
updated linear · card 0.1.0 · catalog sha256-JvcQSoor… → sha256-zJbZyJNl… · linear-admin followed
```

```text
gmail  newer build  0.1.0  catalog https://…/gmail/catalog.json sha256-o0lcA0wt… → sha256-bYxc_jOA…
github  major update  0.1.0 → 1.0.0  new catalog https://…/github/v2/catalog.json
linear  card update  0.1.0 → 0.2.0  asks signIn: issues.write
circleci  ahead of the Store  0.1.0  the Store lacks catalog https://…/circleci/v2/catalog.json
shop-a  not published  0.1.0
```

The command reads the write token the orchestrator puts in its state directory at startup, so it works only against an orchestrator on the same state directory.

**At startup** the orchestrator reads the registry, checks every artifact's files against their hashes, fetches each installed app's card, given 10 seconds each, and runs the update check before it listens: a newer build of a marketplace app lands before any client preloads, and the boot log says what moved. An app whose agent is down, or whose card cannot be read, stays installed but can't be routed to until a check reaches its card, a restart or a reinstall — the boot names it, so if nothing gets routed, read that line first. A marketplace that can't be reached is one line and every state unknown until the next check, never a failed boot. A damaged registry stops the startup with the file and the problem named, a stored card that cannot be read among them.

### Routes

The registry's, under `/registry`:

| Route                       | What it is                                                                                                                                                                                    |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET apps.json`             | The installed apps, as the registry stores them, each card as its agent served it, each saying whether this run reached its card and whether that card lists no interface the platform speaks |
| `GET catalogs.json`         | The catalog table: the client's own catalogs, then each installed artifact by its id                                                                                                          |
| `GET artifacts/<id>/<path>` | An artifact's files, served as immutable content                                                                                                                                              |
| `GET updates.json`          | Runs the update check — the newer builds of marketplace apps installing themselves on the way — and answers one state per app                                                                 |
| `POST install`              | `{appId, cardUrl, catalogs: [{files: {<path>: <base64>}}]}`, or `{appId}` alone for the marketplace                                                                                           |
| `POST uninstall`            | `{appId}`; answers what became of each account's access                                                                                                                                       |

Every write is JSON. It needs no token from the browser at an allowed origin — localhost or 127.0.0.1 on any port, or the orchestrator's own dev tunnel on any port, the same list CORS admits — and takes the write token from anywhere else: the launcher and the registry command.

The sign-in's, under `/auth`, which the browser reaches with no write token. Each attempt is bound to the browser that started it by a cookie, beside `state`, PKCE and the `nonce`, and the token page's form is taken only from the orchestrator's own origins, its public one and `http://localhost:<PORT>`:

| Route                             | What it is                                                                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `GET client.json`                 | The vault's client ID metadata document                                                                                                  |
| `GET start?attempt&canvas&source` | Opened in the sign-in window: redirects to the authorization server, or to the token page; the bare app id as the source adds an account |
| `GET key?attempt`, `POST key`     | The token page, where a key or token is pasted with an optional name for a new account, and its form                                     |
| `GET callback`                    | The authorization server's return                                                                                                        |
| `GET attempts/<id>`               | The attempt's outcome, which the client polls                                                                                            |
| `GET accounts.json`               | Every installed app's accounts: label, permissions in the card's words, whether it must sign in again                                    |
| `POST rename`                     | `{source, label}`: the account's name, kept through every later sign-in; a write                                                         |
| `POST sign-out`                   | `{source}`: the account signed out, answering what became of its access; a write                                                         |

With no `canvas`, `start` is the App Library's: add an account, or sign in again on one that lapsed.

The marketplace's, under `/marketplace`: the Store's reads and the publisher's calls, relayed so the browser knows one address.

| Route                                | What it is                                                                                                                             |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| `GET index.json`                     | Every published app: `[{entry, installed, update?}]`, `update` the state as last computed                                              |
| `GET search?q=<words>`               | `{results: [{entry, score, installed, update?}]}`: the marketplace's matches, in its order                                             |
| `GET apps/<appId>/entry.json`        | One app, annotated the same way                                                                                                        |
| `GET apps/<appId>/preview.json`      | Its captured preview                                                                                                                   |
| `GET artifacts/<id>/<path>`          | A preview's artifact files: from the registry when it holds them, else from the marketplace, checked against their hashes first        |
| `GET publisher.json`                 | Who is signed in to Publish, and whether the marketplace still takes the token                                                         |
| `GET listings.json?publisher=<name>` | That publisher's apps, annotated the same way, each one's live card read first, 5 s each, so an app ahead of the Store says so at once |
| `POST claim`                         | `{publisher}`; the token shown once and kept                                                                                           |
| `POST sign-in`                       | `{publisher, token}`, checked at the marketplace before it is kept                                                                     |
| `POST sign-out`                      | Forgets the publisher here; the token stays the marketplace's                                                                          |
| `POST publish`, `POST unpublish`     | Stellify's bodies, relayed with the held token; the marketplace's answer as it came                                                    |

A read the marketplace can't answer says why: `503` unreached, `404` not published, `502` an answer that doesn't read. The writes pass the same guard as the registry's. One publisher at a time: a claim or a sign-in waits for sign-out.

### Configuration

| Variable                                | Default                                       | Meaning                                                                                                                                                                                                                                                            |
| --------------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PORT`                                  | `10001`                                       | Listen port                                                                                                                                                                                                                                                        |
| `BASE_URL`                              | `http://localhost:<PORT>`                     | The address its agent card advertises, and the vault's: its client ID metadata document and the return address an authorization server sends the browser to. The tunnel URL in a tunnel                                                                            |
| `STATE_DIR`                             | `./.state`                                    | The registry, the vault (`vault/vault.json`), the publisher (`publisher/publisher.json`), the journal, the plan cache (`plan-cache.json`) and the cached embedding model                                                                                           |
| `GOOGLE_API_KEY`                        | none                                          | The key of a Gemini model. Without it, questions on Gemini fail; actions inside fragments still work                                                                                                                                                               |
| `ANTHROPIC_API_KEY`                     | none                                          | The key of a Claude model, the Planner's by default. Without it, questions fail at the plan                                                                                                                                                                        |
| `A2UIVERSE_PLANNER_MODEL`               | `anthropic/claude-sonnet-5-5`                 | The Planner's model as `provider/model` — `google/gemini-3.8-flash`, `anthropic/claude-haiku-5-5`. A name with no provider is Google                                                                                                                               |
| `A2UIVERSE_PLANNER_EFFORT`              | `low`                                         | `low`, the least thinking and the least effort the model's provider accepts (on Claude, its lowest thinking with effort `low`), or `default`, the provider's own                                                                                                   |
| `A2UIVERSE_SYNTHESIZER_MODEL`           | the Planner's if set, else `gemini-3.8-flash` | The Synthesizer's model, in the same form                                                                                                                                                                                                                          |
| `A2UIVERSE_SYNTHESIZER_EFFORT`          | `low`                                         | `low` or `default`, as the Planner's                                                                                                                                                                                                                               |
| `A2UIVERSE_SHORTLIST_CAP`               | `5`                                           | How many apps the Router hands the Planner                                                                                                                                                                                                                         |
| `A2UIVERSE_PLAN_CACHE`                  | `on`                                          | `off` turns off the plan cache: for a measured pass, which sends the same questions again                                                                                                                                                                          |
| `A2UIVERSE_SOFT_DEADLINE_SECONDS`       | `10`                                          | How long with no answer releases the merge without the late apps                                                                                                                                                                                                   |
| `A2UIVERSE_HARD_CAP_SECONDS`            | `300`                                         | How long before an app's slot fails, and how long each model request of the Planner and the Synthesizer may run                                                                                                                                                    |
| `A2UIVERSE_HEARTBEAT_SECONDS`           | `30`                                          | How often a quiet stream sends an empty event, so a proxy's idle timeout never cuts it                                                                                                                                                                             |
| `MARKETPLACE_URL`                       | `http://localhost:10002`                      | The marketplace installs by id resolve through, the Planner's Store search asks, the update check reads and reports to. Unreached: one boot line, every state unknown                                                                                              |
| `A2UIVERSE_MARKETPLACE_TIMEOUT_SECONDS` | `10`                                          | How long each request to the marketplace gets; a relayed publish gets 180                                                                                                                                                                                          |
| `A2UIVERSE_CARD_TIMEOUT_SECONDS`        | `10`                                          | How long an app's live card may take to fetch at startup, at the update check and at install, the variable the marketplace and Stellify read for the same fetch. A card fetched again from a tile, or for Publish's listings, gets five seconds whatever this says |
| `A2UIVERSE_DEBUG_IDS`                   | off                                           | `1` adds each app's own task and context ids to what it relays                                                                                                                                                                                                     |
| `A2UIVERSE_FAULTS`                      | none                                          | Dev only: JSON making a source's answers slow, hang, break, refused, failed, invalid or carry a credential field, to test failures; a bare app id hits every account of the app                                                                                    |

Why each model and effort default is what it is, with the timings behind it: [How fast it answers](../../README.md#how-fast-it-answers).

## What it does

### Knows what's installed

An app is an A2A agent, installed from its agent card. The registry in the state directory holds each app's card as its agent served it, written for A2A 0.3 or 1.0, the URL it came from, the catalogs it paints in and where the install came by. The orchestrator is its only writer, through install, uninstall and install-over, each live at once — the next question can route to the app. Every reader takes the card through one reading, the card package's ([`packages/card`](../../packages/card/README.md)), which also holds the one fetch of a live card.

- **Install checks everything the files can prove** — the card, the catalog artifacts Stellify packed, coverage between them — and refuses the whole app on any failure, listing every reason at once.
- **A signed card is checked each time it is fetched.** At install, at boot, at the update check and whenever one card is fetched again, a card carrying signatures must have one pass the card package's check: the key its protected header names, in the key set on the card URL's own origin. An install or an update of a card that does not pass is refused under a cause of its own, `unconfirmed`, with the finding. An installed app whose live card stops passing stays installed on the card the run last took, its slot failing under the cause `unconfirmed` before the agent is called, Retry fetching the card again first; the App Library says its details couldn't be confirmed. Each fetch of a signed card is a `cardSignature` line in the journal, the signature that passed or the refusal's finding. A key set that does not answer in time is the card not answering.
- **A signed-in account can have a card of its own.** When an app's live card says its agent serves an extended card, the orchestrator asks for it with each account's credential, behind each fetch of the live card, within what remains of its time limit, and when a sign-in for the account completes, in 5 s, before the sign-in's outcome is told. That card decides how the account is reached and what the Router and the Planner know it can do, never its sign-in, its catalogs or its name on screen; it is held in memory alone, dropped at sign-out and uninstall, and each fetch is an `accountCard` line in the journal, never the card. An agent that says it has none serves the account on the live card; any other fetch that brings no card leaves the card held. [`card.md`](../../docs/design/card.md#an-accounts-own-card) has the whole of it.
- **An app it cannot reach is turned away.** The orchestrator speaks JSON-RPC, HTTP+JSON and gRPC, on A2A 0.3 and 1.x, and walks the interfaces of a card it speaks in the card's own order, moving to the next only from one never reached, each passed over in the journal. An install or an update of an app whose card lists none is refused under a cause of its own, from a local copy and from the marketplace alike, the finding naming what the card lists and what the platform speaks.
- **A change of A2A version or bindings alone is no update.** Cards are compared as read, with how the agent is reached set aside: an install over an app whose card changed only that says nothing changed, and its update state does not move. Dispatch follows the live card.
- **A catalog id is held at one build.** A new build for a catalog other installed apps render in moves the row and those apps follow, as long as the new build is an additive evolution of the one they render in: nothing removed, no type changed. An app alone on its row moves it freely.
- **It knows what's new.** At startup and whenever asked, it reads each installed app's marketplace entry and its live card and works out one update state per app: up to date; a newer build; a major update, suggested; a card update, with what it newly asks; an update required, the installed line retired; ahead of the Store, reported to the marketplace; no longer published; unknown, the marketplace unreached. A newer build of an app installed from the marketplace installs itself at once, journaled, unless the move would carry an app installed from a local pack; an app from a local pack is never moved. Every other update is the person's act.

### Picks the apps

The Router embeds the question and ranks every installed app's card against it, A2UIVerse's own among them — no list of intents, the match is on the skills each card describes — and hands a shortlist to the Planner. The Planner, one model call, decides who answers and what each is asked: a question about the state of your work, or what's waiting on you, goes to every app that holds part of it, named or not, signed in or not; a question inside one app goes to that app alone. The same rule holds over an app's accounts: a question about state gathers from every account, each a source of its own; a command naming no account, for an app with two or more, draws one press per account and waits. Each app receives the Planner's request written for it, with a sentence asking for no password, code or card field and, when the client sent it, your local time and time zone.

For what no installed app can do, the Planner calls `search_store` with words of its own: the marketplace's search, the installed apps left out, each app answered by its name, publisher, description and skills. The plan offers the apps it chose, by id, each with the request it would send once installed; one is accepted only when this plan's own search returned it and it isn't installed. An attempt takes at most five steps — the three readers, the search, and the answer — and a plan that never searches never waits on the marketplace.

### Composes one screen

In the same call the Planner designs the layout — a surface in the shell's own catalog with a slot per app, a slot for the merged view when there is one, and any words of its own. Its answer is read as it's written: the apps are asked the moment it has written who answers, and the layout reaches the client piece by piece, each piece once it passes its own check. Each app's UI fills its slot as it arrives, in the app's own design system, with the app's name above it; the name is the shell's, and the app can't hide it. Nothing an app sends is shown before the whole layout has passed its checks. A layout that fails them is written again, the apps already asked left as they are; failing twice, it's taken down and the apps are cancelled.

### Answers a question asked again at once

The same question, asked again with the same apps and accounts, gets the plan written for it last time, checked again, with no model called: up to 200 plans for up to 7 days, kept beside the journal. A plan that read the platform's state or searched the Store is never kept, and one an app failed on is dropped. Each model's fixed prompt is held in its provider's cache for an hour from its last use. Why, and the sources behind it: [the design record](../../docs/design/orchestrator.md#plan-cache-and-prompt-caches).

### Merges across apps

When the plan reserves a merged view and at least two apps answer, the Synthesizer, a second model call, writes the view as wiring rather than values: every cell a formula pointing into an app's data, which the client computes and keeps live as the data changes, with no further model call. When the merge is over one thing seen by several apps, the Synthesizer says which entries are the same thing, and each claim is checked against the data before it's accepted. Take the first row of the table at the top, issue A2U-5:

```text
Linear    issue A2U-5    title "Say on the canvas when an utterance fails"   status "In Review"
GitHub    PR #6          title "Say on the canvas when an utterance fails"   branch "ekkicb71/a2u-5-say-on-the-canvas-…"
CircleCI  run 6039cf16   status "Success"                                    branch "ekkicb71/a2u-5-say-on-the-canvas-…"
```

The Synthesizer writes the row as formulas pointing at those entries, with a match claim naming the facts that make them one work item:

```text
status   value(linear   /issues[id="A2U-5"]/status)
pr       value(github   /prs[repository="retz8/a2uiverse",number=6]/number)
ci       value(circleci /runs[id="6039cf16-…"]/status)

match
  same title    equal(linear …/title,   github …/title)
  same branch   equal(github …/branch,  circleci …/branch)
```

The orchestrator runs each fact against the apps' data before accepting the row; one that doesn't hold goes back to the Synthesizer with the values it found. The client then evaluates the formulas into In Review, #6 and Success, and again whenever the data they point at changes. A cell shows how sure it is and where it came from, and clicking it goes to the value in its app's slot.

### Stays honest when apps are slow or fail

- **One app failing never fails the rest.** Its slot says why — the app's own words, unreachable, timed out, a paint the client couldn't draw, a catalog it couldn't load, the app uninstalled since, a card that now lists no interface the platform speaks — and offers Retry, and its data leaves the merge. A paint stamped an A2UI version older or newer than v1.0 is not relayed, and the slot says the app is built in an older format, or a newer one, with no Retry; a live card that declares A2UI and not v1.0 fails the slot the same way before the app is asked, the card fetched again first. Retry sends again what failed: the click inside the app's answer when a click failed, otherwise the app's request from the plan; it also takes an app that answered in words alone. A paint in a catalog the app isn't entitled to first has the app's live card fetched again, given five seconds: a card naming the change brings the update tile; otherwise the slot fails with no Retry, as it does for a paint carrying a credential field the app didn't repair. A call that ends with no UI is caught the same way. An app whose card lists no interface the platform speaks isn't asked at all: that is judged before the update check and before any sign-in, on the live card the run holds or the stored one when the agent was down at startup, and a Retry from its tile fetches the live card again first, given five seconds.
- **One press at a time into an app's answer.** A press while one on that app still runs is refused and journaled, the app sent nothing.
- **The merge doesn't wait forever.** Once two apps have answered, 10 seconds with no further answer releases the merge over what arrived; a late app still fills its slot, and Include folds it in. After 300 seconds an app's slot fails, an answer arriving later kept until Retry. When the merge is built around one app's items, that app is always waited for.
- **Only the first merge is automatic.** Every later model call has a press behind it — Retry, Include or Try again — so the merged view never changes without a visible reason.

### Answers about itself

A question about A2UIVerse itself — which apps you have, what the screen can do — is answered by the Planner in the layout, with no app asked. It reads the platform's state through a small fixed set of readers, never an app's data: the installed apps list each app's accounts by label, never a credential, and its update state as last computed, in the App Library's words with how long ago — never a check run inside a plan. An answer can carry a button that opens the Store, the App Library on an app, or Publish. A need no installed app can meet gets a slot of its own: the apps the Planner found in the Store, offered there, or one quiet line when there's nothing to offer.

### Installs and updates where they're needed

- **An offer is painted from the marketplace's entries**, never the model's words: each app's name, publisher and description. With nothing to offer, the slot is "Nothing in the Store can do this yet." or "Couldn't reach the Store.", chosen from the plan's own record of its search.
- **Install fills the slot it came from.** Once the client has installed the app, it presses `useApp` naming the app and the gap, and the orchestrator turns the gap into the app's slot and sends it the request the plan offered it: no second plan. A merge already made takes the app in on arrival.
- **The update check before every dispatch.** An app whose live card names no catalog id it's installed with isn't asked: its slot takes the update tile, before the sign-in. One whose live card asks a permission the account lacks takes it after the sign-in, access being judged on the card as installed. The tile's line comes from a check of that one app, its Store entry read then: needs an update, waiting on its publisher, the Store unreached, or no update for it.
- **Update is the install by id over the held app, then the slot's Retry**, sending again what failed — unless the press was made on a surface drawn in a catalog the update dropped, when the plan's request goes instead. A Retry from the tile — Update's or Check again — fetches the app's live card again first, given five seconds, so an app back on what the Store holds is asked.

[`docs/design/store-loop.md`](../../docs/design/store-loop.md) has the whole loop.

### Signs in to apps

The **AuthVault** holds the apps' sign-ins, one entry per app and account, in an owner-only file in the state directory. A credential reaches an app only as an HTTP header on the request, as the card's scheme names it, and never reaches the client, the models, the journal or the logs.

- **The card is checked before every dispatch.** When no alternative of its sign-in requirements can be met from the vault, the slot takes the authority tile and the app isn't asked. The full tile shows once per app per page load; after that the app's slots are one quiet line.
- **Sign-in runs in a window the client opens** on the `/auth` routes. For OAuth or OpenID Connect the vault is a generic OAuth client — authorization code with PKCE at the server the card names, or the device-code flow where the card names it and offers no sign-in by redirect, registering itself by its client ID metadata document where the server takes one, otherwise by dynamic registration. A device-code sign-in shows its code on the orchestrator's code page, `/auth/code`, which opens the app's own page in a second window. A bearer token or an API key is pasted on a token page the orchestrator serves, with the scheme's `description` and the card's `documentationUrl`. Any other scheme fills the slot with "not supported here" and Manage apps; the app stays installed. The client polls the attempt and, once signed in, sends a Retry for the slot whose Sign in was pressed.
- **Accounts.** An account's label comes from the ID token's display claims and its `sub` keeps one account signed in twice as one entry; without them it's the app's name and a number, "Gmail account 2". A key account takes the name typed on the token page, else the app's name, "Shop B", else that with the day it was connected, "Shop B · connected Oct 17". A source is the app id and the number, `gmail.2`. The add-account tile, placed when you ask to add an account, starts a sign-in for the next one.
- **Expiry is silent.** A token within a minute of expiry is refreshed before the dispatch, and once after a refusal the vault didn't predict, an HTTP 401 or the gRPC status `UNAUTHENTICATED`; the slot asks to sign in again only when the refresh fails, when there is nothing to refresh, or when the refusal comes again after it.
- **More access mid-task.** An app ending its task in `TASK_STATE_AUTH_REQUIRED`, `auth-required` from an app on A2A 0.3, naming a scheme on its card and the missing scopes by their keys there, in A2A 1.0's requirement shape or A2A 0.3's, puts a request on its name row — before it has painted, its slot takes the tile asking for more access. Allow opens the sign-in for the missing scopes and sends again the press that needed them; Not now drops that press and later presses in the same fragment. A key the installed card doesn't declare makes the request invalid.
- **Sign-out and uninstall.** Signing an account out from the App Library drops it and revokes its tokens where the server advertises revocation, best-effort, answering what became of its access; uninstall does the same for every account of the app. Installing over keeps them.

**The credential bar.** No paint with a credential input reaches the screen: a paint whose components name a password, one-time code, PIN or card number — by their names or the option values their catalog declares — is refused whole, and what it had shown is taken down. The app is sent the reason once; if it doesn't repair, its slot fails with no Retry and a "Continue on" link to the card's `provider.url` or `documentationUrl`.

### Keeps every answer

Every question the client sends is an A2A context, and the orchestrator holds a composition for each — the layout, each app's slot and data, the merged view, each app's screen history — until the client closes it. A composition keeps running after the next question: its apps still answer and its merge still lands. A question can name a parent, the context it was asked from, so "add Linear to this" means that answer; each app gets its own conversation per context.

Clicking into something inside an app's answer paints a new screen in its slot, with a back arrow on its row. The orchestrator remembers the merged view for every combination of screens it has shown, so going back restores it with no model call; every screen keeps its number and none is dropped. A quick run of presses costs nothing for the screens it passes through: the check that may call the model waits until the pressing stops.

### Leaves apps' UI alone

Every app's UI passes through the orchestrator on its way to the screen, and every click back the same way, changed as little as it can be so any A2UI agent takes part as it is: surface ids are namespaced by source (`inbox` → `gmail:inbox`, or `gmail.2:inbox`), and so is the id of a function call an app asks the canvas to run, the only changes inside an app's A2UI, undone on the way in, each part otherwise passed in the form and with the marks its app gave it; a part is A2UI by what it holds, one message or a list, read from an app's messages and never from an artifact; a press goes to an app as one message in a part marked `application/a2ui+json`; every event is stamped with the app that painted it, and with the build of each catalog the registry holds, which the client draws it in; only the orchestrator ends a turn, each app's own "done" held back; each app sees only its own data when the client sends the screen's data back; and each app is told which catalogs it may paint in — the basic catalog, and each catalog handed at its install whose build is packed for the host-module interface the platform supplies — a paint in any other refused at the orchestrator.

<details>
<summary><b>Modules</b></summary>

| Module        | Where                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Registry      | `src/registry/`       | The installed apps, their cards and the catalog table, persisted in the state directory; install — from a pack or from the marketplace by id — uninstall and their routes; the update check and the automatic build update; the update tile's finding; A2UIVerse's own card beside the apps                                                                                                                                                                                                                                                                                                                                                                               |
| Embedder      | `@a2uiverse/embedder` | One small embedding model, in-process, no API key — the workspace package the marketplace's index ranks with too, so a question ranks the same against both                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Card          | `@a2uiverse/card`     | The one reading of a card, the fetch of a live card, the interface the platform takes and when two cards are the same: the workspace package the client, the marketplace and Stellify read cards through too                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Router        | `src/router/`         | Ranks the apps against the question and returns a shortlist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Planner       | `src/planner/`        | The first model call, read as it's written: the layout, which apps to ask, a title for the answer. On demand it reads the installed apps, the composition the question was asked from and the questions before it, never app data, and searches the Store (`search_store`)                                                                                                                                                                                                                                                                                                                                                                                                |
| Synthesizer   | `src/synthesizer/`    | The second model call: the merged view's wiring, validated, with one retry; a question's first merge followed as the model writes it, each row checked and painted on its own                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| AuthVault     | `src/vault/`          | The sign-ins: the vault file, the generic OAuth client, the schemes it can do, the card checked before a dispatch, the header a dispatch carries, refresh, revocation, the sign-in routes and their pages                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Marketplace   | `src/marketplace/`    | The Store's reads relayed and annotated, the preview's artifact files checked on the way through, and the publisher Publish holds: its file, claim, sign-in, sign-out, publish and unpublish relayed with its token                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Accounts      | `src/accounts/`       | Each app's sources, one per account, and what each is called                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Composition   | `src/composition/`    | One composition per context, the shell's own paints, the relay, each app's data, when to merge, the presses, the fragment histories, and which refs still hold                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| AgentsPool    | `src/agentsPool/`     | The connections to the apps, through the dial of `@a2uiverse/smoke-transport`, which walks each card's interfaces from the one that last answered: requests, time limits, cancel; the credential header, a refusal for sign-in and an auth-required state, the credential bar over what they paint, and the update check before a dispatch and the catch after it                                                                                                                                                                                                                                                                                                         |
| IntentJournal | `src/journal/`        | One line per turn, one per install, uninstall or refusal, one per sign-in fact (started, signed in, failed, expired, refreshed, revoked, a request for more access, Not now, superseded, signed out, renamed), one per fetch of a signed card, one per fetch of an account's own card, and one per publisher act, never a credential or a token, appended to `STATE_DIR/intent-journal.jsonl`; on a turn, what each model request of the plan and the merge cost in time and tokens, each with its time to first token, each tool's time, the shortlist's, the model and the effort, when the layout's first piece and the merge's first row left and when the final left |
| Executor      | `src/executor.ts`     | The A2A entry point that runs it all                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

The Planner runs on Claude Sonnet 5.5 and the Synthesizer on Gemini by default, both through the Vercel AI SDK.

</details>

## Further reading

- [`docs/design/orchestrator.md`](../../docs/design/orchestrator.md) — every step of a turn.
- [`docs/design/synthesis.md`](../../docs/design/synthesis.md) — the merged view.
- [`docs/design/authority.md`](../../docs/design/authority.md) — sign-in, accounts and the credential bar.
- [`docs/design/a2ui-on-a2a.md`](../../docs/design/a2ui-on-a2a.md) — an A2UI part on A2A 0.3 and 1.0: how it is read, how the platform writes one, and when an answer that asks for sign-in has ended.
- [`docs/design/app-install.md`](../../docs/design/app-install.md) and [`docs/design/marketplace.md`](../../docs/design/marketplace.md) — install, from Stellify's pack to the client's load, and from the marketplace by id.
- [`docs/design/trusted-page.md`](../../docs/design/trusted-page.md) — the Store, the App Library and Publish over these routes.
- [`docs/design/store-loop.md`](../../docs/design/store-loop.md) — an app offered, installed and updated in the slot that needs it.
