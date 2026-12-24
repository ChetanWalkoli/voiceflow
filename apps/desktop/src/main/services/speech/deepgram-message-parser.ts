import { z } from 'zod';
import type { ParsedTranscriptEvent } from './speech-provider.js';

const DeepgramAlternativeSchema = z.object({
  transcript: z.string(),
  confidence: z.number().min(0).max(1).optional(),
});

const DeepgramResultsSchema = z.object({
  type: z.literal('Results'),
  is_final: z.boolean().optional(),
  speech_final: z.boolean().optional(),
  start: z.number().nonnegative().optional(),
  duration: z.number().nonnegative().optional(),
  channel: z
    .object({
      alternatives: z.array(DeepgramAlternativeSchema),
    })
    .optional(),
});

const DeepgramErrorSchema = z.object({
  type: z.literal('Error'),
  err_msg: z.string().optional(),
  description: z.string().optional(),
});

const DeepgramGenericEventSchema = z.object({
  type: z.enum(['Metadata', 'SpeechStarted', 'UtteranceEnd']),
});

export type ParsedDeepgramMessage =
  | { readonly kind: 'results'; readonly event: ParsedTranscriptEvent }
  | { readonly kind: 'event'; readonly eventType: 'Metadata' | 'SpeechStarted' | 'UtteranceEnd' }
  | { readonly kind: 'error'; readonly message: string }
  | { readonly kind: 'ignored' };

/**
 * Safely parses and validates raw JSON frames from Deepgram's live WebSocket.
 * Malformed or unknown messages never throw.
 */
export function parseDeepgramMessage(raw: string): ParsedDeepgramMessage {
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return { kind: 'ignored' };
  }

  const resultsParsed = DeepgramResultsSchema.safeParse(json);
  if (resultsParsed.success) {
    const data = resultsParsed.data;
    const best = data.channel?.alternatives[0];
    const text = best?.transcript ?? '';
    const start = data.start ?? null;
    const end =
      start !== null && data.duration !== undefined ? start + data.duration : null;

    return {
      kind: 'results',
      event: {
        text,
        isFinal: Boolean(data.is_final),
        speechFinal: Boolean(data.speech_final),
        confidence: best?.confidence ?? null,
        start,
        end,
      },
    };
  }

  const errorParsed = DeepgramErrorSchema.safeParse(json);
  if (errorParsed.success) {
    return {
      kind: 'error',
      message:
        errorParsed.data.err_msg ??
        errorParsed.data.description ??
        'Deepgram reported a transcription error.',
    };
  }

  const genericParsed = DeepgramGenericEventSchema.safeParse(json);
  if (genericParsed.success) {
    return { kind: 'event', eventType: genericParsed.data.type };
  }

  return { kind: 'ignored' };
}
