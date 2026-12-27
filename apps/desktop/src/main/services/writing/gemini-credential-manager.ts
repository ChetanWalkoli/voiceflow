import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, safeStorage } from 'electron';
import type { GeminiCredentialStatus } from '@voiceflow/shared-types';
import { GeminiApiKeyInputSchema } from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';
import type { SafeStorageLike } from '../speech/credential-manager.js';

export interface GeminiCredentialManagerOptions {
  readonly filePath?: string;
  readonly storage?: SafeStorageLike;
}

/**
 * Encrypts and stores the user's BYOK Gemini API key exclusively inside
 * Electron's main process using OS-backed `safeStorage` (Windows DPAPI).
 * Stored separately from Deepgram at `<userData>/secrets/gemini.enc`.
 *
 * Never stores plaintext credentials, never logs API keys, and never includes
 * key material in status objects or thrown errors.
 */
export class GeminiCredentialManager {
  private readonly storage: SafeStorageLike;
  private readonly filePathOverride: string | undefined;

  constructor(options: GeminiCredentialManagerOptions = {}) {
    this.storage = options.storage ?? safeStorage;
    this.filePathOverride = options.filePath;
  }

  private getFilePath(): string {
    return (
      this.filePathOverride ?? join(app.getPath('userData'), 'secrets', 'gemini.enc')
    );
  }

  isEncryptionAvailable(): boolean {
    try {
      return this.storage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  hasApiKey(): boolean {
    try {
      return existsSync(this.getFilePath());
    } catch {
      return false;
    }
  }

  getStatus(): GeminiCredentialStatus {
    const encryptionAvailable = this.isEncryptionAvailable();
    const configured = this.hasApiKey();
    const decryptable = configured && encryptionAvailable ? this.getApiKey() !== null : false;
    return { configured, encryptionAvailable, decryptable };
  }

  saveApiKey(rawKey: string): GeminiCredentialStatus {
    const parsed = GeminiApiKeyInputSchema.safeParse(rawKey);
    if (!parsed.success) {
      throw new Error('Gemini API key format is invalid.');
    }

    if (!this.isEncryptionAvailable()) {
      throw new Error(
        'Secure OS credential encryption is unavailable. Refusing to save Gemini API key in plaintext.',
      );
    }

    const targetPath = this.getFilePath();
    let encrypted: Buffer;
    try {
      encrypted = this.storage.encryptString(parsed.data);
    } catch {
      logger.error('Failed to encrypt Gemini API key');
      throw new Error('Failed to encrypt Gemini API key.');
    }

    try {
      mkdirSync(dirname(targetPath), { recursive: true, mode: 0o700 });
      writeFileSync(targetPath, encrypted, { mode: 0o600 });
      logger.info('Gemini API key encrypted and stored securely');
    } catch {
      logger.error('Failed to persist encrypted Gemini API key');
      throw new Error('Failed to store encrypted Gemini API key.');
    }

    return this.getStatus();
  }

  getApiKey(): string | null {
    const targetPath = this.getFilePath();
    if (!existsSync(targetPath)) {
      return null;
    }

    if (!this.isEncryptionAvailable()) {
      logger.warn('safeStorage unavailable while reading Gemini credential');
      return null;
    }

    try {
      const encrypted = readFileSync(targetPath);
      if (encrypted.byteLength === 0) {
        logger.warn('Stored Gemini credential file is empty');
        return null;
      }
      const plain = this.storage.decryptString(encrypted).trim();
      return plain.length > 0 ? plain : null;
    } catch {
      logger.error('Failed to decrypt stored Gemini API key');
      return null;
    }
  }

  removeApiKey(): GeminiCredentialStatus {
    const targetPath = this.getFilePath();
    try {
      if (existsSync(targetPath)) {
        rmSync(targetPath, { force: true });
        logger.info('Stored Gemini API key removed');
      }
    } catch {
      logger.error('Failed to remove stored Gemini API key');
      throw new Error('Failed to remove stored Gemini API key.');
    }

    return this.getStatus();
  }
}
