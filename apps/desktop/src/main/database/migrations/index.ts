import type { DatabaseMigration } from '../migration-types.js';
import { initialSettingsMigration } from './001-initial-settings.js';
import { globalShortcutSettingsMigration } from './002-global-shortcut-settings.js';
import { floatingWidgetPositionMigration } from './003-floating-widget-position.js';
import { microphoneSettingsMigration } from './004-microphone-settings.js';
import { speechLanguageSettingsMigration } from './005-speech-language-settings.js';
import { textInsertionSettingsMigration } from './006-text-insertion-settings.js';
import { transcriptionHistoryMigration } from './007-transcription-history.js';
import { speechProviderSettingsMigration } from './008-speech-provider-settings.js';
import { personalDictionaryMigration } from './009-personal-dictionary.js';
import { dictionarySettingsMigration } from './010-dictionary-settings.js';
import { personalizationMigration } from './011-personalization.js';
import { conversationsMigration } from './012-conversations.js';
import { voiceCommandsMigration } from './013-voice-commands.js';
import { commandDiscoveryMigration } from './014-command-discovery.js';
import { speechIntelligenceMigration } from './015-speech-intelligence.js';
import { updateSettingsMigration } from './016-update-settings.js';
import { performanceIndexesMigration } from './017-performance-indexes.js';

export const DATABASE_MIGRATIONS: readonly DatabaseMigration[] = [
  initialSettingsMigration,
  globalShortcutSettingsMigration,
  floatingWidgetPositionMigration,
  microphoneSettingsMigration,
  speechLanguageSettingsMigration,
  textInsertionSettingsMigration,
  transcriptionHistoryMigration,
  speechProviderSettingsMigration,
  personalDictionaryMigration,
  dictionarySettingsMigration,
  personalizationMigration,
  conversationsMigration,
  voiceCommandsMigration,
  commandDiscoveryMigration,
  speechIntelligenceMigration,
  updateSettingsMigration,
  performanceIndexesMigration,
];
