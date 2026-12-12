# Authority: how an app gets signed in

This guide explains **authority** in A2UIVerse: how an app that needs you signed in gets its sign-in, and how no password, token or key ever reaches the canvas, the models, the journal or the logs. It's written for a frontend engineer meeting A2UIVerse for the first time. It starts with the ideas, walks one question from start to finish, then opens up the machinery, and ends with the design decisions and where the code lives.

One example runs through the whole guide: the question _"what needs my attention today?"_, asked on the deterministic roster, where each of the five apps answers from its recorded data and signs in with made-up accounts on its own sign-in page. GitHub and Linear are signed in already; Gmail and Google Calendar aren't. You can run it yourself (see [Trying it](#trying-it)).

<p align="center">
  <img src="../images/authority-first-paint.png" width="720" alt="The first paint: Google Calendar and Gmail each ask to sign in, while GitHub and Linear answer and the merged view joins them">
  <br>
  <em>The first paint. Google Calendar and Gmail each ask you to sign in; GitHub and Linear answer, and the merged view joins those two.</em>
</p>

## Problem it solves

Most apps answer only for someone signed in: Gmail has to know whose inbox. Letting apps on a shared canvas sign people in raises four problems.

1. **Who asks?** If every app drew its own sign-in form, any app could draw one that looks like another's and collect its password. So only the shell asks you to sign in, and no app may paint a password field at all.
2. **Where does the credential live?** Not in the page: the client runs every app's UI side by side. Not with the models: the Planner and the Synthesizer read prompts and write text that's logged. Not in the journal. It lives in one place, the orchestrator's **AuthVault**, and leaves it only as a header on a request to the app that issued it.
3. **The screen can't wait.** A question touching four apps shouldn't stall because one of them needs a sign-in. The other three answer; the one that needs it asks, in its own slot.
4. **Apps come from anyone.** An app is an A2A agent with a card. A2UIVerse has to sign in to it as its card says, with no code written for one vendor or another.

The answer, in one line: **the card says what sign-in an app needs, the shell asks, the vault holds, and a header carries.**

```mermaid
flowchart LR
    C["The app's card<br/>securitySchemes, securityRequirements"] --> V{"AuthVault:<br/>an account that meets it?"}
    V -->|"yes"| D["Dispatch,<br/>the credential as a header"]
    V -->|"no"| T["The slot asks:<br/>the authority tile"]
    T -->|"Sign in"| W["A window:<br/>the app's own sign-in page"]
    W -->|"the callback"| V2["AuthVault keeps the tokens"]
    V2 -->|"the client resumes the slot"| D
```

## Six ideas to hold on to

### 1. An app asks on its card

An app says what sign-in it needs in its A2A agent card, in two fields A2A already has. **`securitySchemes`** names each way to sign in, under a key. **`securityRequirements`** says which of them a request needs. Gmail's card, as the marketplace stores it (trimmed):

```jsonc
{
  "name": "Gmail",
  "securitySchemes": {
    "signIn": {
      "oauth2SecurityScheme": {
        "oauth2MetadataUrl": "http://localhost:11002/.well-known/oauth-authorization-server",
        "flows": {"authorizationCode": {
          "authorizationUrl": "https://<tunnel>-11002.asse.devtunnels.ms/oauth/authorize",
          "tokenUrl": "http://localhost:11002/oauth/token",
          "refreshUrl": "http://localhost:11002/oauth/token",
          "scopes": {
            "messages": "Read your email",
            "inbox": "See your inbox",
            "organize": "Write drafts and label your email"
          }
        }}
      }
    }
  },
  "securityRequirements": [{"schemes": {"signIn": {"list": ["inbox"]}}}]
}
```

`securityRequirements` is a list of alternatives, each a set of schemes that must all hold at once: an **OR of ANDs**. Here there's one alternative, the `signIn` scheme with the `inbox` scope. An empty list, or an empty alternative, means no sign-in is needed. The `scopes` map gives each scope's **words**, written for the person who will read them. Those words are what the shell shows; nothing else on the canvas describes what an app may do.

Gmail's card is written for A2A 1.0. The scheme's kind is its one member, `oauth2SecurityScheme` here, and this guide says the kinds in plain words: OAuth, OpenID Connect, a bearer token and an API key. A card written for A2A 0.3 names the kind in a `type` field, `oauth2`, `openIdConnect`, `http` or `apiKey`, and says which schemes a request needs in `security`, where a card written for 1.0 says it in `securityRequirements`. The platform reads either one through the card's one reading, into one shape ([`card.md`](card.md)). The stored card holds both: the Python A2A SDK that serves Gmail's card writes A2A 0.3's fields beside 1.0's, for a client on A2A 0.3.

### 2. A source is an app and its account

