/**
 * The catalog loader (task 11.5): a catalog not held is loaded from the registry — the table, the
 * descriptor, the entry from its served URL — checked, and added to the set's array its processor
 * reads; one load in flight per build; a miss sends it back to the table once; a failed load is not
 * kept; the first load into the page's own set wins for it, a build loaded once for the page by its
 * artifact id (task-14.7 decision 1); a paint is drawn in the build its stamp names, else the one
 * the table names as last read (task-15.6 decisions 1, 5).
 */
import {describe, expect, it, vi} from 'vitest';
import {z} from 'zod';
import {Catalog} from '@a2ui/web_core/v1_0';
import type {ReactCatalogComponent} from '@a2ui/react';
import {BASIC_CATALOG_ID, HOST_INTERFACE_VERSION} from '@a2uiverse/sdk';
import {CATALOG_ID as SHELL_CATALOG_ID} from '@a2uiverse/shell-catalog/id';
import type {CatalogRow} from '../orchestratorApi';
import {clientCatalogs} from './clientCatalogs';
import {buildTag} from './buildTags';
import {createCatalogLoader} from './loader';
import {SNAPSHOT_ARTIFACTS, snapshotLoader} from '../../tests/snapshot';

const REGISTRY = 'http://hub.test/registry/';
const DEMO = 'urn:catalog:demo';
const DEMO_ROW: CatalogRow = {catalogId: DEMO, artifact: 'sha256-demo', entry: 'index.js'};
const CLIENT_ROWS: CatalogRow[] = [
  {catalogId: BASIC_CATALOG_ID, provided: 'client'},
  {catalogId: SHELL_CATALOG_ID, provided: 'client'},
];

const demoModule = (catalogId = DEMO): Record<string, unknown> => ({
  CATALOG: new Catalog<ReactCatalogComponent>(catalogId, '1.0', [], []),
  Provider: ({children}: {children: unknown}) => children,
});

/** A registry in memory: the tables it answers in turn, one descriptor, one module. */
function fakeRegistry({
  tables = [[...CLIENT_ROWS, DEMO_ROW]],
  descriptor = {catalogId: DEMO, entry: 'index.js', hostInterface: HOST_INTERFACE_VERSION},
  module = () => Promise.resolve(demoModule()),
}: {
  tables?: CatalogRow[][];
  descriptor?: Record<string, unknown>;
  module?: () => Promise<Record<string, unknown>>;
} = {}) {
  let reads = 0;
  const fetchJson = vi.fn(async (url: string, _fresh?: boolean) => {
    if (url === `${REGISTRY}catalogs.json`) return tables[Math.min(reads++, tables.length - 1)];
    if (/\/artifacts\/sha256-[\w-]+\/artifact\.json$/.test(url)) return descriptor;
    throw new Error(`no route ${url}`);
  });
  const importModule = vi.fn((_url: string) => module());
  const loader = createCatalogLoader({
    registry: REGISTRY,
    defaults: clientCatalogs(),
    fetchJson,
    importModule,
  });
  return {loader, fetchJson, importModule, tableReads: () => reads};
}

describe('the client’s own catalogs', () => {
  it('holds the shell catalog and the basic catalog from the start (task-11.5 decision 5)', () => {
    const {loader} = fakeRegistry();
    expect(loader.has(SHELL_CATALOG_ID)).toBe(true);
    expect(loader.has(BASIC_CATALOG_ID)).toBe(true);
    expect(loader.catalogs.map(c => c.id)).toEqual([SHELL_CATALOG_ID, BASIC_CATALOG_ID]);
    expect(loader.resolved().get(BASIC_CATALOG_ID)?.catalog.components.has('Text')).toBe(true);
  });
});

