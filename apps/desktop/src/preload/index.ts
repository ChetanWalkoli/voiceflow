import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import {
  IPC_CHANNELS,
  type ConversationStreamEvent,
  type CreateCommandAliasInput,
  type CreateConversationInput,
  type ExecuteVoiceCommandRequest,
  type GetCommandSuggestionsRequest,
  type UpdateCommandAliasInput,
  type UpdateCommandDiscoverySettingsInput,
  type UpdateSpeechIntelligencePreferencesInput,
  type UpdateVoiceCommandSettingsInput,
  type VoiceCommandExecutionResult,
  type CreateDictionaryEntryInput,
  type CreateCustomContextInput,
  type DictionaryListQuery,
  type PingRequest,
  type RenameConversationInput,
  type ResolveTranscriptReviewRequest,
  type SendAudioChunkRequest,
  type SendConversationMessageInput,
  type SpeechSessionStatus,
  type StartSpeechSessionRequest,
  type TextInsertionStatus,
  type ThemeMode,
  type TranscriptionHistoryQuery,
  type TranscriptionHistorySearchQuery,
  type TranscriptSegment,
  type UpdateAppSettingsRequest,
  type UpdateConversationSettingsInput,
  type UpdateCustomContextInput,
  type UpdateDictionaryEntryInput,
  type UpdateWritingPreferencesInput,
  type UpdatePreferencesInput,
  type UpdateStateSnapshot,
  type UpdateShortcutRequest,
  type VoiceflowApi,
  type WhisperDownloadProgress,
  type WhisperModelId,
  type GeminiModelId,
  type WritingRequest,
} from '@voiceflow/shared-types';
import {
  ApiKeyInputSchema,
  AppInfoSchema,
  AppSettingsSchema,
  AppStatusSchema,
  CancelConversationSchema,
  CommandAliasIdRequestSchema,
  CommandDiscoverySettingsSchema,
  CreateCommandAliasSchema,
  GetCommandSuggestionsRequestSchema,
  UpdateCommandAliasSchema,
  UpdateCommandDiscoverySettingsSchema,
  ConversationIdRequestSchema,
  ConversationListQuerySchema,
  ConversationMessagesQuerySchema,
  CreateConversationSchema,
  RenameConversationSchema,
  SendConversationMessageSchema,
  UpdateConversationSettingsSchema,
  DeepgramCredentialStatusSchema,
  ExecuteVoiceCommandRequestSchema,
  UpdateVoiceCommandSettingsSchema,
  VoiceCommandSettingsSchema,
  DeleteTranscriptionResultSchema,
  FloatingWidgetStatusSchema,
  PingRequestSchema,
  PingResponseSchema,
  ResolveTranscriptReviewRequestSchema,
  SendAudioChunkRequestSchema,
  ShortcutStatusSchema,
  SpeechIntelligencePreferencesSchema,
  SpeechSessionStatusSchema,
  UpdateSpeechIntelligencePreferencesSchema,
  StartSpeechSessionRequestSchema,
  StartSpeechSessionResultSchema,
  TextInsertionStatusSchema,
  ThemeModeSchema,
  TranscriptionHistoryDetailSchema,
  TranscriptionHistoryIdRequestSchema,
  TranscriptionHistoryPageSchema,
  TranscriptionHistoryQuerySchema,
  TranscriptionHistorySearchQuerySchema,
  TranscriptSegmentSchema,
  UpdateAppSettingsRequestSchema,
  UpdatePreferencesInputSchema,
  UpdatePreferencesSchema,
  UpdateStateSnapshotSchema,
  UpdateShortcutRequestSchema,
  UpdateShortcutResultSchema,
  ValidateCredentialResultSchema,
  WhisperDownloadProgressSchema,
  WhisperModelRequestSchema,
  WhisperRuntimeStatusSchema,
  GeminiApiKeyInputSchema,
  GeminiCredentialStatusSchema,
  GeminiModelDescriptorSchema,
  GeminiValidateRequestSchema,
  GeminiValidateResultSchema,
  InsertApprovedTextRequestSchema,
  TextInsertionResultSchema,
  WritingCancelRequestSchema,
  WritingCancelResultSchema,
  WritingExecuteEnvelopeSchema,
  WritingResultSchema,
  CreateDictionaryEntrySchema,
  DictionaryDeleteResultSchema,
  DictionaryEntrySchema,
  DictionaryIdRequestSchema,
  DictionaryImportResultSchema,
  DictionaryListQuerySchema,
  DictionaryPageSchema,
  DictionaryStatsSchema,
  UpdateDictionaryEntrySchema,
  CreateCustomContextSchema,
  DeleteCustomContextResultSchema,
  DetectedAppContextSchema,
  PersonalizationIdRequestSchema,
  UpdateCustomContextSchema,
  UpdateWritingPreferencesSchema,
  WritingContextDescriptorSchema,
  WritingPreferencesSchema,
} from '@voiceflow/shared-schemas';

