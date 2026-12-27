import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { personalizationMigration } from '../../src/main/database/migrations/011-personalization.js';
import {
  categorizeExecutable,
  mapCategoryToContextId,
} from '../../src/main/services/personalization/app-categorizer.js';
import { WindowsAppMetadataProvider } from '../../src/main/services/personalization/app-metadata-provider.js';
import { PersonalizationRepository } from '../../src/main/services/personalization/personalization-repository.js';
import { PersonalizationService } from '../../src/main/services/personalization/personalization-service.js';

describe('Feature 15 — Application-Aware Writing Context', () => {
  let db: Database.Database;
  let repository: PersonalizationRepository;

  beforeEach(() => {
    db = new Database(':memory:');
    personalizationMigration.up(db);
    repository = new PersonalizationRepository(db);
  });

  afterEach(() => {
    db.close();
  });

  it('categorizes known Windows executable basenames case-insensitively and rejects paths/unknowns', () => {
    expect(categorizeExecutable('Code.EXE')).toBe('code-editor');
    expect(categorizeExecutable('cursor.exe')).toBe('code-editor');
    expect(categorizeExecutable('OUTLOOK.EXE')).toBe('email');
    expect(categorizeExecutable('WINWORD.EXE')).toBe('document-editor');
    expect(categorizeExecutable('Slack.exe')).toBe('messaging');
    expect(categorizeExecutable('notepad.exe')).toBe('general-text-editor');
    expect(categorizeExecutable('chrome.exe')).toBe('browser');

    // Unknown, empty, or full-path inputs must safely resolve to unknown
    expect(categorizeExecutable('mystery-app.exe')).toBe('unknown');
    expect(categorizeExecutable('')).toBe('unknown');
    expect(categorizeExecutable(null)).toBe('unknown');
    expect(categorizeExecutable('C:\\Program Files\\VSCode\\Code.exe')).toBe('unknown');

    expect(mapCategoryToContextId('code-editor', 'general')).toBe('technical-docs');
    expect(mapCategoryToContextId('email', 'general')).toBe('email');
    expect(mapCategoryToContextId('messaging', 'general')).toBe('professional-chat');
    expect(mapCategoryToContextId('unknown', 'custom-default')).toBe('custom-default');
  });

  it('excludes own process, closed windows, and missing metadata in WindowsAppMetadataProvider', () => {
    const getProcessBasename = vi.fn(() => 'Code.exe');

    // Excludes Voiceflow own PID
    const ownProvider = new WindowsAppMetadataProvider({
      targetManager: {
        getCurrentTarget: () => ({ handle: '100', processId: 999 }),
        isTargetAvailable: () => true,
      },
      bridge: { getProcessBasename },
      ownProcessId: 999,
    });
    expect(ownProvider.detectCategory()).toBeNull();
    expect(getProcessBasename).not.toHaveBeenCalled();

    // Rejects closed/invalid window
    const staleProvider = new WindowsAppMetadataProvider({
      targetManager: {
        getCurrentTarget: () => ({ handle: '100', processId: 1234 }),
        isTargetAvailable: () => false,
      },
      bridge: { getProcessBasename },
      ownProcessId: 999,
    });
    expect(staleProvider.detectCategory()).toBeNull();
    expect(getProcessBasename).not.toHaveBeenCalled();

    // Valid external window resolves category only
    const validProvider = new WindowsAppMetadataProvider({
      targetManager: {
        getCurrentTarget: () => ({ handle: '100', processId: 1234 }),
        isTargetAvailable: () => true,
      },
      bridge: { getProcessBasename },
      ownProcessId: 999,
    });
    expect(validProvider.detectCategory()).toBe('code-editor');
  });

  it('does not invoke detection when disabled and falls back safely when detection fails', () => {
    const detectAppCategory = vi.fn(() => {
      throw new Error('native lookup failed');
    });
    const service = new PersonalizationService(repository, { detectAppCategory });

    // Disabled by default
    const disabled = service.detectAppContext();
    expect(disabled).toEqual({
      status: 'disabled',
      category: 'unknown',
      resolvedContextId: 'general',
      source: 'default',
    });
    expect(detectAppCategory).not.toHaveBeenCalled();

    // Enabled but failing -> safe fallback without leaking error
    service.updatePreferences({
      applicationContextEnabled: true,
      defaultContextId: 'email',
    });
    const fallback = service.detectAppContext();
    expect(fallback).toEqual({
      status: 'unavailable',
      category: 'unknown',
      resolvedContextId: 'email',
      source: 'fallback',
    });
  });

  it('respects manual context override and never puts raw executable names or PIDs into prompt block', () => {
    const detectAppCategory = vi.fn(() => 'code-editor' as const);
    const service = new PersonalizationService(repository, { detectAppCategory });
    service.updatePreferences({ applicationContextEnabled: true });

    // Automatic detection resolves technical-docs
    const autoBlock = service.getPersonalizationBlock();
    expect(autoBlock).toContain('Context: Technical Documentation');
    expect(autoBlock).not.toContain('code.exe');
    expect(autoBlock).not.toContain('code-editor');

    // Explicit manual context wins over auto detection
    const manualBlock = service.getPersonalizationBlock('personal-chat');
    expect(manualBlock).toContain('Context: Personal Chat');
  });
});
