import type {
  CommandAlias,
  CommandDiscoverySettings,
  CommandSuggestion,
  CommandUsageSummary,
  CreateCommandAliasInput,
  DeleteCommandAliasResult,
  GetCommandSuggestionsRequest,
  UpdateCommandAliasInput,
  UpdateCommandDiscoverySettingsInput,
} from './command-discovery.js';
import type {
  ExecuteVoiceCommandRequest,
  UpdateVoiceCommandSettingsInput,
  VoiceCommandDefinition,
  VoiceCommandExecutionResult,
  VoiceCommandSettings,
} from './commands.js';
import type {
  ConversationDeleteResult,
  ConversationMessagePage,
  ConversationPage,
  ConversationSettings,
  ConversationStreamEvent,
  ConversationSummary,
  ConversationTurnResult,
  CreateConversationInput,
  RenameConversationInput,
  SendConversationMessageInput,
  UpdateConversationSettingsInput,
} from './conversation.js';
import type {
  CreateDictionaryEntryInput,
  DictionaryDeleteResult,
  DictionaryEntry,
  DictionaryImportResult,
  DictionaryListQuery,
  DictionaryPage,
  DictionaryStats,
  UpdateDictionaryEntryInput,
} from './dictionary.js';
import type { FloatingWidgetStatus } from './floating-widget.js';
import type {
  DeleteTranscriptionResult,
  TranscriptionHistoryDetail,
  TranscriptionHistoryPage,
  TranscriptionHistoryQuery,
  TranscriptionHistorySearchQuery,
} from './history.js';
import type { TextInsertionResult, TextInsertionStatus } from './insertion.js';
import type {
  CreateCustomContextInput,
  DeleteCustomContextResult,
  DetectedAppContext,
  UpdateCustomContextInput,
  UpdateWritingPreferencesInput,
  WritingContextDescriptor,
  WritingPreferences,
} from './personalization.js';
import type {
  UpdatePreferences,
  UpdatePreferencesInput,
  UpdateStateSnapshot,
} from './updates.js';
import type {
  WhisperDownloadProgress,
  WhisperModelId,
  WhisperRuntimeStatus,
} from './whisper.js';
import type {
  GeminiCredentialStatus,
  GeminiModelDescriptor,
  GeminiModelId,
  WritingErrorInfo,
  WritingRequest,
  WritingResult,
} from './writing.js';
import type { AppSettings, ThemeMode, UpdateAppSettingsRequest } from './settings.js';
import type {
  ShortcutStatus,
  UpdateShortcutRequest,
  UpdateShortcutResult,
} from './shortcuts.js';
import type {
  ResolveTranscriptReviewRequest,
  ResolveTranscriptReviewResult,
  SpeechIntelligencePreferences,
  SpeechProviderCapabilities,
  UpdateSpeechIntelligencePreferencesInput,
} from './speech-intelligence.js';
import type {
  DeepgramCredentialStatus,
  SendAudioChunkRequest,
  SpeechSessionStatus,
  StartSpeechSessionRequest,
  StartSpeechSessionResult,
  TranscriptSegment,
  ValidateCredentialResult,
} from './speech.js';

