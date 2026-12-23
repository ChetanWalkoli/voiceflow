import { app } from 'electron';
import { APP_CONFIG } from '@voiceflow/config/constants';
import type { AppInfo, AppStatus, PingResponse } from '@voiceflow/shared-types';
import {
  AppInfoSchema,
  AppStatusSchema,
  PingRequestSchema,
  PingResponseSchema,
} from '@voiceflow/shared-schemas';

export function getAppInfo(): AppInfo {
  const payload: AppInfo = {
    name: APP_CONFIG.name,
    version: app.getVersion(),
    platform: process.platform,
    arch: process.arch,
    electronVersion: process.versions.electron,
    chromeVersion: process.versions.chrome,
    nodeVersion: process.versions.node,
  };

  return AppInfoSchema.parse(payload);
}

export function getAppStatus(): AppStatus {
  const mode: AppStatus['mode'] =
    process.env.NODE_ENV === 'production'
      ? 'production'
      : process.env.NODE_ENV === 'test'
        ? 'test'
        : 'development';

  const payload: AppStatus = {
    ready: true,
    phase: APP_CONFIG.phase,
    mode,
    uptimeSeconds: Math.round(process.uptime() * 10) / 10,
  };

  return AppStatusSchema.parse(payload);
}

export function handlePing(rawInput: unknown): PingResponse {
  const parsed = PingRequestSchema.parse(rawInput);

  const response: PingResponse = {
    ok: true,
    echo: parsed.message,
    timestamp: new Date().toISOString(),
  };

  return PingResponseSchema.parse(response);
}
