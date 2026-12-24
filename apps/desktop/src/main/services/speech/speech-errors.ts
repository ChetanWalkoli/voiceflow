export const SPEECH_ERROR_MESSAGES = {
  missingApiKey:
    'Deepgram API key is not configured. Add your key in Settings to start live transcription.',
  invalidApiKey:
    'Deepgram rejected the API key. Check your key in Settings and try again.',
  rateLimited:
    'Deepgram rate limit reached. Wait a moment before starting a new session.',
  networkError:
    'Unable to reach Deepgram. Check your internet connection and try again.',
  serviceError:
    'Deepgram transcription service encountered an error. Please try again.',
  sessionAlreadyActive: 'A transcription session is already active.',
  backpressureOverflow:
    'Audio buffer overflowed because the connection could not keep up.',
  encryptionUnavailable:
    'Secure OS credential encryption is unavailable on this system.',
} as const;

export function classifyDeepgramHttpStatus(statusCode: number | undefined): string {
  if (statusCode === 401 || statusCode === 403) {
    return SPEECH_ERROR_MESSAGES.invalidApiKey;
  }
  if (statusCode === 429) {
    return SPEECH_ERROR_MESSAGES.rateLimited;
  }
  return SPEECH_ERROR_MESSAGES.serviceError;
}

export function sanitizeProviderError(error: unknown): string {
  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    if (msg.includes('401') || msg.includes('403') || msg.includes('unauthorized')) {
      return SPEECH_ERROR_MESSAGES.invalidApiKey;
    }
    if (msg.includes('429')) {
      return SPEECH_ERROR_MESSAGES.rateLimited;
    }
    if (
      msg.includes('enotfound') ||
      msg.includes('econnrefused') ||
      msg.includes('etimedout') ||
      msg.includes('network')
    ) {
      return SPEECH_ERROR_MESSAGES.networkError;
    }
  }
  return SPEECH_ERROR_MESSAGES.serviceError;
}