export const IPC_CHANNELS = {
  APP_GET_INFO: 'app:get-info',
  APP_GET_STATUS: 'app:get-status',
  APP_PING: 'app:ping',
  SETTINGS_GET_ALL: 'settings:get-all',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_RESET: 'settings:reset',
  SHORTCUTS_GET_STATUS: 'shortcuts:get-status',
  SHORTCUTS_UPDATE: 'shortcuts:update',
  SHORTCUTS_RESET: 'shortcuts:reset',
  WIDGET_GET_STATUS: 'widget:get-status',
  WIDGET_HIDE: 'widget:hide',
  WIDGET_OPEN_MAIN: 'widget:open-main',
  WIDGET_THEME_CHANGED: 'widget:theme-changed',
  SPEECH_GET_CREDENTIAL_STATUS: 'speech:get-credential-status',
  SPEECH_SAVE_API_KEY: 'speech:save-api-key',
  SPEECH_REMOVE_API_KEY: 'speech:remove-api-key',
  SPEECH_VALIDATE_API_KEY: 'speech:validate-api-key',
  SPEECH_GET_STATUS: 'speech:get-status',
  SPEECH_START_SESSION: 'speech:start-session',
  SPEECH_STOP_SESSION: 'speech:stop-session',
  SPEECH_SEND_AUDIO_CHUNK: 'speech:send-audio-chunk',
  SPEECH_TRANSCRIPT_EVENT: 'speech:transcript-event',
  SPEECH_STATUS_EVENT: 'speech:status-event',
  INSERTION_GET_STATUS: 'insertion:get-status',
  INSERTION_CAPTURE_TARGET: 'insertion:capture-target',
  INSERTION_CLEAR_TARGET: 'insertion:clear-target',
  INSERTION_INSERT_APPROVED_TEXT: 'insertion:insert-approved-text',
  INSERTION_STATUS_EVENT: 'insertion:status-event',
  HISTORY_GET_PAGE: 'history:get-page',
  HISTORY_SEARCH: 'history:search',
  HISTORY_GET_BY_ID: 'history:get-by-id',
  HISTORY_DELETE: 'history:delete',
  HISTORY_UPDATED_EVENT: 'history:updated-event',
  WHISPER_GET_STATUS: 'whisper:get-status',
  WHISPER_DOWNLOAD_MODEL: 'whisper:download-model',
  WHISPER_CANCEL_DOWNLOAD: 'whisper:cancel-download',
  WHISPER_DELETE_MODEL: 'whisper:delete-model',
  WHISPER_DOWNLOAD_PROGRESS_EVENT: 'whisper:download-progress-event',
  WRITING_GET_CREDENTIAL_STATUS: 'writing:get-credential-status',
  WRITING_SAVE_API_KEY: 'writing:save-api-key',
  WRITING_VALIDATE_API_KEY: 'writing:validate-api-key',
  WRITING_REMOVE_API_KEY: 'writing:remove-api-key',
  WRITING_GET_MODELS: 'writing:get-models',
  WRITING_EXECUTE: 'writing:execute',
  WRITING_CANCEL: 'writing:cancel',
  DICTIONARY_LIST: 'dictionary:list',
  DICTIONARY_GET: 'dictionary:get',
  DICTIONARY_ADD: 'dictionary:add',
  DICTIONARY_UPDATE: 'dictionary:update',
  DICTIONARY_DELETE: 'dictionary:delete',
  DICTIONARY_GET_STATS: 'dictionary:get-stats',
  DICTIONARY_EXPORT: 'dictionary:export',
  DICTIONARY_IMPORT: 'dictionary:import',
  PERSONALIZATION_GET_PREFERENCES: 'personalization:get-preferences',
  PERSONALIZATION_UPDATE_PREFERENCES: 'personalization:update-preferences',
  PERSONALIZATION_RESET_PREFERENCES: 'personalization:reset-preferences',
  PERSONALIZATION_LIST_CONTEXTS: 'personalization:list-contexts',
  PERSONALIZATION_CREATE_CONTEXT: 'personalization:create-context',
  PERSONALIZATION_UPDATE_CONTEXT: 'personalization:update-context',
  PERSONALIZATION_DELETE_CONTEXT: 'personalization:delete-context',
  PERSONALIZATION_DETECT_APP_CONTEXT: 'personalization:detect-app-context',
  CONVERSATION_LIST: 'conversation:list',
  CONVERSATION_CREATE: 'conversation:create',
  CONVERSATION_GET: 'conversation:get',
  CONVERSATION_RENAME: 'conversation:rename',
  CONVERSATION_DELETE: 'conversation:delete',
  CONVERSATION_GET_MESSAGES: 'conversation:get-messages',
  CONVERSATION_DELETE_MESSAGE: 'conversation:delete-message',
  CONVERSATION_SEND_MESSAGE: 'conversation:send-message',
  CONVERSATION_CANCEL: 'conversation:cancel',
  CONVERSATION_GET_SETTINGS: 'conversation:get-settings',
  CONVERSATION_UPDATE_SETTINGS: 'conversation:update-settings',
  CONVERSATION_STREAM_EVENT: 'conversation:stream-event',
  COMMANDS_GET_SETTINGS: 'commands:get-settings',
  COMMANDS_UPDATE_SETTINGS: 'commands:update-settings',
  COMMANDS_GET_CATALOG: 'commands:get-catalog',
  COMMANDS_EXECUTE: 'commands:execute',
  COMMANDS_RESULT_EVENT: 'commands:result-event',
  DISCOVERY_GET_SETTINGS: 'command-discovery:get-settings',
  DISCOVERY_UPDATE_SETTINGS: 'command-discovery:update-settings',
  DISCOVERY_LIST_ALIASES: 'command-discovery:list-aliases',
  DISCOVERY_CREATE_ALIAS: 'command-discovery:create-alias',
  DISCOVERY_UPDATE_ALIAS: 'command-discovery:update-alias',
  DISCOVERY_DELETE_ALIAS: 'command-discovery:delete-alias',
  DISCOVERY_GET_SUGGESTIONS: 'command-discovery:get-suggestions',
  DISCOVERY_GET_USAGE: 'command-discovery:get-usage',
  DISCOVERY_CLEAR_USAGE: 'command-discovery:clear-usage',
  SPEECH_INTEL_GET_PREFERENCES: 'speech-intelligence:get-preferences',
  SPEECH_INTEL_UPDATE_PREFERENCES: 'speech-intelligence:update-preferences',
  SPEECH_INTEL_GET_CAPABILITIES: 'speech-intelligence:get-capabilities',
  SPEECH_INTEL_RESOLVE_REVIEW: 'speech-intelligence:resolve-review',
  UPDATES_GET_STATE: 'updates:get-state',
  UPDATES_GET_PREFERENCES: 'updates:get-preferences',
  UPDATES_UPDATE_PREFERENCES: 'updates:update-preferences',
  UPDATES_CHECK: 'updates:check',
  UPDATES_DOWNLOAD: 'updates:download',
  UPDATES_INSTALL: 'updates:install',
  UPDATES_STATE_EVENT: 'updates:state-event',
} as const;

