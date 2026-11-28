/**
 * A settled surface judged by the release's own check (task-21.14 decision 12): the envelope keys
 * the model stores beside a component's properties are read as the component's schema declares
 * them, so a component carrying its label is not taken for an invalid one.
 */
import {describe, expect, it} from 'vitest';
import {MessageProcessor} from '@a2ui/web_core/v1_0';
import {snapshotCatalog} from '../../../tests/snapshot';
import {invalidComponentsOf, type CanvasSurface} from './turnMessages';

const {catalog: GITHUB, id: GITHUB_ID} = await snapshotCatalog('github-catalog');

function settled(root: Record<string, unknown>): CanvasSurface {
  const processor = new MessageProcessor([GITHUB]);
  processor.processMessages([
    {version: '1.0', createSurface: {surfaceId: 's', catalogId: GITHUB_ID}},
    {version: '1.0', updateComponents: {surfaceId: 's', components: [{id: 'root', ...root}]}},
  ]);
  return processor.model.getSurface('s')! as unknown as CanvasSurface;
}

describe('invalidComponentsOf', () => {
  it('passes a component whose label the model stores under `@accessibility`', () => {
    const surface = settled({
      component: 'Icon',
      name: 'git-pull-request',
      accessibility: {label: 'Open pull requests'},
    });
    expect(surface.componentsModel.get('root')!.properties).toHaveProperty('@accessibility');
    expect(invalidComponentsOf(surface)).toEqual([]);
  });

  it('names a component whose settled properties its schema refuses', () => {
    const surface = settled({component: 'Icon', name: 'git-pull-request'});
    surface.componentsModel.get('root')!.properties.fill = 'purple';
    expect(invalidComponentsOf(surface)).toEqual(['root']);
  });
});
