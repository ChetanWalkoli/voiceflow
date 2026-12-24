import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app, safeStorage } from 'electron';
import type { DeepgramCredentialStatus } from '@voiceflow/shared-types';
import { ApiKeyInputSchema } from '@voiceflow/shared-schemas';
import { logger } from '../logger.js';

export interface SafeStorageLike {
  isEncryptionAvailable: () => boolean;
  encryptString: (plainText: string) => Buffer;
  decryptString: (encrypted: Buffer) => string;
}

export interface CredentialManagerOptions {
  readonly filePath?: string;
  readonly storage?: SafeStorageLike;
}

/**
 * Encrypts and stores the user's BYOK Deepgram API key exclusively inside
 * Electron's main process using OS-backed `safeStorage` (Windows DPAPI).
 * Never stores plaintext credentials and never returns raw keys to the renderer.
 */
export class CredentialManager {
  private readonly storage: SafeStorageLike;
  private readonly filePathOverride: string | undefined;

  constructor(options: CredentialManagerOptions = {}) {
    this.storage = options.storage ?? safeStorage;
    this.filePathOverride = options.filePath;
  }

  private getFilePath(): string {
    return (
      this.filePathOverride ?? join(app.getPath('userData'), 'secrets', 'deepgram.enc')
    );
  }

  isEncryptionAvailable(): boolean {
    try {
      return this.storage.isEncryptionAvailable();
    } catch {
      return false;
    }
  }

  getStatus(): DeepgramCredentialStatus {
    const encryptionAvailable = this.isEncryptionAvailable();
    const configured = existsSync(this.getFilePath());
    return { configured, encryptionAvailable };
  }

  saveApiKey(rawKey: string): DeepgramCredentialStatus {
    const apiKey = ApiKeyInputSchema.parse(rawKey);

    if (!this.isEncryptionAvailable()) {
      throw new Error(
        'Secure OS credential encryption is unavailable. Refusing to save API key in plaintext.',
      );
    }

    const targetPath = this.getFilePath();
    mkdirSync(dirname(targetPath), { recursive: true, mode: 0o700 });

    const encrypted = this.storage.encryptString(apiKey);
    writeFileSync(targetPath, encrypted, { mode: 0o600 });
    logger.info('Deepgram API key encrypted and stored securely');

    return this.getStatus();
  }

  getApiKey(): string | null {
    const targetPath = this.getFilePath();
    if (!existsSync(targetPath)) {
      return null;
    }

    if (!this.isEncryptionAvailable()) {
      logger.warn('safeStorage unavailable while reading Deepgram credential');
      return null;
    }

    try {
      const encrypted = readFileSync(targetPath);
      const plain = this.storage.decryptString(encrypted).trim();
      return plain.length > 0 ? plain : null;
    } catch (error) {
      logger.error({ err: error }, 'Failed to decrypt stored Deepgram API key');
      return null;
    }
  }

  removeApiKey(): DeepgramCredentialStatus {
    const targetPath = this.getFilePath();
    if (existsSync(targetPath)) {
      rmSync(targetPath, { force: true });
      logger.info('Stored Deepgram API key removed');
    }

    return this.getStatus();
  }
}
