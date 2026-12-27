/**
 * Deterministic, Unicode-safe normalization for English, Hindi (Devanagari),
 * and Hinglish dictionary terms. Uses NFC normalization and preserves distinct
 * scripts without aggressive fuzzy folding.
 */
export function normalizeDictionaryTerm(term: string, caseSensitive = false): string {
  const nfc = term.normalize('NFC').trim().replace(/\s+/g, ' ');
  return caseSensitive ? nfc : nfc.toLocaleLowerCase('en-US');
}

export function normalizeAliases(
  aliases: readonly string[] | undefined,
  canonicalTerm: string,
  caseSensitive = false,
): string[] {
  if (!aliases || aliases.length === 0) {
    return [];
  }

  const canonicalKey = normalizeDictionaryTerm(canonicalTerm, caseSensitive);
  const seen = new Set<string>([canonicalKey]);
  const result: string[] = [];

  for (const raw of aliases) {
    const trimmed = raw.normalize('NFC').trim().replace(/\s+/g, ' ');
    if (!trimmed) {
      continue;
    }
    const key = normalizeDictionaryTerm(trimmed, caseSensitive);
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
  }

  return result;
}
