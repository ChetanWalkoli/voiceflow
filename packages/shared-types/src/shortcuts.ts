import type { AppSettings } from './settings.js';

export type ShortcutState = 'active' | 'disabled' | 'conflict' | 'invalid';

export interface ShortcutStatus {
  readonly enabled: boolean;
  readonly configuredAccelerator: string;
  readonly activeAccelerator: string | null;
  readonly state: ShortcutState;
  readonly error: string | null;
}

export interface UpdateShortcutRequest {
  readonly enabled?: boolean | undefined;
  readonly accelerator?: string | undefined;
}

export interface UpdateShortcutResult {
  readonly ok: boolean;
  readonly status: ShortcutStatus;
  readonly settings: AppSettings;
}
