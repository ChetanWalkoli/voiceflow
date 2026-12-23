import { describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({
  app: {
    getVersion: () => '0.1.0',
  },
}));

import { getAppInfo, getAppStatus, handlePing } from '../../src/main/ipc/app-handlers.js';

describe('Main-process IPC handlers', () => {
  it('returns validated app info', () => {
    const originalVersions = process.versions;
    Object.defineProperty(process, 'versions', {
      value: {
        ...originalVersions,
        electron: '45.8.2',
        chrome: '134.0.0',
      },
      configurable: true,
    });

    try {
      const info = getAppInfo();

      expect(info.name).toBe('Voiceflow AI');
      expect(info.version).toBe('0.1.0');
      expect(info.platform.length).toBeGreaterThan(0);
      expect(info.electronVersion).toBe('45.8.2');
      expect(info.chromeVersion).toBe('134.0.0');
    } finally {
      Object.defineProperty(process, 'versions', {
        value: originalVersions,
        configurable: true,
      });
    }
  });

  it('returns validated app status', () => {
    const status = getAppStatus();

    expect(status.ready).toBe(true);
    expect(status.phase).toContain('Phase 0');
    expect(status.uptimeSeconds).toBeGreaterThanOrEqual(0);
  });

  it('echoes valid ping messages', () => {
    const response = handlePing({ message: 'health-check' });

    expect(response.ok).toBe(true);
    expect(response.echo).toBe('health-check');
    expect(typeof response.timestamp).toBe('string');
  });

  it('rejects malformed ping payloads with Zod', () => {
    expect(() => handlePing({ message: '' })).toThrow();
    expect(() => handlePing({})).toThrow();
  });
});
