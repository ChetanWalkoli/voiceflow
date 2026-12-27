import {
  CONVERSATION_LIMITS,
  type ConversationMessage,
} from '@voiceflow/shared-types';

function escapeXml(text: string, tagName: string): string {
  return text.replaceAll(`</${tagName}>`, `<\\/${tagName}>`);
}

/**
 * Selects the most recent conversation messages within strict count and
 * character budgets, preserving chronological order.
 */
export function buildBoundedConversationHistory(
  messages: readonly ConversationMessage[],
  maxMessages: number = CONVERSATION_LIMITS.maxContextMessages,
  maxChars: number = CONVERSATION_LIMITS.maxContextChars,
): string {
  if (messages.length === 0) {
    return '';
  }

  const sliced = messages.slice(-maxMessages);
  const selected: string[] = [];
  let totalChars = 0;

  for (let i = sliced.length - 1; i >= 0; i -= 1) {
    const msg = sliced[i]!;
    const safeContent = escapeXml(msg.content.trim(), 'untrusted_conversation_history');
    const line = `${msg.role === 'user' ? 'User' : 'Assistant'}: ${safeContent}`;
    if (totalChars + line.length > maxChars && selected.length > 0) {
      break;
    }
    selected.unshift(line);
    totalChars += line.length;
  }

  return `<untrusted_conversation_history>\n${selected.join('\n')}\n</untrusted_conversation_history>`;
}

export function wrapUntrustedUserMessage(content: string): string {
  const safe = escapeXml(content.trim(), 'untrusted_user_message');
  return `<untrusted_user_message>\n${safe}\n</untrusted_user_message>`;
}
