import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { logger } from '../../src/main/services/logger.js';
import type { SafeStorageLike } from '../../src/main/services/speech/credential-manager.js';
import { GeminiCredentialManager } from '../../src/main/services/writing/gemini-credential-manager.js';

const tempDirs: string[] = [];

function makeKeyPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'voiceflow-gemini-cred-test-'));
  tempDirs.push(dir);
  return join(dir, 'secrets', 'gemini.enc');
}

function createFakeStorage(available = true): SafeStorageLike {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plain) => Buffer.from(`dpapi:${plain}`, 'utf8'),
    decryptString: (buf) => {
      const str = buf.toString('utf8');
      if (!str.startsWith('dpapi:')) {
        throw new Error('corrupted ciphertext');
      }
      return str.slice('dpapi:'.length);
    },
  };
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && existsSync(dir)) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('GeminiCredentialManager', () => {
  const sampleKey = 'AIza_mock_gemini_key_1234567890';
  const replacementKey = 'AIza_mock_gemini_key_replacement';

  it('saves, reads, replaces, and removes a Gemini key without exposing it in status', () => {
    const filePath = makeKeyPath();
    const manager = new GeminiCredentialManager({
      filePath,
      storage: createFakeStorage(true),
    });

    expect(manager.getStatus()).toEqual({
      configured: false,
      encryptionAvailable: true,
      decryptable: false,
    });
    expect(manager.hasApiKey()).toBe(false);
    expect(manager.getApiKey()).toBeNull();

    const saved = manager.saveApiKey(sampleKey);
    expect(saved).toEqual({
      configured: true,
      encryptionAvailable: true,
      decryptable: true,
    });
    expect(JSON.stringify(saved)).not.toContain(sampleKey);
    expect(readFileSync(filePath, 'utf8')).not.toBe(sampleKey);
    expect(manager.getApiKey()).toBe(sampleKey);

    manager.saveApiKey(replacementKey);
    expect(manager.getApiKey()).toBe(replacementKey);

    const removed = manager.removeApiKey();
    expect(removed).toEqual({
      configured: false,
      encryptionAvailable: true,
      decryptable: false,
    });
    // Idempotent removal of nonexistent credential
    expect(manager.removeApiKey()).toEqual({
      configured: false,
      encryptionAvailable: true,
      decryptable: false,
    });
  });

  it('refuses plaintext storage when OS encryption is unavailable', () => {
    const filePath = makeKeyPath();
    const manager = new GeminiCredentialManager({
      filePath,
      storage: createFakeStorage(false),
    });

    expect(() => manager.saveApiKey(sampleKey)).toThrow(/plaintext/i);
    expect(existsSync(filePath)).toBe(false);
  });

  it('handles encryption failure, decryption failure, and corrupted files without leaking key', () => {
    const filePath = makeKeyPath();
    const failingEncryptStorage: SafeStorageLike = {
      isEncryptionAvailable: () => true,
      encryptString: vi.fn(() => {
        throw new Error(`encrypt failed for ${sampleKey}`);
      }),
      decryptString: vi.fn(() => ''),
    };
    const encryptManager = new GeminiCredentialManager({
      filePath,
      storage: failingEncryptStorage,
    });

    expect(() => encryptManager.saveApiKey(sampleKey)).toThrow(
      'Failed to encrypt Gemini API key.',
    );
    expect(existsSync(filePath)).toBe(false);

    const manager = new GeminiCredentialManager({
      filePath,
      storage: createFakeStorage(true),
    });
    mkdirSync(dirname(filePath), { recursive: true });
    writeFileSync(filePath, Buffer.from('not-valid-dpapi-bytes'));
    expect(manager.hasApiKey()).toBe(true);
    expect(manager.getApiKey()).toBeNull();
    expect(manager.getStatus()).toEqual({
      configured: true,
      encryptionAvailable: true,
      decryptable: false,
    });
  });

  it('rejects invalid key formats without leaking input', () => {
    const manager = new GeminiCredentialManager({
      filePath: makeKeyPath(),
      storage: createFakeStorage(true),
    });

    expect(() => manager.saveApiKey('short')).toThrow(
      'Gemini API key format is invalid.',
    );
  });

  it('handles empty credential file and filesystem write errors safely without logging key', () => {
    const infoSpy = vi.spyOn(logger, 'info');
    const warnSpy = vi.spyOn(logger, 'warn');
    const errorSpy = vi.spyOn(logger, 'error');

    const emptyFilePath = makeKeyPath();
    mkdirSync(dirname(emptyFilePath), { recursive: true });
    writeFileSync(emptyFilePath, Buffer.alloc(0));

    const emptyManager = new GeminiCredentialManager({
      filePath: emptyFilePath,
      storage: createFakeStorage(true),
    });
    expect(emptyManager.getApiKey()).toBeNull();
    expect(emptyManager.getStatus()).toEqual({
      configured: true,
      encryptionAvailable: true,
      decryptable: false,
    });

    // Pointing filePath to an existing directory forces a real FS write failure
    const dirAsFilePath = makeKeyPath();
    mkdirSync(dirAsFilePath, { recursive: true });
    const fsFailManager = new GeminiCredentialManager({
      filePath: dirAsFilePath,
      storage: createFakeStorage(true),
    });
    expect(() => fsFailManager.saveApiKey(sampleKey)).toThrow(
      'Failed to store encrypted Gemini API key.',
    );

    const allLogArgs = [
      ...infoSpy.mock.calls,
      ...warnSpy.mock.calls,
      ...errorSpy.mock.calls,
    ];
    expect(JSON.stringify(allLogArgs)).not.toContain(sampleKey);

    infoSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });
});
