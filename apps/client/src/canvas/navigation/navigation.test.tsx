/**
 * Navigation from a merged cell (task-7.7 decisions 2–6; task-16.7 decision 3): a storefront
 * fragment in a themed catalog — upstream's basic components beside a React component of its own —
 * its boundary registered in the binding index, and landing resolved against what the page holds —
 * the exact binding, the row by degradation, the list, the boundary, the slot; the same landing
 * over the registry snapshot's GitHub and Shop A catalogs; and the index reading the page as it is
 * drawn, through open shadow roots and slots, a closed shadow root read as none (task-23.5
 * decisions 2, 3 and 6).
 */
import {afterEach, beforeEach, describe, expect, test, vi} from 'vitest';
import {z} from 'zod';
import {act, cleanup, render, waitFor} from '@testing-library/react';
import {
  Catalog,
  DynamicStringSchema,
  isComponentNode,
  MessageProcessor,
  NodeResolver,
  peekValue,
} from '@a2ui/web_core/v1_0';
import type {AgentToRendererMessage, ComponentNode} from '@a2ui/web_core/v1_0';
import {basicCatalog} from '@a2ui/web_core/catalogs/basic/v1';
import {createComponentImplementation, type ReactCatalogComponent} from '@a2ui/react';
import type {CellTarget} from '@a2uiverse/shell-catalog';
import {CatalogProvider, SurfaceFrame} from '../../catalogs/CatalogContext';
import {clientCatalogs, resolveCatalog} from '../../catalogs/clientCatalogs';
import {FragmentBoundary} from '../composition/FragmentBoundary';
import {BindingIndexContext, componentsIn, createBindingIndex} from './bindingIndex';
import {createNavigator, resolveLanding, RING_CLASS, RING_MS, SCROLL_SETTLE_MS} from './landing';
import {snapshotCatalogId, snapshotCatalogs} from '../../../tests/snapshot';

/** The storefront's own component: a React one, beside the basic catalog's custom elements. */
const PriceTag = createComponentImplementation(
  {name: 'PriceTag', schema: z.object({amount: DynamicStringSchema})},
  ({props}) => <strong className="price-tag">{String(props.amount)}</strong>,
);
/** A component holding a literal object: a `path` key in it is data, not a binding (v1.0). */
const Note = createComponentImplementation(
  {name: 'Note', schema: z.object({info: z.record(z.string(), z.unknown())})},
  () => <em className="note">note</em>,
);
const SHOP_A = resolveCatalog(
  new Catalog<ReactCatalogComponent>(
    'urn:catalog:shop-a',
    basicCatalog.protocolVersion,
    [...basicCatalog.components.values(), PriceTag, Note],
    [...basicCatalog.functions.values()],
  ),
  undefined,
  'sha256-shop-a',
);
const CATALOGS = [...clientCatalogs(), SHOP_A];
const SURFACE = 'shop-a:list';

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: '1.0', ...m}) as unknown as AgentToRendererMessage;

const ITEMS = [
  {id: 'lumen-x100', name: 'Lumen X100', price: 1299, stock: 4},
  {id: 'verity-a7', name: 'Verity A7', price: 1849, stock: 0},
];

