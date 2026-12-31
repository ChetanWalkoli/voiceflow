import { createHash, timingSafeEqual } from 'node:crypto';
import {
  closeSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  openSync,
  readSync,
  renameSync,
  statSync,
  unlinkSync,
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
  /**
   * Verified 64-character lowercase SHA-256 hex digest from the official
   * Hugging Face LFS manifest for ggerganov/whisper.cpp.
   * Downloads and activation are rejected if this digest is absent or invalid.
   */
  readonly expectedSha256: string | null;
}

/**
 * Official GGML models published by ggerganov/whisper.cpp on Hugging Face.
 * SHA-256 digests sourced from the Hugging Face LFS API:
 *   https://huggingface.co/api/models/ggerganov/whisper.cpp/tree/main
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
    expectedSha256:
      'be07e048e1e599ad46341c8d2a135645097a538221678b7acdd1b1919c6e1b21',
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
    expectedSha256:
      '60ed5bc3dd14eea856493d334349b405782ddcaf0028d4b5df4088345fba2efe',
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
    expectedSha256:
      '1be3a9b2063867b937e64e2ec7483364a79917e157fa98c5d94b5c1fffea987b',
  },
];

const GGML_MAGIC = 0x67676d6c; // 'lmgg' in little-endian
const MIN_MODEL_BYTES = 1024 * 1024; // 1 MB sanity floor
const SHA256_HEX_REGEX = /^[0-9a-f]{64}$/i;

export function isValidSha256Hex(value: string | null | undefined): value is string {
  return typeof value === 'string' && SHA256_HEX_REGEX.test(value);
}

export function sha256DigestsEqual(actual: string, expected: string): boolean {
  if (!isValidSha256Hex(actual) || !isValidSha256Hex(expected)) {
    return false;
  }
  const actualBuf = Buffer.from(actual.toLowerCase(), 'hex');
  const expectedBuf = Buffer.from(expected.toLowerCase(), 'hex');
  return (
    actualBuf.length === expectedBuf.length &&
    timingSafeEqual(actualBuf, expectedBuf)
  );
}

export async function computeFileSha256(filePath: string): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const hash = createHash('sha256');
    const stream = createReadStream(filePath);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', (err) => reject(err));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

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

export interface ResolveWhisperBinaryOptions {
  readonly isPackaged: boolean;
  readonly resourcesPath: string;
  readonly appPath: string;
  readonly userDataPath: string;
}

/**
 * Resolves the Voiceflow-owned whisper-cli.exe without falling back to PATH.
 * In packaged builds, prefers process.resourcesPath/bin/whisper/whisper-cli.exe.
 * In development, prefers <appPath>/resources/bin/whisper/whisper-cli.exe.
 */
