import type { VoiceflowApi } from '@voiceflow/shared-types';

export function getVoiceflowApi(): VoiceflowApi | null {
  if (typeof window === 'undefined' || !window.voiceflow) {
    return null;
  }

  return window.voiceflow;
}