const voiceflowApi: VoiceflowApi = {
  app: {
    getInfo: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.APP_GET_INFO);
      return AppInfoSchema.parse(result);
    },
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.APP_GET_STATUS);
      return AppStatusSchema.parse(result);
    },
    ping: async (request: PingRequest) => {
      const validatedRequest = PingRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.APP_PING,
        validatedRequest,
      );
      return PingResponseSchema.parse(result);
    },
  },
  settings: {
    getAll: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_GET_ALL);
      return AppSettingsSchema.parse(result);
    },
    update: async (request: UpdateAppSettingsRequest) => {
      const validatedRequest = UpdateAppSettingsRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SETTINGS_UPDATE,
        validatedRequest,
      );
      return AppSettingsSchema.parse(result);
    },
    reset: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_RESET);
      return AppSettingsSchema.parse(result);
    },
  },
  shortcuts: {
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SHORTCUTS_GET_STATUS);
      return ShortcutStatusSchema.parse(result);
    },
    update: async (request: UpdateShortcutRequest) => {
      const validatedRequest = UpdateShortcutRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SHORTCUTS_UPDATE,
        validatedRequest,
      );
      return UpdateShortcutResultSchema.parse(result);
    },
    reset: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SHORTCUTS_RESET);
      return UpdateShortcutResultSchema.parse(result);
    },
  },
  widget: {
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.WIDGET_GET_STATUS);
      return FloatingWidgetStatusSchema.parse(result);
    },
    hide: async () => {
      await ipcRenderer.invoke(IPC_CHANNELS.WIDGET_HIDE);
    },
    openMain: async () => {
      await ipcRenderer.invoke(IPC_CHANNELS.WIDGET_OPEN_MAIN);
    },
    onThemeChanged: (listener: (theme: ThemeMode) => void) => {
      const handler = (_event: IpcRendererEvent, rawTheme: unknown) => {
        const parsed = ThemeModeSchema.safeParse(rawTheme);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.WIDGET_THEME_CHANGED, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.WIDGET_THEME_CHANGED, handler);
      };
    },
  },
  speech: {
    getCredentialStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_GET_CREDENTIAL_STATUS,
      );
      return DeepgramCredentialStatusSchema.parse(result);
    },
    saveApiKey: async (apiKey: string) => {
      const validatedKey = ApiKeyInputSchema.parse(apiKey);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_SAVE_API_KEY,
        validatedKey,
      );
      return DeepgramCredentialStatusSchema.parse(result);
    },
    removeApiKey: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_REMOVE_API_KEY,
      );
      return DeepgramCredentialStatusSchema.parse(result);
    },
    validateApiKey: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_VALIDATE_API_KEY,
      );
      return ValidateCredentialResultSchema.parse(result);
    },
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SPEECH_GET_STATUS);
      return SpeechSessionStatusSchema.parse(result);
    },
    startSession: async (request?: StartSpeechSessionRequest) => {
      const validated =
        request === undefined
          ? {}
          : StartSpeechSessionRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_START_SESSION,
        validated,
      );
      return StartSpeechSessionResultSchema.parse(result);
    },
    stopSession: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.SPEECH_STOP_SESSION);
      return SpeechSessionStatusSchema.parse(result);
    },
    sendAudioChunk: (request: SendAudioChunkRequest) => {
      const parsed = SendAudioChunkRequestSchema.safeParse(request);
      if (parsed.success) {
        ipcRenderer.send(IPC_CHANNELS.SPEECH_SEND_AUDIO_CHUNK, parsed.data);
      }
    },
    onTranscript: (listener: (segment: TranscriptSegment) => void) => {
      const handler = (_event: IpcRendererEvent, rawSegment: unknown) => {
        const parsed = TranscriptSegmentSchema.safeParse(rawSegment);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.SPEECH_TRANSCRIPT_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.SPEECH_TRANSCRIPT_EVENT, handler);
      };
    },
    onStatusChanged: (listener: (status: SpeechSessionStatus) => void) => {
      const handler = (_event: IpcRendererEvent, rawStatus: unknown) => {
        const parsed = SpeechSessionStatusSchema.safeParse(rawStatus);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.SPEECH_STATUS_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.SPEECH_STATUS_EVENT, handler);
      };
    },
  },
  insertion: {
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.INSERTION_GET_STATUS,
      );
      return TextInsertionStatusSchema.parse(result);
    },
    captureTarget: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.INSERTION_CAPTURE_TARGET,
      );
      return TextInsertionStatusSchema.parse(result);
    },
    clearTarget: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.INSERTION_CLEAR_TARGET,
      );
      return TextInsertionStatusSchema.parse(result);
    },
    insertApprovedText: async (request: { readonly text: string }) => {
      const validated = InsertApprovedTextRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.INSERTION_INSERT_APPROVED_TEXT,
        validated,
      );
      return TextInsertionResultSchema.parse(result);
    },
    onStatusChanged: (listener: (status: TextInsertionStatus) => void) => {
      const handler = (_event: IpcRendererEvent, rawStatus: unknown) => {
        const parsed = TextInsertionStatusSchema.safeParse(rawStatus);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.INSERTION_STATUS_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.INSERTION_STATUS_EVENT, handler);
      };
    },
  },
  history: {
    getPage: async (request?: TranscriptionHistoryQuery) => {
      const validated =
        request === undefined
          ? {}
          : TranscriptionHistoryQuerySchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.HISTORY_GET_PAGE,
        validated,
      );
      return TranscriptionHistoryPageSchema.parse(result);
    },
    search: async (request: TranscriptionHistorySearchQuery) => {
      const validated = TranscriptionHistorySearchQuerySchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.HISTORY_SEARCH,
        validated,
      );
      return TranscriptionHistoryPageSchema.parse(result);
    },
    getById: async (request: { readonly id: string }) => {
      const validated = TranscriptionHistoryIdRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.HISTORY_GET_BY_ID,
        validated,
      );
      return result === null ? null : TranscriptionHistoryDetailSchema.parse(result);
    },
    delete: async (request: { readonly id: string }) => {
      const validated = TranscriptionHistoryIdRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.HISTORY_DELETE,
        validated,
      );
      return DeleteTranscriptionResultSchema.parse(result);
    },
    onUpdated: (listener: () => void) => {
      const handler = () => {
        listener();
      };
      ipcRenderer.on(IPC_CHANNELS.HISTORY_UPDATED_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.HISTORY_UPDATED_EVENT, handler);
      };
    },
  },
  whisper: {
    getStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.WHISPER_GET_STATUS);
      return WhisperRuntimeStatusSchema.parse(result);
    },
    downloadModel: async (request: { readonly modelId: WhisperModelId }) => {
      const validated = WhisperModelRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WHISPER_DOWNLOAD_MODEL,
        validated,
      );
      return WhisperRuntimeStatusSchema.parse(result);
    },
    cancelDownload: async (request: { readonly modelId: WhisperModelId }) => {
      const validated = WhisperModelRequestSchema.parse(request);
      await ipcRenderer.invoke(IPC_CHANNELS.WHISPER_CANCEL_DOWNLOAD, validated);
    },
    deleteModel: async (request: { readonly modelId: WhisperModelId }) => {
      const validated = WhisperModelRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WHISPER_DELETE_MODEL,
        validated,
      );
      return WhisperRuntimeStatusSchema.parse(result);
    },
    onDownloadProgress: (listener: (progress: WhisperDownloadProgress) => void) => {
      const handler = (_event: IpcRendererEvent, rawProgress: unknown) => {
        const parsed = WhisperDownloadProgressSchema.safeParse(rawProgress);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.WHISPER_DOWNLOAD_PROGRESS_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.WHISPER_DOWNLOAD_PROGRESS_EVENT, handler);
      };
    },
  },
  writing: {
    getCredentialStatus: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WRITING_GET_CREDENTIAL_STATUS,
      );
      return GeminiCredentialStatusSchema.parse(result);
    },
    saveApiKey: async (apiKey: string) => {
      const validated = GeminiApiKeyInputSchema.parse(apiKey);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WRITING_SAVE_API_KEY,
        validated,
      );
      return GeminiCredentialStatusSchema.parse(result);
    },
    validateApiKey: async (request?: { readonly modelId?: GeminiModelId }) => {
      const validated =
        request === undefined
          ? {}
          : GeminiValidateRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WRITING_VALIDATE_API_KEY,
        validated,
      );
      return GeminiValidateResultSchema.parse(result);
    },
    removeApiKey: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WRITING_REMOVE_API_KEY,
      );
      return GeminiCredentialStatusSchema.parse(result);
    },
    getModels: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.WRITING_GET_MODELS);
      return GeminiModelDescriptorSchema.array().parse(result);
    },
    execute: async (request: {
      readonly requestId?: string;
      readonly contextId?: string;
      readonly payload: WritingRequest;
    }) => {
      const validated = WritingExecuteEnvelopeSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WRITING_EXECUTE,
        validated,
      );
      return WritingResultSchema.parse(result);
    },
    cancel: async (request?: { readonly requestId?: string }) => {
      const validated =
        request === undefined
          ? {}
          : WritingCancelRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.WRITING_CANCEL,
        validated,
      );
      return WritingCancelResultSchema.parse(result);
    },
  },
  dictionary: {
    list: async (query?: DictionaryListQuery) => {
      const validated =
        query === undefined ? {} : DictionaryListQuerySchema.parse(query);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DICTIONARY_LIST,
        validated,
      );
      return DictionaryPageSchema.parse(result);
    },
    get: async (request: { readonly id: string }) => {
      const validated = DictionaryIdRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DICTIONARY_GET,
        validated,
      );
      return result === null ? null : DictionaryEntrySchema.parse(result);
    },
    add: async (input: CreateDictionaryEntryInput) => {
      const validated = CreateDictionaryEntrySchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DICTIONARY_ADD,
        validated,
      );
      return DictionaryEntrySchema.parse(result);
    },
    update: async (input: UpdateDictionaryEntryInput) => {
      const validated = UpdateDictionaryEntrySchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DICTIONARY_UPDATE,
        validated,
      );
      return DictionaryEntrySchema.parse(result);
    },
    delete: async (request: { readonly id: string }) => {
      const validated = DictionaryIdRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DICTIONARY_DELETE,
        validated,
      );
      return DictionaryDeleteResultSchema.parse(result);
    },
    getStats: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DICTIONARY_GET_STATS,
      );
      return DictionaryStatsSchema.parse(result);
    },
    exportToFile: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.DICTIONARY_EXPORT);
      return result as {
        readonly ok: boolean;
        readonly cancelled: boolean;
        readonly error: string | null;
      };
    },
    importFromFile: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.DICTIONARY_IMPORT);
      return DictionaryImportResultSchema.parse(result);
    },
  },
  personalization: {
    getPreferences: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_GET_PREFERENCES,
      );
      return WritingPreferencesSchema.parse(result);
    },
    updatePreferences: async (input: UpdateWritingPreferencesInput) => {
      const validated = UpdateWritingPreferencesSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_UPDATE_PREFERENCES,
        validated,
      );
      return WritingPreferencesSchema.parse(result);
    },
    resetPreferences: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_RESET_PREFERENCES,
      );
      return WritingPreferencesSchema.parse(result);
    },
    listContexts: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_LIST_CONTEXTS,
      );
      return WritingContextDescriptorSchema.array().parse(result);
    },
    createContext: async (input: CreateCustomContextInput) => {
      const validated = CreateCustomContextSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_CREATE_CONTEXT,
        validated,
      );
      return WritingContextDescriptorSchema.parse(result);
    },
    updateContext: async (input: UpdateCustomContextInput) => {
      const validated = UpdateCustomContextSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_UPDATE_CONTEXT,
        validated,
      );
      return WritingContextDescriptorSchema.parse(result);
    },
    deleteContext: async (request: { readonly id: string }) => {
      const validated = PersonalizationIdRequestSchema.parse(request);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_DELETE_CONTEXT,
        validated,
      );
      return DeleteCustomContextResultSchema.parse(result);
    },
    detectAppContext: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.PERSONALIZATION_DETECT_APP_CONTEXT,
      );
      return DetectedAppContextSchema.parse(result);
    },
  },
  conversation: {
    list: async (request?: {
      readonly search?: string;
      readonly page?: number;
      readonly pageSize?: number;
    }) => {
      const validated =
        request === undefined ? {} : ConversationListQuerySchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_LIST, validated);
    },
    create: async (input?: CreateConversationInput) => {
      const validated =
        input === undefined ? {} : CreateConversationSchema.parse(input);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_CREATE, validated);
    },
    get: async (request: { readonly id: string }) => {
      const validated = ConversationIdRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_GET, validated);
    },
    rename: async (input: RenameConversationInput) => {
      const validated = RenameConversationSchema.parse(input);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_RENAME, validated);
    },
    delete: async (request: { readonly id: string }) => {
      const validated = ConversationIdRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_DELETE, validated);
    },
    getMessages: async (request: {
      readonly conversationId: string;
      readonly page?: number;
      readonly pageSize?: number;
    }) => {
      const validated = ConversationMessagesQuerySchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_GET_MESSAGES, validated);
    },
    deleteMessage: async (request: { readonly id: string }) => {
      const validated = ConversationIdRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_DELETE_MESSAGE, validated);
    },
    sendMessage: async (input: SendConversationMessageInput) => {
      const validated = SendConversationMessageSchema.parse(input);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_SEND_MESSAGE, validated);
    },
    cancel: async (request?: { readonly requestId?: string }) => {
      const validated =
        request === undefined ? {} : CancelConversationSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_CANCEL, validated);
    },
    getSettings: async () =>
      ipcRenderer.invoke(IPC_CHANNELS.CONVERSATION_GET_SETTINGS),
    updateSettings: async (input: UpdateConversationSettingsInput) => {
      const validated = UpdateConversationSettingsSchema.parse(input);
      return ipcRenderer.invoke(
        IPC_CHANNELS.CONVERSATION_UPDATE_SETTINGS,
        validated,
      );
    },
    onStreamEvent: (listener: (event: ConversationStreamEvent) => void) => {
      const handler = (_event: IpcRendererEvent, payload: unknown) => {
        if (payload && typeof payload === 'object' && 'requestId' in payload) {
          listener(payload as ConversationStreamEvent);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.CONVERSATION_STREAM_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.CONVERSATION_STREAM_EVENT, handler);
      };
    },
  },
  commands: {
    getSettings: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.COMMANDS_GET_SETTINGS);
      return VoiceCommandSettingsSchema.parse(result);
    },
    updateSettings: async (input: UpdateVoiceCommandSettingsInput) => {
      const validated = UpdateVoiceCommandSettingsSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.COMMANDS_UPDATE_SETTINGS,
        validated,
      );
      return VoiceCommandSettingsSchema.parse(result);
    },
    getCatalog: async () => ipcRenderer.invoke(IPC_CHANNELS.COMMANDS_GET_CATALOG),
    execute: async (request: ExecuteVoiceCommandRequest) => {
      const validated = ExecuteVoiceCommandRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.COMMANDS_EXECUTE, validated);
    },
    onResultEvent: (listener: (result: VoiceCommandExecutionResult) => void) => {
      const handler = (_event: IpcRendererEvent, payload: unknown) => {
        if (payload && typeof payload === 'object' && 'requestId' in payload) {
          listener(payload as VoiceCommandExecutionResult);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.COMMANDS_RESULT_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.COMMANDS_RESULT_EVENT, handler);
      };
    },
  },
  commandDiscovery: {
    getSettings: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DISCOVERY_GET_SETTINGS,
      );
      return CommandDiscoverySettingsSchema.parse(result);
    },
    updateSettings: async (input: UpdateCommandDiscoverySettingsInput) => {
      const validated = UpdateCommandDiscoverySettingsSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.DISCOVERY_UPDATE_SETTINGS,
        validated,
      );
      return CommandDiscoverySettingsSchema.parse(result);
    },
    listAliases: async () => ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_LIST_ALIASES),
    createAlias: async (input: CreateCommandAliasInput) => {
      const validated = CreateCommandAliasSchema.parse(input);
      return ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_CREATE_ALIAS, validated);
    },
    updateAlias: async (input: UpdateCommandAliasInput) => {
      const validated = UpdateCommandAliasSchema.parse(input);
      return ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_UPDATE_ALIAS, validated);
    },
    deleteAlias: async (request: { readonly id: string }) => {
      const validated = CommandAliasIdRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_DELETE_ALIAS, validated);
    },
    getSuggestions: async (request: GetCommandSuggestionsRequest) => {
      const validated = GetCommandSuggestionsRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_GET_SUGGESTIONS, validated);
    },
    getUsage: async () => ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_GET_USAGE),
    clearUsage: async () => ipcRenderer.invoke(IPC_CHANNELS.DISCOVERY_CLEAR_USAGE),
  },
  speechIntelligence: {
    getPreferences: async () => {
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_INTEL_GET_PREFERENCES,
      );
      return SpeechIntelligencePreferencesSchema.parse(result);
    },
    updatePreferences: async (input: UpdateSpeechIntelligencePreferencesInput) => {
      const validated = UpdateSpeechIntelligencePreferencesSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.SPEECH_INTEL_UPDATE_PREFERENCES,
        validated,
      );
      return SpeechIntelligencePreferencesSchema.parse(result);
    },
    getCapabilities: async () =>
      ipcRenderer.invoke(IPC_CHANNELS.SPEECH_INTEL_GET_CAPABILITIES),
    resolveReview: async (request: ResolveTranscriptReviewRequest) => {
      const validated = ResolveTranscriptReviewRequestSchema.parse(request);
      return ipcRenderer.invoke(IPC_CHANNELS.SPEECH_INTEL_RESOLVE_REVIEW, validated);
    },
  },
  updates: {
    getState: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.UPDATES_GET_STATE);
      return UpdateStateSnapshotSchema.parse(result);
    },
    getPreferences: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.UPDATES_GET_PREFERENCES);
      return UpdatePreferencesSchema.parse(result);
    },
    updatePreferences: async (input: UpdatePreferencesInput) => {
      const validated = UpdatePreferencesInputSchema.parse(input);
      const result: unknown = await ipcRenderer.invoke(
        IPC_CHANNELS.UPDATES_UPDATE_PREFERENCES,
        validated,
      );
      return UpdatePreferencesSchema.parse(result);
    },
    checkForUpdates: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.UPDATES_CHECK);
      return UpdateStateSnapshotSchema.parse(result);
    },
    downloadUpdate: async () => {
      const result: unknown = await ipcRenderer.invoke(IPC_CHANNELS.UPDATES_DOWNLOAD);
      return UpdateStateSnapshotSchema.parse(result);
    },
    quitAndInstall: async () => ipcRenderer.invoke(IPC_CHANNELS.UPDATES_INSTALL),
    onStateChanged: (listener: (state: UpdateStateSnapshot) => void) => {
      const handler = (_event: IpcRendererEvent, rawState: unknown) => {
        const parsed = UpdateStateSnapshotSchema.safeParse(rawState);
        if (parsed.success) {
          listener(parsed.data);
        }
      };
      ipcRenderer.on(IPC_CHANNELS.UPDATES_STATE_EVENT, handler);
      return () => {
        ipcRenderer.removeListener(IPC_CHANNELS.UPDATES_STATE_EVENT, handler);
      };
    },
  },
};

contextBridge.exposeInMainWorld('voiceflow', voiceflowApi);
