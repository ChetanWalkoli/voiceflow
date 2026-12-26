import {
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
  closeSync,
} from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import type {
  WhisperDownloadProgress,
  WhisperDownloadState,
  WhisperModelId,
  WhisperModelInfo,
  WhisperRuntimeStatus,
} from '@voiceflow/shared-types';
import { logger } from '../../logger.js';

export interface WhisperModelSpec {
  readonly id: WhisperModelId;
  readonly name: string;
  readonly fileName: string;
  readonly sizeLabel: string;
  readonly approxBytes: number;
  readonly multilingual: boolean;
  readonly downloadUrl: string;
}

/**
 * Official GGML models published by ggerganov/whisper.cpp on Hugging Face.
 * Integrity validation checks GGML magic header bytes and minimum size without
 * inventing unverified SHA-256 digests.
 */
export const WHISPER_MODEL_CATALOG: readonly WhisperModelSpec[] = [
  {
    id: 'tiny',
    name: 'Whisper Tiny (Multilingual)',
    fileName: 'ggml-tiny.bin',
    sizeLabel: '~75 MB',
    approxBytes: 77_691_713,
    multilingual: true,
    downloadUrl:
      'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-tiny.bin',
  },
  {
    id: 'base',
    name: 'Whisper Base (Multilingual)',
    fileName: 'ggml-base.bin',
    sizeLabel: '~142 MB',
    approxBytes: 147_951_465,
    multilingual: true,
    downloadUrl:
      'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.bin',
  },
  {
    id: 'small',
    name: 'Whisper Small (Multilingual)',
    fileName: 'ggml-small.bin',
    sizeLabel: '~466 MB',
    approxBytes: 487_601_967,
    multilingual: true,
    downloadUrl:
      'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.bin',
  },
];

const GGML_MAGIC = 0x67676d6c; // 'lmgg' in little-endian
const MIN_MODEL_BYTES = 1024 * 1024; // 1 MB sanity floor

export function isValidGgmlModelFile(filePath: string, minBytes = MIN_MODEL_BYTES): boolean {
  try {
    const stats = statSync(filePath);
    if (!stats.isFile() || stats.size < minBytes) {
      return false;
    }

    const fd = openSync(filePath, 'r');
    try {
      const magicBuf = Buffer.alloc(4);
      const read = readSync(fd, magicBuf, 0, 4, 0);
      if (read < 4) {
        return false;
      }
      return magicBuf.readUInt32LE(0) === GGML_MAGIC;
    } finally {
      closeSync(fd);
    }
  } catch {
    return false;
  }
}

export interface WhisperModelManagerOptions {
  readonly modelsDirectory?: string;
  readonly getBinaryPath?: () => string | null;
  readonly fetchImpl?: typeof fetch;
  readonly minModelBytes?: number;
  readonly onProgress?: (progress: WhisperDownloadProgress) => void;
}

/**
 * Manages official whisper.cpp GGML model availability, explicit user-initiated
 * downloads with real progress reporting, cancellation, integrity validation,
 * and safe deletion.
 */
export class WhisperModelManager {
  private readonly modelsDirectory: string;
  private readonly getBinaryPath: () => string | null;
  private readonly fetchImpl: typeof fetch;
  private readonly minModelBytes: number;
  private onProgress: ((progress: WhisperDownloadProgress) => void) | undefined;
  private readonly activeDownloads = new Map<WhisperModelId, AbortController>();
  private readonly downloadStates = new Map<
    WhisperModelId,
    { state: WhisperDownloadState; downloadedBytes: number; totalBytes: number; error: string | null }
  >();

  constructor(options: WhisperModelManagerOptions = {}) {
    this.modelsDirectory =
      options.modelsDirectory ?? resolveDefaultModelsDirectory();
    this.getBinaryPath =
      options.getBinaryPath ?? (() => this.resolveDefaultBinaryPath());
    this.fetchImpl = options.fetchImpl ?? fetch;
    this.minModelBytes = options.minModelBytes ?? MIN_MODEL_BYTES;
    this.onProgress = options.onProgress;
  }