describe('loading a catalog', () => {
  it('imports the entry from its served URL and adds the catalog to the shared array', async () => {
    const {loader, importModule} = fakeRegistry();
    const array = loader.catalogs;
    const seen = vi.fn();
    loader.subscribe(seen);
    expect(loader.has(DEMO)).toBe(false);
    await loader.load(DEMO);
    expect(importModule).toHaveBeenCalledWith(`${REGISTRY}artifacts/sha256-demo/index.js`);
    expect(loader.has(DEMO)).toBe(true);
    expect(loader.catalogs).toBe(array);
    expect(array.map(c => c.id)).toContain(DEMO);
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('keeps one load in flight per catalog', async () => {
    const {loader, importModule} = fakeRegistry();
    await Promise.all([loader.load(DEMO), loader.load(DEMO)]);
    await loader.load(DEMO);
    expect(importModule).toHaveBeenCalledTimes(1);
  });

  it('goes back to the table once for a catalog it does not list, finding one installed since', async () => {
    const {loader, tableReads} = fakeRegistry({tables: [CLIENT_ROWS, [...CLIENT_ROWS, DEMO_ROW]]});
    await loader.load(DEMO);
    expect(tableReads()).toBe(2);
    expect(loader.has(DEMO)).toBe(true);
  });

  it('fails a catalog the registry does not hold, after reading the table again', async () => {
    const {loader, tableReads} = fakeRegistry({tables: [CLIENT_ROWS]});
    await expect(loader.load(DEMO)).rejects.toThrow(`the registry holds no catalog ${DEMO}`);
    expect(tableReads()).toBe(2);
  });

  it('fails when the registry cannot be reached', async () => {
    const loader = createCatalogLoader({
      registry: REGISTRY,
      defaults: clientCatalogs(),
      fetchJson: () => Promise.reject(new Error('connection refused')),
    });
    await expect(loader.load(DEMO)).rejects.toThrow(
      'the registry could not be reached: connection refused',
    );
  });

  it('refuses an artifact built against a host interface the client does not provide', async () => {
    const {loader, importModule} = fakeRegistry({
      descriptor: {catalogId: DEMO, entry: 'index.js', hostInterface: '0.8.0'},
    });
    await expect(loader.load(DEMO)).rejects.toThrow('host interface "0.8.0"');
    expect(importModule).not.toHaveBeenCalled();
  });

  it('refuses a descriptor for another catalog', async () => {
    const {loader} = fakeRegistry({
      descriptor: {
        catalogId: 'urn:catalog:other',
        entry: 'index.js',
        hostInterface: HOST_INTERFACE_VERSION,
      },
    });
    await expect(loader.load(DEMO)).rejects.toThrow('the artifact is for urn:catalog:other');
  });

  it('checks the running code: the exports and the catalog id', async () => {
    const noCatalog = fakeRegistry({module: () => Promise.resolve({Provider: () => null})});
    await expect(noCatalog.loader.load(DEMO)).rejects.toThrow('CATALOG');
    const otherId = fakeRegistry({module: () => Promise.resolve(demoModule('urn:catalog:other'))});
    await expect(otherId.loader.load(DEMO)).rejects.toThrow('urn:catalog:other');
    expect(otherId.loader.has(DEMO)).toBe(false);
  });

  it('fails an entry that throws as it runs', async () => {
    const {loader} = fakeRegistry({module: () => Promise.reject(new Error('boom'))});
    await expect(loader.load(DEMO)).rejects.toThrow("the artifact's entry did not run: boom");
  });

  it('keeps no failed load: the next asks again (task-11.5 decision 4)', async () => {
    let attempt = 0;
    const {loader, importModule} = fakeRegistry({
      module: () =>
        attempt++ === 0 ? Promise.reject(new Error('blip')) : Promise.resolve(demoModule()),
    });
    await expect(loader.load(DEMO)).rejects.toThrow('blip');
    await loader.load(DEMO);
    expect(importModule).toHaveBeenCalledTimes(2);
    expect(loader.has(DEMO)).toBe(true);
  });

  it('imports the entry again under a URL of its own after one failed, the browser keeping a failed module (task-11.8 decision 20)', async () => {
    let attempt = 0;
    const {loader, importModule} = fakeRegistry({
      module: () =>
        attempt++ < 2 ? Promise.reject(new Error('blip')) : Promise.resolve(demoModule()),
    });
    await expect(loader.load(DEMO)).rejects.toThrow('blip');
    await expect(loader.load(DEMO)).rejects.toThrow('blip');
    await loader.load(DEMO);
    expect(importModule.mock.calls.map(([url]) => url)).toEqual([
      `${REGISTRY}artifacts/sha256-demo/index.js`,
      `${REGISTRY}artifacts/sha256-demo/index.js?attempt=2`,
      `${REGISTRY}artifacts/sha256-demo/index.js?attempt=3`,
    ]);
  });

  it('keeps the first load of a catalog for the page’s own set (task-11.5 decision 6)', async () => {
    const {loader, importModule} = fakeRegistry({
      tables: [
        [...CLIENT_ROWS, DEMO_ROW],
        [...CLIENT_ROWS, {...DEMO_ROW, artifact: 'sha256-newer'}],
      ],
    });
    await loader.load(DEMO);
    await loader.preload();
    await loader.load(DEMO);
    expect(importModule).toHaveBeenCalledTimes(1);
  });
});

describe('the preload', () => {
  it('loads every artifact the table lists and throws nothing for one that fails', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const broken = fakeRegistry({module: () => Promise.reject(new Error('boom'))});
    await expect(broken.loader.preload()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    const {loader} = fakeRegistry();
    await loader.preload();
    expect(loader.has(DEMO)).toBe(true);
  });

  it('loads every artifact of the registry snapshot through its served files', async () => {
    const loader = snapshotLoader();
    await loader.preload();
    for (const {catalogId} of SNAPSHOT_ARTIFACTS) expect(loader.has(catalogId)).toBe(true);
    expect(loader.catalogs).toHaveLength(SNAPSHOT_ARTIFACTS.length + 2);
  });
});

describe('a request that gets no answer (task-11.8 decision 20)', () => {
  const never = () => new Promise<never>(() => {});

  it('reads the table and the descriptor past the browser’s cache, which holds a URL behind its unanswered request', async () => {
    const {loader, fetchJson} = fakeRegistry();
    await loader.load(DEMO);
    expect(fetchJson.mock.calls.map(([url, fresh]) => [url.slice(REGISTRY.length), fresh])).toEqual(
      [
        ['catalogs.json', true],
        ['artifacts/sha256-demo/artifact.json', true],
      ],
    );
  });

  it('asks the table once more after the timeout, and loads on that answer', async () => {
    vi.useFakeTimers();
    try {
      let reads = 0;
      const fetchJson = vi.fn(async (url: string) => {
        if (url === `${REGISTRY}catalogs.json`)
          return reads++ === 0 ? never() : [...CLIENT_ROWS, DEMO_ROW];
        return {catalogId: DEMO, entry: 'index.js', hostInterface: HOST_INTERFACE_VERSION};
      });
      const loader = createCatalogLoader({
        registry: REGISTRY,
        defaults: clientCatalogs(),
        fetchJson,
        importModule: async () => demoModule(),
      });
      const loaded = loader.load(DEMO);
      await vi.advanceTimersByTimeAsync(10_000);
      await loaded;
      expect(loader.has(DEMO)).toBe(true);
      expect(reads).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it('imports an entry with no answer once more under a URL of its own, then fails', async () => {
    vi.useFakeTimers();
    try {
      const {loader, importModule} = fakeRegistry({module: never});
      const failed = loader.load(DEMO);
      const settled = failed.then(
        () => new Error('loaded'),
        (err: unknown) => err as Error,
      );
      await vi.advanceTimersByTimeAsync(30_000);
      await vi.advanceTimersByTimeAsync(30_000);
      expect((await settled).message).toContain('no answer in 30 s, twice');
      expect(importModule.mock.calls.map(([url]) => url)).toEqual([
        `${REGISTRY}artifacts/sha256-demo/index.js`,
        `${REGISTRY}artifacts/sha256-demo/index.js?attempt=2`,
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('the build a paint is drawn in (task-15.6 decisions 1, 5)', () => {
  const NEWER_ROW: CatalogRow = {...DEMO_ROW, artifact: 'sha256-newer'};

  it('loads the build the stamp names by its artifact id, whatever the table names', async () => {
    const {loader, importModule} = fakeRegistry();
    expect(loader.builds.held(DEMO, 'sha256-newer')).toBeUndefined();
    const build = await loader.builds.load(DEMO, 'sha256-newer');
    expect(build.build).toBe('sha256-newer');
    expect(importModule).toHaveBeenCalledWith(`${REGISTRY}artifacts/sha256-newer/index.js`);
    expect(loader.builds.held(DEMO, 'sha256-newer')).toBe(build);
    expect(loader.builds.build('sha256-newer')).toBe(build);
  });

  it('with no build named, takes the one the table names as last read; a build loaded before stays held', async () => {
    const {loader} = fakeRegistry({
      tables: [
        [...CLIENT_ROWS, DEMO_ROW],
        [...CLIENT_ROWS, NEWER_ROW],
      ],
    });
    await loader.preload();
    const first = loader.builds.held(DEMO);
    expect(first?.build).toBe('sha256-demo');
    await loader.refresh();
    expect(loader.builds.held(DEMO)?.build).toBe('sha256-newer');
    expect(loader.builds.build('sha256-demo')).toBe(first);
  });

  it('reads the table for a catalog it names no build for, then loads that build', async () => {
    const {loader, importModule} = fakeRegistry();
    expect(loader.builds.held(DEMO)).toBeUndefined();
    const build = await loader.builds.load(DEMO);
    expect(build.build).toBe('sha256-demo');
    expect(importModule).toHaveBeenCalledWith(`${REGISTRY}artifacts/sha256-demo/index.js`);
  });

  it('answers the client’s own catalog for one it provides, whatever is named', async () => {
    const {loader, importModule} = fakeRegistry();
    const own = loader.resolved().get(BASIC_CATALOG_ID);
    expect(loader.builds.held(BASIC_CATALOG_ID, 'sha256-demo')).toBe(own);
    expect(await loader.builds.load(BASIC_CATALOG_ID, 'sha256-demo')).toBe(own);
    expect(importModule).not.toHaveBeenCalled();
  });

  it('loads a build once for the page, whoever names it', async () => {
    const {loader, importModule} = fakeRegistry();
    await loader.preload();
    const [a, b] = await Promise.all([
      loader.builds.load(DEMO, 'sha256-demo'),
      loader.builds.load(DEMO, 'sha256-demo'),
    ]);
    expect(a).toBe(b);
    expect(a).toBe(loader.resolved().get(DEMO));
    expect(importModule).toHaveBeenCalledTimes(1);
  });

  it('fails a build whose load fails, and keeps no failure', async () => {
    let fail = true;
    const {loader} = fakeRegistry({
      module: () => (fail ? Promise.reject(new Error('boom')) : Promise.resolve(demoModule())),
    });
    await expect(loader.builds.load(DEMO, 'sha256-newer')).rejects.toThrow('boom');
    fail = false;
    expect((await loader.builds.load(DEMO, 'sha256-newer')).build).toBe('sha256-newer');
  });
});

describe('a Store sample’s build (task-14.7 decision 1)', () => {
  const MARKETPLACE = 'http://hub.test/marketplace/';

  it('reads the build from the marketplace’s artifacts and changes nothing a paint is drawn in', async () => {
    const {loader, importModule} = fakeRegistry();
    const build = await loader.loadBuild(DEMO, 'sha256-other', MARKETPLACE);
    expect(build.id).toBe(DEMO);
    expect(importModule).toHaveBeenCalledWith(`${MARKETPLACE}artifacts/sha256-other/index.js`);
    expect(loader.has(DEMO)).toBe(false);
    expect(loader.builds.held(DEMO)).toBeUndefined();
  });

  it('shares one load with the registry’s when it is the same build', async () => {
    const {loader, importModule} = fakeRegistry();
    const build = await loader.loadBuild(DEMO, 'sha256-demo', MARKETPLACE);
    expect(await loader.builds.load(DEMO)).toBe(build);
    expect(importModule).toHaveBeenCalledTimes(1);
  });
});

describe('a build’s own custom elements (task-23.1 decisions 6, 9)', () => {
  const BUILD = `sha256-${'Bx'.repeat(21)}B`;

  /** A module whose catalog has one own entry, a fresh class each evaluation. */
  const ownModule = (tagName: string, before?: (element: CustomElementConstructor) => void) => {
    const element = class extends HTMLElement {};
    before?.(element);
    return {
      CATALOG: new Catalog<ReactCatalogComponent>(
        DEMO,
        '1.0',
        [
          {
            name: 'Badge',
            schema: z.object({}),
            tagName,
            element,
          } as unknown as ReactCatalogComponent,
        ],
        [],
      ),
    };
  };

  it('defines them under the build’s tags as the load’s last step', async () => {
    const {loader} = fakeRegistry({module: () => Promise.resolve(ownModule('demo-badge'))});
    const build = await loader.builds.load(DEMO, BUILD);
    const entry = build.catalog.components.get('Badge') as unknown as {tagName: string};
    expect(entry.tagName).toBe(buildTag('demo-badge', BUILD));
    expect(customElements.get(entry.tagName)).toBeDefined();
    expect(customElements.get('demo-badge')).toBeUndefined();
  });

  it('fails the load of a catalog that defines its own entry’s element, defining nothing, and keeps no failure', async () => {
    let attempt = 0;
    const {loader, importModule} = fakeRegistry({
      module: () =>
        Promise.resolve(
          attempt++ === 0
            ? ownModule('demo-self', element => customElements.define('demo-self', element))
            : ownModule('demo-self-fixed'),
        ),
    });
    const other = `sha256-${'Cx'.repeat(21)}C`;
    await expect(loader.builds.load(DEMO, other)).rejects.toThrow(
      'the catalog\'s own elements cannot be defined: Badge: its class is already defined, as "demo-self"',
    );
    expect(customElements.get(buildTag('demo-self', other))).toBeUndefined();
    const build = await loader.builds.load(DEMO, other);
    expect(importModule).toHaveBeenCalledTimes(2);
    expect(customElements.get(buildTag('demo-self-fixed', other))).toBeDefined();
    expect(build.build).toBe(other);
  });
});
