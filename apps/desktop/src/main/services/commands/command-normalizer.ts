/**
 * Deterministically normalizes spoken command transcripts for exact alias matching.
 * Preserves Unicode letters/numbers (including Devanagari for Hindi aliases) while
 * removing punctuation, extra whitespace, and case differences.
 */
export function normalizeCommandText(input: string): string {
  return input
    .normalize('NFKC')
    .toLocaleLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