export function resolveWhisperBinaryPath(
  options: ResolveWhisperBinaryOptions,
): string | null {
  const candidates: string[] = [];

  if (options.isPackaged) {
    if (options.resourcesPath) {
      candidates.push(join(options.resourcesPath, 'bin', 'whisper', 'whisper-cli.exe'));
    }
  } else {
    if (options.appPath) {
      candidates.push(join(options.appPath, 'resources', 'bin', 'whisper', 'whisper-cli.exe'));
    }
    if (options.resourcesPath) {
      candidates.push(join(options.resourcesPath, 'bin', 'whisper', 'whisper-cli.exe'));
    }
  }

  if (options.userDataPath) {
    candidates.push(join(options.userDataPath, 'bin', 'whisper', 'whisper-cli.exe'));
  }

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

export interface WhisperModelManagerOptions {
  readonly modelsDirectory?: string;
  readonly getBinaryPath?: () => string | null;
  readonly fetchImpl?: typeof fetch;
  readonly minModelBytes?: number;
  readonly catalog?: readonly WhisperModelSpec[];
  readonly onProgress?: (progress: WhisperDownloadProgress) => void;
}

interface VerifiedModelStamp {
  readonly size: number;
  readonly mtimeMs: number;
  readonly sha256: string;
}

/**
 * Manages official whisper.cpp GGML model availability, explicit user-initiated
 * downloads with real progress reporting, cancellation, SHA-256 integrity
 * verification, atomic `.part` installation, and safe deletion.
 */
export class WhisperModelManager {
  private readonly modelsDirectory: string;
  private readonly getBinaryPath: () => string | null;
  private readonly fetchImpl: typeof fetch;
  private readonly minModelBytes: number;
  private readonly catalog: readonly WhisperModelSpec[];
  private onProgress: ((progress: WhisperDownloadProgress) => void) | undefined;
  private readonly activeDownloads = new Map<WhisperModelId, AbortController>();
  private readonly verifiedStamps = new Map<WhisperModelId, VerifiedModelStamp>();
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
    this.catalog = options.catalog ?? WHISPER_MODEL_CATALOG;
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
    const spec = this.catalog.find((item) => item.id === modelId);
    if (!spec || !isValidSha256Hex(spec.expectedSha256)) {
      return false;
    }
    const filePath = join(this.modelsDirectory, spec.fileName);
    return existsSync(filePath) && isValidGgmlModelFile(filePath, this.minModelBytes);
  }

  /**
   * Verifies that an installed model file exists, passes GGML header sanity checks,
   * and matches the pinned SHA-256 digest in the catalog.
   * Caches the verified (size, mtimeMs, sha256) stamp in memory to avoid re-hashing
   * unchanged multi-hundred-MB model files on every transcription session.
   */
  async verifyModelIntegrity(modelId: WhisperModelId): Promise<boolean> {
    const spec = this.catalog.find((item) => item.id === modelId);
    if (!spec || !isValidSha256Hex(spec.expectedSha256)) {
      return false;
    }

    const filePath = join(this.modelsDirectory, spec.fileName);
    if (!existsSync(filePath) || !isValidGgmlModelFile(filePath, this.minModelBytes)) {
      this.verifiedStamps.delete(modelId);
      return false;
    }

    let stats;
    try {
      stats = statSync(filePath);
    } catch {
      this.verifiedStamps.delete(modelId);
      return false;
    }

    const cached = this.verifiedStamps.get(modelId);
    if (
      cached &&
      cached.size === stats.size &&
      cached.mtimeMs === stats.mtimeMs &&
      sha256DigestsEqual(cached.sha256, spec.expectedSha256)
    ) {
      return true;
    }

    try {
      const actualSha256 = await computeFileSha256(filePath);
      if (!sha256DigestsEqual(actualSha256, spec.expectedSha256)) {
        this.verifiedStamps.delete(modelId);
        logger.warn(
          { modelId, filePath },
          'Existing Whisper model failed SHA-256 verification',
        );
        return false;
      }

      this.verifiedStamps.set(modelId, {
        size: stats.size,
        mtimeMs: stats.mtimeMs,
        sha256: actualSha256,
      });
      return true;
    } catch (error) {
      this.verifiedStamps.delete(modelId);
      logger.warn({ err: error, modelId }, 'Unable to compute Whisper model checksum');
      return false;
    }
  }

  getStatus(): WhisperRuntimeStatus {
    const binaryPath = this.getBinaryPath();
    const models: WhisperModelInfo[] = this.catalog.map((spec) => {
      const active = this.downloadStates.get(spec.id);
      const filePath = join(this.modelsDirectory, spec.fileName);
      const hasTrustedChecksum = isValidSha256Hex(spec.expectedSha256);
      const installed =
        hasTrustedChecksum &&
        existsSync(filePath) &&
        isValidGgmlModelFile(filePath, this.minModelBytes);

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

    if (!isValidSha256Hex(spec.expectedSha256)) {
      const message = `Model "${modelId}" has no trusted SHA-256 checksum and cannot be installed securely.`;
      this.emitProgress({
        modelId,
        state: 'error',
        downloadedBytes: 0,
        totalBytes: spec.approxBytes,
        error: message,
      });
      logger.warn({ modelId }, 'Blocked Whisper model download without pinned SHA-256');
      return this.getStatus();
    }

    if (this.isModelInstalled(modelId)) {
      const valid = await this.verifyModelIntegrity(modelId);
      if (valid) {
        return this.getStatus();
      }
      // Existing file failed checksum; remove it and allow clean re-download.
      safeUnlink(join(this.modelsDirectory, spec.fileName));
    }

    mkdirSync(this.modelsDirectory, { recursive: true });
    const finalPath = join(this.modelsDirectory, spec.fileName);
    const partPath = `${finalPath}.part`;
    safeUnlink(partPath);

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
      const hash = createHash('sha256');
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
            hash.update(value);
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

      const actualSha256 = hash.digest('hex');
      if (!sha256DigestsEqual(actualSha256, spec.expectedSha256)) {
        safeUnlink(partPath);
        throw new Error('Downloaded model failed SHA-256 integrity verification.');
      }

      renameSync(partPath, finalPath);
      try {
        const stats = statSync(finalPath);
        this.verifiedStamps.set(modelId, {
          size: stats.size,
          mtimeMs: stats.mtimeMs,
          sha256: actualSha256,
        });
      } catch {
        this.verifiedStamps.delete(modelId);
      }

      this.downloadStates.delete(modelId);
      this.emitProgress({
        modelId,
        state: 'installed',
        downloadedBytes,
        totalBytes: downloadedBytes,
        error: null,
      });
      logger.info({ modelId, downloadedBytes }, 'Whisper GGML model verified and installed');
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
    this.verifiedStamps.delete(modelId);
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
    const spec = this.catalog.find((item) => item.id === modelId);
    if (!spec) {
      throw new Error(`Unsupported Whisper model: ${modelId}`);
    }
    return spec;
  }

  private resolveDefaultBinaryPath(): string | null {
    const isPackaged = Boolean(app?.isPackaged);
    const appPath = typeof app?.getAppPath === 'function' ? app.getAppPath() : '';
    const userDataPath =
      typeof app?.getPath === 'function' ? app.getPath('userData') : '';

    return resolveWhisperBinaryPath({
      isPackaged,
      resourcesPath: process.resourcesPath ?? '',
      appPath,
      userDataPath,
    });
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
