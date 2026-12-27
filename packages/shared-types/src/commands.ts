import type { AppRoute } from './ui.js';

export type VoiceCommandCategory =
  | 'navigation'
  | 'voice_typing'
  | 'conversation'
  | 'settings'
  | 'lifecycle';

export type VoiceCommandRisk = 'low' | 'medium' | 'high';

export type VoiceCommandState =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'processing'
  | 'confirming'
  | 'executing'
  | 'success'
  | 'error'
  | 'cancelled';

export interface VoiceCommandDefinition {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly aliases: readonly string[];
  readonly category: VoiceCommandCategory;
  readonly riskLevel: VoiceCommandRisk;
  readonly requiresConfirmation: boolean;
  readonly enabled: boolean;
}

export interface VoiceCommandSettings {
  readonly enabled: boolean;
  readonly spokenFeedbackEnabled: boolean;
  readonly updatedAt: number;
}

export const DEFAULT_VOICE_COMMAND_SETTINGS: Omit<VoiceCommandSettings, 'updatedAt'> = {
  enabled: false,
  spokenFeedbackEnabled: true,
};

export interface UpdateVoiceCommandSettingsInput {
  readonly enabled?: boolean | undefined;
  readonly spokenFeedbackEnabled?: boolean | undefined;
}

export type VoiceCommandAction =
  | { readonly type: 'navigate'; readonly route: AppRoute }
  | { readonly type: 'set-theme'; readonly theme: 'light' | 'dark' }
  | { readonly type: 'start-voice-typing' }
  | { readonly type: 'stop-voice-typing' }
  | { readonly type: 'new-conversation' }
  | { readonly type: 'stop-speaking' }
  | { readonly type: 'stop-response' }
  | { readonly type: 'show-app' }
  | { readonly type: 'hide-app' };

export interface VoiceCommandExecutionResult {
  readonly ok: boolean;
  readonly requestId: string;
  readonly state: VoiceCommandState;
  readonly status: 'matched' | 'unknown' | 'ambiguous' | 'disabled' | 'cancelled' | 'error';
  readonly commandId: string | null;
  readonly action: VoiceCommandAction | null;
  readonly candidates: readonly VoiceCommandDefinition[];
  readonly message: string;
  readonly spokenFeedback: string | null;
}

export interface ExecuteVoiceCommandRequest {
  readonly requestId: string;
  readonly transcript: string;
}
