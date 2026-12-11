/**
 * Partitions: the orchestrator's materialized copy of every vendor surface's data model — the
 * Synthesizer's input and what refs resolve against.
 */
import {describe, expect, test} from 'vitest';
import {Partitions} from '../src/composition/partitions.js';
import {carrying, paint} from './wireEvents.js';

const S = 'shop-a:list';

describe('root updates', () => {
  test("an update at path '/' — A2UI's default, meaning the root — replaces the whole model", () => {
    const p = new Partitions();
    p.apply(paint({createSurface: {surfaceId: S, catalogId: 'c'}}));
    p.apply(paint({updateDataModel: {surfaceId: S, path: '/', value: {items: [{name: 'X100'}]}}}));
    expect(p.entries()).toEqual([[S, {items: [{name: 'X100'}]}]]);
    expect(p.resolve({surface: S, pointer: '/items[name="X100"]/name'})).toEqual({
      found: true,
      value: 'X100',
    });
  });
  test('an update with no path is the root too', () => {
    const p = new Partitions();
    p.apply(paint({createSurface: {surfaceId: S, catalogId: 'c'}}));
    p.apply(paint({updateDataModel: {surfaceId: S, value: {items: []}}}));
    expect(p.resolve({surface: S, pointer: '/items'})).toEqual({found: true, value: []});
  });
});
const items = [
  {id: 'x100', price: 899},
  {id: 'x200', price: 1299},
];

function fresh(): Partitions {
  const p = new Partitions();
  p.apply(paint({createSurface: {surfaceId: S, catalogId: 'cat'}}));
  p.apply(paint({updateDataModel: {surfaceId: S, path: '/items', value: items}}));
  return p;
}

describe('materialization', () => {
  test('createSurface then updateDataModel builds the model at the path', () => {
    const p = fresh();
    expect(p.get(S)).toEqual({items});
    expect(p.resolve({surface: S, pointer: '/items[id="x200"]/price'})).toEqual({
      found: true,
      value: 1299,
    });
  });

  test('a rootless updateDataModel replaces the whole model; a bare list of messages is read too', () => {
    const p = new Partitions();
    const event = carrying([
      {version: '1.0', createSurface: {surfaceId: S, catalogId: 'cat'}},
      {version: '1.0', updateDataModel: {surfaceId: S, value: {items, note: 'hi'}}},
    ]);
    p.apply(event);
    expect(p.get(S)).toEqual({items, note: 'hi'});
  });

  test("createSurface's inline dataModel is the surface's first model (task-23.9)", () => {
    const p = new Partitions();
    const days = [{date: '2026-12-14', summary: 'Overcast'}];
    const changed = p.apply(
      paint({createSurface: {surfaceId: S, catalogId: 'cat', dataModel: {days}}}),
    );
    expect(changed).toEqual([S]);
    expect(p.get(S)).toEqual({days});
    expect(p.resolve({surface: S, pointer: '/days[date="2026-12-14"]/summary'})).toEqual({
      found: true,
      value: 'Overcast',
    });
    p.apply(paint({updateDataModel: {surfaceId: S, path: '/note', value: 'fog'}}));
    expect(p.get(S)).toEqual({days, note: 'fog'});
  });

  test('a createSurface with no dataModel starts the model empty and changes nothing', () => {
    const p = new Partitions();
    expect(p.apply(paint({createSurface: {surfaceId: S, catalogId: 'cat'}}))).toEqual([]);
    expect(p.get(S)).toEqual({});
  });

  test('an object holding a messages list is not read (task-20.4 decision 3)', () => {
    const p = new Partitions();
    const event = carrying({
      messages: [
        {version: '1.0', createSurface: {surfaceId: S, catalogId: 'cat'}},
        {version: '1.0', updateDataModel: {surfaceId: S, value: {items}}},
      ],
    });
    expect(p.apply(event)).toEqual([]);
    expect(p.has(S)).toBe(false);
  });

  test('deleteSurface removes the model; refs into it stop resolving', () => {
    const p = fresh();
    p.apply(paint({deleteSurface: {surfaceId: S}}));
    expect(p.get(S)).toBeUndefined();
    expect(p.resolve({surface: S, pointer: '/items[id="x100"]/price'})).toMatchObject({
      found: false,
    });
  });

  test("a source's later surface retires its earlier one, as the client's slot does (SPEC §4.1)", () => {
    const p = fresh();
    const detail = 'shop-a:detail';
    // The vendor paints a detail as a new surface and never deletes its list.
    p.apply(
      paint(
        {createSurface: {surfaceId: detail, catalogId: 'c'}},
        {updateDataModel: {surfaceId: detail, value: {item: {id: 'x100'}}}},
      ),
    );
    expect(p.has(S)).toBe(false);
    expect(p.resolve({surface: S, pointer: '/items[id="x100"]/price'})).toMatchObject({
      found: false,
    });
    expect(p.get(detail)).toEqual({item: {id: 'x100'}});
    // Another app's surface stands, and a repeat create of the same surface retires nothing else.
    p.apply(paint({createSurface: {surfaceId: 'shop-b:list', catalogId: 'c'}}));
    p.apply(paint({createSurface: {surfaceId: detail, catalogId: 'c'}}));
    expect(p.has('shop-b:list')).toBe(true);
    expect(p.has(detail)).toBe(true);
  });

  test('pointers follow RFC 6901: escapes and the empty pointer', () => {
    const p = new Partitions();
    p.apply(paint({createSurface: {surfaceId: S, catalogId: 'cat'}}));
    p.apply(paint({updateDataModel: {surfaceId: S, value: {'a/b': {'m~n': 1}}}}));
    expect(p.resolve({surface: S, pointer: '/a~1b/m~0n'})).toEqual({found: true, value: 1});
    expect(p.resolve({surface: S, pointer: ''})).toEqual({found: true, value: {'a/b': {'m~n': 1}}});
    expect(p.resolve({surface: 'nope:x', pointer: '/a'})).toMatchObject({found: false});
  });
});