async function mountStorefront({boundary = true, note = false} = {}) {
  const processor = new MessageProcessor<ReactCatalogComponent>(CATALOGS.map(c => c.catalog));
  processor.processMessages([
    msg({createSurface: {surfaceId: SURFACE, catalogId: SHOP_A.id}}),
    msg({
      updateComponents: {
        surfaceId: SURFACE,
        components: [
          {id: 'root', component: 'Column', children: note ? ['h', 'list', 'note'] : ['h', 'list']},
          ...(note ? [{id: 'note', component: 'Note', info: {path: '/shop/name'}}] : []),
          {id: 'h', component: 'Text', text: 'Aperture & Co'},
          {id: 'list', component: 'Column', children: {path: '/items', componentId: 'row'}},
          {id: 'row', component: 'Row', children: ['row_name', 'row_price', 'row_again']},
          {id: 'row_name', component: 'Text', text: {'@path': 'name'}},
          {id: 'row_price', component: 'PriceTag', amount: {'@path': 'price'}},
          {id: 'row_again', component: 'Text', text: {'@path': 'name'}},
        ],
      },
    }),
    msg({updateDataModel: {surfaceId: SURFACE, value: {items: ITEMS, shop: {name: 'Aperture'}}}}),
  ]);
  const index = createBindingIndex();
  const surface = processor.model.getSurface(SURFACE)!;
  const frame = <SurfaceFrame surface={surface} />;
  const view = render(
    <CatalogProvider catalogs={CATALOGS}>
      <BindingIndexContext.Provider value={index}>
        <div data-slot="shop-a">
          {boundary ? (
            <FragmentBoundary source="shop-a" surface={surface}>
              {frame}
            </FragmentBoundary>
          ) : null}
        </div>
      </BindingIndexContext.Provider>
    </CatalogProvider>,
  );
  // The basic catalog's custom elements draw after they are connected.
  if (boundary)
    await waitFor(() => expect(view.container.querySelectorAll('.price-tag')).toHaveLength(2));
  return {index, processor, ...view};
}

const target = (pointer: string): CellTarget => ({app: 'shop-a', surface: SURFACE, pointer});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the binding index', () => {
  test('a basic component bound to the path is landed on, the first in document order', async () => {
    const {index} = await mountStorefront();
    const landing = resolveLanding(index, target('/items[id="verity-a7"]/name'));
    expect(landing?.kind).toBe('bound');
    expect(landing?.element).toHaveTextContent(/^Verity A7$/);
    const names = [...document.querySelectorAll('*')].filter(
      el => el.textContent === 'Verity A7' && el.children.length === 0,
    );
    expect(names.length).toBeGreaterThan(1);
    expect(landing?.element.contains(names[0]!)).toBe(true);
  });

  test('a React component bound to the path is landed on, on the element it draws', async () => {
    const {index} = await mountStorefront();
    const landing = resolveLanding(index, target('/items[id="verity-a7"]/price'));
    expect(landing?.kind).toBe('bound');
    expect(landing?.element).toHaveClass('price-tag');
    expect(landing?.element).toHaveTextContent('1849');
  });

  test('a field the fragment does not render lands on its row, the template instance', async () => {
    const {index} = await mountStorefront();
    const landing = resolveLanding(index, target('/items[id="verity-a7"]/stock'));
    expect(landing?.kind).toBe('bound');
    expect(landing?.element).toHaveTextContent('Verity A71849Verity A7');
  });

  test('an element that left the partition lands on the list that owns the template', async () => {
    const {index} = await mountStorefront();
    const landing = resolveLanding(index, target('/items[id="gone"]/name'));
    expect(landing?.kind).toBe('bound');
    expect(landing?.element).toHaveTextContent('Lumen X100');
    expect(landing?.element).toHaveTextContent('Verity A7');
    expect(landing?.element).not.toHaveTextContent('Aperture & Co');
  });

  test('nothing bound under any prefix lands on the fragment boundary', async () => {
    const {index} = await mountStorefront();
    const landing = resolveLanding(index, target('/shop/name'));
    expect(landing?.kind).toBe('boundary');
    expect(landing?.element).toHaveAttribute('data-surface', SURFACE);
  });

  test('a plain object holding a `path` key binds nothing: it is data in v1.0', async () => {
    const {index, container} = await mountStorefront({note: true});
    await waitFor(() => expect(container.querySelector('.note')).not.toBeNull());
    const landing = resolveLanding(index, target('/shop/name'));
    expect(landing?.kind).toBe('boundary');
  });

  test('no fragment mounted lands on the source’s slot; no slot lands nowhere', async () => {
    const {index} = await mountStorefront({boundary: false});
    expect(resolveLanding(index, target('/items[id="verity-a7"]/name'))).toMatchObject({
      kind: 'slot',
    });
    expect(resolveLanding(index, {...target('/items'), app: 'nobody', surface: 'nobody:x'})).toBe(
      undefined,
    );
  });

  test('a repaint that reorders under the key lands on the element where it is now', async () => {
    const {index, processor, container} = await mountStorefront();
    await act(async () => {
      processor.processMessages([
        msg({updateDataModel: {surfaceId: SURFACE, value: {items: [...ITEMS].reverse()}}}),
      ]);
    });
    await waitFor(() => expect(container.querySelector('.price-tag')).toHaveTextContent('1849'));
    const landing = resolveLanding(index, target('/items[id="verity-a7"]/price'));
    expect(landing?.element).toHaveTextContent('1849');
  });

  test('a boundary that unmounts leaves the index', async () => {
    const {index, unmount} = await mountStorefront();
    expect(index.modelOf(SURFACE)).toMatchObject({shop: {name: 'Aperture'}});
    unmount();
    expect(index.modelOf(SURFACE)).toBeUndefined();
  });
});

