/**
 * Slot mounting end to end: the orchestrator's shell surface renders, its `Slot` asks the client
 * for content, and the placed fragment comes back wrapped in its boundary and its own catalog's
 * provider — a second design system inside the first surface.
 */
import {describe, it, expect} from 'vitest';
import {render, screen} from '@testing-library/react';
import {MessageProcessor} from '@a2ui/web_core/v1_0';
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import {
  CATALOG_ID as SHELL_CATALOG_ID,
  createCatalog,
  SlotContentContext,
} from '@a2uiverse/shell-catalog';
import type {ReactCatalogComponent} from '@a2ui/react';
import {CatalogProvider, SurfaceFrame} from '../../catalogs/CatalogContext';
import type {PlacedFragment} from '../canvasStore';
import {FRAGMENT_BOUNDARY_ATTR} from './FragmentBoundary';
import {renderSlotContent} from './slotContent';
import {snapshotCatalog, snapshotCatalogs} from '../../../tests/snapshot';

const {catalog: CATALOG, id: CATALOG_ID} = await snapshotCatalog('github-catalog');

const SHELL_CATALOG = createCatalog({onShellAction: () => {}});

const CATALOGS = await snapshotCatalogs();

const msg = (m: Record<string, unknown>): AgentToRendererMessage =>
  ({version: '1.0', ...m}) as unknown as AgentToRendererMessage;

/** The shell as the orchestrator paints it: one slot, wrapped in the attribution naming it. */
function composedProcessor(slotState: 'pending' | 'failed' | 'collapsed' = 'pending') {
  const processor = new MessageProcessor<ReactCatalogComponent>([CATALOG, SHELL_CATALOG]);
  processor.processMessages([
    msg({createSurface: {surfaceId: 'shell:main', catalogId: SHELL_CATALOG_ID}}),
    msg({
      updateComponents: {
        surfaceId: 'shell:main',
        components: [
          {id: 'root', component: 'Column', children: ['attribution_github']},
          {
            id: 'attribution_github',
            component: 'Attribution',
            displayName: 'GitHub',
            source: 'github',
            child: 'github',
          },
          {
            id: 'github',
            component: 'Slot',
            source: 'github',
            state: slotState,
            label: 'GitHub',
          },
        ],
      },
    }),
    msg({createSurface: {surfaceId: 'github:prs', catalogId: CATALOG_ID}}),
    msg({
      updateComponents: {
        surfaceId: 'github:prs',
        components: [{id: 'root', component: 'Heading', text: 'Pull requests'}],
      },
    }),
  ]);
  return processor;
}

function renderComposed(
  processor: ReturnType<typeof composedProcessor>,
  placement: Map<string, PlacedFragment>,
  spoken?: string,
) {
  const resolve = (slot: string) => renderSlotContent(processor, placement.get(slot), 0, spoken);
  const shell = processor.model.surfacesMap.get('shell:main')!;
  return render(
    <CatalogProvider catalogs={CATALOGS}>
      <SlotContentContext.Provider value={resolve}>
        <SurfaceFrame surface={shell} />
      </SlotContentContext.Provider>
    </CatalogProvider>,
  );
}

const PLACED = new Map<string, PlacedFragment>([
  ['github', {surfaceId: 'github:prs', source: 'github'}],
]);

