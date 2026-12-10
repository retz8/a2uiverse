# Tunnel environment

Instead of `localhost:<port>`, use the tunnel URL:
`https://<tunnel-id>-<port>.asse.devtunnels.ms`. This applies to every URL the
browser touches — the page address and any server URL the app calls
(orchestrator, agents). `<tunnel-id>` is kept in the git-ignored
`CLAUDE.local.md`.

This setup is only for Jioh In (@retz8); it does not apply to anyone else
working with this repo.

## Rules

- **Client:** every server URL the client is configured with must be that
  server's **tunnel URL** — a `localhost` default cannot be reached by the
  remote browser.
- **Any A2A server the browser calls (the orchestrator):** run with its public
  **base URL set to its tunnel URL** so the agent card advertises an endpoint
  the caller can reach. With a `localhost` default the card fetch succeeds but
  the `message/send` POST targets an unreachable host.
- **Vendor agents' sign-in pages:** the sign-in window opens each agent's own
  sign-in page, so an agent runs with its **public URL set to its tunnel URL**
  (task 12.12): the sign-in page, the account chooser's form and the finish
  address a vendor returns to. Its card, its A2A endpoint and its token
  endpoint stay on `localhost`, where the orchestrator reaches them.
- Jioh forwards the ports in play and sets them **Public** manually at the
  start of a session. If you see `Failed to fetch` in the browser (or
  `401`/`404`/`502` at the tunnel), suspect a non-public or unforwarded port
  before debugging the app — ask Jioh to check the port.
- First visit to a tunnel host shows a one-time "you are connecting to a dev
  tunnel" interstitial — click **Continue**.
- Servers must allow `localhost` and `*.devtunnels.ms` in CORS.
- The tunnel hands a form's post on with `Origin` rewritten to the server's
  local address, `http://localhost:<port>`: a route that checks the origin
  admits both the tunnel origin and the local one.
- Claude-in-Chrome always drives tunnel URLs, never `localhost` — the
  controlled browser is on the remote side.
- **The orchestrator reaches the marketplace on its own machine**, so its
  `MARKETPLACE_URL` default, `http://localhost:10002`, stands in a tunnel
  session. The browser reads the marketplace through the orchestrator alone,
  so the marketplace's port needs no tunnel.

## Ports

Platform processes are `1000x`; vendor agents are `11001+` and mock agents `12001+`, one port per app regardless of run mode, for JSON-RPC and HTTP+JSON. Each agent answers gRPC on a second port, 100 above it: `11101+` and `12101+`, never through the tunnel. The browser talks to the orchestrator, and opens the vendor agents' sign-in pages; the orchestrator reaches the agents on `localhost`. Shop A and Shop B need no tunnel: shop-b's key is entered on the orchestrator's own page. Shop C, the mock store written by hand in Go, signs in by device code on a sign-in page of its own, which the browser opens, so that page needs a tunnel address; its gRPC port, 12103, needs none. The tunnel's eight ports are held by the client, the orchestrator, the five vendor agents and Shop C, on 12003, which serves its own sign-in page there with `--public-url` on 12003's tunnel address. The long-tail agents, the launcher's long-tail tier, are `13001+`, Weathervane on 13001 and Shelfmark on 13002: each asks no sign-in and answers JSON-RPC alone, with no gRPC port, so neither needs the tunnel. The launcher's travel tier holds Florin, the exchange rates app, on 11007 and its gRPC port 11107, Redletter, the public holidays app, on 11008 and 11108, and Gazetteer, the places to see app, on 11009 and 11109; none asks sign-in, so none needs the tunnel.

