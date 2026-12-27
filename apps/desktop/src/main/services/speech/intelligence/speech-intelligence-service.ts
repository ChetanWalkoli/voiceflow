import type Database from 'better-sqlite3';
import {
  DEFAULT_SPEECH_INTELLIGENCE_PREFERENCES,
  type SpeechIntelligencePreferences,
  type SpeechProviderCapabilities,
  type SpeechProviderId,
  type TranscriptConfidenceLevel,
  type TranscriptSegment,
  type UpdateSpeechIntelligencePreferencesInput,
} from '@voiceflow/shared-types';
import { UpdateSpeechIntelligencePreferencesSchema } from '@voiceflow/shared-schemas';
import { logger } from '../../logger.js';
import {
  getProviderCapabilities,
  listProviderCapabilities,
} from './provider-capability-registry.js';
import {
  normalizeFinalTranscript,
  type DictionaryReplacementRule,
} from './transcript-normalizer.js';

interface SettingsRow {
  normalization_enabled: number;
  punctuation_cleanup_enabled: number;
  capitalize_sentences_enabled: number;
  dictionary_replacements_enabled: number;
  confidence_indicators_enabled: number;
  review_confidence_threshold: number;
  updated_at: number;
}

export interface SpeechIntelligenceServiceOptions {
  readonly db: Database.Database;
  readonly getDictionaryRules?: () => readonly DictionaryReplacementRule[];
}

/**
 * Coordinates provider capability reporting, deterministic finalized-transcript
 * normalization, and honest confidence classification without inventing scores,
 * storing raw audio, or making automatic Gemini requests.
 */
export class SpeechIntelligenceService {
  private readonly db: Database.Database;
  private readonly getDictionaryRules: () => readonly DictionaryReplacementRule[];

  constructor(options: SpeechIntelligenceServiceOptions) {
    this.db = options.db;
    this.getDictionaryRules = options.getDictionaryRules ?? (() => []);
  }

  getPreferences(): SpeechIntelligencePreferences {
    const row = this.db
      .prepare("SELECT * FROM speech_intelligence_settings WHERE id = 'default'")
      .get() as SettingsRow | undefined;
    if (!row) {
      return {
        ...DEFAULT_SPEECH_INTELLIGENCE_PREFERENCES,
        updatedAt: 0,
      };
    }
    return {
      normalizationEnabled: row.normalization_enabled === 1,
      punctuationCleanupEnabled: row.punctuation_cleanup_enabled === 1,
      capitalizeSentencesEnabled: row.capitalize_sentences_enabled === 1,
      dictionaryReplacementsEnabled: row.dictionary_replacements_enabled === 1,
      confidenceIndicatorsEnabled: row.confidence_indicators_enabled === 1,
      reviewConfidenceThreshold: row.review_confidence_threshold,
      updatedAt: row.updated_at,
    };
  }

  updatePreferences(
    rawInput: UpdateSpeechIntelligencePreferencesInput,
  ): SpeechIntelligencePreferences {
    const input = UpdateSpeechIntelligencePreferencesSchema.parse(rawInput);
    const current = this.getPreferences();
    const next: SpeechIntelligencePreferences = {
      normalizationEnabled: input.normalizationEnabled ?? current.normalizationEnabled,
      punctuationCleanupEnabled:
        input.punctuationCleanupEnabled ?? current.punctuationCleanupEnabled,
      capitalizeSentencesEnabled:
        input.capitalizeSentencesEnabled ?? current.capitalizeSentencesEnabled,
      dictionaryReplacementsEnabled:
        input.dictionaryReplacementsEnabled ?? current.dictionaryReplacementsEnabled,
      confidenceIndicatorsEnabled:
        input.confidenceIndicatorsEnabled ?? current.confidenceIndicatorsEnabled,
      reviewConfidenceThreshold:
        input.reviewConfidenceThreshold ?? current.reviewConfidenceThreshold,
      updatedAt: Date.now(),
    };
    this.db
      .prepare(
        `INSERT INTO speech_intelligence_settings (
          id, normalization_enabled, punctuation_cleanup_enabled,
          capitalize_sentences_enabled, dictionary_replacements_enabled,
          confidence_indicators_enabled, review_confidence_threshold, updated_at
        ) VALUES ('default', ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          normalization_enabled = excluded.normalization_enabled,
          punctuation_cleanup_enabled = excluded.punctuation_cleanup_enabled,
          capitalize_sentences_enabled = excluded.capitalize_sentences_enabled,
          dictionary_replacements_enabled = excluded.dictionary_replacements_enabled,
          confidence_indicators_enabled = excluded.confidence_indicators_enabled,
          review_confidence_threshold = excluded.review_confidence_threshold,
          updated_at = excluded.updated_at`,
      )
      .run(
        next.normalizationEnabled ? 1 : 0,
        next.punctuationCleanupEnabled ? 1 : 0,
        next.capitalizeSentencesEnabled ? 1 : 0,
        next.dictionaryReplacementsEnabled ? 1 : 0,
        next.confidenceIndicatorsEnabled ? 1 : 0,
        next.reviewConfidenceThreshold,
        next.updatedAt,
      );
    logger.debug('Speech intelligence preferences updated');
    return next;
  }

  getCapabilities(providerId?: SpeechProviderId): readonly SpeechProviderCapabilities[] {
    return providerId ? [getProviderCapabilities(providerId)] : listProviderCapabilities();
  }

  classifyConfidence(confidence: number | null | undefined): TranscriptConfidenceLevel {
    const prefs = this.getPreferences();
    if (!prefs.confidenceIndicatorsEnabled) {
      return 'unavailable';
    }
    if (
      typeof confidence !== 'number' ||
      !Number.isFinite(confidence) ||
      confidence < 0 ||
      confidence > 1
    ) {
      return 'unavailable';
    }
    return confidence >= prefs.reviewConfidenceThreshold ? 'high' : 'review';
  }

  processFinalSegment(segment: TranscriptSegment): TranscriptSegment {
    if (!segment.isFinal || !segment.text) {
      return segment;
    }
    const prefs = this.getPreferences();
    if (!prefs.normalizationEnabled) {
      return segment;
    }
    let rules: readonly DictionaryReplacementRule[] = [];
    if (prefs.dictionaryReplacementsEnabled) {
      try {
        rules = this.getDictionaryRules();
      } catch {
        rules = [];
      }
    }
    const normalized = normalizeFinalTranscript(segment.text, prefs, rules);
    if (normalized === segment.text) {
      return segment;
    }
    return {
      ...segment,
      text: normalized,
    };
  }
}
