/**
 * A catalog of custom elements of its own, drawn (task-23.1 decisions 10 to 13): the tag fixture,
 * packed by Stellify into the registry snapshot and loaded through the real loader, drawn by
 * `@a2ui/react` with its bound values and its children, each element under its build's tag; two
 * builds of it, and its twin under a second catalog id that gives the same tags, drawn side by side.
 *
 * And the no-Lit element of upstream's guide to universal components, as the guide wrote it
 * before its pull request 4601, is never handed the `context` it waits for by `@a2ui/react` 0.17.1, which assigns
 * `node` alone, so it binds nothing.
 */
import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it} from 'vitest';
import {z} from 'zod';
import {cleanup, render, waitFor} from '@testing-library/react';
import {
  Catalog,
  ComponentContext,
  DynamicStringSchema,
  GenericBinder,
  MessageProcessor,
  type AgentToRendererMessage,
} from '@a2ui/web_core/v1_0';
import type {ReactCatalogComponent} from '@a2ui/react';
import {TAG_BUILDS_FILE, type TagBuilds} from '@a2uiverse/registry-snapshot';
import {snapshotLoader} from '../../tests/snapshot';
import {buildTag} from './buildTags';
import {CatalogProvider, SurfaceFrame} from './CatalogContext';
import {resolveCatalog, type ResolvedCatalog} from './clientCatalogs';
import {BUILD_ATTRIBUTE} from './host';

const TAGS = JSON.parse(readFileSync(TAG_BUILDS_FILE, 'utf8')) as TagBuilds;

/**
 * One loader for the file, as a page has one: a build is loaded once for the page, and a module
 * imported again from its URL is the one already evaluated, its classes already defined.
 */
const loader = snapshotLoader();

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: '1.0', ...m}) as unknown as AgentToRendererMessage;

/** Two figures in a stack, the second bound to the data model. */
const statsPaint = (surfaceId: string, catalogId: string, rate: string) => [
  msg({createSurface: {surfaceId, catalogId}}),
  msg({
    updateComponents: {
      surfaceId,
      components: [
        {id: 'root', component: 'Stack', children: ['euro', 'yen']},
        {id: 'euro', component: 'Stat', label: 'EUR', value: '0.92'},
        {id: 'yen', component: 'Stat', label: 'JPY', value: {'@path': '/yen'}},
      ],
    },
  }),
  msg({updateDataModel: {surfaceId, path: '/yen', value: rate}}),
];

/** A surface drawn in one build, in a processor of its own, as each canvas holds its own. */
function surfaceIn(build: ResolvedCatalog, surfaceId: string, rate: string) {
  const processor = new MessageProcessor<ReactCatalogComponent>([build.catalog], undefined, {
    version: '1.0',
  });
  processor.processMessages(statsPaint(surfaceId, build.id, rate));
  return processor.model.getSurface(surfaceId)!;
}

/** What each figure of a drawn stack shows, read through its shadow root. */
const figures = (stack: Element) =>
  [...stack.children].map(stat => [
    stat.shadowRoot?.querySelector('.label')?.textContent,
    stat.shadowRoot?.querySelector('.value')?.textContent,
  ]);

afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
});

