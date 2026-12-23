import { z } from 'zod';

const MODIFIER_TOKENS = new Set([
  'CommandOrControl',
  'CmdOrCtrl',
  'Control',
  'Ctrl',
  'Command',
  'Cmd',
  'Alt',
  'Option',
  'AltGr',
  'Shift',
  'Super',
  'Meta',
]);

const NAMED_KEYS = new Set([
  'Space',
  'Tab',
  'Enter',
  'Return',
  'Escape',
  'Esc',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'Up',
  'Down',
  'Left',
  'Right',
  'Plus',
  'Capslock',
  'Numlock',
  'Scrolllock',
]);

const FUNCTION_KEY_REGEX = /^F([1-9]|1[0-9]|2[0-4])$/;
const ALPHANUMERIC_KEY_REGEX = /^[A-Z0-9]$/;
const SYMBOL_KEY_REGEX = /^[[\]\\;',./`\-=]$/;

function isValidKeyToken(token: string): boolean {
  return (
    ALPHANUMERIC_KEY_REGEX.test(token) ||
    FUNCTION_KEY_REGEX.test(token) ||
    NAMED_KEYS.has(token) ||
    SYMBOL_KEY_REGEX.test(token)
  );
}

/**
 * Validates that a string is a supported Electron globalShortcut accelerator
 * containing at least one modifier key and exactly one primary key.
 */
export function isValidElectronAccelerator(accelerator: string): boolean {
  const trimmed = accelerator.trim();
  if (trimmed.length === 0 || trimmed !== accelerator) {
    return false;
  }

  const parts = trimmed.split('+');
  if (parts.length < 2) {
    return false;
  }

  const seenModifiers = new Set<string>();
  let keyCount = 0;

  for (const part of parts) {
    if (part.length === 0) {
      return false;
    }

    if (MODIFIER_TOKENS.has(part)) {
      if (seenModifiers.has(part)) {
        return false;
      }
      seenModifiers.add(part);
      continue;
    }

    if (isValidKeyToken(part)) {
      keyCount += 1;
      continue;
    }

    return false;
  }

  return seenModifiers.size >= 1 && keyCount === 1;
}

export const AcceleratorSchema = z
  .string()
  .min(3)
  .max(64)
  .refine(isValidElectronAccelerator, {
    message:
      'Accelerator must include at least one modifier key and one valid key (e.g. CommandOrControl+Shift+Space).',
  });

export const ShortcutStateSchema = z.enum(['active', 'disabled', 'conflict', 'invalid']);

export const ShortcutStatusSchema = z.object({
  enabled: z.boolean(),
  configuredAccelerator: z.string().min(1),
  activeAccelerator: z.string().min(1).nullable(),
  state: ShortcutStateSchema,
  error: z.string().min(1).nullable(),
});

export const UpdateShortcutRequestSchema = z
  .object({
    enabled: z.boolean().optional(),
    accelerator: AcceleratorSchema.optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one shortcut property must be provided.',
  });
