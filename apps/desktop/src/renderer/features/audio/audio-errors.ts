import type { MicrophonePermissionState } from '@voiceflow/shared-types';

export interface MappedAudioError {
  readonly message: string;
  readonly permissionState?: MicrophonePermissionState;
}

export function mapAudioError(error: unknown): MappedAudioError {
  if (error instanceof DOMException || error instanceof Error) {
    switch (error.name) {
      case 'NotAllowedError':
      case 'PermissionDeniedError':
        return {
          message:
            'Microphone access was denied. Grant microphone permission to capture audio.',
          permissionState: 'denied',
        };
      case 'NotFoundError':
      case 'DevicesNotFoundError':
        return {
          message: 'No microphone was found. Connect an input device and try again.',
        };
      case 'NotReadableError':
      case 'TrackStartError':
        return {
          message:
            'The selected microphone is unavailable or already in use by another application.',
        };
      case 'OverconstrainedError':
        return {
          message:
            'The selected microphone is no longer available. Choose another input device.',
        };
      case 'AbortError':
        return {
          message: 'Microphone capture was interrupted.',
        };
      default:
        return {
          message: error.message || 'Unable to access microphone.',
        };
    }
  }

  return {
    message: 'Unable to access microphone.',
  };
}