Once an app has accounts, everything the orchestrator keeps is keyed by **source**: the app and one of its accounts, written `<app>.<n>`. Gmail with two accounts is `gmail.1` and `gmail.2`, two slots, two conversations with the agent, two copies of the data. An app whose card asks no sign-in keeps its bare id. An app that asks sign-in but holds no account yet is planned as the account its next sign-in will create, `gmail.1`. [`orchestrator.md`](orchestrator.md#sources-an-app-and-its-account) has the keying.

Each account has a **label**, taken from the sign-in itself: the email, user name or name the ID token carries, otherwise "Gmail account 2". A key account is named when it's connected, on the token page ([Connect](#connect-a-pasted-key)). When an app has more than one account, its fragments show the label beside the app's name: "Gmail · you@example.com". Renamed from the App Library, the label is yours from then on: "Personal", kept through every later sign-in.

### 3. The credential rides a header, and only the vault holds it

A credential travels only on the A2A request, as the header the card's scheme names: `Authorization: Bearer …` for OAuth and a bearer token, the scheme's own header for an API key. On JSON-RPC and HTTP+JSON it is that HTTP header, and on gRPC it is one metadata entry under the header's name in lowercase. It is never part of a message, so it never reaches a partition, the models or the client. The **AuthVault** is the one place that holds credentials: an owner-only JSON file in the orchestrator's state folder, one entry per (app, account).

### 4. Our agents are their own sign-in front door

The vault doesn't sign in to Google. It signs in to **Gmail's agent**, which runs its own small OAuth server: the sign-in page, the token endpoint, refresh, revocation, an ID token. The agent signs in to Google on its side and keeps Google's token; the vault keeps only the token the agent issued.

```mermaid
flowchart LR
    V["AuthVault<br/>(orchestrator)"] -->|"the agent's token"| A["Gmail's agent<br/>(its own OAuth server)"]
    A -->|"Google's token"| G["Google"]
    V -.never sees.-> G
```

The agent kit gives every app built on it this front door ([`agent-kit.md`](agent-kit.md) has the kit). In live mode the agent's sign-in page sends you on to the vendor's real sign-in; in deterministic mode it offers made-up accounts on a chooser. The vault can't tell the two apart, and doesn't need to. An agent from someone else is read as its card declares; nothing A2UIVerse-specific is asked of it.

### 5. The tile is the consent; a window is the sign-in

When a slot needs a sign-in, the shell draws the **authority tile** in it: what's needed, the scopes in the card's words, one button, and that it opens a new window. The tile is the consent. There is no second dialog, and no "decline" button: the rest of the canvas never waits on it. Pressing it opens the sign-in in a **real browser window**, never in a frame inside the canvas, and the canvas learns how it ended only from the orchestrator. When the app's live card says it serves an extended card, the orchestrator first asks for the one the agent serves the account that just signed in, within five seconds, and only then says the sign-in ended ([`card.md`](card.md#an-accounts-own-card)). Then the client sends a **resume** for the slot it was pressed in, and the slot paints in place, dialing from that card.

An app can also sign you in by a short code you give on its own page, OAuth's device-code flow. Then the window opens on a page of the orchestrator's that shows the code, and the app's page opens from it in a second window. The canvas says the same words either way ([Device code](#device-code-a-code-given-on-the-apps-page)).

### 6. Two triggers: before the dispatch, and in the middle of it

The orchestrator checks each app's card against the vault **before** dispatching to it. When nothing in the vault meets the card, the slot takes the tile at first paint and the agent isn't called at all. That covers most cases. What the card can't predict, the agent says while it works, in one of two ways A2A gives it: a **refusal for sign-in**, HTTP 401 on JSON-RPC and HTTP+JSON or the status `UNAUTHENTICATED` on gRPC (the token stopped working: the vault refreshes it, or the slot asks to sign in again), or the task ending in the **auth-required** state, `TASK_STATE_AUTH_REQUIRED` on the wire and `auth-required` from an agent on A2A 0.3, naming the scopes it's missing (the person pressed something that needs more access). The second is a **request for more access**, and it's asked on the fragment's attribution row, so the fragment stays.

## One question, end to end

```mermaid
flowchart TD
    Q["You ask: what needs my attention today?"] --> P["1. The Planner picks GitHub, Linear,<br/>Gmail and Calendar, and a merged view"]
    P --> S{"2. Each slot's card<br/>against the vault"}
    S -->|"github.1, linear.1: ready"| D["Dispatched with their headers"]
    S -->|"gmail.1, calendar.1: need sign-in"| T["The authority tile,<br/>never dispatched"]
    T -->|"3. Sign in (Gmail)"| W["Window → Gmail's agent → the callback"]
    W --> R["The client resumes gmail.1;<br/>painted in place, included in the merge"]
    R -->|"4. Open a thread"| E["auth-required: messages<br/>→ Needs access"]
    E -->|"Allow"| W2["Window for more access<br/>→ the press sent again"]
    W2 -->|"5. Add another Gmail account"| A["The add-account tile → gmail.2"]
    A -->|"6. Ask again"| M["gmail.1 and gmail.2 labelled;<br/>Calendar a quiet line"]
```

**1. The starting state.** The vault holds two accounts: `github.1`, signed in as GitHub's made-up account `retz8`, and `linear.1`, as `me@example.com`. Gmail and Calendar hold none. You ask _"what needs my attention today?"_. The Planner chooses the apps whose cards show something waiting on you (mail to answer, a meeting, a review asked of you, an issue assigned to you) and a merged view over them. It plans Gmail and Calendar as `gmail.1` and `calendar.1`: the accounts their first sign-ins will create.

**2. The first paint.** Before anything is dispatched, the executor asks the vault for each slot's **standing**. `github.1` and `linear.1` are **ready**: their accounts meet their cards. `gmail.1` and `calendar.1` **need sign-in**: Gmail's card asks for `signIn` with `inbox`, and the vault holds nothing for Gmail. Those two slots take the authority tile in the very first paint, and their agents are never called; the journal keeps each as a dispatch that failed needing sign-in, the authority it asks beside it. The orchestrator paints the slot `state: "authority"` with what it asks:

```jsonc
// gmail.1's Slot in the first paint (trimmed)
{"component": "Slot", "source": "gmail.1", "state": "authority",
 "authority": {"cause": "signIn", "scopes": ["See your inbox"]}}
```

The shell catalog draws it: "Sign in to Gmail to show it here.", "Gmail will be able to" over "See your inbox", **Sign in**, and "Opens Gmail's sign-in in a new window". The progress line says "Gmail not signed in". GitHub and Linear answer as usual, and the merged view joins them. To the merge, a slot that needs sign-in is like a failed one: it counts as done at once, so the merge doesn't wait for it, and once it's signed in its data is folded in when it arrives.

This is the first time this page load has asked about Gmail or Calendar, so each gets the **full tile**. The orchestrator remembers that per page load: the next slot for either, on any canvas, is the quiet line instead (step 6).

**3. Gmail: Sign in.**

<p align="center">
  <img src="../images/authority-sign-in.gif" width="720" alt="Gmail's tile, then its waiting form, then the made-up account chooser, then Gmail's fragment painted in the slot">
  <br>
  <em>Sign in, the waiting form, Gmail's account chooser in the new window, and Gmail painted in place.</em>
</p>

```mermaid
sequenceDiagram
    participant Canvas as Client
    participant Window as Sign-in window
    participant Orch as Orchestrator (AuthVault)
    participant Agent as Gmail's agent
    Canvas->>Window: open /auth/start?attempt&canvas&source=gmail.1
    Window->>Orch: GET /auth/start
    Orch->>Agent: its authorization-server metadata
    Orch-->>Window: a cookie for the attempt, and a redirect to the agent's sign-in
    Window->>Agent: GET /oauth/authorize (PKCE, state, nonce)
    Note over Window,Agent: you choose you@example.com
    Agent-->>Window: redirect to the orchestrator's callback, with a code
    Window->>Orch: GET /auth/callback?code&state
    Orch->>Agent: the code exchanged for tokens
    Note over Orch: gmail.1 written to the vault
    loop every second
        Canvas->>Orch: GET /auth/attempts/:attempt
    end
    Orch-->>Canvas: signed in, as gmail.1
    Canvas->>Orch: retry gmail.1
    Orch->>Agent: the plan's request, with Authorization: Bearer
```

Pressing **Sign in** opens a window on the orchestrator's **start route**. The client names an **attempt**, an id it just made, so it can ask about this sign-in later, along with the canvas and the source. The window is opened with `noopener,noreferrer`, so the canvas gets no handle on it. While the window is open, the slot shows the **waiting form**: "Finish signing in to Gmail in the window that opened.", a spinner over "Waiting for you to finish signing in", then **Open the sign-in again** and **Cancel**. The form stays until the sign-in ends, you cancel, or the attempt runs out after ten minutes, because the window may have opened as a tab that hides the canvas.

At the start route, the vault reads Gmail's card, fetches the agent's authorization-server metadata, and finds out how to introduce itself. Gmail's agent accepts a **client ID metadata document**: a small JSON file the orchestrator serves about itself, whose address *is* its client id. The vault then sends the window to the agent's sign-in page with the scope `inbox`, plus `openid` for an ID token, a PKCE challenge, a random `state` and a `nonce`. On the deterministic roster that page is the account chooser, offering Gmail's two made-up accounts. You choose `you@example.com`.

The agent sends the window back to the orchestrator's **callback** with a code. The vault exchanges the code for tokens, checks the ID token's signature, issuer, audience and nonce, and writes the account: `gmail.1`, labelled `you@example.com`, with the scopes it was granted. The window says "You're signed in to Gmail", counts down five seconds and closes itself. Meanwhile the client has been asking about the attempt every second; it now hears "signed in, as `gmail.1`" and sends the slot's `retry`. The orchestrator dispatches the plan's request to Gmail with the new header, Gmail's fragment paints where the tile was, and the merged view takes Gmail in: "Including Gmail…", then "Joined Linear, Gmail and GitHub".

The journal records the sign-in as facts, never a secret:

```jsonc
{"kind":"signIn","event":"started","appId":"gmail","source":"gmail.1","purpose":"first","schemeKind":"oauth","scopes":["inbox"], …}
{"kind":"signIn","event":"signedIn","appId":"gmail","source":"gmail.1","purpose":"first","account":"new", …}
```

**4. A thread opened: a request for more access.**

<p align="center">
  <img src="../images/authority-needs-access.png" width="720" alt="Gmail's fragment with a Needs access chip on its attribution row and a card asking to read your email, with Allow and Not now">
  <br>
  <em>Opening a thread needs "Read your email". The fragment stays; the request sits on its attribution row.</em>
</p>

The first sign-in let Gmail see the inbox, nothing more. Opening a thread needs `messages`: in Gmail's sign-in config, the `open-thread` action needs that scope. So when you press a thread, Gmail's agent doesn't run the action. It ends the task in A2A's auth-required state, `TASK_STATE_AUTH_REQUIRED`, with one line of text for a plain A2A client and the request in A2A 1.0's requirement shape, the one the agent kit writes:

```jsonc
// the status message's parts
[{"text": "More access is needed: Read your email."},
 {"data": {"securityRequirements": [{"schemes": {"signIn": {"list": ["messages"]}}}]}}]
```

The orchestrator reads the request in that shape or in A2A 0.3's, `{"security": [{"signIn": ["messages"]}]}`, from an agent on either A2A version, and holds it in the one shape, A2A 1.0's. The answer has ended when the state arrives, whether or not the agent closes its stream ([`a2ui-on-a2a.md`](a2ui-on-a2a.md) has both). The orchestrator never relays this. The vault reads it against the card **as installed**: `signIn` is a scheme the card declares, and `messages` is one of its scopes, so the request is valid. A key the installed card doesn't declare would make it invalid; it would fail like a malformed paint, and no consent would be shown. The vault works out what's missing (`messages`, since `gmail.1` holds only `inbox`) and journals an `escalationRequested`. Because Gmail's fragment is already on screen, the slot keeps it, and its `Attribution` is painted with `escalation: {scopes: ["Read your email"]}`. The shell catalog draws a fixed-width **Needs access** chip on the row and a card over the fragment's top: "Gmail needs more access to finish this.", "It will also be able to" over "Read your email", **Allow** and **Not now**. Nothing under it moves. The orchestrator **keeps the press** that asked.

- **Not now** sends `dismiss`. The request and the kept press are dropped, the chip goes, the fragment stays as it was, and the journal says `notNow`.
- **Allow** opens the window for `gmail.1` again. This time the vault asks only for the missing `messages`, and it names the account by sending its ID-token subject as `login_hint`. Gmail's agent finds that account, so on the deterministic roster there's no chooser at all. The new token carries everything granted so far, `inbox messages`. Signed in, the client sends `retry`, and the orchestrator sends the kept press again: the thread opens. A `retry` that never reaches the orchestrator leaves the kept press where it was; the card then says the access is held, and its Try again sends the same `retry` ([`client.md`](client.md#sign-in-a-window-a-poll-a-resume)).
- **A different press** inside the fragment drops the request, with its kept press, and the journal says `superseded`. Allow can't later send a press you've moved on from.

**5. A second Gmail account.**

<p align="center">
  <img src="../images/authority-add-account.png" width="720" alt="The add-account tile for Gmail, listing both accounts already added, and the progress line saying the personal account was added">
  <br>
  <em>"Add another Gmail account." The progress line says which account was added; the tile now lists both.</em>
</p>

You ask _"add another Gmail account"_. The Planner places a `Slot` holding `addAccount: "gmail"` and dispatches nothing for it. The painter fills in, from the vault and the card, the accounts already added by label and what a new account's first sign-in will let Gmail do. The shell catalog draws it like a full authority tile: "Add another Gmail account.", "Already added: you@example.com", "Gmail will be able to" over "See your inbox", **Add account**, and the new-window line.

**Add account** opens the start route with the **bare app id**, `source=gmail`. The vault takes the app's next account, `gmail.2`, as it stands when the window opens. You choose `you.personal@example.net`. Its ID token's subject is new to Gmail, so it becomes a new entry. The progress line says "Added you.personal@example.net to Gmail.", and the tile's `retry` repaints it listing both accounts. Had you chosen `you@example.com` again, its subject would have matched `gmail.1`: the same account signed in twice stays one, and the line says "you@example.com was already added to Gmail."

**6. The question asked again.**

<p align="center">
  <img src="../images/authority-two-accounts.png" width="720" alt="Two Gmail fragments, each labelled with its account, and Google Calendar's slot as one line: Not signed in, Sign in">
  <br>
  <em>Each Gmail account in a slot of its own, labelled. Calendar, asked about before on this page load, is one quiet line.</em>
</p>

The Planner now sees Gmail's two sources, each by its label. A question about what's waiting gathers from every account, so `gmail.1` and `gmail.2` each get a slot. With two accounts, every Gmail fragment's attribution shows its label, "Gmail · you@example.com" and "Gmail · you.personal@example.net", and so does every row of the merged view. Calendar still holds no account. This page load has already shown Calendar's full tile once, so its slot is one **quiet line** where its fragment would sit: "Not signed in · Sign in". The line is a full sign-in on its own: pressing it opens the same window.

## Inside the machinery

### Reading a card

`cardNeed` (`vault/schemes.ts`) turns a card, as read, into one of three answers. It reads the card's sign-in requirements (`security` on a card written for A2A 0.3, `securityRequirements` on one written for 1.0) and its schemes in the one shape the reading gives them.

- **None:** the card has no requirement, or one of its alternatives is empty.
- **Sign in:** at least one alternative is usable. That means it names exactly one scheme, and the vault supports that scheme. Usable alternatives are kept in the card's order, and the first one is followed, with one exception: a sign-in by redirect goes ahead of the device-code flow. Each device-code alternative listed before the last redirect alternative moves to just after it, and nothing else moves, a pasted key or token included.
- **Unsupported:** no alternative is usable.

| Scheme on the card | The vault |
| --- | --- |
| `oauth2SecurityScheme` with the authorization-code flow | Signs in with OAuth by redirect, discovering the server from `oauth2MetadataUrl`, or the well-known address at the authorization URL's origin |
| `oauth2SecurityScheme` with the device-code flow | Signs in with OAuth by a code given on the app's own page, discovering the server from `oauth2MetadataUrl`, or the well-known address at the device authorization URL's origin |
| `openIdConnectSecurityScheme` | Signs in with OAuth by redirect, discovering from `openIdConnectUrl` |
| `httpAuthSecurityScheme` with `scheme: bearer` | Opens the orchestrator's **token page** for a token to paste |
| `apiKeySecurityScheme` with `location: header` | Opens the token page for a key, sent in that header |
| Anything else (HTTP basic, mutual TLS, an API key in a query string, OAuth with any other flow), or two schemes required at once | Not supported here |

The order is the card package's `redirectFirst`, which Stellify's credential chooser and the trusted page's sign-in line use too, so all three follow the same alternative ([`card.md`](card.md#reading-sign-in)). A card listing the device-code flow, then a key, then the authorization-code flow is followed by the key.

### Standing: whether a dispatch may go

Before each dispatch, `standing(source)` answers with no network call:

| Standing | When | The slot |
| --- | --- | --- |
| `open` | The card asks no sign-in | Dispatched, no header |
| `ready` | The account's scheme and scopes meet one alternative | Dispatched, with the header |
| need `signIn` | No account | "Sign in to Gmail to show it here." |
| need `signIn`, `connect` | No account, and the scheme is a pasted key or token | "Connect Shop B to show it here." |
| need `signIn`, `more` | The account is held but short of scopes the card now requires | "Gmail needs more access to show it here.", **Allow** |
| need `again` | The account's refresh failed, or it was refused after one | "Your Linear sign-in has run out.", **Sign in again** |
| need `unsupported` | No alternative the vault can do | "Signing in to Acme Wiki isn't supported here.", **Manage apps** |

Standing is judged against the card **as installed**. An account's own card, the extended card its agent serves it, is never read for sign-in: what it names of schemes and scopes changes nothing. The live card is read only to see that the app has changed: once the account meets the installed card, the update check judges the same account against the live card, and an account short of a permission only the live card asks takes the update tile rather than this tile — the new permission asked only through the update's consent card, once the Store has that card. After such an update, a slot whose account still lacks it takes the `more` tile, a second step, as an app installed from a slot that needs sign-in takes its tile once installed: the install's consent and the sign-in stay two consents ([`store-loop.md`](store-loop.md)).

An app the platform can't reach is asked no sign-in. Reachability is judged first, on the card a dispatch would dial from: a card that lists no interface the platform speaks leaves the slot pending at first paint, and its dispatch fails with the failure tile, "This app now connects in a way A2UIVerse can't use." ([`card.md`](card.md)).

The painter turns the need into the `Slot`'s `authority` prop: the cause (`signIn`, `connect`, `more`, `again` or `unsupported`), the scopes in the card's words, and `quiet` when the full tile was already shown. `prepare(source)` is the same check made just before sending, which also refreshes a token that expires within a minute.

### Full tile once per page load

Every message the client sends names its **page load**, a session id made when the page loads ([`client.md`](client.md#sign-in-a-window-a-poll-a-resume)). The vault keeps a set of app ids per session id. `quietFor(session, app)` answers false the first time it's asked about an app, and marks it; after that it answers true, and the slot is painted `quiet`. A reload is a new session, and the full tile comes back.

### Vault file

```jsonc
// <state>/vault/vault.json, owner-only (0600 in a 0700 folder)
{
  "version": 1,
  "apps": {
    "gmail": {
      "next": 3,                      // the ordinal the next sign-in takes, never reused
      "accounts": [
        {"n": 1, "label": "you@example.com", "scheme": "signIn", "kind": "oauth",
         "secret": "…", "refresh": "…", "expiresAt": 1791543394000,
         "issuer": "http://localhost:11002", "clientId": "https://…/auth/client.json",
         "tokenEndpoint": "…", "revocationEndpoint": "…",
         "scopes": ["inbox", "messages"], "sub": "…"}
      ]
    }
  },
  "registrations": {}                 // dynamic registrations, by the server's issuer and our return address
}
```

The file is written whole on every change, through a temporary file and a rename, so a crash never leaves half a file. Writes are chained on one promise, so the last state always lands last. An account whose refresh failed carries `again: true`. A pasted key's account carries `keyHash`, a hash of the key, so pasting the same key again finds the same account.

### Attempt: one sign-in in flight

An **attempt** is the vault's record of one sign-in, held in memory:

| Field | What it's for |
| --- | --- |
| `id` | Made by the client (24 random bytes); the client polls by it |
| `binding` | A random value set as an `httpOnly` cookie on the window at the start route; every later step must carry it |
| `canvas`, `source`, `n` | Where the sign-in was pressed, and the account it's for |
| `purpose` | `first`, `again`, `escalation` or `addAccount` |
| `scheme`, `keys` | The scheme followed and the scopes asked |
| `oauth` | The server's metadata, the client id, the PKCE verifier, `state`, `nonce`, and the account's `sub` when the sign-in is bound to one |
| `device` | For a device-code sign-in: the server's metadata, the client id, the device code, the user code and the address the code page opens, the wait between asks, and the account's `sub` when the sign-in is bound to one |
| `state` | `pending`, then `signedIn`, `failed` or `expired`: after ten minutes, or for a device-code sign-in when the server says its codes have run out |

The scopes asked depend on the purpose. A **first** sign-in or an **added account** asks the first usable alternative's scopes. A request for **more access** asks only the missing ones. **Signing in again** asks what the account held together with what the card requires. The vault itself never takes a scope from the address. An attempt that has ended stays readable for another ten minutes, so the client's next poll, or a callback arriving twice through the tunnel, is answered as it ended.

### Following the server: discovery and registration

The vault is a **public client**: it has no secret, and it proves itself with PKCE. It reads the server's metadata (RFC 8414, or OpenID Connect discovery). Then it introduces itself the first way the server allows:

1. **A client ID metadata document**, when the server advertises support for one and can reach it. That means the document's address is https, or the server is on this machine. The document is served at `/auth/client.json`, and its address is the client id. It declares the three grants the vault uses: the authorization code, refresh, and the device code. On the deterministic roster every agent is on this machine, so the vault keeps no registration.
2. **Dynamic registration** (RFC 7591), where the server offers it. The registration names those of the three grants the server's metadata lists in `grant_types_supported`; metadata listing none gets the authorization code and refresh, and the device code where it names a device authorization endpoint. The client id it gets back is kept per server issuer and return address, so it registers once. A server that later answers `invalid_client` has forgotten it; the registration is dropped and made again next time. A registration made before the vault used the device code lacks that grant, and a server that refuses it for a device-code sign-in (`unauthorized_client` or `invalid_client`) has it dropped too: made again at once when the refusal answers the request for the codes, the next time when it answers an ask of the token endpoint.
3. Neither: the sign-in can't start, "this sign-in is not supported here".

The vault stays one client, public and with no secret, whichever flow it signs in by.

It always asks for `openid` when the server supports it, whatever the card's scopes, so an ID token comes back with the account's `sub` and a label.

### Protecting the sign-in routes

The `/auth/*` routes have to be reachable from the browser with no secret, so they're protected by what a page on another site can't hold:

| A forged… | Is stopped by |
| --- | --- |
| Start for someone else's canvas | The attempt id is the client's own (random) and used once, and the start route refuses a canvas the orchestrator doesn't hold |
| Callback (login CSRF: your browser signed in to the attacker's account) | The callback must carry the cookie set on this window at start, the `state` that matches it, the PKCE verifier only the vault has, and an ID token with its `nonce` |
| Post of a key into the token page | The form's `Origin` must be one of the orchestrator's own: its public address, or its local one, since a dev tunnel rewrites `Origin` to the local address |
| Read of the code page from another browser | The page must carry the cookie set on the window at start; a copy of its address shows nothing but "This sign-in can't start" |
| Scope in the address | Nothing in the address sets a scope; the vault decides what's asked |
| Page in a frame | `X-Frame-Options: DENY` and `frame-ancestors 'none'` on every page |

Every page is served `Referrer-Policy: same-origin`. That keeps the `Origin` header on the orchestrator's own form, which `no-referrer` would turn into `Origin: null`, and sends no referrer anywhere else.

### Callback: who signed in

The callback exchanges the code, checks the ID token, and finds the account. A device-code sign-in lands its tokens the same way once the token endpoint answers with them, with no `nonce` to check ([Device code](#device-code-a-code-given-on-the-apps-page)).

- **First sign-in, or an added account:** an account with the same `sub` is the same account, so it's updated and the outcome says `existing`. Otherwise it's a new account under the app's `next` ordinal.
- **More access:** the account stays bound. A different `sub` coming back fails the sign-in, "signed in as a different account". The outcome carries the cause `otherAccount` and the label of the account the access was asked for. The window says "That was a different account" over "Close this window, then press Allow again and sign in to Gmail as work@example.com.", and the client says "That was a different Gmail account. Press Allow again and sign in as work@example.com." on the progress line of the slot's canvas, until a sign-in on that slot succeeds.
- **Signing in again:** the account stays bound. A different `sub` coming back means the agent lost the account, for example its store was emptied. The account is **re-bound** to the new identity: its tokens, `sub` and label replaced, and the journal record marked `rebound`. The client then says "Signed in to Linear as …" on the slot's canvas. If the new identity is one the app already holds as another account, the sign-in fails, "that account is already added".
- **A slot's account signed out since:** the slot signs it back in under its own number. An identity, or a pasted key, that another of the app's accounts holds fails the sign-in, "that account is already added".
- **Already added, refused:** in both of the last two cases the outcome carries the cause `accountHeld`, or `keyHeld` for a pasted key, and the label of the account that holds it. The window says "That account is already added" over "bob@example.com is already added to Gmail. Close this window and sign in with a different account.", or "That key is already added" over "This key is already added to Shop B, as Shop B · connected Oct 17. Close this window and connect with a different key.". The progress line of the slot's canvas says "bob@example.com is already added to Gmail. Sign in with a different account." or "That key is already added to Shop B, as Shop B · connected Oct 17. Connect with a different key.", until a sign-in on that slot succeeds. A refused sign-in has still signed the held account in again at its server, and a server that keeps one sign-in per account and app, as the agent kit's does, has ended the held account's earlier one. So the held account takes the refused sign-in's tokens and stays signed in.

The label is the ID token's `email`, then `preferred_username`, then `name`; with none, "Gmail account 2". A label the person chose is never replaced: the account carries `named`, and a sign-in again, a re-bind or the same identity added again keeps it. A rename is trimmed, never empty, and no other of the app's accounts' labels ignoring case, so the Planner's choice between "Personal" and "Work" is never ambiguous. The granted scopes are the token response's `scope` when it has one, otherwise what was asked joined with what was held.

### Window and the poll

The client's half is in [`client.md`](client.md#sign-in-a-window-a-poll-a-resume): opening the window inside the click (a browser allows a popup only there), https only with localhost exempt, polling the attempt every second until the orchestrator says it ended, Open the sign-in again on a new attempt (whichever finishes first wins), Cancel that keeps polling, and the resume sent to the canvas the press was made on, on screen or not. The client sets no limit of its own on an attempt the orchestrator has answered for, so a device code that lives half an hour is waited on for half an hour; an attempt the orchestrator never answered for, whose window never reached the start route, is let go after eleven minutes. Once a source has signed in, the client remembers it for the page load. Another slot's Sign in for that source then sends `retry` straight away, with no window, until a tile painted for it again says otherwise. **Allow** always opens the window, because it asks for scopes the account doesn't hold.

### In the middle of a task: 401, and a request for more access

The AgentsPool sends each dispatch with the header `prepare` returned and watches the stream (`agentsPool/agentsPool.ts`):

```mermaid
flowchart TD
    S["Send, with the header"] --> R{"What came back?"}
    R -->|"events"| OK["Relayed as usual"]
    R -->|"refused for sign-in, or auth-required naming nothing"| U{"Sent once already?"}
    U -->|"no"| F["vault.unauthorized:<br/>a refresh made since? use it.<br/>Otherwise one refresh"]
    F -->|"new header"| S
    F -->|"can't refresh"| A["The slot: sign in again"]
    U -->|"yes"| A
    R -->|"auth-required naming scopes"| Q{"vault.requested:<br/>read against the installed card"}
    Q -->|"valid, scopes missing"| E["A request for more access"]
    Q -->|"a key the card doesn't declare"| I["Failed as invalid; no consent shown"]
```

**One refresh at a time per account.** Two dispatches to `linear.1` can hit an expired token together. The vault keeps a map from source to the **promise** of its running refresh, so the second caller awaits the first one's refresh instead of starting its own. The new refresh token is written to disk before the new access token is used. A refresh that fails marks the account `again`. `unauthorized` first compares the header that was refused with the account's current one: if they differ, another dispatch has refreshed already, and the new header is simply used.

**A request for more access** goes one of two ways, in `#settleAuthority` (`executor.ts`):

- **The fragment is on screen:** the slot keeps it, `slot.escalation` holds the scheme, the missing keys and their words, and the press that asked is kept as `keptPress`. `Attribution` draws the chip. Allow's `retry` sends `keptPress` again; Not now's `dismiss` drops both. A later press in that fragment drops both too, journaled `superseded`. The press itself ends `completed`, to the client and on its journal line; its dispatch is journaled `failed`, the request on its `authority`.
- **Nothing painted yet** (the first answer itself needed more): the slot takes the tile with the cause `more`, "Gmail needs more access to show it here.", with **Allow**.

A slot waiting on Allow counts as **quiescent**: the merge doesn't hold for it.

### Sign-in inside the merged view

A slot that needs sign-in behaves like a [failed source](synthesis.md#when-things-go-wrong), with its sign-in in place of Retry. It counts as settled at once, since it was never dispatched, so the merge runs over the sources that answered. Once signed in, its data is folded into the merge when it arrives. A column the Planner planned for it stays reserved, its cells reading **· not signed in**, **· not connected** or **· needs more access**. When the join is anchored on that source as its home (the merged view's rows are its entries), there's nothing to join, so the merged view collapses to a line in words with no press: "The merged view needs Linear issues, and Linear isn't signed in. Signing in to Linear brings it back." The slot's own Sign in brings the merge back.

### Agent kit's front door

An app built on the kit turns sign-in on with a `SignIn` on its config (`agent-kit/src/a2ui_agent_kit/sign_in.py`). The config holds its scopes in its customer's words, the scopes the first sign-in asks, which actions and tools need which scopes, its made-up accounts, and its live **upstream**, the vendor's own sign-in. The kit then:

- writes the card's `securitySchemes` (one OAuth scheme, `signIn`) and `securityRequirements` (the first sign-in's scopes);
- serves an OAuth authorization server next to A2A, on Authlib: metadata at `/.well-known/oauth-authorization-server`, `/oauth/authorize` with S256 PKCE required, `/oauth/token` with refresh tokens that rotate on every use, `/oauth/register`, `/oauth/revoke`, `/oauth/jwks`, and an ID token signed ES256 carrying the account's `sub`, `email`, `preferred_username` and `name`;
- refuses an A2A request without a live token it issued, with HTTP 401 on JSON-RPC and HTTP+JSON and `UNAUTHENTICATED` on gRPC;
- in a request, binds `current_account()`. An action or tool needing a scope the token lacks raises `AuthRequired`, which ends the run in `TASK_STATE_AUTH_REQUIRED` with the missing keys, as in step 4.

The sign-in page's **upstream** is where the account comes from. In deterministic and stub mode it's the chooser over the made-up accounts. Adding `fake_account=<id>` to the sign-in address skips the chooser, for the recorder and the tests; live mode refuses it. In live mode the upstream is `VendorOAuth`, the vendor's real OAuth. It's configured per vendor with its scopes mapped to the vendor's, refreshes the vendor's token five minutes before it runs out, and revokes it when the account's last sign-in ends. A `login_hint` naming an account the agent knows binds the sign-in to it, and the scopes it already granted ride along, so the new token carries the union. A hint naming no account binds nothing, and the person chooses. An app with only an API key uses `ApiKeySignIn` instead: an API key scheme on the card, and the same refusal without a known key.

### Journal and the secret sweep

Every sign-in step is one journal line of kind `signIn`: `started`, `signedIn`, `failed`, `expired`, `refreshed`, `refreshFailed`, `revoked`, `escalationRequested` (with `valid`), `notNow`, `superseded`, and from the App Library `signedOut` (with what became of the access) and `renamed` (with the old label and the new). Each line names the app, the source, the purpose and the scope keys, and never a token; a `started` line for a device-code sign-in also carries `"flow": "deviceCode"`; a write's line says who made it, `by: "page"` or `by: "token"`. `pnpm sweep:secrets` checks that for a whole sitting. It collects every secret the vault file and each agent's sign-in store hold, then searches the journal and every captured process log for them, and reports counts per file, never a secret. What reaches the browser isn't searched; the vault's own tests cover that.

## Beyond the example

### Credential bar: no password field on the canvas

No password, code or card field is ever painted on the canvas, whatever it's for. The AgentsPool checks every event before relaying it. It matches each painted component's type, its property names, and the property values the catalog declares as fixed options (every `enum` and `const` per component, read from the catalog the surface was created in) as whole words against the sdk's terms: `password`, `otp`, `card number`, `obscured` and the rest. Labels, free text and the app's data are never read, so "Forgot your password?" passes. A paint with a match is refused **whole**:

1. **Refusal.** The event isn't relayed. Any surfaces the answer already showed are taken down, and the app's running task is cancelled.
2. **Repair.** The reason alone goes back to the app once, in the same conversation: "Your last answer included a field that asks for a password, a one-time code, a PIN or a card number: … Answer the same request again without it; for anything like that, offer a link to your own website instead." The slot just loads a little longer.
3. **Fallback.** A repair that paints one again fails the slot with the cause `credential`: a tile in the client's words, no Retry, and **Continue on GitHub**, opening the card's `provider.url`, or else its `documentationUrl`, in a new tab.

Every text request the orchestrator writes to an app ends with the same advice, so most apps never trip it. An app's real ways out are its own: a scheme on its card for signing in, and a link to its own page, through `openUrl`, for a secret that's part of the content, like a payment. Showing a secret, rather than asking for one, isn't covered. The check lives in `agentsPool/credentialBar.ts`; [`orchestrator.md`](orchestrator.md) places it in the pool.

### Connect: a pasted key

Shop B, one of the mock stores, signs in with an API key: its card declares an API key scheme in a header, with a `description` in its customer's words. The slot says **Connect** instead of Sign in: "Connect Shop B to show it here.", and "Opens a page to paste your Shop B key". The quiet line says "Not connected · Connect", and the merged view's reserved column "· not connected". Connect opens the start route, which sends the window to the orchestrator's own **token page**: "Connect Shop B", "From Shop B:" over the scheme's description, a link to the card's help page, "Paste your key", "Name this account (optional)", and **Connect**. The key is posted to the orchestrator and kept as the account's secret. The account takes the name typed, or, left blank, the name the field's hint shows: the app's name for the first key account ("Shop B"), the day it was connected added for a later one ("Shop B · connected Oct 17"), and its number only if that is taken too. A typed name another of the app's accounts holds, ignoring case, falls back to that default. An account connected again keeps its name, and its page asks none. The window says "You're connected to Shop B".

### Device code: a code given on the app's page

Some apps sign you in without sending the window back to the orchestrator. The app's server hands the vault two codes: a long **device code** the vault keeps, and a short **user code**, such as `WDJB-MJHT`, that you type or check on the app's own page. This is OAuth's device authorization grant ([RFC 8628](https://www.rfc-editor.org/rfc/rfc8628)), the device-code flow that A2A 1.0 adds to a card. A card names it as an `oauth2SecurityScheme` whose flow is `deviceCode`, with `deviceAuthorizationUrl`, `tokenUrl` and `scopes`. A card written for A2A 0.3, which names no such flow, writes it the same way under `flows.deviceCode`, and the card's one reading takes it ([`card.md`](card.md#reading-a-card)).

Say a TV app's card offers only the device-code flow, with the scope `watch`, "See what you watch".

```mermaid
sequenceDiagram
    participant Canvas as Client
    participant Code as Code page (window 1)
    participant Orch as Orchestrator (AuthVault)
    participant Page as TV's page (window 2)
    participant Server as TV's authorization server
    Canvas->>Code: open /auth/start?attempt&canvas&source=tv.1
    Code->>Orch: GET /auth/start
    Orch->>Server: its metadata, then POST the device authorization request
    Server-->>Orch: device code, user code, the page's address, lifetime, interval
    Orch-->>Code: a cookie for the attempt, and a redirect to /auth/code
    Note over Code: Sign in to TV · Your code WDJB-MJHT · Copy
    Code->>Page: Open TV's sign-in (noopener,noreferrer)
    loop every interval
        Orch->>Server: POST the token endpoint with the device code
        Server-->>Orch: authorization_pending
    end
    Note over Page,Server: you check the code and approve
    Orch->>Server: POST the token endpoint with the device code
    Server-->>Orch: tokens and an ID token
    Note over Orch: tv.1 written to the vault
    Code->>Orch: GET /auth/attempts/:attempt
    Note over Code: You're signed in to TV, closing in 5 s
    Canvas->>Orch: GET /auth/attempts/:attempt, then retry tv.1
```

**On the canvas** nothing changes. The tile still says "Sign in to TV to show it here." and "Opens TV's sign-in in a new window", and the waiting form "Finish signing in to TV in the window that opened.", as for a redirect.

**The start route** does the slow part before the window shows anything. The vault reads the server's metadata (from the card's `oauth2MetadataUrl`, otherwise the well-known address at the origin of the card's device authorization address), introduces itself as for a redirect, and asks the server's `device_authorization_endpoint` (the card's own address when the metadata names none) for the codes. The request carries the client id and the scopes the purpose asks, with `openid` added when the server supports it, as for a redirect. For more access and for signing in again it also carries the account's ID-token subject as `login_hint`; RFC 8628 defines only `client_id` and `scope` there, and has a server ignore the rest. The answer is read by RFC 8628's own field names alone. When the codes cannot be had, when the page they name is not on https (localhost exempt), or when the vault has no way to introduce itself, the window says "This sign-in can't start".

**The code page**, `/auth/code`, is the orchestrator's own. It shows no address:

1. "Sign in to TV", whatever the purpose: a first sign-in, an added account, more access or signing in again.
2. "Your code" over the user code, with Copy.
3. **Open TV's sign-in**, which opens TV's page in a second window with `noopener,noreferrer`. When the server's answer carries `verification_uri_complete`, the address with the code already in it, the button opens that and the line under it reads "Check that TV's page shows this same code." Otherwise it opens `verification_uri` and the line reads "TV's page will ask for this code.", and you type or paste the code there.
4. After the press: a spinner over "Waiting for you to finish signing in", and under it **Open TV's sign-in again**.

The code page asks the orchestrator how the attempt stands every second, as the canvas does, and turns into how it ended: "You're signed in to TV", counting down five seconds and closing; "Sign-in didn't finish" when TV refused; "That was a different account" or "That account is already added" for a failure carrying a cause, the page reloading to be drawn in its words; or "This code has run out" over "Close this window and try signing in again.". It never offers a new code: a new code comes from the canvas, through Open the sign-in again or the tile, as a new attempt, and whichever attempt finishes first is the outcome. Reloading the page shows the same code, or how it ended. It carries the attempt's cookie, so only the window that started it can read it. TV's own window is left to TV.

**The vault asks the token endpoint** in the background, from the moment the codes arrive, as RFC 8628 has it:

| The token endpoint answers | The vault |
| --- | --- |
| `authorization_pending` | Asks again after the interval: the server's `interval`, or 5 s when it names none |
| `slow_down` | Adds 5 s to the interval, for every ask after |
| Nothing: a timeout, or no connection | Doubles the interval and asks again |
| Tokens | Lands them as a callback does, and the attempt is signed in |
| `expired_token` | The attempt has expired |
| `access_denied` | The attempt has failed, "the sign-in was refused at the app" |
| Any other error | The attempt has failed with it; `unauthorized_client` or `invalid_client` also drops a registration the vault holds there |

An attempt lives as long as the server's answer says the codes do (`expires_in`), with no limit of the vault's own, so a code that lives thirty minutes keeps the window, the code page and the canvas's waiting form going for thirty minutes. When the lifetime ends the vault stops asking, and the attempt has expired.

**Who signed in** is judged as for a redirect: the ID token's signature, issuer, audience and expiry are checked, one account per identity, a different account refused for more access, an account re-bound for signing in again. No `nonce` is sent or checked: the device authorization request has no place for one, and the ID token comes from the token endpoint, never through the browser. Refresh, revocation, sign-out, uninstall and labels are as for any OAuth account.

The device code is held by the vault alone, as a token is, and the user code is shown on the code page alone: neither reaches the canvas, the client's poll, the journal or the logs. The journal's `started` line says the sign-in went by device code, `"flow": "deviceCode"`; every other `signIn` line is as for a redirect.

Stellify's `preview` takes an app that signs in by device code: the publisher's own token rides as a bearer `Authorization` header, as for the other OAuth schemes, and Stellify runs no sign-in. The trusted page reads the scheme as a sign-in, its scopes in the card's words, wherever it reads an app's card.

### Not supported here

A card whose `securityRequirements` names only schemes the vault can't do, like HTTP basic, fills the slot with "Signing in to Acme Wiki isn't supported here.", "Acme Wiki asks for a kind of sign-in A2UIVerse can't do. The app stays installed.", and **Manage apps**, which opens the App Library. The app stays installed.

### Refresh, and signing in again

An access token past its expiry is refreshed before the dispatch, with nothing on screen. The journal says `refreshed`. When the refresh fails, or the agent refuses a token that was just refreshed, the account is marked `again`, and its slots take "Your Linear sign-in has run out." with **Sign in again**. Signing in again asks for what the account held and names it with `login_hint`. An agent that has forgotten the account (its store emptied) lets the person choose, and the vault re-binds the account, as in [Callback: who signed in](#callback-who-signed-in).

### Uninstall, sign-out and revocation

Uninstalling an app deletes its accounts from the vault file first. Then each account's token is revoked (RFC 7009) at the revocation endpoint its server advertised, best-effort; the journal says `revoked`, `failed` or `nowhere`. At a kit agent, revoking the agent's token ends that sign-in, and when an account's last sign-in ends, the agent revokes the vendor's token too. Installing over an app (a new version of the same app) keeps its accounts.

The App Library signs one account out the same way: `POST /auth/sign-out` with its source drops it, with the card its agent served it, and revokes its token. Both answer what became of each account's access, `revoked`, `nowhere` (a key, or a server with no revocation) or `failed` (the server unreached), so the page can say when the vendor still holds access; the account is gone either way. A sign-in again still open for that account fails when its window comes back, "this account was signed out", rather than writing a new account. Its number is never handed to a new account: a canvas slot still holding `gmail.2` paints the sign-in tile on its next dispatch, and signing in there brings `gmail.2` back under whoever signs in, unless that identity is already another of Gmail's accounts.

### App Library

The App Library ([`trusted-page.md`](trusted-page.md#gmails-accounts) has the page) reads `GET /auth/accounts.json`: every installed app, whether it asks no sign-in, signs in, or asks one the vault can't run, and each account with its label, its permissions in the card's own words (never a scope's name; a key account has none), whether it must sign in again, and, as `adds`, the name and description of each skill its own card adds over the app's card as installed, the one thing of an account's card that reaches the client. Add account and Sign in again open the same window with no canvas: the start route then admits only the app's next account or an account that lapsed, and nothing resumes when it ends.

## When things go wrong

| What happened | What you see | Where |
| --- | --- | --- |
| The app holds no account | The full tile once per page load, then the quiet line | `vault.standing`, `quietFor` |
| You closed the window, or it hid behind the canvas | The waiting form stays; Open the sign-in again opens a new window; Cancel puts the tile back | `canvas/signIn.ts` |
| The sign-in ended badly at the app | The window stays open: "Sign-in didn't finish"; the tile goes back as it was | `vault/pages.ts` |
| The attempt ran out (ten minutes) | The tile goes back as it was | `vault.#expire` |
| A device code ran out, as its server says or at the end of its lifetime | The code page: "This code has run out"; the tile goes back as it was | `vault.#pollDevice`, `vault/pages.ts` |
| The app refused a device-code sign-in | The code page: "Sign-in didn't finish"; the tile goes back as it was | `vault.#pollDevice` |
| A device code can't be had, or its page is not on https | The window: "This sign-in can't start" | `vault.#startDevice` |
| The token expired | Refreshed before the dispatch, nothing on screen | `vault.prepare` |
| The refresh failed, or the app refused a fresh token | "Your Linear sign-in has run out." and Sign in again | `vault.unauthorized`, `markAgain` |
| The app asked for a scope its card doesn't declare | The slot fails as invalid; no consent shown | `vault.requested` |
| A press needs more access | The chip and its card, the fragment kept; or, before any paint, "needs more access" | `#settleAuthority` |
| The app's server lost the account | Sign in again lets you choose; the account is re-bound and named on the progress line | `vault.callback` |
| More access, signed in as a different account | The window: "That was a different account", naming the account to sign in as; the chip goes back, and the progress line says "That was a different Gmail account. Press Allow again and sign in as …" | `vault.callback`, `vault/pages.ts`, `canvas/signIn.ts` |
| You added an account already added | "… was already added to Gmail." | `vault.callback`, `canvas/signIn.ts` |
| Signing in again, or a signed-out slot signing back in, as an account or with a key another account holds | The window: "That account is already added" or "That key is already added", naming the account that holds it; the tile goes back, and the progress line says "… is already added to Gmail. Sign in with a different account." | `vault.callback`, `vault.submitKey`, `vault/pages.ts`, `canvas/signIn.ts` |
| The card asks a sign-in A2UIVerse can't do | "isn't supported here", Manage apps | `vault/schemes.ts` |
| The app painted a password field | Refused, repaired once, or the fallback tile with Continue on | `agentsPool/credentialBar.ts` |

## Design decisions

| Decision | What it buys | What it costs |
| --- | --- | --- |
| **The card is checked before dispatch** | Most sign-ins are known at first paint; an agent is never called just to be told no | Per-skill `securityRequirements` isn't consulted; one card-level requirement covers the app |
| **The credential rides only the header** | No message, partition, prompt, journal line or log can carry one | Every hop that forwards a request must forward its headers, not just its body |
| **The tile is the consent** | One press, no dialog; the canvas never blocks on a sign-in | The tile's words are fixed; an app can't explain why in its own voice |
| **A real window, never a frame** | The sign-in page is the app's own, at its own address, outside the canvas | `noopener` leaves the canvas blind to the window; the outcome has to be polled |
| **Our agents are their own front door** | The vault is one generic OAuth client, with no code per vendor; the vendor's token stays with the agent that uses it | Every kit agent runs an OAuth server; an agent from someone else must offer self-registration or a metadata document |
| **A public client with PKCE** | No client secret to keep or leak | A server that only takes confidential clients can't be signed in to |
| **Accounts by `sub`** | One account signed in twice stays one; labels come from the sign-in | An agent that loses its accounts brings a new identity back; signing in again re-binds it |
| **The request for more access on the attribution row** | The fragment stays; nothing moves; the press is sent again on Allow | A request held for later can be outrun by a later press, so a later press drops it |
| **A paint with a credential field refused whole** | A deterministic check, one repair, then a way out; no model judges it | A component or option word that merely sounds like one is refused too |
| **A sign-in by redirect goes ahead of device code** | Where an app offers both, you sign in in one window, on the app's page, with nothing to type or check | A card's order is not followed between the two; an app that prefers the code cannot say so |
| **The code on the orchestrator's own page, the app's page in a second window** | The code is shown once, in the shell's words, beside a way back to the app's page; the canvas keeps its words | Two windows for one sign-in, and the code page must be closed by hand where the browser keeps it open |
| **The server's clock ends a device-code attempt** | A code is good for as long as its server says, never cut short | A code that lives long keeps the vault asking, and the canvas waiting, for as long |

## Trying it

- **The example, on made-up accounts.** Run the roster in deterministic mode (`pnpm dev:all --mode deterministic`) with a fresh orchestrator state folder (`STATE_DIR`) and the agents' sign-in stores in a scratch folder (`--agent-state <dir>`), so nothing you keep is signed in. Then ask the example's questions in order. The apps answer from their recorded data and sign in on their choosers. The orchestrator's Planner and Synthesizer still call their model; only the apps run without one. In the tunnel, set `A2UIVERSE_PUBLIC_URL` so each agent's sign-in page has an address the browser can reach ([the launcher's README](../../scripts/README.md)).
- **Read the journal.** `<state>/intent-journal.jsonl`: every `signIn` line beside the turns.
- **Look in the vault.** `<state>/vault/vault.json` holds the accounts, labels and scopes, and the tokens, so treat it as a secret.
- **The tests.** `apps/orchestrator/test/vault.test.ts` runs the orchestrator against `fakeAuthServer.ts`, an in-process authorization server, with no network: the tile at first paint, the resume, forged sign-ins refused, both registrations, refresh and a 401, re-binding, requests for more access, the merge, the token page, uninstall with revocation, the App Library's reads, rename, sign-out and sign-ins with no canvas, and no secret in the journal or the logs. Its device-code block runs the same server's device authorization endpoint and device-code grant: a first sign-in through the code page, a typed code, a refusal, a code run out, `slow_down` and an ask with no answer, more access, signing in again, an added account, the order beside a redirect and a key, the registration made again, a server found at the well-known address, and a sign-in that can't start. `apps/client/src/canvas/signIn.test.ts` covers the window and the poll. The shell catalog's slot and attribution tests draw every authority form. The kit's `tests/test_sign_in.py` and `tests/test_sign_in_vendor.py` cover the front door.
- **One sign-in through the real window.** `apps/client/e2e-live/sign-in.spec.ts` starts the stack and signs in through the real popup.
- **The sweep.** `pnpm sweep:secrets` after a sitting.

No recorded beat shows a sign-in: the recorder signs every app in through the real flow before it records.

## Where the code is

| Concern | Orchestrator (`apps/orchestrator/src`) | Client (`apps/client/src`) | Shell catalog (`packages/shell-catalog/src`) | Agent kit (`../a2uiverse-apps/agent-kit/src/a2ui_agent_kit`) |
| --- | --- | --- | --- | --- |
| Reading a card | `vault/schemes.ts`; the order alternatives are followed in, `packages/card/src/requirements.ts` | `canvas/trustedPage/appCard.ts` | | `sign_in_server.py`, `server.py` (write it) |
| Device code: the codes, the asks, the code page | `vault/vault.ts` (`#startDevice`, `#pollDevice`), `vault/oauth.ts`, `vault/pages.ts` (`codePage`) | | | |
| The vault, its file | `vault/vault.ts`, `vault/store.ts` | | | `sign_in_store.py` (the agent's own store) |
| OAuth client and server | `vault/oauth.ts` | | | `sign_in_server.py`, `sign_in_vendor.py`, `sign_in_fake.py` |
| The sign-in routes and pages | `vault/routes.ts`, `vault/pages.ts` | `orchestratorApi.ts` | | |
| Sources and labels | `accounts/accounts.ts` | | | |
| The check before dispatch, the header, 401 | `agentsPool/agentsPool.ts` | | | |
| A request for more access | `vault/vault.ts` (`requested`), `executor.ts` | | `components/attribution/attribution.tsx` | `sign_in.py` (`AuthRequired`) |
| The tile, the quiet line, add-account | `composition/shellPainter.ts` | | `components/slot/slot.tsx`, `components/shared/SignInWaiting.tsx` | |
| The window, the poll, the resume | | `canvas/signIn.ts`, `a2a/pageSession.ts` | | |
| The progress line's words | | `canvas/turnProgress.ts`, `canvas/composition/columnState.ts` | | |
| The credential bar | `agentsPool/credentialBar.ts` | | | |
| Journal, the sweep | `journal/intentJournal.ts`, `../../../scripts/sweep-secrets.mjs` | | | |

## Words used in this guide

| Word | Meaning |
| --- | --- |
| **Authority** | Whatever lets A2UIVerse act for you at an app: a sign-in, a pasted key or token |
| **Scheme** | One way to sign in, declared on the card under a key: OAuth, OpenID Connect, a bearer token or an API key |
| **Scope** | One thing an app may do once signed in, keyed on the card, with words for the person |
| **`securityRequirements`** | The card's list of alternatives, each the schemes and scopes a request needs: an OR of ANDs; `security` on a card written for A2A 0.3 |
| **AuthVault** | The orchestrator's store of credentials, one entry per (app, account), and its OAuth client |
| **Source** | An app and one of its accounts, `gmail.2`; the bare app id for an app with no sign-in |
| **Label** | An account's name in words, from the ID token |
| **Standing** | Whether a dispatch to a source may go now: open, ready, or what it needs |
| **Authority tile** | The shell's tile in a slot that needs sign-in: the consent, one press |
| **Quiet line** | The tile's one-line form after the full tile was shown once on this page load |
| **Attempt** | One sign-in in flight, named by an id the client made, polled until it ends |
| **Front door** | The OAuth server an agent built on the kit runs for its own sign-in |
| **Upstream** | Where a kit agent's sign-in page gets the account: the chooser, or the vendor's sign-in |
| **Request for more access** | A task ending in the auth-required state and naming missing scopes, asked on the fragment's attribution row |
| **Resume** | The `retry` the client sends for the slot its sign-in was pressed in |
| **Credential bar** | The check that refuses any paint with a password, code or card field |
| **Client ID metadata document** | A JSON file about the vault, served at an address that is its client id |
| **PKCE** | A one-time secret the vault keeps and proves at the token endpoint, so a stolen code is useless |
| **Device-code flow** | OAuth's sign-in by a short code given on the app's own page (RFC 8628), the vault asking the token endpoint until you finish |
| **User code** | The short code the code page shows and you give on the app's page |
| **Device code** | The long code the vault keeps and asks the token endpoint with; never shown |
| **Code page** | The orchestrator's page that shows the user code and opens the app's page |
| **`sub`** | The ID token's stable subject: who signed in, across sign-ins |
