import { describe, expect, it } from 'vitest';
import {
  AcceleratorSchema,
  isValidElectronAccelerator,
  UpdateShortcutRequestSchema,
} from '../src/shortcuts.js';

describe('@voiceflow/shared-schemas shortcuts', () => {
  it('accepts valid Electron accelerators', () => {
    expect(isValidElectronAccelerator('CommandOrControl+Shift+Space')).toBe(true);
    expect(isValidElectronAccelerator('Control+Alt+V')).toBe(true);
    expect(isValidElectronAccelerator('Alt+F9')).toBe(true);
    expect(AcceleratorSchema.safeParse('CommandOrControl+Shift+K').success).toBe(true);
  });

  it('rejects empty, modifier-only, duplicate-modifier, and unsupported accelerators', () => {
    expect(isValidElectronAccelerator('')).toBe(false);
    expect(isValidElectronAccelerator('Shift')).toBe(false);
    expect(isValidElectronAccelerator('Control+Shift')).toBe(false);
    expect(isValidElectronAccelerator('Shift+Shift+A')).toBe(false);
    expect(isValidElectronAccelerator('Control+UnknownKey')).toBe(false);
    expect(isValidElectronAccelerator(' CommandOrControl+Shift+Space ')).toBe(false);
  });

  it('validates UpdateShortcutRequest strictly', () => {
    expect(UpdateShortcutRequestSchema.safeParse({}).success).toBe(false);
    expect(
      UpdateShortcutRequestSchema.safeParse({ enabled: false }).success,
    ).toBe(true);
    expect(
      UpdateShortcutRequestSchema.safeParse({ accelerator: 'Control+Alt+Space' })
        .success,
    ).toBe(true);
    expect(
      UpdateShortcutRequestSchema.safeParse({ extra: true }).success,
    ).toBe(false);
  });
});
