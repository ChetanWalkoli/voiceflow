import { randomUUID } from 'node:crypto';
import { existsSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { WhisperModelId } from '@voiceflow/shared-types';
import { logger } from '../../logger.js';
import type {
  SpeechProvider,
  SpeechProviderConnection,
  SpeechProviderConnectOptions,
} from '../speech-provider.js';
import { WhisperAudioProcessor } from './whisper-audio-processor.js';
import type { WhisperModelManager } from './whisper-model-manager.js';
import type { WhisperProcessManager } from './whisper-process-manager.js';

export interface WhisperLocalProviderOptions {
  readonly modelManager: WhisperModelManager;
  readonly processManager: WhisperProcessManager;
  readonly getModelId: () => WhisperModelId;
}

/**
 * Offline whisper.cpp SpeechProvider implementation.
 * Buffers 16 kHz mono PCM16 chunks in memory during the session, writes an
 * ephemeral WAV file strictly in os.tmpdir() on finalize, runs whisper-cli.exe,
 * emits a single finalized transcript event, and unlinks the temp file in finally.
 */
export class WhisperLocalProvider implements SpeechProvider {
  private readonly modelManager: WhisperModelManager;
  private readonly processManager: WhisperProcessManager;
  private readonly getModelId: () => WhisperModelId;

  constructor(options: WhisperLocalProviderOptions) {
    this.modelManager = options.modelManager;
    this.processManager = options.processManager;
    this.getModelId = options.getModelId;
  }

  async connect(options: SpeechProviderConnectOptions): Promise<SpeechProviderConnection> {
    const status = this.modelManager.getStatus();
    if (!status.binaryAvailable || !status.binaryPath) {
      throw new Error(
        'whisper-cli.exe is not available. Reinstall Voiceflow AI or place the official whisper.cpp executable in your Voiceflow userData/bin/whisper directory.',
      );
    }

    const modelId = this.getModelId();
    if (!this.modelManager.isModelInstalled(modelId)) {
      throw new Error(
        `Whisper model "${modelId}" is not installed. Download it in Settings before starting offline transcription.`,
      );
    }

    const integrityValid = await this.modelManager.verifyModelIntegrity(modelId);
    if (!integrityValid) {
      throw new Error(
        `Whisper model "${modelId}" failed SHA-256 integrity verification. Re-download it in Settings before starting offline transcription.`,
      );
    }

    const binaryPath = status.binaryPath;
    const modelPath = this.modelManager.getModelPath(modelId);
    const processor = new WhisperAudioProcessor();
    let open = true;
    let finalized = false;

    return {
      sendAudio: (chunk: Uint8Array) => {
        if (!open) {
          return false;
        }
        return processor.append(chunk);
      },

      finalizeAndClose: async () => {
        if (finalized) {
          return;
        }
        finalized = true;
        open = false;

        if (processor.isSilence()) {
          processor.clear();
          options.callbacks.onClose(1000, 'silence');
          return;
        }

        const tempWavPath = join(tmpdir(), `voiceflow-whisper-${randomUUID()}.wav`);
        try {
          writeFileSync(tempWavPath, processor.toWavBuffer());
          processor.clear();

          const text = await this.processManager.transcribe({
            binaryPath,
            modelPath,
            wavFilePath: tempWavPath,
            language: options.language,
            ...(options.vocabularyPrompt ? { prompt: options.vocabularyPrompt } : {}),
          });

          if (text) {
            options.callbacks.onTranscript({
              text,
              isFinal: true,
              speechFinal: true,
              confidence: null,
              start: null,
              end: null,
            });
          }

          options.callbacks.onClose(1000, 'completed');
        } catch (error) {
          const message =
            error instanceof Error
              ? error.message
              : 'Local Whisper transcription failed.';
          logger.warn({ err: error }, 'Whisper local session failed');
          options.callbacks.onError(message);
          options.callbacks.onClose(1011, 'error');
        } finally {
          processor.clear();
          try {
            if (existsSync(tempWavPath)) {
              unlinkSync(tempWavPath);
            }
          } catch {
            // Best-effort temp cleanup
          }
        }
      },

      forceClose: () => {
        open = false;
        finalized = true;
        processor.clear();
        this.processManager.stop();
      },

      isOpen: () => open,
      getBufferedBytes: () => processor.getBufferedBytes(),
    };
  }
}