| Process | Port | Tunnel | Repo |
|---|---|---|---|
| client (canvas shell) | 5173 | yes | `a2uiverse` |
| orchestrator | 10001 | yes | `a2uiverse` |
| marketplace | 10002 | no | `a2uiverse` |
| shell-catalog fixture (dev-only) | 5174 locally; 5173 through the tunnel, while the client is down | on 5173 | `a2uiverse` |
| vendor agents | 11001–11005 | sign-in pages | `a2uiverse-apps` (table there) |
| vendor agents' gRPC | 11101–11105 | no | `a2uiverse-apps` |
| Shop A and Shop B | 12001–12002 | no | `a2uiverse-apps` (`mocks/`, the launcher's mock tier) |
| Shop C | 12003 | its sign-in page | `a2uiverse-apps` (`mocks/shop-c/`, the launcher's mock tier) |
| mock agents' gRPC | 12101+ | no | `a2uiverse-apps` |
| Weathervane and Shelfmark | 13001–13002 | no | `a2uiverse-apps` (`long-tail/`, the launcher's long-tail tier) |
| Florin | 11007 | no | `a2uiverse-apps` (`rates/`, the launcher's travel tier) |
| Redletter | 11008 | no | `a2uiverse-apps` (`holidays/`, the launcher's travel tier) |
| Gazetteer | 11009 | no | `a2uiverse-apps` (`places/`, the launcher's travel tier) |
| upstream restaurant finder | 11006 | no | `../a2ui-upstream/`, a worktree of the A2UI fork at `upstream/main` |

## Run commands

Three terminals. The orchestrator advertises its tunnel URL, the client
reads it from an uncommitted `apps/client/.env.local`, and the launcher gives
each agent its sign-in pages' tunnel URL from `A2UIVERSE_PUBLIC_URL`, a
pattern whose `{port}` slot each agent's port fills.

```bash
# the apps, installed into the orchestrator once it answers — pick one mode; --only github for one app
export A2UIVERSE_PUBLIC_URL='https://<tunnel-id>-{port}.asse.devtunnels.ms'
pnpm dev:agents --mode deterministic
pnpm dev:agents --mode stub
pnpm dev:agents --mode live

# orchestrator — the card must advertise the tunnel URL
BASE_URL=https://<tunnel-id>-10001.asse.devtunnels.ms pnpm --filter @a2uiverse/orchestrator dev

# client — .env.local: VITE_ORCHESTRATOR_URL=https://<tunnel-id>-10001.asse.devtunnels.ms
pnpm --filter @a2uiverse/client dev
```

The restaurant finder serves its pictures from its own address, `http://localhost:11006/static/`, so a browser across the tunnel shows them blank whether or not the port is forwarded: there `localhost` is the browser's own machine.

The tunnel forwards at most eight ports — the client, the orchestrator, the five vendor agents and Shop C — so the shell catalog's design-check page runs on the client's port while the client is down:

```bash
pnpm --filter @a2uiverse/shell-catalog dev --port 5173
```

When the dev server's module requests stall in the tunnel, serve a production build on the same port instead: `pnpm --filter @a2uiverse/client build`, then `pnpm exec vite preview --port 5173 --strictPort` in `apps/client`.

The client loads every app's catalog from the orchestrator's registry at runtime, through the tunnel (task 11.5). The tunnel adds its own `Cache-Control: no-cache,no-store` to every response, beside the orchestrator's immutable header on artifact files, so the browser keeps no artifact across reloads there: each reload loads every catalog again. Within a page each loads once. The tunnel sometimes leaves a request unanswered, for minutes: a stylesheet, the table, a descriptor, an entry. Every request of a catalog load is bounded (task 11.8): no answer in 10 s, 30 s for an entry, and it is asked once more, a stylesheet or an entry under `?attempt=N`; no answer to that either fails the catalog's slots with Retry. A message to the orchestrator is sometimes lost the same way, before it reaches the orchestrator: the client sends a message once more under the same message id when no first event arrives in 10 s (task 7.9), and a message lost on both sends fails, "The orchestrator did not answer."

The orchestrator boots from its registry in `STATE_DIR` alone, empty at first (task 11.4). The launcher installs what it launches (task 11.6): it builds each app's catalog package, packs it with Stellify and installs it through the orchestrator's operation once both answer, then uninstalls the roster apps it did not launch. With the orchestrator in its own terminal as above, `pnpm dev:agents` starts the apps and installs them into it. An app already installed stays installed across restarts; `registry list` shows them:

```bash
pnpm --filter @a2uiverse/orchestrator registry list
```

`--no-install` starts the agents and leaves the registry alone, for installing by hand from each app's card URL and an artifact `stellify pack` wrote:

```bash
pnpm dev:agents --mode deterministic --no-install
pnpm --filter @a2uiverse/orchestrator registry install <app-id> http://localhost:<port>/.well-known/agent-card.json <artifact-dir>
pnpm --filter @a2uiverse/orchestrator registry uninstall <app-id>
```

`--publish` takes every app through the marketplace instead (task 13.6): each is published as the dev publisher `a2uiverse-apps`, whose token the launcher keeps in `scripts/.state/stellify/publisher.json`, and installed from the marketplace by its id alone. The marketplace is reached at the orchestrator's `MARKETPLACE_URL` and each agent's card and token endpoint on `localhost`; each sign-in app's preview opens the agent's sign-in page where the agent says it is, so with `A2UIVERSE_PUBLIC_URL` set it goes through the tunnel and the agents' ports are forwarded and Public first (task-13.8 decision 23). Under `--mode live` each sign-in app is previewed from a deterministic copy of its agent on a free port (task 13.7), its sign-in page on `localhost`:

```bash
pnpm dev:all --mode deterministic --publish
pnpm dev:all --mode live --publish
```

The marketplace refuses a changed card at a version it has already published, and a kit app's card carries its addresses, the sign-in page's on `A2UIVERSE_PUBLIC_URL` among them. Publish with the same `A2UIVERSE_PUBLIC_URL` every time against one marketplace state; switching means wiping the marketplace's state directory, or moving each app's `version` in its agent's `app/config.py`.

Most sessions run everything through the launcher instead — `BASE_URL` still comes from the orchestrator's `.env`. The real roster in both modes is an acceptance bed (task 5.7):

```bash
pnpm dev:all --mode deterministic   # github · gmail · calendar · circleci · linear from their fixtures
A2UI_RECORD_DIR=<scratch dir> pnpm dev:all --mode live   # live MCP; the variable arms Gmail's pseudonymizer, needed before any beat is recorded
```

The mock tier (synthesis acceptance) runs in place of the real roster:

```bash
pnpm dev:all --tier mocks              # shop-a 12001 · shop-b 12002 deterministic · shop-c 12003
pnpm dev:all --tier mocks --mode live  # the same, Shop A and Shop B live
pnpm dev:all --tier default,mocks      # the five apps and the three stores in one launch
pnpm dev:all --tier mocks --only shop-a,shop-b   # the two kit stores alone
```

Shop C, written by hand in Go, starts with `go run .` in its agent's folder and runs the same under every mode. With `A2UIVERSE_PUBLIC_URL` set the launcher gives it `--public-url` on 12003's tunnel address, where the browser opens its sign-in page, and everything else stays on `localhost`. It keeps its keys, its registered clients and its tokens in its own `agent/.state`, or under `--agent-state`. It has no catalog package, so it is installed from its card URL alone, and under `--publish` it is previewed as its trade member with the token its own `go run . token --member mara` prints.

Live sign-in returns to each agent's finish address, so GitHub's OAuth App and the Google client register the tunnel finish address beside the `localhost` one (each agent's README). CircleCI's sign-in server takes only a loopback return address, so CircleCI runs with `A2UIVERSE_PUBLIC_URL` unset — a launcher of its own, `--only circleci --no-install`, beside one for the other apps, and the orchestrator restarted after to read its card — and a return the remote browser cannot reach is carried by hand: in the sign-in window, `http://localhost:<port>` is replaced by the port's tunnel URL, the rest kept, once for the agent's sign-in page and once for CircleCI's return to it. The beat driver's return to its `127.0.0.1` address is delivered on the Mac: the address the window ends on, run as `curl '<address>'` in a terminal there.

The launcher inherits the shell's environment for the agents; `turbo.json` passes `A2UIVERSE_*` and `STATE_DIR` through to the `dev` task, so a `STATE_DIR` set in the shell is the one the orchestrator and the launcher both use.

Browser: `https://<tunnel-id>-5173.asse.devtunnels.ms`. Card check:
`https://<tunnel-id>-10001.asse.devtunnels.ms/.well-known/agent-card.json`.
