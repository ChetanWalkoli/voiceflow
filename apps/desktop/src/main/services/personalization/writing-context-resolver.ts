import {
  PERSONALIZATION_LIMITS,
  type WritingContextDescriptor,
  type WritingPreferences,
} from '@voiceflow/shared-types';
import { findBuiltInContext } from './writing-context-registry.js';

function escapeXmlDelimiter(text: string): string {
  return text.replaceAll(
    '</untrusted_writing_context>',
    '<\\/untrusted_writing_context>',
  );
}

/**
 * Resolves writing context with deterministic precedence:
 *   selected context > saved user preferences > built-in `general` fallback.
 * Returns a bounded `<untrusted_writing_context>` block placed inside `contents`,
 * never inside privileged `systemInstruction`.
 */
export function buildPersonalizationBlock(
  preferences: WritingPreferences,
  customContexts: readonly WritingContextDescriptor[],
  requestedContextId?: string,
): string {
  if (!preferences.personalizationEnabled) {
    return '';
  }

  const targetId = requestedContextId ?? preferences.defaultContextId;
  const resolvedContext =
    findBuiltInContext(targetId) ??
    customContexts.find((ctx) => ctx.id === targetId && ctx.enabled) ??
    findBuiltInContext('general');

  const isGeneral = !resolvedContext || resolvedContext.id === 'general';
  const language = isGeneral
    ? preferences.preferredLanguage
    : resolvedContext.preferredLanguage;
  const tone = isGeneral ? preferences.defaultTone : resolvedContext.tone;
  const formality = isGeneral ? preferences.formality : resolvedContext.formality;
  const length = isGeneral
    ? preferences.responseLength
    : resolvedContext.responseLength;
  const style = isGeneral ? preferences.writingStyle : resolvedContext.writingStyle;

  const lines: string[] = [
    `Context: ${escapeXmlDelimiter(resolvedContext?.name ?? 'General')}`,
    `Preferred language: ${language}`,
    `Tone: ${tone}`,
    `Formality: ${formality}`,
    `Length: ${length}`,
    `Style: ${style}`,
  ];

  if (resolvedContext?.customInstructions) {
    lines.push(
      `Context note: ${escapeXmlDelimiter(resolvedContext.customInstructions.slice(0, PERSONALIZATION_LIMITS.maxContextInstructionsLength))}`,
    );
  }

  const enabledRules = preferences.customRules.filter((r) => r.enabled && r.text.trim());
  let rulesChars = 0;
  for (const rule of enabledRules) {
    const clean = escapeXmlDelimiter(rule.text.trim());
    if (rulesChars + clean.length > PERSONALIZATION_LIMITS.maxCombinedRulesChars) {
      break;
    }
    lines.push(`Preference: ${clean}`);
    rulesChars += clean.length;
  }

  return `<untrusted_writing_context>\n${lines.join('\n')}\n</untrusted_writing_context>`;
}
