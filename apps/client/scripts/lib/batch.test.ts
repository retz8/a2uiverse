/**
 * The recorder's one judgement per stream event: what the canvas would have received, kept as
 * a `BeatBatch`. Task 5.7 decision 11 adds the synthesis payload beside the stamp — without it
 * a recorded merged turn would replay as an empty slot.
 */
import {expect, test} from 'vitest';
import {TaskState, type Part} from '@a2a-js/sdk';
import {STAMP_KEY, SYNTHESIS_KEY} from '@a2uiverse/sdk';
import {
  dataPart,
  statusUpdateEvent,
  textPart,
  type A2AStreamEventData,
} from '../../src/a2a/messages';
import {PAYLOAD} from '../../src/beats/synthesisFixture';
import {batchOf} from './batch';

const paint = {version: '1.0', createSurface: {surfaceId: 'shell:synthesis', catalogId: 'shell'}};

function event(metadata: Record<string, unknown>, parts: Part[]): A2AStreamEventData {
  return statusUpdateEvent({
    taskId: 't1',
    contextId: 'c1',
    state: TaskState.TASK_STATE_WORKING,
    parts,
    metadata,
  });
}

test('a stamped paint keeps its stamp and its synthesis payload', () => {
  const stamp = {source: 'shell', role: 'fragment'};
  const batch = batchOf(
    event({[STAMP_KEY]: stamp, [SYNTHESIS_KEY]: PAYLOAD}, [dataPart(paint), textPart('Merged.')]),
    2600,
  );
  expect(batch).toEqual({
    offsetMs: 2600,
    messages: [paint],
    texts: ['Merged.'],
    stamp,
    synthesis: PAYLOAD,
  });
});

test('a vendor paint carries no synthesis key; an event with nothing to replay is dropped', () => {
  const stamp = {source: 'gmail', role: 'fragment'};
  const batch = batchOf(event({[STAMP_KEY]: stamp}, [dataPart(paint)]), 400);
  expect(batch).toEqual({offsetMs: 400, messages: [paint], texts: [], stamp});
  expect('synthesis' in batch!).toBe(false);
  expect(batchOf(event({[STAMP_KEY]: stamp}, []), 500)).toBeUndefined();
});

test('a piece of the merged view streamed after its tree is kept, though it carries no part', () => {
  // The rows and the document as accepted each ride an event of their own (task 17.10), which
  // the canvas applies for its payload alone.
  const stamp = {source: 'shell', role: 'fragment'};
  const batch = batchOf(event({[STAMP_KEY]: stamp, [SYNTHESIS_KEY]: PAYLOAD}, []), 3100);
  expect(batch).toEqual({offsetMs: 3100, messages: [], texts: [], stamp, synthesis: PAYLOAD});
});

test('a source’s settled marker is kept, though it carries no part', () => {
  const stamp = {source: 'gmail.1', role: 'fragment', settled: true};
  expect(batchOf(event({[STAMP_KEY]: stamp}, []), 4200)).toEqual({
    offsetMs: 4200,
    messages: [],
    texts: [],
    stamp,
  });
});
