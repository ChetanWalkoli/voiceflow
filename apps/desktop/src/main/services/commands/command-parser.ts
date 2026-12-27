import { normalizeCommandText } from './command-normalizer.js';
import type {
  RegisteredVoiceCommand,
  VoiceCommandRegistry,
} from './command-registry.js';

export type CommandParseResult =
  | {
      readonly status: 'matched';
      readonly normalizedInput: string;
      readonly command: RegisteredVoiceCommand;
    }
  | {
      readonly status: 'ambiguous';
      readonly normalizedInput: string;
      readonly candidates: readonly RegisteredVoiceCommand[];
    }
  | {
      readonly status: 'unknown';
      readonly normalizedInput: string;
    };

/**
 * Deterministic exact/alias command parser. Never uses an LLM and never guesses
 * when input is unknown or ambiguous.
 */
export function parseVoiceCommand(
  rawTranscript: string,
  registry: VoiceCommandRegistry,
): CommandParseResult {
  const normalizedInput = normalizeCommandText(rawTranscript);
  if (!normalizedInput) {
    return { status: 'unknown', normalizedInput };
  }

  const matches = registry.findByNormalizedAlias(normalizedInput);
  if (matches.length === 1) {
    return { status: 'matched', normalizedInput, command: matches[0]! };
  }
  if (matches.length > 1) {
    return { status: 'ambiguous', normalizedInput, candidates: matches };
  }
  return { status: 'unknown', normalizedInput };
}
