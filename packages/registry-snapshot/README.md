# @a2uiverse/registry-snapshot

The registry snapshot: the catalog table and the packed catalog artifacts of the ten catalog packages — the five apps', the two mock stores', Florin's, Redletter's and Gazetteer's — laid out as the orchestrator serves its registry under `/registry` — `catalogs.json`, and each artifact's files under `artifacts/<id>/`. The client's tests load it through the real loader, and e2e and offline replays from the preview server.

```bash
pnpm --filter @a2uiverse/registry-snapshot build   # packs the ten into dist/registry
```

`appsCheckout` in `package.json` pins one commit of [`a2uiverse-apps`](https://github.com/retz8/a2uiverse-apps) and names each of the ten catalog packages' folders in it. The build fetches that commit into `.checkout/<commit>` and installs it once, by the apps repo's own lockfile, which builds the ten, Florin's with Angular's application builder and Redletter's and Gazetteer's with Vite; later builds reuse it. It packs each with [Stellify](../stellify/) where the checkout holds it, names each artifact by its id, and writes the snapshot into `dist/registry`. Both folders are git-ignored and never committed. The table lists the client's own two catalogs first, the basic catalog and the shell catalog, as the orchestrator's does.

Packed in an apps checkout, each artifact is the one its publisher packs there, hash for hash.

Beside them it packs a second build of Shop A's catalog: the same package with its accent changed in light and dark, filed under its id but never in the table. `second-build.json` names the catalog and both builds (`{catalogId, first, second}`), for the replay suite's per-paint builds test to move a canvas onto.

It also packs the **tag fixture**, [`fixtures/tag-catalog`](fixtures/tag-catalog/), a catalog of plain `HTMLElement` entries written as the guide to universal components writes one: `Stat`, a figure in a shadow root styled through `:host`, and `Stack`, a container in the light DOM that marks itself with a class and makes each child by the tag its entry carries. Each element takes its context from `node` as well as from the guide's `context`. Its stylesheet writes the stack's gap on `:root`, and a roomier one on `:root.tag-catalog-roomy`. It is packed three times, none in the table: a first build, a second with its accent and its gap changed, and a twin under a second catalog id giving the same tags. `tag-builds.json` names them (`{catalogId, first, second, twin: {catalogId, build}}`), for the client's tests of the tags it names for each build and of the rules it lands on a build's frame.

And it packs the **navigation fixture**, [`fixtures/nav-catalog`](fixtures/nav-catalog/), a second catalog of plain `HTMLElement` entries, written for the client's navigation into shadow roots: `Panel`, a container that draws its heading and its children inside its own open shadow root, so a panel inside a panel gives a shadow root inside a shadow root; `Sealed`, a container whose shadow root is closed; and `Line`, a line of text inside a shadow root of its own. Each element gives its `node` back, and a container gives each child its `node`. It ships no stylesheet. It is packed once, not in the table, and `nav-build.json` names it (`{catalogId, build}`).

`REGISTRY_SNAPSHOT_DIR` is the snapshot's root, `SECOND_BUILD_FILE` the second build's file, `TAG_BUILDS_FILE` the tag fixture's, `NAV_BUILD_FILE` the navigation fixture's.

To move the snapshot to a newer commit of the apps repo, change `appsCheckout.commit`, and a folder in `appsCheckout.catalogs` if a catalog moved. The next build fetches the new commit; an old commit's folder under `.checkout/` can be deleted.

## The fixed world

Beside the snapshot ships the world the trusted page reads on the preview server — the Store, the App Library and Publish: the seven apps listed under their publisher with their samples, six installed in six different update states and Linear left to install, Gmail on two accounts, Shop B on a key, the publisher signed in with Shop A's listing ahead of the Store.

- `storeWorld({recordings, table})` builds it from the client's recorded Store captures (`apps/client/recordings/store`) and the snapshot's `catalogs.json`: each card and sample recorded, each build the snapshot's, each state written in `world.js`. It throws when the two have moved apart — record the Store again (`record:store`, in the client's README) when the pin moves.
- `searchWorld(world, words)` is the Store's search over it: the apps whose card carries every word of three letters or more.

The client's preview server serves it with the snapshot; each e2e test answers its own writes.

How the client loads what this holds is in [`docs/design/app-install.md`](../../docs/design/app-install.md).
