/**
 * One stream event → the `BeatBatch` the canvas replays: the A2UI messages, each paint's
 * `paintMeta` inline ahead of them as the replay reads it (task-10.9 decision 10), the agent
 * prose, the composition stamp and — on each event of the merged view — the synthesis payload
 * beside it (task 5.7 decision 11). An event the canvas applies is a batch, as `sendAndApply`
 * has it: one carrying messages or prose, a source's settled marker, or a piece of the merged
 * view streamed after its tree, which carries no part (task 17.10).
 */
import type {AgentToRendererMessage} from '@a2ui/web_core/v1_0';
import type {BeatBatch} from '../../src/beats/beatFixtures';
import {
  extractA2uiMessagesFromEvent,
  extractAgentTextFromEvent,
  extractPaintMetasFromEvent,
  extractStampFromEvent,
  extractSynthesisFromEvent,
  type A2AStreamEventData,
} from '../../src/a2a/messages';

export function batchOf(event: A2AStreamEventData, atMs: number): BeatBatch | undefined {
  const messages = [
    ...extractPaintMetasFromEvent(event).map(
      paintMeta => ({paintMeta}) as unknown as AgentToRendererMessage,
    ),
    ...extractA2uiMessagesFromEvent(event),
  ];
  const texts = extractAgentTextFromEvent(event);
  // The stamp is what makes a recorded composition replay as one: which slot each fragment
  // fills lives on the event, not in the A2UI it carries. The synthesis payload rides the
  // same envelope.
  const stamp = extractStampFromEvent(event);
  const synthesis = extractSynthesisFromEvent(event);
  if (!messages.length && !texts.length && !stamp?.settled && !synthesis) return undefined;
  return {
    offsetMs: atMs,
    messages,
    texts,
    ...(stamp ? {stamp} : {}),
    ...(synthesis ? {synthesis} : {}),
  };
}
