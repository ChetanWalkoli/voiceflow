import { randomUUID } from 'node:crypto';
import {
  DEFAULT_WRITING_PREFERENCES,
  PERSONALIZATION_LIMITS,
  type ApplicationCategory,
  type CreateCustomContextInput,
  type DeleteCustomContextResult,
  type DetectedAppContext,
  type UpdateCustomContextInput,
  type UpdateWritingPreferencesInput,
  type WritingContextDescriptor,
  type WritingPreferences,
} from '@voiceflow/shared-types';
import {
  CreateCustomContextSchema,
  UpdateCustomContextSchema,
  UpdateWritingPreferencesSchema,
} from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import { mapCategoryToContextId } from './app-categorizer.js';
import type { PersonalizationRepository } from './personalization-repository.js';
import { BUILT_IN_WRITING_CONTEXTS } from './writing-context-registry.js';
import { buildPersonalizationBlock } from './writing-context-resolver.js';

export interface PersonalizationServiceOptions {
  readonly detectAppCategory?: () => ApplicationCategory | null;
}

/**
 * Manages local writing preferences, built-in and custom writing contexts,
 * and builds bounded untrusted context blocks for Gemini requests.
 * Never logs custom rules or instructions, and never deletes Personal Dictionary entries.
 */
export class PersonalizationService {
  private readonly detectAppCategory: (() => ApplicationCategory | null) | undefined;

  constructor(
    private readonly repository: PersonalizationRepository,
    options: PersonalizationServiceOptions = {},
  ) {
    this.detectAppCategory = options.detectAppCategory;
  }

  getPreferences(): WritingPreferences {
    return this.repository.getPreferences();
  }

  updatePreferences(rawInput: UpdateWritingPreferencesInput): WritingPreferences {
    const input = UpdateWritingPreferencesSchema.parse(rawInput);
    const current = this.repository.getPreferences();

    if (input.customRules) {
      const totalChars = input.customRules.reduce(
        (sum, rule) => sum + rule.text.trim().length,
        0,
      );
      if (totalChars > PERSONALIZATION_LIMITS.maxCombinedRulesChars) {
        throw new Error(
          `Custom rules exceed the combined limit of ${PERSONALIZATION_LIMITS.maxCombinedRulesChars} characters.`,
        );
      }
    }

    const next: WritingPreferences = {
      preferredLanguage: input.preferredLanguage ?? current.preferredLanguage,
      defaultTone: input.defaultTone ?? current.defaultTone,
      formality: input.formality ?? current.formality,
      responseLength: input.responseLength ?? current.responseLength,
      writingStyle: input.writingStyle ?? current.writingStyle,
      personalizationEnabled:
        input.personalizationEnabled ?? current.personalizationEnabled,
      applicationContextEnabled:
        input.applicationContextEnabled ?? current.applicationContextEnabled,
      defaultContextId: input.defaultContextId ?? current.defaultContextId,
      customRules: input.customRules ?? current.customRules,
      updatedAt: Date.now(),
    };

    logger.debug('Writing preferences updated');
    return this.repository.savePreferences(next);
  }

  resetPreferences(): WritingPreferences {
    const reset: WritingPreferences = {
      ...DEFAULT_WRITING_PREFERENCES,
      customRules: [],
      updatedAt: Date.now(),
    };
    logger.info('Writing preferences reset to defaults');
    return this.repository.savePreferences(reset);
  }

  listContexts(): readonly WritingContextDescriptor[] {
    return [
      ...BUILT_IN_WRITING_CONTEXTS,
      ...this.repository.listCustomContexts(),
    ];
  }

  createContext(rawInput: CreateCustomContextInput): WritingContextDescriptor {
    const input = CreateCustomContextSchema.parse(rawInput);
    if (this.repository.countCustomContexts() >= PERSONALIZATION_LIMITS.maxCustomContexts) {
      throw new Error(
        `Maximum custom writing contexts reached (${PERSONALIZATION_LIMITS.maxCustomContexts}).`,
      );
    }

    this.assertUniqueContextName(input.name);

    const now = Date.now();
    const created: WritingContextDescriptor = {
      id: `custom-${randomUUID()}`,
      name: input.name,
      description: input.description ?? '',
      isBuiltIn: false,
      preferredLanguage: input.preferredLanguage ?? 'auto',
      tone: input.tone ?? 'professional',
      formality: input.formality ?? 'balanced',
      responseLength: input.responseLength ?? 'concise',
      writingStyle: input.writingStyle ?? 'natural',
      customInstructions: input.customInstructions ?? null,
      enabled: input.enabled ?? true,
    };

    logger.debug({ id: created.id }, 'Custom writing context created');
    return this.repository.insertCustomContext(created, now);
  }

