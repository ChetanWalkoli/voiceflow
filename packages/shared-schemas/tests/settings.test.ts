import { describe, expect, it } from 'vitest';
import {
  AppSettingsSchema,
  UpdateAppSettingsRequestSchema,
} from '../src/settings.js';

describe('@voiceflow/shared-schemas settings', () => {
  it('validates a complete AppSettings object', () => {
    const result = AppSettingsSchema.safeParse({
      theme: 'system',
      launchAtStartup: false,
      minimizeToTray: false,
      startMinimized: false,
      language: 'en',
      activationShortcutEnabled: true,
      activationShortcut: 'CommandOrControl+Shift+Space',
      widgetPositionX: null,
      widgetPositionY: null,
      selectedMicrophoneId: null,
      speechLanguage: 'en',
      speechProvider: 'deepgram',
      whisperModelId: 'base',
      useDictionaryForDeepgram: false,
      useDictionaryForWhisper: true,
      useDictionaryForGemini: false,
      autoInsertEnabled: true,
      lockTargetWindow: true,
      restoreClipboardAfterInsert: true,
      updatedAt: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });

  it('rejects invalid theme and unknown keys on update requests', () => {
    expect(UpdateAppSettingsRequestSchema.safeParse({}).success).toBe(false);
    expect(
      UpdateAppSettingsRequestSchema.safeParse({ theme: 'neon' }).success,
    ).toBe(false);
    expect(
      UpdateAppSettingsRequestSchema.safeParse({ sql: 'DROP TABLE app_settings' })
        .success,
    ).toBe(false);
  });

  it('accepts valid partial update requests', () => {
    expect(
      UpdateAppSettingsRequestSchema.safeParse({ theme: 'dark', language: 'hi' })
        .success,
    ).toBe(true);
  });
});