describe('landing', () => {
  test('focus moves to the element itself through a tabindex it sheds on blur, under a ring', async () => {
    const {index} = await mountStorefront();
    vi.useFakeTimers();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const navigator = createNavigator(index);

    // Focus waits for the scroll to end; nothing scrolls here, so for the settle timer.
    navigator.navigate(target('/items[id="lumen-x100"]/price'));
    expect(document.querySelectorAll(`.${RING_CLASS}`)).toHaveLength(1);
    vi.advanceTimersByTime(SCROLL_SETTLE_MS);
    const landed = document.activeElement as HTMLElement;
    expect(landed).toHaveTextContent('1299');
    expect(landed).toHaveAttribute('tabindex', '-1');
    expect(document.querySelectorAll(`.${RING_CLASS}`)).toHaveLength(1);

    // A second navigation replaces the ring and takes the focus along.
    navigator.navigate(target('/items[id="verity-a7"]/price'));
    vi.advanceTimersByTime(SCROLL_SETTLE_MS);
    expect(landed).not.toHaveAttribute('tabindex');
    expect(document.activeElement).toHaveTextContent('1849');
    expect(document.querySelectorAll(`.${RING_CLASS}`)).toHaveLength(1);

    vi.advanceTimersByTime(RING_MS);
    expect(document.querySelectorAll(`.${RING_CLASS}`)).toHaveLength(0);

    navigator.navigate({app: 'nobody', surface: 'nobody:x', pointer: '/x'});
    expect(warn).toHaveBeenCalledOnce();
    warn.mockRestore();
  });
});

describe('over the registry snapshot', () => {
  test('a tap lands on a vendor’s React component and on a themed store’s basic one', async () => {
    const catalogs = await snapshotCatalogs();
    const github = snapshotCatalogId('github-catalog');
    const shopA = snapshotCatalogId('shop-a-catalog');
    const processor = new MessageProcessor<ReactCatalogComponent>(catalogs.map(c => c.catalog));
    processor.processMessages([
      msg({createSurface: {surfaceId: 'github:prs', catalogId: github}}),
      msg({
        updateComponents: {
          surfaceId: 'github:prs',
          components: [
            {id: 'root', component: 'Stack', children: {path: '/prs', componentId: 'pr'}},
            {id: 'pr', component: 'Text', text: {'@path': 'title'}},
          ],
        },
      }),
      msg({
        updateDataModel: {surfaceId: 'github:prs', value: {prs: [{id: 'pr-7', title: 'Fix it'}]}},
      }),
      msg({createSurface: {surfaceId: SURFACE, catalogId: shopA}}),
      msg({
        updateComponents: {
          surfaceId: SURFACE,
          components: [
            {id: 'root', component: 'Column', children: {path: '/items', componentId: 'row'}},
            {id: 'row', component: 'Text', text: {'@path': 'name'}},
          ],
        },
      }),
      msg({updateDataModel: {surfaceId: SURFACE, value: {items: ITEMS}}}),
    ]);
    const index = createBindingIndex();
    const fragment = (source: string, surfaceId: string) => {
      const surface = processor.model.getSurface(surfaceId)!;
      return (
        <div data-slot={source}>
          <FragmentBoundary source={source} surface={surface}>
            <SurfaceFrame surface={surface} />
          </FragmentBoundary>
        </div>
      );
    };
    const view = render(
      <CatalogProvider catalogs={catalogs}>
        <BindingIndexContext.Provider value={index}>
          {fragment('github', 'github:prs')}
          {fragment('shop-a', SURFACE)}
        </BindingIndexContext.Provider>
      </CatalogProvider>,
    );
    await waitFor(() => expect(view.container).toHaveTextContent('Verity A7'));

    const pr = resolveLanding(index, {
      app: 'github',
      surface: 'github:prs',
      pointer: '/prs[id="pr-7"]/title',
    });
    expect(pr?.kind).toBe('bound');
    expect(pr?.element.className).toMatch(/^prc-Text-/);
    expect(pr?.element).toHaveTextContent(/^Fix it$/);

    const item = resolveLanding(index, target('/items[id="verity-a7"]/name'));
    expect(item?.kind).toBe('bound');
    expect(item?.element).toHaveTextContent(/^Verity A7$/);
  });
});