describe('the tag fixture, drawn by the client (decision 12)', () => {
  it('draws its bound values and its children, each element under its build’s tag', async () => {
    const build = await loader.builds.load(TAGS.catalogId, TAGS.first);
    const {container} = render(
      <CatalogProvider catalogs={[build]}>
        <SurfaceFrame surface={surfaceIn(build, 'rates', '161.2')} />
      </CatalogProvider>,
    );
    const stack = await waitFor(() => {
      const found = container.querySelector(buildTag('tag-stack', TAGS.first));
      if (!found?.children.length) throw new Error('the stack has drawn no children');
      return found;
    });
    expect(stack.closest(`[${BUILD_ATTRIBUTE}]`)?.getAttribute(BUILD_ATTRIBUTE)).toBe(TAGS.first);
    expect(stack.classList.contains('tag-catalog-stack')).toBe(true);
    expect([...stack.children].map(child => child.localName)).toEqual([
      buildTag('tag-stat', TAGS.first),
      buildTag('tag-stat', TAGS.first),
    ]);
    await waitFor(() =>
      expect(figures(stack)).toEqual([
        ['EUR', '0.92'],
        ['JPY', '161.2'],
      ]),
    );
    expect(container.querySelector('tag-stack, tag-stat')).toBeNull();
  });

  it('draws two builds of it, and its twin that gives the same tags, side by side', async () => {
    const first = await loader.builds.load(TAGS.catalogId, TAGS.first);
    const second = await loader.builds.load(TAGS.catalogId, TAGS.second);
    const twin = await loader.builds.load(TAGS.twin.catalogId, TAGS.twin.build);
    const {container} = render(
      <>
        {(
          [
            [first, '161.2'],
            [second, '161.4'],
            [twin, '161.6'],
          ] as const
        ).map(([build, rate]) => (
          <CatalogProvider key={build.build} catalogs={[build]}>
            <SurfaceFrame surface={surfaceIn(build, `rates-${rate}`, rate)} />
          </CatalogProvider>
        ))}
      </>,
    );
    const drawn = await waitFor(() =>
      [TAGS.first, TAGS.second, TAGS.twin.build].map(artifact => {
        const stack = container.querySelector(
          `[${BUILD_ATTRIBUTE}="${artifact}"] ${buildTag('tag-stack', artifact)}`,
        );
        if (!stack?.children.length) throw new Error(`${artifact} has drawn no children`);
        return stack;
      }),
    );
    await waitFor(() =>
      expect(drawn.map(stack => figures(stack)[1])).toEqual([
        ['JPY', '161.2'],
        ['JPY', '161.4'],
        ['JPY', '161.6'],
      ]),
    );
    const classes = drawn.map(stack => customElements.get(stack.localName));
    expect(new Set(classes).size).toBe(3);
  });
});

/**
 * Upstream's no-Lit example as its guide writes it, its schema cut to a label and a value: a
 * `context` setter, no `node`.
 */
class GuideStatBadge extends HTMLElement {
  static readonly handed: string[] = [];
  private binder?: GenericBinder<{label?: unknown; value?: unknown}>;
  private currentContext?: ComponentContext;

  get context() {
    return this.currentContext;
  }

  set context(context: ComponentContext | undefined) {
    GuideStatBadge.handed.push('context');
    this.currentContext = context;
    this.bind();
  }

  connectedCallback() {
    this.bind();
  }

  private bind() {
    this.binder?.dispose();
    if (!this.currentContext || !this.isConnected) return;
    this.binder = new GenericBinder(this.currentContext, GUIDE_SCHEMA);
    this.binder.subscribe(props => this.show(props));
    this.show(this.binder.snapshot);
  }

  private show(props: {label?: unknown; value?: unknown}) {
    this.textContent = `${String(props.label ?? '')}: ${String(props.value ?? '')}`;
  }
}
const GUIDE_SCHEMA = z.object({label: DynamicStringSchema, value: DynamicStringSchema});
// Records what the host hands it besides the guide's `context`.
Object.defineProperty(GuideStatBadge.prototype, 'node', {
  set() {
    GuideStatBadge.handed.push('node');
  },
});

describe('the guide’s no-Lit element as it was written before pull request 4601, under `@a2ui/react` 0.17.1', () => {
  it('is handed `node`, never `context`, and binds nothing', async () => {
    const catalog = new Catalog<ReactCatalogComponent>(
      'urn:catalog:guide',
      '1.0',
      [
        {
          name: 'StatBadge',
          schema: GUIDE_SCHEMA,
          tagName: 'guide-stat-badge',
          element: GuideStatBadge,
        } as unknown as ReactCatalogComponent,
      ],
      [],
    );
    const processor = new MessageProcessor<ReactCatalogComponent>([catalog], undefined, {
      version: '1.0',
    });
    processor.processMessages([
      msg({createSurface: {surfaceId: 'guide', catalogId: 'urn:catalog:guide'}}),
      msg({
        updateComponents: {
          surfaceId: 'guide',
          components: [{id: 'root', component: 'StatBadge', label: 'Revenue', value: '$12,400'}],
        },
      }),
    ]);
    const {container} = render(
      <CatalogProvider catalogs={[resolveCatalog(catalog)]}>
        <SurfaceFrame surface={processor.model.getSurface('guide')!} />
      </CatalogProvider>,
    );
    const badge = await waitFor(() => {
      const found = container.querySelector('guide-stat-badge');
      if (!found) throw new Error('no badge drawn');
      return found;
    });
    await waitFor(() => expect(GuideStatBadge.handed).toContain('node'));
    expect(GuideStatBadge.handed).not.toContain('context');
    expect(badge.textContent).toBe('');
  });
});