  setProgressListener(listener: ((progress: WhisperDownloadProgress) => void) | undefined): void {
    this.onProgress = listener;
  }

  getModelsDirectory(): string {
    return this.modelsDirectory;
  }

  getModelPath(modelId: WhisperModelId): string {
    const spec = this.getModelSpec(modelId);
    return join(this.modelsDirectory, spec.fileName);
  }

  isModelInstalled(modelId: WhisperModelId): boolean {
    const filePath = this.getModelPath(modelId);
    return existsSync(filePath) && isValidGgmlModelFile(filePath, this.minModelBytes);
  }

  getStatus(): WhisperRuntimeStatus {
    const binaryPath = this.getBinaryPath();
    const models: WhisperModelInfo[] = WHISPER_MODEL_CATALOG.map((spec) => {
      const active = this.downloadStates.get(spec.id);
      const filePath = join(this.modelsDirectory, spec.fileName);
      const installed =
        existsSync(filePath) && isValidGgmlModelFile(filePath, this.minModelBytes);

      if (active && active.state === 'downloading') {
        return {
          ...spec,
          state: 'downloading',
          downloadedBytes: active.downloadedBytes,
          totalBytes: active.totalBytes,
          error: null,
        };
      }

      if (installed) {
        const size = statSync(filePath).size;
        return {
          ...spec,
          state: 'installed',
          downloadedBytes: size,
          totalBytes: size,
          error: null,
        };
      }

      return {
        ...spec,
        state: active?.state === 'error' ? 'error' : 'not-installed',
        downloadedBytes: 0,
        totalBytes: spec.approxBytes,
        error: active?.error ?? null,
      };
    });

    return {
      binaryAvailable: binaryPath !== null,
      binaryPath,
      modelsDirectory: this.modelsDirectory,
      models,
    };
  }

  async downloadModel(modelId: WhisperModelId): Promise<WhisperRuntimeStatus> {
    const spec = this.getModelSpec(modelId);
    if (this.activeDownloads.has(modelId)) {
      return this.getStatus();
    }

    if (this.isModelInstalled(modelId)) {
      return this.getStatus();
    }

    mkdirSync(this.modelsDirectory, { recursive: true });
    const finalPath = join(this.modelsDirectory, spec.fileName);
    const partPath = `${finalPath}.part`;
    const controller = new AbortController();
    this.activeDownloads.set(modelId, controller);

    this.emitProgress({
      modelId,
      state: 'downloading',
      downloadedBytes: 0,
      totalBytes: spec.approxBytes,
      error: null,
    });

    try {
      const response = await this.fetchImpl(spec.downloadUrl, {
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        throw new Error(`Download failed with HTTP ${response.status}`);
      }

      const contentLengthHeader = response.headers.get('content-length');
      const totalBytes =
        contentLengthHeader && Number.isFinite(Number(contentLengthHeader))
          ? Number(contentLengthHeader)
          : spec.approxBytes;

      const fileStream = createWriteStream(partPath);
      const reader = response.body.getReader();
      let downloadedBytes = 0;
      let lastReportAt = 0;

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) {
            break;
          }
          if (value && value.byteLength > 0) {
            await new Promise<void>((resolve, reject) => {
              fileStream.write(value, (err) => (err ? reject(err) : resolve()));
            });
            downloadedBytes += value.byteLength;

            const now = Date.now();
            if (now - lastReportAt >= 120 || downloadedBytes === totalBytes) {
              lastReportAt = now;
              this.emitProgress({
                modelId,
                state: 'downloading',
                downloadedBytes,
                totalBytes,
                error: null,
              });
            }
          }
        }
      } finally {
        await new Promise<void>((resolve) => {
          fileStream.end(() => resolve());
        });
      }

