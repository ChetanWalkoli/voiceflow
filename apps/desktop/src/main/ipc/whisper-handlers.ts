import { WhisperModelRequestSchema } from '@voiceflow/shared-schemas';
import type { WhisperModelManager } from '../services/speech/whisper/whisper-model-manager.js';

export function createWhisperIpcHandlers(modelManager: WhisperModelManager) {
  return {
    getStatus: () => modelManager.getStatus(),
    downloadModel: (rawRequest: unknown) => {
      const parsed = WhisperModelRequestSchema.parse(rawRequest);
      return modelManager.downloadModel(parsed.modelId);
    },
    cancelDownload: (rawRequest: unknown) => {
      const parsed = WhisperModelRequestSchema.parse(rawRequest);
      modelManager.cancelDownload(parsed.modelId);
    },
    deleteModel: (rawRequest: unknown) => {
      const parsed = WhisperModelRequestSchema.parse(rawRequest);
      return modelManager.deleteModel(parsed.modelId);
    },
  };
}
