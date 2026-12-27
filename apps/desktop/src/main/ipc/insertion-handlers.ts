import type { TextInsertionResult, TextInsertionStatus } from '@voiceflow/shared-types';
import {
  InsertApprovedTextRequestSchema,
  TextInsertionStatusSchema,
} from '@voiceflow/shared-schemas';
import type { TextInsertionManager } from '../insertion/text-insertion-manager.js';

export interface InsertionIpcHandlers {
  readonly getStatus: () => TextInsertionStatus;
  readonly captureTarget: () => TextInsertionStatus;
  readonly clearTarget: () => TextInsertionStatus;
  readonly insertApprovedText: (rawRequest: unknown) => Promise<TextInsertionResult>;
}

export function createInsertionIpcHandlers(
  insertionManager: TextInsertionManager,
): InsertionIpcHandlers {
  return {
    getStatus: () => TextInsertionStatusSchema.parse(insertionManager.getStatus()),
    captureTarget: () =>
      TextInsertionStatusSchema.parse(insertionManager.captureTarget()),
    clearTarget: () => TextInsertionStatusSchema.parse(insertionManager.clearTarget()),
    insertApprovedText: async (rawRequest: unknown) => {
      const parsed = InsertApprovedTextRequestSchema.parse(rawRequest);
      return insertionManager.insertApprovedText(parsed.text);
    },
  };
}