  updateContext(rawInput: UpdateCustomContextInput): WritingContextDescriptor {
    const input = UpdateCustomContextSchema.parse(rawInput);
    const existing = this.repository.getCustomContextById(input.id);
    if (!existing) {
      throw new Error('Custom writing context not found.');
    }

    if (input.name !== undefined) {
      this.assertUniqueContextName(input.name, input.id);
    }

    const updated: WritingContextDescriptor = {
      ...existing,
      name: input.name ?? existing.name,
      description:
        input.description !== undefined
          ? (input.description ?? '')
          : existing.description,
      preferredLanguage: input.preferredLanguage ?? existing.preferredLanguage,
      tone: input.tone ?? existing.tone,
      formality: input.formality ?? existing.formality,
      responseLength: input.responseLength ?? existing.responseLength,
      writingStyle: input.writingStyle ?? existing.writingStyle,
      customInstructions:
        input.customInstructions !== undefined
          ? input.customInstructions
          : existing.customInstructions,
      enabled: input.enabled ?? existing.enabled,
    };

    logger.debug({ id: updated.id }, 'Custom writing context updated');
    return this.repository.updateCustomContext(updated, Date.now());
  }

  deleteContext(id: string): DeleteCustomContextResult {
    const result = this.repository.deleteCustomContext(id);
    if (result.deleted) {
      const prefs = this.repository.getPreferences();
      if (prefs.defaultContextId === id) {
        this.repository.savePreferences({
          ...prefs,
          defaultContextId: 'general',
          updatedAt: Date.now(),
        });
      }
      logger.debug({ id }, 'Custom writing context deleted');
    }
    return result;
  }

  detectAppContext(): DetectedAppContext {
    const prefs = this.repository.getPreferences();
    if (!prefs.applicationContextEnabled) {
      return {
        status: 'disabled',
        category: 'unknown',
        resolvedContextId: prefs.defaultContextId,
        source: 'default',
      };
    }

    if (!this.detectAppCategory) {
      return {
        status: 'unavailable',
        category: 'unknown',
        resolvedContextId: prefs.defaultContextId,
        source: 'fallback',
      };
    }

    try {
      const category = this.detectAppCategory();
      if (!category) {
        return {
          status: 'unavailable',
          category: 'unknown',
          resolvedContextId: prefs.defaultContextId,
          source: 'fallback',
        };
      }
      if (category === 'unknown') {
        return {
          status: 'detected',
          category: 'unknown',
          resolvedContextId: prefs.defaultContextId,
          source: 'fallback',
        };
      }
      return {
        status: 'detected',
        category,
        resolvedContextId: mapCategoryToContextId(category, prefs.defaultContextId),
        source: 'detected',
      };
    } catch {
      return {
        status: 'unavailable',
        category: 'unknown',
        resolvedContextId: prefs.defaultContextId,
        source: 'fallback',
      };
    }
  }

  getPersonalizationBlock(contextId?: string): string {
    const prefs = this.repository.getPreferences();
    // Explicit manual context selection always wins over automatic app detection.
    const effectiveContextId =
      contextId ??
      (prefs.applicationContextEnabled
        ? this.detectAppContext().resolvedContextId
        : prefs.defaultContextId);
    return buildPersonalizationBlock(
      prefs,
      this.repository.listCustomContexts(),
      effectiveContextId,
    );
  }

  private assertUniqueContextName(name: string, excludeId?: string): void {
    const normalized = name.trim().toLocaleLowerCase();
    const conflict = this.listContexts().find(
      (ctx) =>
        ctx.id !== excludeId && ctx.name.trim().toLocaleLowerCase() === normalized,
    );
    if (conflict) {
      throw new Error('A writing context with this name already exists.');
    }
  }
}
