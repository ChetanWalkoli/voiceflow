import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voiceCommandsMigration } from '../../src/main/database/migrations/013-voice-commands.js';
import { normalizeCommandText } from '../../src/main/services/commands/command-normalizer.js';
import { parseVoiceCommand } from '../../src/main/services/commands/command-parser.js';
import { VoiceCommandRegistry } from '../../src/main/services/commands/command-registry.js';
import { VoiceCommandService } from '../../src/main/services/commands/voice-command-service.js';

describe('Feature 16 — Voice Commands & Desktop Assistant Actions', () => {
  let db: Database.Database;

  beforeEach(() => {
    db = new Database(':memory:');
    voiceCommandsMigration.up(db);
    voiceCommandsMigration.up(db); // idempotent
  });

  afterEach(() => {
    db.close();
  });

  it('normalizes case, punctuation, extra whitespace, and preserves Unicode', () => {
    expect(normalizeCommandText('  Open,  Settings!!  ')).toBe('open settings');
    expect(normalizeCommandText('Switch to Dark-Mode?')).toBe('switch to dark mode');
    expect(normalizeCommandText('सेटिंग्स खोलो!')).toBe('सेटिंग्स खोलो');
    expect(normalizeCommandText('...')).toBe('');
  });

  it('detects duplicate command IDs and ambiguous alias matches', () => {
    expect(
      () =>
        new VoiceCommandRegistry([
          {
            id: 'dup',
            label: 'A',
            description: 'A',
            aliases: ['a'],
            category: 'navigation',
            riskLevel: 'low',
            requiresConfirmation: false,
            enabled: true,
            action: { type: 'show-app' },
            feedback: 'A',
          },
          {
            id: 'dup',
            label: 'B',
            description: 'B',
            aliases: ['b'],
            category: 'navigation',
            riskLevel: 'low',
            requiresConfirmation: false,
            enabled: true,
            action: { type: 'hide-app' },
            feedback: 'B',
          },
        ]),
    ).toThrow(/Duplicate voice command ID/);

    const ambiguousRegistry = new VoiceCommandRegistry([
      {
        id: 'cmd1',
        label: 'One',
        description: 'One',
        aliases: ['open note'],
        category: 'navigation',
        riskLevel: 'low',
        requiresConfirmation: false,
        enabled: true,
        action: { type: 'navigate', route: 'writing' },
        feedback: 'One',
      },
      {
        id: 'cmd2',
        label: 'Two',
        description: 'Two',
        aliases: ['open note'],
        category: 'navigation',
        riskLevel: 'low',
        requiresConfirmation: false,
        enabled: true,
        action: { type: 'navigate', route: 'history' },
        feedback: 'Two',
      },
    ]);

    const result = parseVoiceCommand('Open note!', ambiguousRegistry);
    expect(result.status).toBe('ambiguous');
  });

  it('defaults to disabled, executes approved commands when enabled, and blocks duplicates', () => {
    const onExecuteAction = vi.fn();
    const service = new VoiceCommandService({ db, onExecuteAction });

    // Disabled by default
    expect(service.getSettings().enabled).toBe(false);
    const blocked = service.execute('req-1', 'Open settings');
    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe('disabled');
    expect(onExecuteAction).not.toHaveBeenCalled();

    // Enable and execute valid command
    service.updateSettings({ enabled: true, spokenFeedbackEnabled: true });
    const ok = service.execute('req-2', 'Open settings!');
    expect(ok.ok).toBe(true);
    expect(ok.commandId).toBe('nav.settings');
    expect(ok.spokenFeedback).toBe('Opening settings.');
    expect(onExecuteAction).toHaveBeenCalledWith({
      type: 'navigate',
      route: 'settings',
    });

    // Duplicate request ignored
    const dup = service.execute('req-2', 'Open settings!');
    expect(dup.ok).toBe(false);
    expect(onExecuteAction).toHaveBeenCalledTimes(1);

    // Unknown command never executes
    const unknown = service.execute('req-3', 'delete all my files');
    expect(unknown.ok).toBe(false);
    expect(unknown.status).toBe('unknown');
    expect(onExecuteAction).toHaveBeenCalledTimes(1);

    // Spoken feedback disabled suppresses announcement
    service.updateSettings({ spokenFeedbackEnabled: false });
    const quiet = service.execute('req-4', 'Switch to dark mode');
    expect(quiet.ok).toBe(true);
    expect(quiet.spokenFeedback).toBeNull();
  });
});
