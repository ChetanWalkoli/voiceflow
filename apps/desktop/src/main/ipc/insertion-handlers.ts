import type { TextInsertionStatus } from '@voiceflow/shared-types';
import { TextInsertionStatusSchema } from '@voiceflow/shared-schemas';
import type { TextInsertionManager } from '../insertion/text-insertion-manager.js';

export interface InsertionIpcHandlers {
  readonly getStatus: () => TextInsertionStatus;
  readonly captureTarget: () => TextInsertionStatus;
  readonly clearTarget: () => TextInsertionStatus;
}

export function createInsertionIpcHandlers(
  insertionManager: TextInsertionManager,
): InsertionIpcHandlers {
  return {
    getStatus: () => TextInsertionStatusSchema.parse(insertionManager.getStatus()),
    captureTarget: () =>
      TextInsertionStatusSchema.parse(insertionManager.captureTarget()),
    clearTarget: () => TextInsertionStatusSchema.parse(insertionManager.clearTarget()),
  };
}
