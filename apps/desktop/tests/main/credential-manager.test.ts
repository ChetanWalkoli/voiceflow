import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  CredentialManager,
  type SafeStorageLike,
} from '../../src/main/services/speech/credential-manager.js';

const tempDirs: string[] = [];

function makeKeyPath(): string {
  const dir = mkdtempSync(join(tmpdir(), 'voiceflow-cred-test-'));
  tempDirs.push(dir);
  return join(dir, 'secrets', 'deepgram.enc');
}

function createFakeStorage(available = true): SafeStorageLike {
  return {
    isEncryptionAvailable: () => available,
    encryptString: (plain) => Buffer.from(`enc:${plain}`, 'utf8'),
    decryptString: (buf) => buf.toString('utf8').replace(/^enc:/, ''),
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

describe('CredentialManager', () => {
  it('encrypts, reads, and removes a Deepgram API key without exposing it in status', () => {
    const filePath = makeKeyPath();
    const manager = new CredentialManager({
      filePath,
      storage: createFakeStorage(true),
    });

    expect(manager.getStatus()).toEqual({
      configured: false,
      encryptionAvailable: true,
    });

    const saved = manager.saveApiKey('dg_test_key_1234567890');
    expect(saved).toEqual({ configured: true, encryptionAvailable: true });
    expect(manager.getApiKey()).toBe('dg_test_key_1234567890');

    const removed = manager.removeApiKey();
    expect(removed).toEqual({ configured: false, encryptionAvailable: true });
    expect(manager.getApiKey()).toBeNull();
  });

  it('refuses to store plaintext when OS encryption is unavailable', () => {
    const filePath = makeKeyPath();
    const manager = new CredentialManager({
      filePath,
      storage: createFakeStorage(false),
    });

    expect(() => manager.saveApiKey('dg_test_key_1234567890')).toThrow(
      /plaintext/i,
    );
    expect(existsSync(filePath)).toBe(false);
  });

  it('rejects overly short keys', () => {
    const manager = new CredentialManager({
      filePath: makeKeyPath(),
      storage: createFakeStorage(true),
    });

    expect(() => manager.saveApiKey('short')).toThrow();
  });
});
