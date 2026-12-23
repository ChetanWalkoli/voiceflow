import type { ShortcutStatus } from '@voiceflow/shared-types';

export interface GlobalShortcutLike {
  register: (accelerator: string, callback: () => void) => boolean;
  unregister: (accelerator: string) => void;
  isRegistered: (accelerator: string) => boolean;
}

export interface ShortcutConfig {
  readonly enabled: boolean;
  readonly accelerator: string;
}

export interface ShortcutUpdateOutcome {
  readonly ok: boolean;
  readonly status: ShortcutStatus;
}

export interface ShortcutManagerOptions {
  readonly onActivate: () => void;
  readonly globalShortcutApi?: GlobalShortcutLike;
}
