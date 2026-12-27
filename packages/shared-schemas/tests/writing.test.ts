import { describe, expect, it } from 'vitest';
import {
  GeminiModelIdSchema,
  WritingRequestSchema,
} from '../src/writing.js';

describe('@voiceflow/shared-schemas writing', () => {
  const modelId = 'gemini-3.5-flash-lite' as const;

  it('accepts all six valid writing operations', () => {
    expect(
      WritingRequestSchema.safeParse({
        operation: 'grammar',
        inputText: 'he go to school yesterday',
        modelId,
      }).success,
    ).toBe(true);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'rewrite',
        inputText: 'Make this sentence clearer and better.',
        modelId,
        style: 'concise',
      }).success,
    ).toBe(true);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'tone',
        inputText: 'Send me the report asap.',
        modelId,
        tone: 'polite',
      }).success,
    ).toBe(true);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'translate',
        inputText: 'Good morning, how are you?',
        modelId,
        targetLanguage: 'hinglish',
      }).success,
    ).toBe(true);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'summarize',
        inputText: 'A longer paragraph to summarize concisely.',
        modelId,
        summaryStyle: 'short',
      }).success,
    ).toBe(true);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'expand',
        inputText: 'meeting 4pm budget review',
        modelId: 'gemini-3.6-flash',
      }).success,
    ).toBe(true);
  });

  it('rejects empty, whitespace-only, and oversized input text', () => {
    expect(
      WritingRequestSchema.safeParse({
        operation: 'grammar',
        inputText: '',
        modelId,
      }).success,
    ).toBe(false);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'grammar',
        inputText: '   \n\t  ',
        modelId,
      }).success,
    ).toBe(false);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'grammar',
        inputText: 'a'.repeat(12_001),
        modelId,
      }).success,
    ).toBe(false);
  });

  it('rejects invalid operations, tones, languages, models, and unknown keys', () => {
    expect(
      WritingRequestSchema.safeParse({
        operation: 'delete-files',
        inputText: 'hello',
        modelId,
      }).success,
    ).toBe(false);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'tone',
        inputText: 'hello',
        modelId,
        tone: 'sarcastic',
      }).success,
    ).toBe(false);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'translate',
        inputText: 'hello',
        modelId,
        targetLanguage: 'fr',
      }).success,
    ).toBe(false);

    expect(GeminiModelIdSchema.safeParse('gemini-custom-arbitrary').success).toBe(false);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'grammar',
        inputText: 'hello',
        modelId,
        extraField: 'nope',
      }).success,
    ).toBe(false);
  });

  it('rejects missing required operation-specific fields', () => {
    expect(
      WritingRequestSchema.safeParse({
        operation: 'tone',
        inputText: 'hello',
        modelId,
      }).success,
    ).toBe(false);

    expect(
      WritingRequestSchema.safeParse({
        operation: 'translate',
        inputText: 'hello',
        modelId,
      }).success,
    ).toBe(false);
  });
});
