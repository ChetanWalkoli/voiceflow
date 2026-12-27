import {
  CancelConversationSchema,
  ConversationIdRequestSchema,
  ConversationListQuerySchema,
  ConversationMessagesQuerySchema,
  CreateConversationSchema,
  RenameConversationSchema,
  SendConversationMessageSchema,
  UpdateConversationSettingsSchema,
} from '@voiceflow/shared-schemas';
import type { ConversationService } from '../services/conversation/conversation-service.js';

export function createConversationIpcHandlers(service: ConversationService) {
  return {
    list: (rawQuery: unknown) => {
      const parsed =
        rawQuery === undefined ? {} : ConversationListQuerySchema.parse(rawQuery);
      return service.listConversations(parsed);
    },
    create: (rawInput: unknown) => {
      const parsed =
        rawInput === undefined ? {} : CreateConversationSchema.parse(rawInput);
      return service.createConversation(parsed);
    },
    get: (rawRequest: unknown) => {
      const parsed = ConversationIdRequestSchema.parse(rawRequest);
      return service.getConversation(parsed.id);
    },
    rename: (rawInput: unknown) => {
      const parsed = RenameConversationSchema.parse(rawInput);
      return service.renameConversation(parsed);
    },
    delete: (rawRequest: unknown) => {
      const parsed = ConversationIdRequestSchema.parse(rawRequest);
      return service.deleteConversation(parsed.id);
    },
    getMessages: (rawQuery: unknown) => {
      const parsed = ConversationMessagesQuerySchema.parse(rawQuery);
      return service.getMessages(parsed);
    },
    deleteMessage: (rawRequest: unknown) => {
      const parsed = ConversationIdRequestSchema.parse(rawRequest);
      return service.deleteMessage(parsed.id);
    },
    sendMessage: (rawInput: unknown) => {
      const parsed = SendConversationMessageSchema.parse(rawInput);
      return service.sendMessage(parsed);
    },
    cancel: (rawRequest: unknown) => {
      const parsed =
        rawRequest === undefined ? {} : CancelConversationSchema.parse(rawRequest);
      return { cancelled: service.cancel(parsed.requestId) };
    },
    getSettings: () => service.getSettings(),
    updateSettings: (rawInput: unknown) => {
      const parsed = UpdateConversationSettingsSchema.parse(rawInput);
      return service.updateSettings(parsed);
    },
  };
}
