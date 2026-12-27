import { randomUUID } from 'node:crypto';
import {
  COMMAND_DISCOVERY_LIMITS,
  type AppRoute,
  type CommandAlias,
  type CommandDiscoverySettings,
  type CommandSuggestion,
  type CommandUsageSummary,
  type CreateCommandAliasInput,
  type DeleteCommandAliasResult,
  type UpdateCommandAliasInput,
  type UpdateCommandDiscoverySettingsInput,
} from '@voiceflow/shared-types';
import {
  CreateCommandAliasSchema,
  UpdateCommandAliasSchema,
  UpdateCommandDiscoverySettingsSchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import type { CommandDiscoveryRepository } from './command-discovery-repository.js';
import { normalizeCommandText } from './command-normalizer.js';
import type {
  RegisteredVoiceCommand,
  VoiceCommandRegistry,
} from './command-registry.js';

const ROUTE_RELEVANT_COMMAND_IDS: Readonly<Record<AppRoute, readonly string[]>> =
  Object.freeze({
    dashboard: ['typing.start', 'nav.writing', 'nav.conversations', 'nav.settings'],
    writing: ['typing.start', 'nav.dictionary', 'nav.history', 'settings.dark_mode'],
    conversations: ['conversation.new', 'conversation.stop_speaking', 'conversation.stop_response'],
    commands: ['typing.start', 'nav.settings', 'nav.dashboard'],
    history: ['nav.writing', 'nav.dictionary', 'typing.start'],
    dictionary: ['nav.writing', 'nav.history', 'typing.start'],
    settings: ['settings.dark_mode', 'settings.light_mode', 'nav.dashboard'],
  });

/**
 * Provides local-only command discovery, validated personal aliases (English,
 * Hindi/Devanagari, Hinglish), deterministic route-aware suggestions, and
 * strictly opt-in aggregate usage ranking.
 */
export class CommandDiscoveryService {
  constructor(
    private readonly repository: CommandDiscoveryRepository,
    private readonly registry: VoiceCommandRegistry,
  ) {}

  getSettings(): CommandDiscoverySettings {
    return this.repository.getSettings();
  }

  updateSettings(
    rawInput: UpdateCommandDiscoverySettingsInput,
  ): CommandDiscoverySettings {
    const input = UpdateCommandDiscoverySettingsSchema.parse(rawInput);
    const current = this.repository.getSettings();
    const next: CommandDiscoverySettings = {
      contextualSuggestionsEnabled:
        input.contextualSuggestionsEnabled ?? current.contextualSuggestionsEnabled,
      personalAliasesEnabled:
        input.personalAliasesEnabled ?? current.personalAliasesEnabled,
      usageBasedSuggestionsEnabled:
        input.usageBasedSuggestionsEnabled ?? current.usageBasedSuggestionsEnabled,
      updatedAt: Date.now(),
    };
    logger.debug('Command discovery settings updated');
    return this.repository.saveSettings(next);
  }

  listAliases(): readonly CommandAlias[] {
    return this.repository.listAliases();
  }

  createAlias(rawInput: CreateCommandAliasInput): CommandAlias {
    const input = CreateCommandAliasSchema.parse(rawInput);
    const target = this.registry
      .getCatalog()
      .find((cmd) => cmd.id === input.commandId && cmd.enabled);
    if (!target) {
      throw new Error('Target command does not exist or is disabled.');
    }

    if (this.repository.countAliases() >= COMMAND_DISCOVERY_LIMITS.maxAliases) {
      throw new Error(
        `Maximum personal command aliases reached (${COMMAND_DISCOVERY_LIMITS.maxAliases}).`,
      );
    }

    const normalizedPhrase = normalizeCommandText(input.phrase);
    if (!normalizedPhrase) {
      throw new Error('Alias phrase cannot be empty after normalization.');
    }

    if (this.registry.findByNormalizedAlias(normalizedPhrase).length > 0) {
      throw new Error('This phrase collides with an existing built-in command.');
    }

    const existing = this.repository.findByNormalizedPhrase(normalizedPhrase);
    if (existing) {
      throw new Error('A personal alias with this phrase already exists.');
    }

    const now = Date.now();
    return this.repository.insertAlias({
      id: `alias-${randomUUID()}`,
      commandId: input.commandId,
      phrase: input.phrase.trim(),
      normalizedPhrase,
      enabled: input.enabled ?? true,
      createdAt: now,
      updatedAt: now,
    });
  }

  updateAlias(rawInput: UpdateCommandAliasInput): CommandAlias {
    const input = UpdateCommandAliasSchema.parse(rawInput);
    const existing = this.repository.getAliasById(input.id);
    if (!existing) {
      throw new Error('Personal command alias not found.');
    }

    let nextPhrase = existing.phrase;
    let nextNormalized = existing.normalizedPhrase;
    if (input.phrase !== undefined) {
      const normalized = normalizeCommandText(input.phrase);
      if (!normalized) {
        throw new Error('Alias phrase cannot be empty after normalization.');
      }
      if (this.registry.findByNormalizedAlias(normalized).length > 0) {
        throw new Error('This phrase collides with an existing built-in command.');
      }
      const collision = this.repository.findByNormalizedPhrase(normalized);
      if (collision && collision.id !== existing.id) {
        throw new Error('A personal alias with this phrase already exists.');
      }
      nextPhrase = input.phrase.trim();
      nextNormalized = normalized;
    }

    return this.repository.updateAlias({
      ...existing,
      phrase: nextPhrase,
      normalizedPhrase: nextNormalized,
      enabled: input.enabled ?? existing.enabled,
      updatedAt: Date.now(),
    });
  }

  deleteAlias(id: string): DeleteCommandAliasResult {
    return this.repository.deleteAlias(id);
  }

  resolveEnabledAlias(normalizedPhrase: string): RegisteredVoiceCommand | null {
    if (!this.repository.getSettings().personalAliasesEnabled) {
      return null;
    }
    const alias = this.repository.findByNormalizedPhrase(normalizedPhrase);
    if (!alias || !alias.enabled) {
      return null;
    }
    return this.registry.findById(alias.commandId);
  }

  recordSuccessfulExecution(commandId: string): void {
    if (!this.repository.getSettings().usageBasedSuggestionsEnabled) {
      return;
    }
    this.repository.incrementUsage(commandId, Date.now());
  }

  getUsage(): readonly CommandUsageSummary[] {
    return this.repository.listUsage();
  }

  clearUsage(): { readonly cleared: boolean } {
    this.repository.clearUsage();
    return { cleared: true };
  }

  getSuggestions(route: AppRoute, limit = 4): readonly CommandSuggestion[] {
    const settings = this.repository.getSettings();
    if (!settings.contextualSuggestionsEnabled) {
      return [];
    }

    const catalog = this.registry.getCatalog().filter((cmd) => cmd.enabled);
    const routeIds = ROUTE_RELEVANT_COMMAND_IDS[route] ?? [];
    const usageMap = new Map<string, number>();

    if (settings.usageBasedSuggestionsEnabled) {
      for (const entry of this.repository.listUsage()) {
        usageMap.set(entry.commandId, entry.executionCount);
      }
    }

    const scored: CommandSuggestion[] = catalog.map((cmd) => {
      const routeIdx = routeIds.indexOf(cmd.id);
      const routeScore = routeIdx >= 0 ? 100 - routeIdx * 10 : 0;
      const usageScore = Math.min(50, usageMap.get(cmd.id) ?? 0);
      return {
        commandId: cmd.id,
        title: cmd.label,
        description: cmd.description,
        category: cmd.category,
        riskLevel: cmd.riskLevel,
        examplePhrase: cmd.aliases[0] ?? cmd.label,
        relevanceReason:
          routeIdx >= 0
            ? `Suggested for ${route}`
            : usageScore > 0
              ? 'Frequently used'
              : 'Available command',
        score: routeScore + usageScore,
      };
    });

    // Stable deterministic tie-breaking by commandId
    scored.sort((a, b) =>
      b.score !== a.score ? b.score - a.score : a.commandId.localeCompare(b.commandId),
    );

    return scored.slice(0, Math.min(COMMAND_DISCOVERY_LIMITS.maxSuggestions, Math.max(1, limit)));
  }
}