describe('slot mounting', () => {
  it('mounts the placed fragment inside its slot, wrapped in a boundary', () => {
    const {container} = renderComposed(composedProcessor(), PLACED);

    const slot = container.querySelector('[data-slot="github"]');
    expect(slot).not.toBeNull();
    expect(slot!.getAttribute('data-slot-state')).toBe('filled');

    const boundary = slot!.querySelector(`[${FRAGMENT_BOUNDARY_ATTR}="github"]`);
    expect(boundary).not.toBeNull();
    expect(boundary!.getAttribute('data-surface')).toBe('github:prs');
    // The boundary must be a real element for @scope and a portal root to anchor to.
    expect(getComputedStyle(boundary as HTMLElement).display).not.toBe('contents');
    expect(boundary!.textContent).toContain('Pull requests');
  });

  it("the app's region is named by its marker's words, and the boundary inside it names nothing", () => {
    const {container} = renderComposed(composedProcessor(), PLACED);
    const region = screen.getByRole('region', {name: 'GitHub'});
    const boundary = container.querySelector(`[${FRAGMENT_BOUNDARY_ATTR}="github"]`)!;
    expect(region).toContainElement(boundary as HTMLElement);
    // The source id is never read aloud: the boundary has no role and no name of its own.
    expect(boundary).not.toHaveAttribute('role');
    expect(boundary).not.toHaveAttribute('aria-label');
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('an unclaimed slot renders its own pending state and no boundary', () => {
    const {container} = renderComposed(composedProcessor(), new Map());
    const slot = container.querySelector('[data-slot="github"]');
    expect(slot!.getAttribute('data-slot-state')).toBe('pending');
    expect(container.querySelector(`[${FRAGMENT_BOUNDARY_ATTR}]`)).toBeNull();
  });

  it('a collapsed slot rests on what its source said instead of vanishing', () => {
    // A source that answered in prose and never painted still occupied a slot. Removing the
    // slot while its attribution stays would leave a label naming nothing, and the source's
    // words live only in the notice stack, which fades — so the screen would end up with no
    // trace that the source was ever consulted.
    const {container} = renderComposed(
      composedProcessor('collapsed'),
      new Map(),
      'I could not compose that view.',
    );
    const slot = container.querySelector('[data-slot="github"]');
    expect(slot!.getAttribute('data-slot-state')).toBe('collapsed');
    expect(slot!.textContent).toContain('I could not compose that view.');
    // It is the shell quoting the source, not a fragment: no boundary, no vendor provider.
    expect(container.querySelector(`[${FRAGMENT_BOUNDARY_ATTR}]`)).toBeNull();
    expect(screen.getByRole('region', {name: 'GitHub'})).toBeInTheDocument();
  });

  it('a collapsed slot with nothing to rest on renders nothing at all', () => {
    const {container} = renderComposed(composedProcessor('collapsed'), new Map());
    expect(container.querySelector('[data-slot="github"]')).toBeNull();
  });

  it('a slot that painted is never overwritten by its source’s prose', () => {
    const {container} = renderComposed(composedProcessor(), PLACED, 'here are the PRs');
    const slot = container.querySelector('[data-slot="github"]');
    expect(slot!.getAttribute('data-slot-state')).toBe('filled');
    expect(slot!.textContent).toContain('Pull requests');
    expect(slot!.textContent).not.toContain('here are the PRs');
  });

  it('a failed slot keeps its failure even when a fragment is placed', () => {
    const {container} = renderComposed(composedProcessor('failed'), PLACED);
    const slot = container.querySelector('[data-slot="github"]');
    expect(slot!.getAttribute('data-slot-state')).toBe('failed');
    expect(container.querySelector(`[${FRAGMENT_BOUNDARY_ATTR}]`)).toBeNull();
  });

  it('shell content renders in place: no boundary, no region, no tile — the shell on its own page (task-5.5 decision 2)', () => {
    const processor = composedProcessor();
    processor.processMessages([
      msg({
        updateComponents: {
          surfaceId: 'shell:main',
          components: [
            {id: 'root', component: 'Column', children: ['shell']},
            {id: 'shell', component: 'Slot', source: 'shell', content: 'shell'},
          ],
        },
      }),
      msg({createSurface: {surfaceId: 'shell:synthesis', catalogId: SHELL_CATALOG_ID}}),
      msg({
        updateComponents: {
          surfaceId: 'shell:synthesis',
          components: [{id: 'root', component: 'Text', text: 'Cameras in both stores'}],
        },
      }),
    ]);
    const {container} = renderComposed(
      processor,
      new Map([['shell', {surfaceId: 'shell:synthesis', source: 'shell'}]]),
    );
    const slot = container.querySelector('[data-slot="shell"]')!;
    expect(slot.getAttribute('data-slot-state')).toBe('filled');
    expect(slot.getAttribute('data-slot-content')).toBe('shell');
    expect(slot.textContent).toContain('Cameras in both stores');
    expect(container.querySelector(`[${FRAGMENT_BOUNDARY_ATTR}]`)).toBeNull();
    expect(
      container.querySelector('[data-shell-content][data-surface="shell:synthesis"]'),
    ).not.toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
    // Contained all the same: the merged view is model-authored and may throw at render.
    expect(
      container.querySelector('[data-shell-content] [data-testid^="surface-error"]'),
    ).toBeNull();
  });

  it('resolves nothing for a slot whose surface has left the registry', () => {
    const processor = composedProcessor();
    processor.model.deleteSurface('github:prs');
    const {container} = renderComposed(processor, PLACED);
    expect(container.querySelector('[data-slot-state="filled"]')).toBeNull();
  });
});
