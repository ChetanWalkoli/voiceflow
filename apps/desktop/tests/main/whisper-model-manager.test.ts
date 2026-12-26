import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  isValidGgmlModelFile,
  WhisperModelManager,
} from '../../src/main/services/speech/whisper/whisper-model-manager.js';

function createFakeGgmlBytes(size = 2048): Buffer {
  const buf = Buffer.alloc(size);
  buf.writeUInt32LE(0x67676d6c, 0); // 'lmgg' magic
  return buf;
}

describe('WhisperModelManager', () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'voiceflow-whisper-models-'));
  });

  afterEach(() => {
    rmSync(tempDir, { recursive: true, force: true });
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

  it('downloads, validates, tracks progress, and deletes a model', async () => {
    const payload = createFakeGgmlBytes(2048);
    const onProgress = vi.fn();
    const fetchImpl = vi.fn(async () => {
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new Uint8Array(payload));
          controller.close();
        },
      });
      return new Response(stream, {
        status: 200,
        headers: { 'content-length': String(payload.byteLength) },
      });
    }) as unknown as typeof fetch;

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
      onProgress,
    });

    expect(manager.isModelInstalled('tiny')).toBe(false);
    await manager.downloadModel('tiny');
    expect(manager.isModelInstalled('tiny')).toBe(true);
    expect(onProgress).toHaveBeenCalled();

    const deletedStatus = manager.deleteModel('tiny');
    expect(deletedStatus.models.find((m) => m.id === 'tiny')?.state).toBe(
      'not-installed',
    );
    expect(manager.isModelInstalled('tiny')).toBe(false);
  });

  it('reports download failure cleanly and removes partial files', async () => {
    const fetchImpl = vi.fn(async () => new Response(null, { status: 503 })) as unknown as typeof fetch;

    const manager = new WhisperModelManager({
      modelsDirectory: tempDir,
      getBinaryPath: () => null,
      fetchImpl,
      minModelBytes: 1024,
    });

    const status = await manager.downloadModel('base');
    const baseModel = status.models.find((m) => m.id === 'base');
    expect(baseModel?.state).toBe('error');
    expect(manager.isModelInstalled('base')).toBe(false);
  });
});