export type IpcChannel = (typeof IPC_CHANNELS)[keyof typeof IPC_CHANNELS];

export interface AppInfo {
  readonly name: string;
  readonly version: string;
  readonly platform: string;
  readonly arch: string;
  readonly electronVersion: string;
  readonly chromeVersion: string;
  readonly nodeVersion: string;
}

export interface AppStatus {
  readonly ready: boolean;
  readonly phase: string;
  readonly mode: 'development' | 'production' | 'test';
  readonly uptimeSeconds: number;
}

export interface PingRequest {
  readonly message: string;
}

export interface PingResponse {
  readonly ok: true;
  readonly echo: string;
  readonly timestamp: string;
}

export interface VoiceflowApi {
  readonly app: {
    getInfo: () => Promise<AppInfo>;
    getStatus: () => Promise<AppStatus>;
    ping: (request: PingRequest) => Promise<PingResponse>;
  };
  readonly settings: {
    getAll: () => Promise<AppSettings>;
    update: (request: UpdateAppSettingsRequest) => Promise<AppSettings>;
    reset: () => Promise<AppSettings>;
  };
  readonly shortcuts: {
    getStatus: () => Promise<ShortcutStatus>;
    update: (request: UpdateShortcutRequest) => Promise<UpdateShortcutResult>;
    reset: () => Promise<UpdateShortcutResult>;
  };
  readonly widget: {
    getStatus: () => Promise<FloatingWidgetStatus>;
    hide: () => Promise<void>;
    openMain: () => Promise<void>;
    onThemeChanged: (listener: (theme: ThemeMode) => void) => () => void;
  };
  readonly speech: {
    getCredentialStatus: () => Promise<DeepgramCredentialStatus>;
    saveApiKey: (apiKey: string) => Promise<DeepgramCredentialStatus>;
    removeApiKey: () => Promise<DeepgramCredentialStatus>;
    validateApiKey: () => Promise<ValidateCredentialResult>;
    getStatus: () => Promise<SpeechSessionStatus>;
    startSession: (
      request?: StartSpeechSessionRequest,
    ) => Promise<StartSpeechSessionResult>;
    stopSession: () => Promise<SpeechSessionStatus>;
    sendAudioChunk: (request: SendAudioChunkRequest) => void;
    onTranscript: (listener: (segment: TranscriptSegment) => void) => () => void;
    onStatusChanged: (listener: (status: SpeechSessionStatus) => void) => () => void;
  };
  readonly insertion: {
    getStatus: () => Promise<TextInsertionStatus>;
    captureTarget: () => Promise<TextInsertionStatus>;
    clearTarget: () => Promise<TextInsertionStatus>;
    insertApprovedText: (request: { readonly text: string }) => Promise<TextInsertionResult>;
    onStatusChanged: (listener: (status: TextInsertionStatus) => void) => () => void;
  };
  readonly history: {
    getPage: (request?: TranscriptionHistoryQuery) => Promise<TranscriptionHistoryPage>;
    search: (
      request: TranscriptionHistorySearchQuery,
    ) => Promise<TranscriptionHistoryPage>;
    getById: (request: { readonly id: string }) => Promise<TranscriptionHistoryDetail | null>;
    delete: (request: { readonly id: string }) => Promise<DeleteTranscriptionResult>;
    onUpdated: (listener: () => void) => () => void;
  };
  readonly whisper: {
    getStatus: () => Promise<WhisperRuntimeStatus>;
    downloadModel: (request: { readonly modelId: WhisperModelId }) => Promise<WhisperRuntimeStatus>;
    cancelDownload: (request: { readonly modelId: WhisperModelId }) => Promise<void>;
    deleteModel: (request: { readonly modelId: WhisperModelId }) => Promise<WhisperRuntimeStatus>;
    onDownloadProgress: (listener: (progress: WhisperDownloadProgress) => void) => () => void;
  };
  readonly writing: {
    getCredentialStatus: () => Promise<GeminiCredentialStatus>;
    saveApiKey: (apiKey: string) => Promise<GeminiCredentialStatus>;
    validateApiKey: (request?: { readonly modelId?: GeminiModelId }) => Promise<{
      readonly ok: boolean;
      readonly error: WritingErrorInfo | null;
    }>;
    removeApiKey: () => Promise<GeminiCredentialStatus>;
    getModels: () => Promise<readonly GeminiModelDescriptor[]>;
    execute: (request: {
      readonly requestId?: string;
      readonly contextId?: string;
      readonly payload: WritingRequest;
    }) => Promise<WritingResult>;
    cancel: (request?: { readonly requestId?: string }) => Promise<{
      readonly cancelled: boolean;
    }>;
  };
  readonly dictionary: {
    list: (query?: DictionaryListQuery) => Promise<DictionaryPage>;
    get: (request: { readonly id: string }) => Promise<DictionaryEntry | null>;
    add: (input: CreateDictionaryEntryInput) => Promise<DictionaryEntry>;
    update: (input: UpdateDictionaryEntryInput) => Promise<DictionaryEntry>;
    delete: (request: { readonly id: string }) => Promise<DictionaryDeleteResult>;
    getStats: () => Promise<DictionaryStats>;
    exportToFile: () => Promise<{ readonly ok: boolean; readonly cancelled: boolean; readonly error: string | null }>;
    importFromFile: () => Promise<DictionaryImportResult>;
  };
  readonly personalization: {
    getPreferences: () => Promise<WritingPreferences>;
    updatePreferences: (input: UpdateWritingPreferencesInput) => Promise<WritingPreferences>;
    resetPreferences: () => Promise<WritingPreferences>;
    listContexts: () => Promise<readonly WritingContextDescriptor[]>;
    createContext: (input: CreateCustomContextInput) => Promise<WritingContextDescriptor>;
    updateContext: (input: UpdateCustomContextInput) => Promise<WritingContextDescriptor>;
    deleteContext: (request: { readonly id: string }) => Promise<DeleteCustomContextResult>;
    detectAppContext: () => Promise<DetectedAppContext>;
  };
  readonly conversation: {
    list: (request?: {
      readonly search?: string;
      readonly page?: number;
      readonly pageSize?: number;
    }) => Promise<ConversationPage>;
    create: (input?: CreateConversationInput) => Promise<ConversationSummary>;
    get: (request: { readonly id: string }) => Promise<ConversationSummary | null>;
    rename: (input: RenameConversationInput) => Promise<ConversationSummary>;
    delete: (request: { readonly id: string }) => Promise<ConversationDeleteResult>;
    getMessages: (request: {
      readonly conversationId: string;
      readonly page?: number;
      readonly pageSize?: number;
    }) => Promise<ConversationMessagePage>;
    deleteMessage: (request: { readonly id: string }) => Promise<ConversationDeleteResult>;
    sendMessage: (
      input: SendConversationMessageInput,
    ) => Promise<ConversationTurnResult>;
    cancel: (request?: { readonly requestId?: string }) => Promise<{
      readonly cancelled: boolean;
    }>;
    getSettings: () => Promise<ConversationSettings>;
    updateSettings: (
      input: UpdateConversationSettingsInput,
    ) => Promise<ConversationSettings>;
    onStreamEvent: (listener: (event: ConversationStreamEvent) => void) => () => void;
  };
  readonly commands: {
    getSettings: () => Promise<VoiceCommandSettings>;
    updateSettings: (
      input: UpdateVoiceCommandSettingsInput,
    ) => Promise<VoiceCommandSettings>;
    getCatalog: () => Promise<readonly VoiceCommandDefinition[]>;
    execute: (
      request: ExecuteVoiceCommandRequest,
    ) => Promise<VoiceCommandExecutionResult>;
    onResultEvent: (
      listener: (result: VoiceCommandExecutionResult) => void,
    ) => () => void;
  };
  readonly commandDiscovery: {
    getSettings: () => Promise<CommandDiscoverySettings>;
    updateSettings: (
      input: UpdateCommandDiscoverySettingsInput,
    ) => Promise<CommandDiscoverySettings>;
    listAliases: () => Promise<readonly CommandAlias[]>;
    createAlias: (input: CreateCommandAliasInput) => Promise<CommandAlias>;
    updateAlias: (input: UpdateCommandAliasInput) => Promise<CommandAlias>;
    deleteAlias: (request: { readonly id: string }) => Promise<DeleteCommandAliasResult>;
    getSuggestions: (
      request: GetCommandSuggestionsRequest,
    ) => Promise<readonly CommandSuggestion[]>;
    getUsage: () => Promise<readonly CommandUsageSummary[]>;
    clearUsage: () => Promise<{ readonly cleared: boolean }>;
  };
  readonly speechIntelligence: {
    getPreferences: () => Promise<SpeechIntelligencePreferences>;
    updatePreferences: (
      input: UpdateSpeechIntelligencePreferencesInput,
    ) => Promise<SpeechIntelligencePreferences>;
    getCapabilities: () => Promise<readonly SpeechProviderCapabilities[]>;
    resolveReview: (
      request: ResolveTranscriptReviewRequest,
    ) => Promise<ResolveTranscriptReviewResult>;
  };
  readonly updates: {
    getState: () => Promise<UpdateStateSnapshot>;
    getPreferences: () => Promise<UpdatePreferences>;
    updatePreferences: (input: UpdatePreferencesInput) => Promise<UpdatePreferences>;
    checkForUpdates: () => Promise<UpdateStateSnapshot>;
    downloadUpdate: () => Promise<UpdateStateSnapshot>;
    quitAndInstall: () => Promise<{ readonly started: boolean }>;
    onStateChanged: (listener: (state: UpdateStateSnapshot) => void) => () => void;
  };
}
