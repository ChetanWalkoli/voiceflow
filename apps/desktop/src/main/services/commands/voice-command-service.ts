import type Database from 'better-sqlite3';
import {
  DEFAULT_VOICE_COMMAND_SETTINGS,
  type UpdateVoiceCommandSettingsInput,
  type VoiceCommandAction,
  type VoiceCommandDefinition,
  type VoiceCommandExecutionResult,
  type VoiceCommandSettings,
} from '@voiceflow/shared-types';
import { UpdateVoiceCommandSettingsSchema } from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import { normalizeCommandText } from './command-normalizer.js';
import { parseVoiceCommand } from './command-parser.js';
import {
  VoiceCommandRegistry,
  type RegisteredVoiceCommand,
} from './command-registry.js';

interface VoiceCommandSettingsRow {
  enabled: number;
  spoken_feedback_enabled: number;
  updated_at: number;
}

export interface VoiceCommandServiceOptions {
  readonly db: Database.Database;
  readonly registry?: VoiceCommandRegistry;
  readonly resolvePersonalAlias?: (normalizedPhrase: string) => RegisteredVoiceCommand | null;
  readonly onSuccessfulExecution?: (commandId: string) => void;
  readonly onExecuteAction?: (action: VoiceCommandAction) => void;
  readonly onResultEvent?: (result: VoiceCommandExecutionResult) => void;
}

/**
 * Owns voice command settings, deterministic command resolution, and safe
 * allowlisted action execution. Never persists command transcripts and never
 * logs spoken text.
 */
export class VoiceCommandService {
  private readonly db: Database.Database;
  private readonly registry: VoiceCommandRegistry;
  private readonly resolvePersonalAlias:
    | ((normalizedPhrase: string) => RegisteredVoiceCommand | null)
    | undefined;
  private readonly onSuccessfulExecution: ((commandId: string) => void) | undefined;
  private readonly onExecuteAction: (action: VoiceCommandAction) => void;
  private readonly onResultEvent: (result: VoiceCommandExecutionResult) => void;
  private readonly executedRequestIds = new Set<string>();

  constructor(options: VoiceCommandServiceOptions) {
    this.db = options.db;
    this.registry = options.registry ?? new VoiceCommandRegistry();
    this.resolvePersonalAlias = options.resolvePersonalAlias;
    this.onSuccessfulExecution = options.onSuccessfulExecution;
    this.onExecuteAction = options.onExecuteAction ?? (() => undefined);
    this.onResultEvent = options.onResultEvent ?? (() => undefined);
  }

  getSettings(): VoiceCommandSettings {
    const row = this.db
      .prepare("SELECT * FROM voice_command_settings WHERE id = 'default'")
      .get() as VoiceCommandSettingsRow | undefined;
    if (!row) {
      return {
        ...DEFAULT_VOICE_COMMAND_SETTINGS,
        updatedAt: 0,
      };
    }
    return {
      enabled: row.enabled === 1,
      spokenFeedbackEnabled: row.spoken_feedback_enabled === 1,
      updatedAt: row.updated_at,
    };
  }

  updateSettings(rawInput: UpdateVoiceCommandSettingsInput): VoiceCommandSettings {
    const input = UpdateVoiceCommandSettingsSchema.parse(rawInput);
    const current = this.getSettings();
    const next: VoiceCommandSettings = {
      enabled: input.enabled ?? current.enabled,
      spokenFeedbackEnabled:
        input.spokenFeedbackEnabled ?? current.spokenFeedbackEnabled,
      updatedAt: Date.now(),
    };
    this.db
      .prepare(
        `INSERT INTO voice_command_settings (id, enabled, spoken_feedback_enabled, updated_at)
         VALUES ('default', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           enabled = excluded.enabled,
           spoken_feedback_enabled = excluded.spoken_feedback_enabled,
           updated_at = excluded.updated_at`,
      )
      .run(
        next.enabled ? 1 : 0,
        next.spokenFeedbackEnabled ? 1 : 0,
        next.updatedAt,
      );
    logger.debug({ enabled: next.enabled }, 'Voice command settings updated');
    return next;
  }

  getCatalog(): readonly VoiceCommandDefinition[] {
    return this.registry.getCatalog();
  }

  execute(requestId: string, transcript: string): VoiceCommandExecutionResult {
    const settings = this.getSettings();
    if (!settings.enabled) {
      return this.emit({
        ok: false,
        requestId,
        state: 'error',
        status: 'disabled',
        commandId: null,
        action: null,
        candidates: [],
        message: 'Voice commands are disabled. Enable them in Settings.',
        spokenFeedback: null,
      });
    }

    if (this.executedRequestIds.has(requestId)) {
      return {
        ok: false,
        requestId,
        state: 'error',
        status: 'error',
        commandId: null,
        action: null,
        candidates: [],
        message: 'Duplicate voice command request ignored.',
        spokenFeedback: null,
      };
    }

    const parsed = parseVoiceCommand(transcript, this.registry);
    let resolvedCommand: RegisteredVoiceCommand | null =
      parsed.status === 'matched' ? parsed.command : null;

    if (parsed.status === 'unknown' && this.resolvePersonalAlias) {
      resolvedCommand = this.resolvePersonalAlias(normalizeCommandText(transcript));
    }

    if (!resolvedCommand && parsed.status === 'unknown') {
      return this.emit({
        ok: false,
        requestId,
        state: 'error',
        status: 'unknown',
        commandId: null,
        action: null,
        candidates: [],
        message:
          'Command not recognized. Try "Open settings", "Open history", or "Switch to dark mode".',
        spokenFeedback: settings.spokenFeedbackEnabled
          ? 'Command not recognized.'
          : null,
      });
    }

    if (!resolvedCommand && parsed.status === 'ambiguous') {
      return this.emit({
        ok: false,
        requestId,
        state: 'confirming',
        status: 'ambiguous',
        commandId: null,
        action: null,
        candidates: parsed.candidates.map(
          ({ id, label, description, aliases, category, riskLevel, requiresConfirmation, enabled }) => ({
            id,
            label,
            description,
            aliases,
            category,
            riskLevel,
            requiresConfirmation,
            enabled,
          }),
        ),
        message: 'Multiple commands matched. Please be more specific.',
        spokenFeedback: settings.spokenFeedbackEnabled
          ? 'Please clarify your command.'
          : null,
      });
    }

    const command = resolvedCommand!;
    this.executedRequestIds.add(requestId);
    if (this.executedRequestIds.size > 100) {
      const oldest = this.executedRequestIds.values().next().value;
      if (oldest) {
        this.executedRequestIds.delete(oldest);
      }
    }

    try {
      this.onExecuteAction(command.action);
      this.onSuccessfulExecution?.(command.id);
      logger.info({ commandId: command.id }, 'Voice command executed');
      return this.emit({
        ok: true,
        requestId,
        state: 'success',
        status: 'matched',
        commandId: command.id,
        action: command.action,
        candidates: [],
        message: command.feedback,
        spokenFeedback: settings.spokenFeedbackEnabled ? command.feedback : null,
      });
    } catch {
      return this.emit({
        ok: false,
        requestId,
        state: 'error',
        status: 'error',
        commandId: command.id,
        action: null,
        candidates: [],
        message: 'Unable to execute this command right now.',
        spokenFeedback: settings.spokenFeedbackEnabled
          ? 'Unable to execute command.'
          : null,
      });
    }
  }

  private emit(result: VoiceCommandExecutionResult): VoiceCommandExecutionResult {
    this.onResultEvent(result);
    return result;
  }
}