/** The surface the shadow-root pages hold: a heading, and a list repeating one row per day. */
const DAYS = 'nav:days';
const DAYS_TREE = [
  {id: 'root', component: 'Column', children: ['title', 'list', 'aside']},
  {id: 'title', component: 'Text', text: {'@path': '/title'}},
  {id: 'list', component: 'Column', children: {path: '/days', componentId: 'row'}},
  {id: 'row', component: 'Row', children: ['row_name', 'row_again']},
  {id: 'row_name', component: 'Text', text: {'@path': 'name'}},
  {id: 'row_again', component: 'Text', text: {'@path': 'name'}},
  {id: 'aside', component: 'Text', text: {'@path': '/title'}},
];

/**
 * The days surface resolved by web_core, as a renderer resolves it: each node by its component id
 * and its base path, for a page built by hand around them.
 */
function resolvedDays() {
  const processor = new MessageProcessor<ReactCatalogComponent>(CATALOGS.map(c => c.catalog));
  processor.processMessages([
    msg({createSurface: {surfaceId: DAYS, catalogId: basicCatalog.id}}),
    msg({updateComponents: {surfaceId: DAYS, components: DAYS_TREE}}),
    msg({
      updateDataModel: {
        surfaceId: DAYS,
        value: {
          title: 'Golden Week',
          days: [
            {date: '2027-04-29', name: 'Shōwa Day'},
            {date: '2027-05-03', name: 'Constitution Day'},
          ],
        },
      },
    }),
  ]);
  const surface = processor.model.getSurface(DAYS)!;
  const resolver = new NodeResolver(surface);
  const nodes = new Map<string, ComponentNode>();
  const collect = (value: unknown): void => {
    if (Array.isArray(value)) return value.forEach(collect);
    if (!isComponentNode(value)) return;
    nodes.set(`${value.componentId}@${value.dataPath}`, value);
    Object.values(peekValue(value.props)).forEach(collect);
  };
  collect(peekValue(resolver.rootNode));
  /** The node of a component, at a base path for a row's. */
  const node = (componentId: string, dataPath = '/') => {
    const found = nodes.get(`${componentId}@${dataPath}`);
    if (!found) throw new Error(`no node ${componentId} at ${dataPath}: ${[...nodes.keys()]}`);
    return found;
  };
  return {surface, resolver, node};
}

/** An element hosting a component, as a renderer hosts one: it gives the component's node back. */
function host(node: ComponentNode, children: Element[] = []): HTMLElement {
  const element = Object.assign(document.createElement('div'), {node});
  element.append(...children);
  return element;
}

/** `element` with a shadow root of `mode` holding `children`. */
function shadowed(element: HTMLElement, children: Node[], mode: ShadowRootMode = 'open') {
  element.attachShadow({mode}).append(...children);
  return element;
}

/** A page holding the days surface: its boundary in the document, registered in a fresh index. */
function pageOf(...children: Element[]) {
  const {surface, resolver} = days;
  const boundary = document.createElement('div');
  boundary.append(...children);
  document.body.append(boundary);
  const index = createBindingIndex();
  index.register(surface, boundary);
  return {index, boundary, surface, resolver};
}

