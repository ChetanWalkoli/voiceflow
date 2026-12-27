import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { VoiceCommandAction } from '@voiceflow/shared-types';
import { voiceCommandsMigration } from '../../src/main/database/migrations/013-voice-commands.js';
import { commandDiscoveryMigration } from '../../src/main/database/migrations/014-command-discovery.js';
import { CommandDiscoveryRepository } from '../../src/main/services/commands/command-discovery-repository.js';
import { CommandDiscoveryService } from '../../src/main/services/commands/command-discovery-service.js';
import { VoiceCommandRegistry } from '../../src/main/services/commands/command-registry.js';
import { VoiceCommandService } from '../../src/main/services/commands/voice-command-service.js';

describe('Feature 17 — Command Discovery, Aliases & Usage Tracking', () => {
  let db: Database.Database;
  let registry: VoiceCommandRegistry;
  let discovery: CommandDiscoveryService;
  let commands: VoiceCommandService;
  let onExecuteAction: ReturnType<typeof vi.fn<(action: VoiceCommandAction) => void>>;

  beforeEach(() => {
    db = new Database(':memory:');
    voiceCommandsMigration.up(db);
    commandDiscoveryMigration.up(db);
    commandDiscoveryMigration.up(db); // idempotent

    registry = new VoiceCommandRegistry();
    discovery = new CommandDiscoveryService(new CommandDiscoveryRepository(db), registry);
    onExecuteAction = vi.fn<(action: VoiceCommandAction) => void>();
    commands = new VoiceCommandService({
      db,
      registry,
      resolvePersonalAlias: (normalized) => discovery.resolveEnabledAlias(normalized),
      onSuccessfulExecution: (commandId) => discovery.recordSuccessfulExecution(commandId),
      onExecuteAction,
    });
  });

  afterEach(() => {
    db.close();
  });

  it('uses privacy-conscious defaults (usage tracking OFF)', () => {
    const settings = discovery.getSettings();
    expect(settings.contextualSuggestionsEnabled).toBe(true);
    expect(settings.personalAliasesEnabled).toBe(true);
    expect(settings.usageBasedSuggestionsEnabled).toBe(false);
  });

  it('supports English, Hinglish, and Devanagari aliases and rejects collisions/unknown commands', () => {
    const hinglish = discovery.createAlias({
      commandId: 'nav.history',
      phrase: 'Meri history kholo!',
    });
    const hindi = discovery.createAlias({
      commandId: 'nav.settings',
      phrase: 'सेटिंग्स खोलो',
    });

    expect(hinglish.normalizedPhrase).toBe('meri history kholo');
    expect(hindi.normalizedPhrase).toBe('सेटिंग्स खोलो');

    // Duplicate normalized phrase rejected
    expect(() =>
      discovery.createAlias({ commandId: 'nav.history', phrase: 'meri history kholo' }),
    ).toThrow(/already exists/i);

    // Built-in collision rejected
    expect(() =>
      discovery.createAlias({ commandId: 'nav.history', phrase: 'Open settings' }),
    ).toThrow(/collides/i);

    // Unknown command rejected
    expect(() =>
      discovery.createAlias({ commandId: 'shell.exec', phrase: 'run script' }),
    ).toThrow(/does not exist/i);

    // Resolve through actual VoiceCommandService
    commands.updateSettings({ enabled: true });
    const res1 = commands.execute('a1', 'Meri history kholo');
    expect(res1.ok).toBe(true);
    expect(res1.commandId).toBe('nav.history');

    const res2 = commands.execute('a2', 'सेटिंग्स खोलो');
    expect(res2.ok).toBe(true);
    expect(res2.commandId).toBe('nav.settings');

    // Disabling alias stops resolution
    discovery.updateAlias({ id: hinglish.id, enabled: false });
    const res3 = commands.execute('a3', 'Meri history kholo');
    expect(res3.ok).toBe(false);
    expect(res3.status).toBe('unknown');

    // Built-in Hinglish aliases continue working
    const res4 = commands.execute('a4', 'Settings kholo');
    expect(res4.ok).toBe(true);
    expect(res4.commandId).toBe('nav.settings');
  });

  it('tracks aggregate counts only when explicitly opted in and never stores phrases', () => {
    commands.updateSettings({ enabled: true });

    // Disabled by default -> zero rows written
    commands.execute('u1', 'Open settings');
    expect(discovery.getUsage()).toEqual([]);

    // Opt in -> counts increment for successful commands only
    discovery.updateSettings({ usageBasedSuggestionsEnabled: true });
    commands.execute('u2', 'Open settings');
    commands.execute('u3', 'Open settings');
    commands.execute('u4', 'unknown nonsense'); // must not increment

    const usage = discovery.getUsage();
    expect(usage).toHaveLength(1);
    expect(usage[0]?.commandId).toBe('nav.settings');
    expect(usage[0]?.executionCount).toBe(2);

    // Clear usage stats
    discovery.clearUsage();
    expect(discovery.getUsage()).toEqual([]);
  });

  it('returns deterministic route-aware suggestions and honors disabled toggle', () => {
    const convSuggestions = discovery.getSuggestions('conversations', 3);
    expect(convSuggestions.map((s) => s.commandId)).toEqual([
      'conversation.new',
      'conversation.stop_speaking',
      'conversation.stop_response',
    ]);

    discovery.updateSettings({ contextualSuggestionsEnabled: false });
    expect(discovery.getSuggestions('dashboard', 3)).toEqual([]);
  });
});
