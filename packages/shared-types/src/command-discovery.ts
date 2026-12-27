import type { AppRoute } from './ui.js';
import type { VoiceCommandCategory, VoiceCommandRisk } from './commands.js';

export const COMMAND_DISCOVERY_LIMITS = {
  maxAliases: 50,
  maxAliasLength: 100,
  maxSuggestions: 6,
} as const;

export interface CommandAlias {
  readonly id: string;
  readonly commandId: string;
  readonly phrase: string;
  readonly normalizedPhrase: string;
  readonly enabled: boolean;
  readonly createdAt: number;
  readonly updatedAt: number;
}

export interface CreateCommandAliasInput {
  readonly commandId: string;
  readonly phrase: string;
  readonly enabled?: boolean | undefined;
}

export interface UpdateCommandAliasInput {
  readonly id: string;
  readonly phrase?: string | undefined;
  readonly enabled?: boolean | undefined;
}

export interface DeleteCommandAliasResult {
  readonly deleted: boolean;
  readonly id: string;
}

export interface CommandUsageSummary {
  readonly commandId: string;
  readonly executionCount: number;
  readonly lastExecutedAt: number;
}

export interface CommandDiscoverySettings {
  readonly contextualSuggestionsEnabled: boolean;
  readonly personalAliasesEnabled: boolean;
  readonly usageBasedSuggestionsEnabled: boolean;
  readonly updatedAt: number;
}

export const DEFAULT_COMMAND_DISCOVERY_SETTINGS: Omit<
  CommandDiscoverySettings,
  'updatedAt'
> = {
  contextualSuggestionsEnabled: true,
  personalAliasesEnabled: true,
  usageBasedSuggestionsEnabled: false,
};

export interface UpdateCommandDiscoverySettingsInput {
  readonly contextualSuggestionsEnabled?: boolean | undefined;
  readonly personalAliasesEnabled?: boolean | undefined;
  readonly usageBasedSuggestionsEnabled?: boolean | undefined;
}

export interface CommandSuggestion {
  readonly commandId: string;
  readonly title: string;
  readonly description: string;
  readonly category: VoiceCommandCategory;
  readonly riskLevel: VoiceCommandRisk;
  readonly examplePhrase: string;
  readonly relevanceReason: string;
  readonly score: number;
}

export interface GetCommandSuggestionsRequest {
  readonly route: AppRoute;
  readonly limit?: number | undefined;
}
