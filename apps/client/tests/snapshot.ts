/**
 * The registry snapshot in the client's tests (task-11.5 decision 11): every catalog a test
 * renders with arrives through the real loader, from the snapshot the registry-snapshot package
 * generates — its table and its artifacts read from disk, each entry imported from its file URL,
 * which its stylesheet loads resolve against. jsdom applies no stylesheet, as it applied none of
 * the compiled-in catalogs' either: the host records each URL it is asked for and resolves.
 */
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {REGISTRY_SNAPSHOT_DIR} from '@a2uiverse/registry-snapshot';
import {
  clientCatalogs,
  type ClientCatalogOptions,
  type ResolvedCatalog,
} from '../src/catalogs/clientCatalogs';
import {registerHost} from '../src/catalogs/host';
import {createCatalogLoader, type CatalogLoader} from '../src/catalogs/loader';

/** Every stylesheet an artifact asked the host for, in order. */
export const STYLESHEETS_REQUESTED: string[] = [];

registerHost(async url => {
  STYLESHEETS_REQUESTED.push(url);
});

/** The snapshot's root, as the loader reads it: what the orchestrator serves under `/registry`. */
export const SNAPSHOT_REGISTRY = pathToFileURL(REGISTRY_SNAPSHOT_DIR).href;

const readJson = async (url: string) => JSON.parse(readFileSync(fileURLToPath(url), 'utf8'));
const importFile = (url: string) =>
  import(/* @vite-ignore */ url) as Promise<Record<string, unknown>>;

/** A loader over the snapshot, nothing loaded yet but the client's own two catalogs. */
export function snapshotLoader(host?: ClientCatalogOptions): CatalogLoader {
  return createCatalogLoader({
    registry: SNAPSHOT_REGISTRY,
    defaults: clientCatalogs(host),
    fetchJson: readJson,
    importModule: importFile,
  });
}

/**
 * Each artifact the snapshot's table names — the package it was packed from, its catalog id, its
 * directory — and not the second build packed beside one of them for the replay suite (task-15.10
 * decision 11).
 */
export const SNAPSHOT_ARTIFACTS: {package: string; catalogId: string; dir: string}[] = (
  JSON.parse(readFileSync(join(REGISTRY_SNAPSHOT_DIR, 'catalogs.json'), 'utf8')) as {
    artifact?: string;
  }[]
).flatMap(({artifact: id}) => {
  if (id === undefined) return [];
  const dir = join(REGISTRY_SNAPSHOT_DIR, 'artifacts', id);
  const descriptor = JSON.parse(readFileSync(join(dir, 'artifact.json'), 'utf8')) as {
    catalogId: string;
    package: {name: string};
  };
  return [{package: descriptor.package.name, catalogId: descriptor.catalogId, dir}];
});

/** The catalog id the snapshot holds for a catalog package, by the package's name. */
export function snapshotCatalogId(packageName: string): string {
  const artifact = SNAPSHOT_ARTIFACTS.find(a => a.package === packageName);
  if (!artifact) throw new Error(`the registry snapshot holds no ${packageName}`);
  return artifact.catalogId;
}

/** Every catalog the snapshot holds, loaded: the client's own two first, then each artifact's. */
export async function loadSnapshot(host?: ClientCatalogOptions): Promise<CatalogLoader> {
  const loader = snapshotLoader(host);
  for (const {catalogId} of SNAPSHOT_ARTIFACTS) await loader.load(catalogId);
  return loader;
}

/** The snapshot's catalogs with the client's own two as the page makes them, loaded once. */
let pageCatalogs: Promise<ResolvedCatalog[]> | undefined;

/**
 * The snapshot's catalogs as a fixed set, in the snapshot's order. Each build is loaded once for
 * the test file, as the client's one loader loads a build once for the page: a build of a catalog
 * with custom elements of its own defines them as it loads, and cannot define them again in the
 * same page (task-23.1 decision 9). Host options shape the client's own two catalogs alone, which
 * are made afresh with them in front of the builds the page has loaded.
 */
export async function snapshotCatalogs(host?: ClientCatalogOptions): Promise<ResolvedCatalog[]> {
  pageCatalogs ??= loadSnapshot().then(loader => [...loader.resolved().values()]);
  const loaded = await pageCatalogs;
  if (!host) return loaded;
  const own = clientCatalogs(host);
  return [...own, ...loaded.filter(catalog => !own.some(mine => mine.id === catalog.id))];
}

/** One catalog of the snapshot, loaded, by the package it was packed from. */
export async function snapshotCatalog(packageName: string): Promise<ResolvedCatalog> {
  const loader = snapshotLoader();
  const catalogId = snapshotCatalogId(packageName);
  await loader.load(catalogId);
  return loader.resolved().get(catalogId)!;
}
