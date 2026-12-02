# 22.3 — The launcher takes an agent that is not a kit agent: plan

The plan for the [22.3 task spec](../spec/task-22.3-the-launcher-beyond-the-kit.md). The code and the documents land on `main` here; the four READMEs of Shop C and Weathervane land on `main` of `a2uiverse-apps`.

## Found before the steps

Run on 2026-12-02 on the Mac, Go 1.26.11, against Shop C at `a2uiverse-apps` `4c67591`, each store on scratch ports and a scratch state directory.

1. `go run .` keeps the store it built running as a process of its own. A SIGINT to the `go` process alone leaves `go` waiting and the store answering its card, its parent then the system's; a SIGINT to the process group stops both.
2. Shop C builds in 8.9 s with an empty build cache and its modules already downloaded, and in 1.5 s with the cache warm.
3. `go run . token --member mara --url <store>` against a running store exits 0 in 0.2 s with the cache warm, printing one line of 43 characters on standard output and nothing on standard error.
4. Shop C's state directory holds `card-key.pem` and `id-token-key.pem`, each a P-256 key as an `EC PRIVATE KEY` PEM of three base64 lines (64, 64 and 36 characters), and `signin.json`: its registered clients by id, each with a name, grants and redirect addresses and no secret, and its access and refresh tokens by hash alone.

## The open items

1. A roster entry for an agent that is not a kit agent carries `start`: `command`, the command and its arguments, and, for an agent that takes them, `publicUrl` and `stateDir`, the arguments added when the launch has a public address pattern or names a folder for the agents' state. The slots are `{host}`, `{port}`, `{publicUrl}` and `{stateDir}`. `catalog` names its catalog package, a folder of its app folder; `alwaysLive` says it calls a model on every question; `previewCommand` is the command that prints its preview credential, with the same slots; `store` names its sign-in store under its app folder: `dir`, the key files `keys` and the sign-in file `signIn`. An entry with no `start` is a kit agent, its catalog package `<id>-catalog` as before.
2. The kit's command is the default of the same mechanism: `KIT_START`, `uv run python -m app --mode {mode} --host {host} --port {port}`, with `--public-url {publicUrl}` and `--state-dir {stateDir}`. `{mode}` is filled for a kit agent alone. A slot left unfilled is an error.
3. An agent that is not a kit agent has the same 90 s as a kit agent for its card to answer, compile included. The preview command has 90 s too.

## Choices the spec leaves to the code

1. Every agent the launcher starts runs in a process group of its own, and the launcher stops each by its group: on Ctrl-C, on SIGTERM and SIGHUP, when the platform under `--then` exits, and when the launcher itself exits.
2. The preview command runs in the agent's folder in a process group of its own, its output held in memory. Its credential is its standard output, one line, trimmed. A reason it is left out quotes the command and the last line of its standard error, never its standard output.
3. The listing gains a column saying what each app runs: the launch's mode for a kit agent, "live whatever the mode" or "the same under every mode" for the others. The launch line names the kit agents in the launch's mode, then each other app with its words.
4. The listing says a command's preview as the command filled, in back quotes.
5. The secret sweep reads each key file as two forms of its private part: each line of its PEM body, and the private scalar as a JSON Web Key writes it. It reads the sign-in file for every string under a key ending in `token` or `secret`, in any case. Shop C's holds none.
6. Proofs 3 to 5 of the spec run on a scratch state directory for the orchestrator and one for the marketplace, and a scratch publisher file, each agent keeping its own store.

## Steps

Each step's tests pass before the next.

1. **The plan module.** `KIT_START`, the slot filling, the command of an entry, placing an entry that is not a kit agent, its catalog, the words for what it runs and the launch line.
2. **The roster.** Shop C in `mocks` on 12003, Weathervane as `weather` in `long-tail` on 13001.
3. **The preview.** The credential from a command, the instance kept for kit agents, the listing's words.
4. **The launcher.** Starting from the entry's command in a process group, building and packing only the entries with a catalog, installing and publishing with no catalog, the launch line and the listing.
5. **The sweep.** Shop C's store, from its roster entry.
6. **The documents** of decision 13.
7. **The proof.** `pnpm verify`; the listing of `mocks,long-tail` under `--publish`; one launch of the two tiers on scratch state; one under `--publish`; the sweep.
