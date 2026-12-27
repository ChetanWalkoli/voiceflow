import {
  DICTIONARY_LIMITS,
  type DictionaryEntry,
} from '@voiceflow/shared-types';

/**
 * Builds bounded, provider-specific vocabulary hints from enabled dictionary
 * entries. Never mutates entries and never returns unbounded payloads.
 */
/**
 * Conservative character ceiling approximating Deepgram Nova-3's recommended
 * aggregate 500-token keyterm limit (~3.2 chars/token margin).
 */
export const MAX_DEEPGRAM_KEYTERM_CHARS = 1600;

export function buildDeepgramKeyterms(
  entries: readonly DictionaryEntry[],
  maxTerms: number = DICTIONARY_LIMITS.maxDeepgramKeyterms,
  maxTotalChars: number = MAX_DEEPGRAM_KEYTERM_CHARS,
): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  let totalChars = 0;

  for (const entry of entries) {
    if (!entry.enabled) {
      continue;
    }
    const candidate = (entry.preferredReplacement ?? entry.term).trim();
    if (!candidate) {
      continue;
    }
    const key = candidate.toLocaleLowerCase('en-US');
    if (seen.has(key)) {
      continue;
    }
    if (totalChars + candidate.length > maxTotalChars) {
      break;
    }
    seen.add(key);
    terms.push(candidate);
    totalChars += candidate.length;
    if (terms.length >= maxTerms) {
      break;
    }
  }

  return terms;
}

export function buildWhisperPrompt(
  entries: readonly DictionaryEntry[],
  maxTerms: number = DICTIONARY_LIMITS.maxWhisperPromptTerms,
  maxChars: number = DICTIONARY_LIMITS.maxWhisperPromptChars,
): string {
  const terms = buildDeepgramKeyterms(entries, maxTerms);
  if (terms.length === 0) {
    return '';
  }

  const chosen: string[] = [];
  let length = 0;

  for (const term of terms) {
    const addition = chosen.length === 0 ? term.length : term.length + 2; // ', '
    if (length + addition > maxChars) {
      break;
    }
    chosen.push(term);
    length += addition;
  }

  return chosen.join(', ');
}

function escapeXmlDelimiter(text: string): string {
  return text.replaceAll(
    '</untrusted_dictionary_terms>',
    '<\\/untrusted_dictionary_terms>',
  );
}

/**
 * Builds an untrusted terminology reference block for Gemini writing prompts.
 * Dictionary entries are treated strictly as reference spelling data and
 * cannot override system instructions.
 */
export function buildGeminiTerminologyBlock(
  entries: readonly DictionaryEntry[],
  maxTerms: number = DICTIONARY_LIMITS.maxGeminiTerms,
): string {
  const lines: string[] = [];

  for (const entry of entries) {
    if (!entry.enabled) {
      continue;
    }
    const preferred = escapeXmlDelimiter(
      (entry.preferredReplacement ?? entry.term).trim(),
    );
    if (!preferred) {
      continue;
    }
    const safeAliases = entry.aliases
      .slice(0, 5)
      .map((a) => escapeXmlDelimiter(a.trim()))
      .filter((a) => a.length > 0);
    const aliasText = safeAliases.length > 0 ? ` (aliases: ${safeAliases.join(', ')})` : '';
    lines.push(`- ${preferred}${aliasText}`);
    if (lines.length >= maxTerms) {
      break;
    }
  }

  if (lines.length === 0) {
    return '';
  }

  return `<untrusted_dictionary_terms>\n${lines.join('\n')}\n</untrusted_dictionary_terms>`;
}
