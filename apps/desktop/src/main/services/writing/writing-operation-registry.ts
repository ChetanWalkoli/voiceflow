import type { WritingOperation } from '@voiceflow/shared-types';

export interface WritingOperationSpec {
  readonly id: WritingOperation;
  readonly label: string;
  readonly purpose: string;
  readonly requiredOptions: readonly string[];
  readonly optionalOptions: readonly string[];
  readonly maxOutputTokens: number;
  readonly preservesSourceLanguage: boolean;
}

const OPERATION_SPECS: Record<WritingOperation, WritingOperationSpec> = {
  grammar: {
    id: 'grammar',
    label: 'Grammar Correction',
    purpose: 'Correct grammar, spelling, and punctuation while preserving meaning and structure.',
    requiredOptions: [],
    optionalOptions: [],
    maxOutputTokens: 2048,
    preservesSourceLanguage: true,
  },
  rewrite: {
    id: 'rewrite',
    label: 'Rewrite',
    purpose: 'Improve clarity and flow while removing repetition and preserving meaning.',
    requiredOptions: [],
    optionalOptions: ['style'],
    maxOutputTokens: 2048,
    preservesSourceLanguage: true,
  },
  tone: {
    id: 'tone',
    label: 'Tone Transformation',
    purpose: 'Transform writing tone while preserving factual meaning and intent.',
    requiredOptions: ['tone'],
    optionalOptions: [],
    maxOutputTokens: 2048,
    preservesSourceLanguage: true,
  },
  translate: {
    id: 'translate',
    label: 'Translate',
    purpose: 'Translate text into the selected target language while preserving meaning and terms.',
    requiredOptions: ['targetLanguage'],
    optionalOptions: [],
    maxOutputTokens: 2048,
    preservesSourceLanguage: false,
  },
  summarize: {
    id: 'summarize',
    label: 'Summarize',
    purpose: 'Produce a concise summary preserving key facts without inventing information.',
    requiredOptions: [],
    optionalOptions: ['summaryStyle'],
    maxOutputTokens: 1024,
    preservesSourceLanguage: true,
  },
  expand: {
    id: 'expand',
    label: 'Text Expansion',
    purpose: 'Expand short or rough notes into complete writing without fabricating facts.',
    requiredOptions: [],
    optionalOptions: [],
    maxOutputTokens: 2048,
    preservesSourceLanguage: true,
  },
};

const OPERATION_LIST: readonly WritingOperationSpec[] = Object.freeze([
  OPERATION_SPECS.grammar,
  OPERATION_SPECS.rewrite,
  OPERATION_SPECS.tone,
  OPERATION_SPECS.translate,
  OPERATION_SPECS.summarize,
  OPERATION_SPECS.expand,
]);

/**
 * Strongly typed registry of the six approved writing operations.
 * Contains static metadata only — no user text, model IDs, or API calls.
 */
export class WritingOperationRegistry {
  listOperations(): readonly WritingOperationSpec[] {
    return OPERATION_LIST;
  }

  hasOperation(value: string): value is WritingOperation {
    return Object.prototype.hasOwnProperty.call(OPERATION_SPECS, value);
  }

  getOperationSpec(operation: WritingOperation): WritingOperationSpec {
    const spec = OPERATION_SPECS[operation];
    if (!spec) {
      throw new Error('WRITING_INPUT_INVALID');
    }
    return spec;
  }
}
