export type WritingPreferredLanguage = 'en' | 'hi' | 'hinglish' | 'auto';

export type ApplicationCategory =
  | 'code-editor'
  | 'email'
  | 'document-editor'
  | 'messaging'
  | 'general-text-editor'
  | 'browser'
  | 'unknown';

export type AppContextDetectionStatus = 'disabled' | 'detected' | 'unavailable';

export type AppContextSource = 'detected' | 'default' | 'fallback';

export interface DetectedAppContext {
  readonly status: AppContextDetectionStatus;
  readonly category: ApplicationCategory;
  readonly resolvedContextId: string;
  readonly source: AppContextSource;
}

export type WritingPreferenceTone =
  | 'professional'
  | 'friendly'
  | 'conversational'
  | 'casual'
  | 'formal'
  | 'neutral'
  | 'persuasive'
  | 'empathetic';

export type WritingFormality =
  | 'very-casual'
  | 'casual'
  | 'balanced'
  | 'professional'
  | 'very-formal';

export type WritingLength =
  | 'very-concise'
  | 'concise'
  | 'balanced'
  | 'detailed';

export type WritingStyle =
  | 'natural'
  | 'direct'
  | 'clear-simple'
  | 'structured'
  | 'technical'
  | 'academic';

export const PERSONALIZATION_LIMITS = {
  maxCustomRules: 20,
  maxRuleLength: 200,
  maxCombinedRulesChars: 2000,
  maxCustomContexts: 10,
  maxContextNameLength: 60,
  maxContextDescriptionLength: 200,
  maxContextInstructionsLength: 500,
} as const;

export interface WritingRule {
  readonly id: string;
  readonly text: string;
  readonly enabled: boolean;
}

export interface WritingPreferences {
  readonly preferredLanguage: WritingPreferredLanguage;
  readonly defaultTone: WritingPreferenceTone;
  readonly formality: WritingFormality;
  readonly responseLength: WritingLength;
  readonly writingStyle: WritingStyle;
  readonly personalizationEnabled: boolean;
  readonly applicationContextEnabled: boolean;
  readonly defaultContextId: string;
  readonly customRules: readonly WritingRule[];
  readonly updatedAt: number;
}

export interface UpdateWritingPreferencesInput {
  readonly preferredLanguage?: WritingPreferredLanguage | undefined;
  readonly defaultTone?: WritingPreferenceTone | undefined;
  readonly formality?: WritingFormality | undefined;
  readonly responseLength?: WritingLength | undefined;
  readonly writingStyle?: WritingStyle | undefined;
  readonly personalizationEnabled?: boolean | undefined;
  readonly applicationContextEnabled?: boolean | undefined;
  readonly defaultContextId?: string | undefined;
  readonly customRules?: readonly WritingRule[] | undefined;
}

export interface WritingContextDescriptor {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly isBuiltIn: boolean;
  readonly preferredLanguage: WritingPreferredLanguage;
  readonly tone: WritingPreferenceTone;
  readonly formality: WritingFormality;
  readonly responseLength: WritingLength;
  readonly writingStyle: WritingStyle;
  readonly customInstructions: string | null;
  readonly enabled: boolean;
}

export interface CreateCustomContextInput {
  readonly name: string;
  readonly description?: string | null | undefined;
  readonly preferredLanguage?: WritingPreferredLanguage | undefined;
  readonly tone?: WritingPreferenceTone | undefined;
  readonly formality?: WritingFormality | undefined;
  readonly responseLength?: WritingLength | undefined;
  readonly writingStyle?: WritingStyle | undefined;
  readonly customInstructions?: string | null | undefined;
  readonly enabled?: boolean | undefined;
}

export interface UpdateCustomContextInput {
  readonly id: string;
  readonly name?: string | undefined;
  readonly description?: string | null | undefined;
  readonly preferredLanguage?: WritingPreferredLanguage | undefined;
  readonly tone?: WritingPreferenceTone | undefined;
  readonly formality?: WritingFormality | undefined;
  readonly responseLength?: WritingLength | undefined;
  readonly writingStyle?: WritingStyle | undefined;
  readonly customInstructions?: string | null | undefined;
  readonly enabled?: boolean | undefined;
}

export interface DeleteCustomContextResult {
  readonly deleted: boolean;
  readonly id: string;
}

export const DEFAULT_WRITING_PREFERENCES: Omit<WritingPreferences, 'updatedAt'> = {
  preferredLanguage: 'auto',
  defaultTone: 'professional',
  formality: 'balanced',
  responseLength: 'concise',
  writingStyle: 'natural',
  personalizationEnabled: true,
  applicationContextEnabled: false,
  defaultContextId: 'general',
  customRules: [],
} as const;
