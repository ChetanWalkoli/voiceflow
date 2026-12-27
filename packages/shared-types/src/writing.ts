export type WritingOperation =
  | 'grammar'
  | 'rewrite'
  | 'tone'
  | 'translate'
  | 'summarize'
  | 'expand';

export type WritingTone =
  | 'professional'
  | 'formal'
  | 'casual'
  | 'friendly'
  | 'confident'
  | 'polite'
  | 'concise';

export type WritingRewriteStyle = 'natural' | 'concise';

export type WritingTargetLanguage = 'en' | 'hi' | 'hinglish';

export type WritingSummaryStyle = 'short' | 'detailed';

export type GeminiModelId = 'gemini-3.5-flash-lite' | 'gemini-3.6-flash';

export const WRITING_LIMITS = {
  maxInputChars: 12_000,
  maxOutputChars: 24_000,
  requestTimeoutMs: 30_000,
  maxConcurrency: 1,
} as const;

export type WritingErrorCode =
  | 'GEMINI_API_KEY_MISSING'
  | 'GEMINI_API_KEY_INVALID'
  | 'GEMINI_CREDENTIAL_ENCRYPTION_UNAVAILABLE'
  | 'GEMINI_CREDENTIAL_DECRYPTION_FAILED'
  | 'GEMINI_MODEL_UNAVAILABLE'
  | 'GEMINI_RATE_LIMITED'
  | 'GEMINI_NETWORK_ERROR'
  | 'GEMINI_REQUEST_TIMEOUT'
  | 'GEMINI_REQUEST_CANCELLED'
  | 'WRITING_INPUT_INVALID'
  | 'WRITING_INPUT_TOO_LARGE'
  | 'WRITING_BUSY'
  | 'CONVERSATION_BUSY'
  | 'WRITING_EMPTY_RESPONSE'
  | 'WRITING_PROVIDER_ERROR';

export interface WritingErrorInfo {
  readonly code: WritingErrorCode;
  readonly message: string;
  readonly retryable: boolean;
}

export interface GeminiCredentialStatus {
  readonly configured: boolean;
  readonly encryptionAvailable: boolean;
  readonly decryptable: boolean;
}

export interface GeminiModelDescriptor {
  readonly id: GeminiModelId;
  readonly label: string;
  readonly description: string;
  readonly isDefault: boolean;
}

interface WritingRequestBase {
  readonly inputText: string;
  readonly modelId: GeminiModelId;
}

export type WritingRequest =
  | (WritingRequestBase & { readonly operation: 'grammar' })
  | (WritingRequestBase & {
      readonly operation: 'rewrite';
      readonly style?: WritingRewriteStyle | undefined;
    })
  | (WritingRequestBase & {
      readonly operation: 'tone';
      readonly tone: WritingTone;
    })
  | (WritingRequestBase & {
      readonly operation: 'translate';
      readonly targetLanguage: WritingTargetLanguage;
    })
  | (WritingRequestBase & {
      readonly operation: 'summarize';
      readonly summaryStyle?: WritingSummaryStyle | undefined;
    })
  | (WritingRequestBase & { readonly operation: 'expand' });

export type WritingCompletionStatus = 'completed' | 'cancelled' | 'failed';

export interface WritingResult {
  readonly requestId: string;
  readonly operation: WritingOperation;
  readonly modelId: GeminiModelId;
  readonly status: WritingCompletionStatus;
  readonly outputText: string | null;
  readonly error: WritingErrorInfo | null;
}
