import type { VoiceflowApi } from '@voiceflow/shared-types';

declare global {
  interface Window {
    readonly voiceflow?: VoiceflowApi;
  }
}

export {};