let days: ReturnType<typeof resolvedDays>;

describe('the binding index reads the page as it is drawn (task-23.5 decisions 2, 3 and 6)', () => {
  beforeEach(() => {
    days = resolvedDays();
  });
  afterEach(() => days.resolver.dispose());

  /** A row of the list, its two texts inside the row's own open shadow root. */
  const row = (at: string) =>
    shadowed(host(days.node('row', at)), [
      host(days.node('row_name', at)),
      host(days.node('row_again', at)),
    ]);

  test('a component is found inside an open shadow root, and inside one inside another', () => {
    const {node} = days;
    const rows = [row('/days/0'), row('/days/1')];
    const title = host(node('title'));
    const {index} = pageOf(
      shadowed(host(node('root')), [title, shadowed(host(node('list')), rows)]),
    );
    expect(index.nearest(DAYS, '/title')).toBe(title);
    const name = index.nearest(DAYS, '/days/1/name');
    expect(name).toBe(rows[1]!.shadowRoot!.children[0]);
    // Three shadow roots deep: the row's, inside the list's, inside the root's.
    expect((name!.getRootNode() as ShadowRoot).host).toBe(rows[1]);
  });

  test('the root of a repeated row is told as one where the rows stand in a shadow root', () => {
    const {node} = days;
    const rows = [row('/days/0'), row('/days/1')];
    const {index, boundary, surface} = pageOf(
      shadowed(host(node('root')), [shadowed(host(node('list')), rows)]),
    );
    // The row does not draw its date: the tap lands on the row, the template instance.
    expect(index.nearest(DAYS, '/days/1/date')).toBe(rows[1]);
    const roots = componentsIn(surface, boundary).filter(c => c.instanceRoot);
    expect(roots.map(c => c.element)).toEqual(rows);
  });

  test('children behind a slot are found in the order they are drawn, one no slot shows not at all', () => {
    const {node} = days;
    const slot = (name: string) => Object.assign(document.createElement('slot'), {name});
    const [title, aside, list] = [host(node('title')), host(node('aside')), host(node('list'))];
    title.slot = 'second';
    aside.slot = 'first';
    list.slot = 'nowhere';
    const {boundary, surface} = pageOf(
      shadowed(host(node('root'), [title, aside, list]), [slot('first'), slot('second')]),
    );
    expect(componentsIn(surface, boundary).map(c => c.node.componentId)).toEqual([
      'root',
      'aside',
      'title',
    ]);
  });

  test('a component that draws no box of its own lands on the box inside its shadow root', () => {
    const {node} = days;
    const box = document.createElement('section');
    const title = shadowed(host(node('title'), [document.createElement('p')]), [box]);
    title.style.display = 'contents';
    const {index} = pageOf(shadowed(host(node('root')), [title]));
    expect(index.nearest(DAYS, '/title')).toBe(box);
  });

  test('of several bound to one path, the first as drawn is taken', () => {
    const {node} = days;
    // The aside stands later in the document than the title, inside a shadow root it is drawn
    // after it; the document's own order between two trees says nothing.
    const aside = host(node('aside'));
    const title = host(node('title'));
    const {index} = pageOf(shadowed(host(node('root')), [title]), aside);
    expect(index.nearest(DAYS, '/title')).toBe(title);

    document.body.innerHTML = '';
    const before = host(node('aside'));
    const after = host(node('title'));
    const second = pageOf(before, shadowed(host(node('root')), [after]));
    expect(second.index.nearest(DAYS, '/title')).toBe(before);
  });

  test('a component inside a closed shadow root lands on the nearest bound ancestor outside it', () => {
    const {node} = days;
    const list = shadowed(host(node('list')), [row('/days/0'), row('/days/1')], 'closed');
    const {index} = pageOf(shadowed(host(node('root')), [list]));
    expect(index.nearest(DAYS, '/days/1/name')).toBe(list);
  });
});
