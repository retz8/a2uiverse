# 22.3 — The launcher takes an agent that is not a kit agent

Sub-task 22.3 of [Phase 22](phase-22-agents-beyond-the-kit.md) in [`_dev/TODO.md`](../../TODO.md). The launcher learns to start, install and publish an agent that is not a kit agent, and Shop C and Weathervane join its roster. It works under decision 10 of the phase spec (the launcher takes an agent that is not a kit agent), settles open items 6 and 7 of that spec (how a roster entry describes such an agent, and which tier Shop C and the new agents sit in), and closes one Backlog line of `_dev/TODO.md`.

The upstream check (phase decision 8) read `upstream/main` at `9319cedd4` of 2026-12-02 and found an event: upstream's releases of 2026-12-01, prepared by its commit `f30d0c1bf` ([pull request 4485](https://github.com/a2ui-project/a2ui/pull/4485)). `@a2ui/web_core` and `@a2ui/react` are at 0.17.0 and `@a2ui/agent` at 0.3.0 on npm, `a2ui-core` at 0.8.0, `a2ui-agent-sdk` at 0.13.0 and `a2ui-a2a` at 0.5.0 on PyPI. `@a2a-js/sdk` is at 1.3.0 and `a2a-sdk` at 1.4.0, as before. Upstream pull requests 4170, 4171, 4347, 3930 and 4452 are open. Decision 1 says what is done with the event.

These words are used throughout.

1. The launcher is the set of scripts in [`scripts/`](../../../scripts/README.md) of `a2uiverse` that starts the apps, and its roster ([`scripts/dev-roster.mjs`](../../../scripts/dev-roster.mjs)) is the list of apps it starts. A tier is a named group of roster entries that one launch runs.
2. The kit is `a2ui-agent-kit`, the vendor-agent SDK the seven apps of `a2uiverse-apps` are built on. A kit agent is an agent built on it.
3. Shop C is the mock store written by hand in Go, in `mocks/shop-c/` of `a2uiverse-apps` ([its spec](task-20.10-the-hand-written-a2a-1-0-agent.md)).
4. Weathervane is the weather agent in Python on LangGraph, in `long-tail/weather/` of `a2uiverse-apps` ([its spec](task-22.1-the-langgraph-agent.md)).
5. The Genkit agent is the agent sub-task 22.4 builds.
6. Stellify is the platform's pack and publish tool.
7. The secret sweep is the launcher's command that, after a sitting, searches what the sitting left for every secret it created.
8. The reconcile is the step at the end of a launch that uninstalls every roster app the launch did not install.

Read on 2026-12-02, the facts these decisions rest on.

1. The launcher treats every roster entry as a kit agent in four places. It places an entry only when its folder holds a kit agent's project file and a catalog package named after the entry. It starts every agent by the kit's command, with the kit's mode option. It builds and packs one catalog package for every app, and every install carries that catalog's files. Under its publish flag it signs a preview in through the kit's non-interactive entry, as a fake account, or with a demo API key the entry names.
2. Shop C is started by a Go command of its own. It takes a port, a gRPC port, a host, a base address, a public address and a state directory, and no mode. It serves on port 12003, gRPC on 12103. Its card requires sign-in by OAuth's device-code flow alone. It has no catalog package. Its state directory holds two private keys and a file of registered clients and tokens, each token by its hash.
3. Shop C has a command that signs a named member in against the running store with no browser and prints an access token. Decision 19 of its spec has the preview taken as the trade member with that token.
4. Weathervane is started through `uv` by a command of its own, taking a host and a port, 13001 by default. It calls Claude on every question, reads its key from its own `.env` and exits at start with one plain line when the key is missing. It asks no sign-in, has no catalog package and keeps no state.
5. Decision 3 of the Weathervane spec calls port 13001 the first of a third tier, `13001+`, for the long-tail agents.
6. The orchestrator installs an app from its card URL with an empty list of catalogs, as its `registry` command does for Shop C and Weathervane by hand. Stellify previews and publishes an app with nothing packed, as both agents' READMEs have it.
7. The launcher hands no credential to an agent. An agent that exits before its card answers is named with its reason and left out, and the rest run.
8. The secret sweep walks the roster and reads each app's sign-in store at the place and in the form the kit writes it. Whether Phase 20's sitting searched for Shop C's keys was not read.
9. The Playwright live configuration of the client names the apps of each launch one by one.
10. Sub-task 22.1 showed Weathervane painting live through the tunnel, installed from its card URL by hand, and Phase 20's sitting showed Shop C doing the same.

## Scope

1. A roster entry that describes an agent that is not a kit agent, and the launcher starting, installing and publishing from it.
2. Shop C and Weathervane in the roster.
3. The preview credential of a sign-in app that is not a kit agent.
4. The secret sweep reading Shop C's store.
5. The documents decision 13 names.
6. Out: any change to Shop C's or Weathervane's code; the Genkit agent's roster entry, which sub-task 22.4 adds; the Node restaurant finder in the roster; the sitting in the browser, which is acceptance's (22.5); the root README of `a2uiverse-apps` and section 9.4 of `SPEC.md`, which are acceptance's too; the pin move, which is sub-task 22.2's.

