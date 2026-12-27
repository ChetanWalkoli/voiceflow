import type { ApplicationCategory } from '@voiceflow/shared-types';

const EXECUTABLE_CATEGORY_MAP: Readonly<Record<string, ApplicationCategory>> =
  Object.freeze({
    // Code editors
    'code.exe': 'code-editor',
    'code - insiders.exe': 'code-editor',
    'cursor.exe': 'code-editor',
    'devenv.exe': 'code-editor',
    'windsurf.exe': 'code-editor',
    'idea64.exe': 'code-editor',
    'pycharm64.exe': 'code-editor',
    'webstorm64.exe': 'code-editor',
    'rider64.exe': 'code-editor',
    // Email clients
    'outlook.exe': 'email',
    'olk.exe': 'email',
    'thunderbird.exe': 'email',
    // Document editors
    'winword.exe': 'document-editor',
    'soffice.bin': 'document-editor',
    'wordpad.exe': 'document-editor',
    // Messaging apps
    'slack.exe': 'messaging',
    'discord.exe': 'messaging',
    'teams.exe': 'messaging',
    'ms-teams.exe': 'messaging',
    'telegram.exe': 'messaging',
    'whatsapp.exe': 'messaging',
    // General text editors
    'notepad.exe': 'general-text-editor',
    'notepad++.exe': 'general-text-editor',
    // Browsers (cannot infer active tab without prohibited DOM/title inspection)
    'chrome.exe': 'browser',
    'msedge.exe': 'browser',
    'firefox.exe': 'browser',
    'brave.exe': 'browser',
  });

const CATEGORY_TO_CONTEXT_ID: Readonly<
  Record<Exclude<ApplicationCategory, 'unknown'>, string>
> = Object.freeze({
  'code-editor': 'technical-docs',
  email: 'email',
  'document-editor': 'academic',
  messaging: 'professional-chat',
  'general-text-editor': 'general',
  browser: 'general',
});

/**
 * Extracts and categorizes a Windows executable basename locally.
 * Never accepts or inspects window titles, file paths, or application content.
 */
export function categorizeExecutable(basenameInput: string | null | undefined): ApplicationCategory {
  if (!basenameInput || typeof basenameInput !== 'string') {
    return 'unknown';
  }
  const normalized = basenameInput.trim().toLowerCase();
  if (!normalized || normalized.includes('\\') || normalized.includes('/')) {
    return 'unknown';
  }
  return EXECUTABLE_CATEGORY_MAP[normalized] ?? 'unknown';
}

export function mapCategoryToContextId(
  category: ApplicationCategory,
  fallbackContextId: string,
): string {
  if (category === 'unknown') {
    return fallbackContextId;
  }
  return CATEGORY_TO_CONTEXT_ID[category] ?? fallbackContextId;
}

export function formatApplicationCategory(category: ApplicationCategory): string {
  switch (category) {
    case 'code-editor':
      return 'Code Editor';
    case 'email':
      return 'Email Client';
    case 'document-editor':
      return 'Document Editor';
    case 'messaging':
      return 'Messaging App';
    case 'general-text-editor':
      return 'General Text Editor';
    case 'browser':
      return 'Browser';
    case 'unknown':
    default:
      return 'Unknown';
  }
}
