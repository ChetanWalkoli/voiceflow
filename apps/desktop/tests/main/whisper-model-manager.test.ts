import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isValidGgmlModelFile,
  isValidSha256Hex,
  resolveWhisperBinaryPath,
  WHISPER_MODEL_CATALOG,
  WhisperModelManager,
  type WhisperModelSpec,
} from '../../src/main/services/speech/whisper/whisper-model-manager.js';

function createFakeGgmlBytes(size = 2048, fill = 0x11): Buffer {
  const buf = Buffer.alloc(size, fill);
  buf.writeUInt32LE(0x67676d6c, 0); // 'lmgg' magic
  return buf;
}

function sha256Hex(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

function makeStreamResponse(payload: Buffer, status = 200): Response {
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new Uint8Array(payload));
      controller.close();
    },
  });
  return new Response(stream, {
    status,
    headers: { 'content-length': String(payload.byteLength) },
  });
}

describe('WhisperModelManager', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'voiceflow-whisper-models-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('pins valid 64-char SHA-256 checksums for every catalog model', () => {
    expect(WHISPER_MODEL_CATALOG.length).toBeGreaterThanOrEqual(3);
    for (const model of WHISPER_MODEL_CATALOG) {
      expect(isValidSha256Hex(model.expectedSha256)).toBe(true);
      expect(model.approxBytes).toBeGreaterThan(1024 * 1024);
    }
  });

  it('validates GGML header magic bytes and rejects corrupt files', () => {
    const validPath = join(tempDir, 'valid.bin');
    const badPath = join(tempDir, 'bad.bin');
    writeFileSync(validPath, createFakeGgmlBytes(2048));
    writeFileSync(badPath, Buffer.alloc(2048, 0xaa));

    expect(isValidGgmlModelFile(validPath, 1024)).toBe(true);
    expect(isValidGgmlModelFile(badPath, 1024)).toBe(false);
    expect(isValidGgmlModelFile(join(tempDir, 'missing.bin'), 1024)).toBe(false);
  });

  it('downloads, verifies SHA-256, atomically installs, tracks progress, and deletes a model', async () => {
    const payload = createFakeGgmlBytes(2048);
    const catalog: WhisperModelSpec[] = [
      {
        id: 'tiny',
        name: 'Test Tiny',
        fileName: 'ggml-tiny.bin',
        sizeLabel: '2 KB',
        approxBytes: payload.byteLength,
        multilingual: true,
        downloadUrl: 'https://example.test/ggml-tiny.bin',
        expectedSha256: sha256Hex(payload),
      },
    ];
    const onProgress = vi.fn();
    const fetchImpl = vi.fn(async () => makeStreamResponse(payload)) as unknown as typeof fetch;

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
      catalog,
      onProgress,
    });

    expect(manager.isModelInstalled('tiny')).toBe(false);
    await manager.downloadModel('tiny');
    expect(manager.isModelInstalled('tiny')).toBe(true);
    expect(await manager.verifyModelIntegrity('tiny')).toBe(true);
    expect(existsSync(join(tempDir, 'ggml-tiny.bin.part'))).toBe(false);
    expect(onProgress).toHaveBeenCalled();

    const deletedStatus = manager.deleteModel('tiny');
    expect(deletedStatus.models.find((m) => m.id === 'tiny')?.state).toBe('not-installed');
    expect(manager.isModelInstalled('tiny')).toBe(false);
  });

  it('rejects checksum mismatches and cleans up .part file', async () => {
    const expectedPayload = createFakeGgmlBytes(2048, 0x11);
    const tamperedPayload = createFakeGgmlBytes(2048, 0x22);
    const catalog: WhisperModelSpec[] = [
      {
        id: 'tiny',
        name: 'Test Tiny',
        fileName: 'ggml-tiny.bin',
        sizeLabel: '2 KB',
        approxBytes: expectedPayload.byteLength,
        multilingual: true,
        downloadUrl: 'https://example.test/ggml-tiny.bin',
        expectedSha256: sha256Hex(expectedPayload),
      },
    ];
    const fetchImpl = vi.fn(async () =>
      makeStreamResponse(tamperedPayload),
    ) as unknown as typeof fetch;

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
      catalog,
    });

    const status = await manager.downloadModel('tiny');
    const tiny = status.models.find((m) => m.id === 'tiny');
    expect(tiny?.state).toBe('error');
    expect(tiny?.error).toMatch(/SHA-256/i);
    expect(manager.isModelInstalled('tiny')).toBe(false);
    expect(existsSync(join(tempDir, 'ggml-tiny.bin'))).toBe(false);
    expect(existsSync(join(tempDir, 'ggml-tiny.bin.part'))).toBe(false);
  });

  it('rejects truncated downloads and cleans up .part file', async () => {
    const fullPayload = createFakeGgmlBytes(2048);
    const truncated = fullPayload.subarray(0, 512);
    const catalog: WhisperModelSpec[] = [
      {
        id: 'tiny',
        name: 'Test Tiny',
        fileName: 'ggml-tiny.bin',
        sizeLabel: '2 KB',
        approxBytes: fullPayload.byteLength,
        multilingual: true,
        downloadUrl: 'https://example.test/ggml-tiny.bin',
        expectedSha256: sha256Hex(fullPayload),
      },
    ];
    const fetchImpl = vi.fn(async () => makeStreamResponse(truncated)) as unknown as typeof fetch;

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
      catalog,
    });

    const status = await manager.downloadModel('tiny');
    expect(status.models.find((m) => m.id === 'tiny')?.state).toBe('error');
    expect(existsSync(join(tempDir, 'ggml-tiny.bin'))).toBe(false);
    expect(existsSync(join(tempDir, 'ggml-tiny.bin.part'))).toBe(false);
  });

  it('blocks downloads when manifest checksum is missing', async () => {
    const catalog: WhisperModelSpec[] = [
      {
        id: 'tiny',
        name: 'Test Tiny',
        fileName: 'ggml-tiny.bin',
        sizeLabel: '2 KB',
        approxBytes: 2048,
        multilingual: true,
        downloadUrl: 'https://example.test/ggml-tiny.bin',
        expectedSha256: null,
      },
    ];
    const fetchImpl = vi.fn() as unknown as typeof fetch;

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
      catalog,
    });

    const status = await manager.downloadModel('tiny');
    const tiny = status.models.find((m) => m.id === 'tiny');
    expect(tiny?.state).toBe('error');
    expect(tiny?.error).toMatch(/checksum/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('rejects existing corrupted model during integrity verification', async () => {
    const expectedPayload = createFakeGgmlBytes(2048, 0x11);
    const corruptedPayload = createFakeGgmlBytes(2048, 0x99);
    const catalog: WhisperModelSpec[] = [
      {
        id: 'tiny',
        name: 'Test Tiny',
        fileName: 'ggml-tiny.bin',
        sizeLabel: '2 KB',
        approxBytes: expectedPayload.byteLength,
        multilingual: true,
        downloadUrl: 'https://example.test/ggml-tiny.bin',
        expectedSha256: sha256Hex(expectedPayload),
      },
    ];
    writeFileSync(join(tempDir, 'ggml-tiny.bin'), corruptedPayload);

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      minModelBytes: 1024,
      catalog,
    });

    expect(await manager.verifyModelIntegrity('tiny')).toBe(false);
  });

  it('cleans up partial files on interrupted HTTP failure or abort', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 503 })) as unknown as typeof fetch;
    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
    });

    const status = await manager.downloadModel('base');
    expect(status.models.find((m) => m.id === 'base')?.state).toBe('error');
    expect(manager.isModelInstalled('base')).toBe(false);
    expect(existsSync(join(tempDir, 'ggml-base.bin.part'))).toBe(false);
  });

  it('resolves whisper-cli.exe from packaged resourcesPath first without PATH fallback', () => {
    const resourcesDir = join(tempDir, 'resources');
    const appDir = join(tempDir, 'app');
    const userDataDir = join(tempDir, 'userData');
    const packagedExe = join(resourcesDir, 'bin', 'whisper', 'whisper-cli.exe');
    const devExe = join(appDir, 'resources', 'bin', 'whisper', 'whisper-cli.exe');
    const userExe = join(userDataDir, 'bin', 'whisper', 'whisper-cli.exe');

    mkdirSync(join(resourcesDir, 'bin', 'whisper'), { recursive: true });
    mkdirSync(join(appDir, 'resources', 'bin', 'whisper'), { recursive: true });
    mkdirSync(join(userDataDir, 'bin', 'whisper'), { recursive: true });
    writeFileSync(packagedExe, 'pkg');
    writeFileSync(devExe, 'dev');
    writeFileSync(userExe, 'usr');

    expect(
      resolveWhisperBinaryPath({
        isPackaged: true,
        resourcesPath: resourcesDir,
        appPath: appDir,
        userDataPath: userDataDir,
      }),
    ).toBe(packagedExe);

    expect(
      resolveWhisperBinaryPath({
        isPackaged: false,
        resourcesPath: resourcesDir,
        appPath: appDir,
        userDataPath: userDataDir,
      }),
    ).toBe(devExe);

    expect(
      resolveWhisperBinaryPath({
        isPackaged: true,
        resourcesPath: join(tempDir, 'missing-resources'),
        appPath: appDir,
        userDataPath: join(tempDir, 'missing-userdata'),
      }),
    ).toBeNull();
  });
});