## Locked decisions

### 1. The pin move is sub-task 22.2's

The releases the upstream check found are absorbed by sub-task 22.2, and 22.3 moves no pin. The two sub-tasks are independent, and whichever lands second rebases on the other.

### 2. A roster entry carries its start command as data

An entry for an agent that is not a kit agent names its command and its arguments, with slots the launcher fills: the port and the host, and, where the agent takes them, the public address and the state directory. An entry that says nothing is a kit agent, and the seven existing entries stay as they are. The launcher holds no code for a language or an agent framework, and no file written for the launcher sits in an agent's folder.

### 3. A catalog is apart from how the agent starts

An entry with a catalog package has it built through the checkout's turbo and packed by Stellify, whether or not its agent is a kit agent. An entry without one is installed from its card URL with no catalog, and published with nothing packed.

### 4. A tier is the group folder

An app's tier is the group folder it sits in. Shop C joins `mocks`. A new tier, `long-tail`, holds the long-tail agents, and it is not part of `default`.

### 5. Shop C and Weathervane join the roster

22.3 adds Shop C to the roster, in `mocks` on port 12003, and Weathervane as `weather`, in `long-tail` on port 13001.

### 6. What each agent is started with

Shop C is started on `localhost` and its roster port, with its public address when the launch has a public address pattern, and with its state directory when the launch names a folder for the agents' state. Its gRPC port stays its own default, as the kit agents' gRPC ports do, and the port-clash check stays on HTTP ports. Weathervane is started on `localhost` and its roster port, and with nothing else.

### 7. Placing an entry that is not a kit agent

An entry that is not a kit agent is launchable when its folder is in the checkout, and its catalog package too when it names one. A toolchain missing from the machine is not checked ahead of the launch: the agent fails to start, is named and is left out.

### 8. The mode reaches kit agents only

The launch's mode is passed to kit agents alone. An agent that is not a kit agent is started the same way under every mode. The entry of an agent that calls a model on every question says so, and the launch line and the listing print for each such app what it runs: for Weathervane, that it runs live whatever the mode, and for Shop C, that it runs the same under every mode.

### 9. Shop C's preview credential comes from a command its entry names

The entry of a sign-in app that is not a kit agent names a command that prints its preview credential. For Shop C it is the store's own token command, run in its folder once its card answers, against the store the launcher started, as the trade member. What it prints is the credential of that one preview, never written and never logged. The preview is taken from the launched store under every mode. It leaves a registered client and a token in Shop C's state directory, unrevoked.

### 10. The secret sweep reads Shop C's store

The roster entry says where Shop C's store is. The sweep collects its two private keys and every token or secret its sign-in file holds, and searches for them as it does for the kit's.

### 11. The reconcile and the launch flags are unchanged

The reconcile works on the new entries as on any other: a launch that does not run Shop C or Weathervane uninstalls it, an install made by hand included. The flags that narrow a launch, start without installing, leave an app uninstalled and name the publisher's file work for the new entries as for any other.

### 12. What proves 22.3

1. The gates: `pnpm verify` is green. The scripts' tests hold an entry that is not a kit agent placed and its command filled, an install with no catalog, a preview credential taken from a command, and the sweep reading Shop C's store.
2. The listing of the `mocks` and `long-tail` tiers under the publish flag shows Shop C and Weathervane, what each runs and what Shop C previews as.
3. One launch of the two tiers on scratch state starts both and installs each from its card URL. The launcher's own lines and the registry's list are the evidence.
4. One launch of the two tiers on scratch state under the publish flag: Shop C is previewed as the trade member, published and installed by its id, and Weathervane is published, the marketplace taking its preview itself, and installed by its id.
5. The secret sweep over that state finds no secret, with Shop C's keys among what it searched for.

No browser is used.

### 13. The documents 22.3 changes

In `a2uiverse`:

1. The launcher's README ([`scripts/README.md`](../../../scripts/README.md)).
2. The launcher sections of the design records for [app install](../../../docs/design/app-install.md) and the [marketplace](../../../docs/design/marketplace.md).
3. The [tunnel environment](../tunnel-environment.md): Shop C in the launcher's roster, and the mock tier's ports.
4. The examples that launch the two shops by the `mocks` tier, in the design records for the [store loop](../../../docs/design/store-loop.md), the [trusted page](../../../docs/design/trusted-page.md) and the marketplace.
5. `_dev/TODO.md`: the Backlog line for the launcher taking an agent that is not a kit agent closes.

In `a2uiverse-apps`:

6. Shop C's two READMEs and Weathervane's two READMEs: the passages that say the launcher does not start them.

## Invariants

1. 22.3 changes no code and no behaviour of Shop C, of Weathervane or of the kit. Phase invariant 3, "Shop C and the kit are not changed by this phase", is read as being about code and behaviour.
2. An agent that is not a kit agent holds nothing written for the launcher.
3. The long-tail agents run in no launch that does not name their tier.

## Open items

Left to the implementation plan:

1. The names of a roster entry's fields.
2. Whether the kit's own command becomes the default of the same mechanism.
3. How long the launcher waits for Shop C to compile and answer before it counts as not up.