      if (!isValidGgmlModelFile(partPath, this.minModelBytes)) {
        safeUnlink(partPath);
        throw new Error('Downloaded model failed GGML header validation.');
      }

      renameSync(partPath, finalPath);
      this.downloadStates.delete(modelId);
      this.emitProgress({
        modelId,
        state: 'installed',
        downloadedBytes,
        totalBytes: downloadedBytes,
        error: null,
      });
      logger.info({ modelId, downloadedBytes }, 'Whisper GGML model installed');
    } catch (error) {
      safeUnlink(partPath);
      const isAbort =
        error instanceof Error &&
        (error.name === 'AbortError' || controller.signal.aborted);

      if (isAbort) {
        this.downloadStates.delete(modelId);
        this.emitProgress({
          modelId,
          state: 'not-installed',
          downloadedBytes: 0,
          totalBytes: spec.approxBytes,
          error: null,
        });
        logger.info({ modelId }, 'Whisper model download cancelled');
      } else {
        const message =
          error instanceof Error ? error.message : 'Model download failed.';
        this.emitProgress({
          modelId,
          state: 'error',
          downloadedBytes: 0,
          totalBytes: spec.approxBytes,
          error: message,
        });
        logger.warn({ err: error, modelId }, 'Whisper model download failed');
      }
    } finally {
      this.activeDownloads.delete(modelId);
    }

    return this.getStatus();
  }

  cancelDownload(modelId: WhisperModelId): void {
    const controller = this.activeDownloads.get(modelId);
    if (controller) {
      controller.abort();
    }
  }

  deleteModel(modelId: WhisperModelId): WhisperRuntimeStatus {
    this.cancelDownload(modelId);
    const filePath = this.getModelPath(modelId);
    safeUnlink(filePath);
    safeUnlink(`${filePath}.part`);
    this.downloadStates.delete(modelId);
    this.emitProgress({
      modelId,
      state: 'not-installed',
      downloadedBytes: 0,
      totalBytes: this.getModelSpec(modelId).approxBytes,
      error: null,
    });
    logger.info({ modelId }, 'Whisper model deleted');
    return this.getStatus();
  }

  dispose(): void {
    for (const controller of this.activeDownloads.values()) {
      controller.abort();
    }
    this.activeDownloads.clear();
  }

  private getModelSpec(modelId: WhisperModelId): WhisperModelSpec {
    const spec = WHISPER_MODEL_CATALOG.find((item) => item.id === modelId);
    if (!spec) {
      throw new Error(`Unsupported Whisper model: ${modelId}`);
    }
    return spec;
  }

  private resolveDefaultBinaryPath(): string | null {
    const userData =
      typeof app?.getPath === 'function' ? app.getPath('userData') : '';
    const candidates = [
      join(process.resourcesPath ?? '', 'bin', 'whisper', 'whisper-cli.exe'),
      userData ? join(userData, 'bin', 'whisper', 'whisper-cli.exe') : '',
    ];

    for (const candidate of candidates) {
      if (candidate && existsSync(candidate)) {
        return candidate;
      }
    }

    return null;
  }

  private emitProgress(progress: WhisperDownloadProgress): void {
    this.downloadStates.set(progress.modelId, {
      state: progress.state,
      downloadedBytes: progress.downloadedBytes,
      totalBytes: progress.totalBytes,
      error: progress.error,
    });
    this.onProgress?.(progress);
  }
}

function resolveDefaultModelsDirectory(): string {
  if (typeof app?.getPath === 'function') {
    return join(app.getPath('userData'), 'models', 'whisper');
  }
  return join(process.cwd(), 'models', 'whisper');
}

function safeUnlink(filePath: string): void {
  try {
    if (existsSync(filePath)) {
      unlinkSync(filePath);
    }
  } catch {
    // Best-effort cleanup
  }
}
