import { describe, expect, it } from 'vitest';
import {
  AppInfoSchema,
  AppStatusSchema,
  PingRequestSchema,
  PingResponseSchema,
} from '../src/ipc.js';

describe('@voiceflow/shared-schemas', () => {
  it('validates a correct AppInfo payload', () => {
    const result = AppInfoSchema.safeParse({
      name: 'Voiceflow AI',
      version: '0.1.0',
      platform: 'win32',
      arch: 'x64',
      electronVersion: '45.0.0',
      chromeVersion: '130.0.0',
      nodeVersion: '22.0.0',
    });

    expect(result.success).toBe(true);
  });

  it('rejects AppInfo with missing fields', () => {
    const result = AppInfoSchema.safeParse({ name: 'Voiceflow AI' });
    expect(result.success).toBe(false);
  });

  it('validates AppStatus mode enum', () => {
    const valid = AppStatusSchema.safeParse({
      ready: true,
      phase: 'Phase 0 — Architecture Foundation',
      mode: 'development',
      uptimeSeconds: 12.5,
    });
    const invalid = AppStatusSchema.safeParse({
      ready: true,
      phase: 'Phase 0',
      mode: 'staging',
      uptimeSeconds: -1,
    });

    expect(valid.success).toBe(true);
    expect(invalid.success).toBe(false);
  });

  it('validates PingRequest and rejects empty or oversized messages', () => {
    expect(PingRequestSchema.safeParse({ message: 'hello' }).success).toBe(true);
    expect(PingRequestSchema.safeParse({ message: '' }).success).toBe(false);
    expect(PingRequestSchema.safeParse({ message: 'x'.repeat(201) }).success).toBe(false);
  });

  it('validates PingResponse', () => {
    const result = PingResponseSchema.safeParse({
      ok: true,
      echo: 'hello',
      timestamp: new Date().toISOString(),
    });
    expect(result.success).toBe(true);
  });
});
