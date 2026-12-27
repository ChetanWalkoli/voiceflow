import type { SpeechIntelligencePreferences } from '@voiceflow/shared-types';

export interface DictionaryReplacementRule {
  readonly source: string;
  readonly replacement: string;
  readonly enabled: boolean;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isUrlOrEmailLike(token: string): boolean {
  return (
    /^https?:\/\//i.test(token) ||
    /^www\./i.test(token) ||
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(token)
  );
}

function applySafeDictionaryReplacements(
  text: string,
  rules: readonly DictionaryReplacementRule[],
): string {
  // Temporarily mask URLs and emails so dictionary terms never mutate them.
  const protectedTokens: string[] = [];
  let masked = text.replace(
    /\S+/g,
    (token) => {
      if (!isUrlOrEmailLike(token)) {
        return token;
      }
      const placeholder = `\u0000PROT_${protectedTokens.length}\u0000`;
      protectedTokens.push(token);
      return placeholder;
    },
  );

  const active = rules
    .filter((r) => r.enabled && r.source.trim().length > 0 && r.replacement.trim().length > 0)
    // Apply longest phrases first to avoid partial shadowing
    .sort((a, b) => b.source.length - a.source.length);

  for (const rule of active) {
    const src = rule.source.trim();
    const rep = rule.replacement.trim();
    const pattern = new RegExp(
      `(?<![\\p{L}\\p{M}\\p{N}_])${escapeRegExp(src)}(?![\\p{L}\\p{M}\\p{N}_])`,
      'giu',
    );
    masked = masked.replace(pattern, rep);
  }

  for (let i = 0; i < protectedTokens.length; i += 1) {
    masked = masked.replace(`\u0000PROT_${i}\u0000`, protectedTokens[i]!);
  }
  return masked;
}

function cleanupPunctuationAndWhitespace(text: string): string {
  return text
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .replace(/([,.;:!?]){2,}/g, '$1')
    .trim();
}

function capitalizeLatinSentenceStart(text: string): string {
  if (!text) {
    return text;
  }
  const first = text.charAt(0);
  if (first >= 'a' && first <= 'z') {
    return first.toUpperCase() + text.slice(1);
  }
  return text;
}

/**
 * Deterministic, local-only transcript normalizer for FINALIZED segments only.
 * Preserves Devanagari combining marks (\p{M}), URLs, emails, and code identifiers.
 * Always falls back to the original raw transcript on any unexpected error.
 */
export function normalizeFinalTranscript(
  rawText: string,
  preferences: Pick<
    SpeechIntelligencePreferences,
    | 'normalizationEnabled'
    | 'punctuationCleanupEnabled'
    | 'capitalizeSentencesEnabled'
    | 'dictionaryReplacementsEnabled'
  >,
  dictionaryRules: readonly DictionaryReplacementRule[] = [],
): string {
  if (!rawText || !preferences.normalizationEnabled) {
    return rawText;
  }

  try {
    let text = rawText.normalize('NFKC').trim();
    if (!text) {
      return rawText;
    }

    if (preferences.dictionaryReplacementsEnabled && dictionaryRules.length > 0) {
      text = applySafeDictionaryReplacements(text, dictionaryRules);
    }

    if (preferences.punctuationCleanupEnabled) {
      text = cleanupPunctuationAndWhitespace(text);
    }

    if (preferences.capitalizeSentencesEnabled) {
      text = capitalizeLatinSentenceStart(text);
    }

    return text;
  } catch {
    return rawText;
  }
}