describe('changes', () => {
  test('the client data model returning changed replaces the model; an unknown surface is ignored', () => {
    const p = fresh();
    expect(p.applyRendererDataModel({[S]: {items: [items[1], items[0]]}})).toEqual([S]);
    expect(p.resolve({surface: S, pointer: '/items[id="x100"]/price'})).toEqual({
      found: true,
      value: 899,
    });
    expect(p.applyRendererDataModel({['other:s']: {x: 1}})).toEqual([]);
  });

  test('the partitions hold no generations', () => {
    expect('generation' in new Partitions()).toBe(false);
  });

  test("a step replaces the source's partition with what the client sent for it (task-9.4 decision 2)", () => {
    const p = fresh();
    p.apply(paint({createSurface: {surfaceId: 'shop-b:list', catalogId: 'c'}}));
    p.apply(paint({createSurface: {surfaceId: 'shop-a:detail', catalogId: 'c'}}));
    expect(p.has(S)).toBe(false);
    // Back to the list: a surface the partitions no longer hold, taken with its data as sent;
    // the detail retired; the other source untouched; a surface of another source ignored.
    const sent = {[S]: {items}, 'shop-b:list': {x: 1}};
    expect(p.replace('shop-a', sent)).toEqual([S]);
    expect(p.get(S)).toEqual({items});
    expect(p.has('shop-a:detail')).toBe(false);
    expect(p.get('shop-b:list')).toEqual({});
    expect(p.resolve({surface: S, pointer: '/items[id="x100"]/price'})).toEqual({
      found: true,
      value: 899,
    });
    // Nothing sent for the source: its partition is emptied, and nothing is taken.
    expect(p.replace('shop-a', {})).toEqual([]);
    expect(p.holdsSurfaceOf('shop-a')).toBe(false);
  });

  test('apply returns the namespaced surfaces the event changed', () => {
    const p = fresh();
    expect(p.apply(paint({updateDataModel: {surfaceId: S, path: '/note', value: 1}}))).toEqual([S]);
    expect(p.apply(paint({updateComponents: {surfaceId: S, components: []}}))).toEqual([]);
  });
});

describe('what changed since a snapshot (task-8.10 decision 2)', () => {
  const sources = new Set(['shop-a']);

  test('the same data painted again is no change; a value that moved is', () => {
    const p = fresh();
    const before = p.snapshot(sources);
    p.apply(
      paint({updateDataModel: {surfaceId: S, path: '/items', value: structuredClone(items)}}),
    );
    expect(p.changedSince(before, sources)).toEqual([]);
    p.apply(paint({updateDataModel: {surfaceId: S, path: '/items', value: [items[0]]}}));
    expect(p.changedSince(before, sources)).toEqual([S]);
  });

  test('a surface painted in place of the one it replaced is a change to both', () => {
    const p = fresh();
    const before = p.snapshot(sources);
    p.apply(paint({createSurface: {surfaceId: 'shop-a:detail', catalogId: 'c'}}));
    expect(p.changedSince(before, sources).sort()).toEqual(['shop-a:detail', S]);
  });

  test('only the sources asked about', () => {
    const p = fresh();
    const before = p.snapshot(new Set(['shop-b']));
    p.apply(paint({updateDataModel: {surfaceId: S, path: '/note', value: 1}}));
    expect(p.changedSince(before, new Set(['shop-b']))).toEqual([]);
  });
});
