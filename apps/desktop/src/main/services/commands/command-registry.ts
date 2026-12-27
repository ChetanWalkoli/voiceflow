import type {
  VoiceCommandAction,
  VoiceCommandDefinition,
} from '@voiceflow/shared-types';
import { normalizeCommandText } from './command-normalizer.js';

export interface RegisteredVoiceCommand extends VoiceCommandDefinition {
  readonly action: VoiceCommandAction;
  readonly feedback: string;
}

const BUILT_IN_COMMANDS: readonly RegisteredVoiceCommand[] = Object.freeze([
  {
    id: 'nav.dashboard',
    label: 'Open Dashboard',
    description: 'Navigate to the Voiceflow dashboard.',
    aliases: ['open dashboard', 'go to dashboard', 'show dashboard', 'dashboard', 'dashboard kholo'],
    category: 'navigation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'navigate', route: 'dashboard' },
    feedback: 'Opening dashboard.',
  },
  {
    id: 'nav.writing',
    label: 'Open AI Writing',
    description: 'Navigate to the Gemini AI Writing workspace.',
    aliases: ['open ai writing', 'go to ai writing', 'open writing', 'ai writing'],
    category: 'navigation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'navigate', route: 'writing' },
    feedback: 'Opening AI Writing.',
  },
  {
    id: 'nav.history',
    label: 'Open History',
    description: 'Navigate to transcription history.',
    aliases: [
      'open history',
      'show history',
      'show my transcription history',
      'open transcription history',
      'go to history',
      'history dikhao',
    ],
    category: 'navigation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'navigate', route: 'history' },
    feedback: 'Opening transcription history.',
  },
  {
    id: 'nav.conversations',
    label: 'Open Conversations',
    description: 'Navigate to AI Voice Conversations.',
    aliases: ['open conversations', 'go to conversations', 'show conversations'],
    category: 'navigation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'navigate', route: 'conversations' },
    feedback: 'Opening conversations.',
  },
  {
    id: 'nav.dictionary',
    label: 'Open Personal Dictionary',
    description: 'Navigate to your personal dictionary.',
    aliases: [
      'open dictionary',
      'open my personal dictionary',
      'open personal dictionary',
      'show dictionary',
      'go to dictionary',
    ],
    category: 'navigation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'navigate', route: 'dictionary' },
    feedback: 'Opening personal dictionary.',
  },
  {
    id: 'nav.settings',
    label: 'Open Settings',
    description: 'Navigate to application settings.',
    aliases: [
      'open settings',
      'go to settings',
      'show settings',
      'settings',
      'settings kholo',
      'mujhe settings dikhao',
      'go to personalization settings',
      'open personalization',
      'open microphone settings',
      'open gemini settings',
      'open deepgram settings',
    ],
    category: 'navigation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'navigate', route: 'settings' },
    feedback: 'Opening settings.',
  },
  {
    id: 'typing.start',
    label: 'Start Voice Typing',
    description: 'Release command mode and start voice typing.',
    aliases: ['start voice typing', 'start dictation', 'begin voice typing', 'voice typing shuru karo'],
    category: 'voice_typing',
    riskLevel: 'medium',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'start-voice-typing' },
    feedback: 'Starting voice typing.',
  },
  {
    id: 'typing.stop',
    label: 'Stop Voice Typing',
    description: 'Stop the active voice typing session.',
    aliases: ['stop voice typing', 'stop dictation', 'end voice typing'],
    category: 'voice_typing',
    riskLevel: 'medium',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'stop-voice-typing' },
    feedback: 'Voice typing stopped.',
  },
  {
    id: 'conversation.new',
    label: 'Start New Conversation',
    description: 'Open conversations and start a new thread.',
    aliases: [
      'start a new conversation',
      'start new conversation',
      'new conversation',
    ],
    category: 'conversation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'new-conversation' },
    feedback: 'Starting a new conversation.',
  },
  {
    id: 'conversation.stop_speaking',
    label: 'Stop Speaking',
    description: 'Cancel active text-to-speech playback.',
    aliases: ['stop speaking', 'be quiet', 'stop talking', 'cancel speech'],
    category: 'conversation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'stop-speaking' },
    feedback: 'Stopped speaking.',
  },
  {
    id: 'conversation.stop_response',
    label: 'Stop Response',
    description: 'Cancel the active Gemini conversation response.',
    aliases: ['stop response', 'cancel response', 'stop generating'],
    category: 'conversation',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'stop-response' },
    feedback: 'Stopped response.',
  },
  {
    id: 'settings.dark_mode',
    label: 'Switch to Dark Mode',
    description: 'Set the application theme to dark.',
    aliases: [
      'switch to dark mode',
      'enable dark mode',
      'dark mode',
      'turn on dark mode',
      'theme dark karo',
    ],
    category: 'settings',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'set-theme', theme: 'dark' },
    feedback: 'Dark mode enabled.',
  },
  {
    id: 'settings.light_mode',
    label: 'Switch to Light Mode',
    description: 'Set the application theme to light.',
    aliases: [
      'switch to light mode',
      'enable light mode',
      'light mode',
      'turn on light mode',
    ],
    category: 'settings',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'set-theme', theme: 'light' },
    feedback: 'Light mode enabled.',
  },
  {
    id: 'lifecycle.show',
    label: 'Show Voiceflow',
    description: 'Show and focus the main Voiceflow window.',
    aliases: ['show voiceflow', 'open voiceflow'],
    category: 'lifecycle',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'show-app' },
    feedback: 'Showing Voiceflow.',
  },
  {
    id: 'lifecycle.hide',
    label: 'Hide Voiceflow',
    description: 'Hide the main Voiceflow window.',
    aliases: ['hide voiceflow', 'minimize voiceflow'],
    category: 'lifecycle',
    riskLevel: 'low',
    requiresConfirmation: false,
    enabled: true,
    action: { type: 'hide-app' },
    feedback: 'Hiding Voiceflow.',
  },
]);

/**
 * Authoritative main-process voice command registry.
 * Renderer cannot register arbitrary commands or executable strings.
 */
export class VoiceCommandRegistry {
  private readonly commands: readonly RegisteredVoiceCommand[];
  private readonly aliasIndex: Map<string, RegisteredVoiceCommand[]>;

  constructor(commands: readonly RegisteredVoiceCommand[] = BUILT_IN_COMMANDS) {
    const ids = new Set<string>();
    const index = new Map<string, RegisteredVoiceCommand[]>();

    for (const cmd of commands) {
      if (ids.has(cmd.id)) {
        throw new Error(`Duplicate voice command ID: ${cmd.id}`);
      }
      ids.add(cmd.id);

      for (const alias of cmd.aliases) {
        const key = normalizeCommandText(alias);
        if (!key) {
          continue;
        }
        const list = index.get(key) ?? [];
        list.push(cmd);
        index.set(key, list);
      }
    }

    this.commands = commands;
    this.aliasIndex = index;
  }

  getCatalog(): readonly VoiceCommandDefinition[] {
    return this.commands.map(
      ({ id, label, description, aliases, category, riskLevel, requiresConfirmation, enabled }) => ({
        id,
        label,
        description,
        aliases,
        category,
        riskLevel,
        requiresConfirmation,
        enabled,
      }),
    );
  }

  findById(id: string): RegisteredVoiceCommand | null {
    return this.commands.find((c) => c.id === id && c.enabled) ?? null;
  }

  findByNormalizedAlias(normalizedAlias: string): readonly RegisteredVoiceCommand[] {
    return (this.aliasIndex.get(normalizedAlias) ?? []).filter((c) => c.enabled);
  }
}
