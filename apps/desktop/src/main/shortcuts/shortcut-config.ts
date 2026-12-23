import { DEFAULT_ACTIVATION_SHORTCUT } from '@voiceflow/shared-types';

export const SHORTCUT_DEFAULTS = {
  enabled: true,
  accelerator: DEFAULT_ACTIVATION_SHORTCUT,
} as const;

export const SHORTCUT_MESSAGES = {
  conflict:
    'This shortcut is unavailable. Another application may already be using it. Try a different combination.',
  invalid:
    'Invalid shortcut format. Use at least one modifier key and one valid key (for example, Ctrl+Shift+Space).',
  registrationError:
    'Unable to register this global shortcut right now. Try a different combination.',
} as const;
