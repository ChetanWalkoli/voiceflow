import { isValidElectronAccelerator } from '@voiceflow/shared-schemas';

const MODIFIER_KEYS = new Set(['Control', 'Shift', 'Alt', 'Meta', 'OS', 'AltGraph']);

function normalizeKeyFromEvent(event: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) {
    return null;
  }

  if (event.code === 'Space' || event.key === ' ') {
    return 'Space';
  }

  if (event.code.startsWith('Key') && event.code.length === 4) {
    return event.code.slice(3).toUpperCase();
  }

  if (event.code.startsWith('Digit') && event.code.length === 6) {
    return event.code.slice(5);
  }

  if (/^F([1-9]|1[0-9]|2[0-4])$/.test(event.key)) {
    return event.key;
  }

  switch (event.key) {
    case 'ArrowUp':
      return 'Up';
    case 'ArrowDown':
      return 'Down';
    case 'ArrowLeft':
      return 'Left';
    case 'ArrowRight':
      return 'Right';
    case 'Escape':
      return 'Escape';
    case 'Enter':
      return 'Enter';
    case 'Tab':
      return 'Tab';
    case 'Backspace':
      return 'Backspace';
    case 'Delete':
      return 'Delete';
    case 'Insert':
      return 'Insert';
    case 'Home':
      return 'Home';
    case 'End':
      return 'End';
    case 'PageUp':
      return 'PageUp';
    case 'PageDown':
      return 'PageDown';
    case '+':
      return 'Plus';
    default:
      return event.key.length === 1 ? event.key.toUpperCase() : null;
  }
}

export function keyboardEventToAccelerator(event: KeyboardEvent): string | null {
  const key = normalizeKeyFromEvent(event);
  if (!key) {
    return null;
  }

  const modifiers: string[] = [];
  if (event.ctrlKey || event.metaKey) {
    modifiers.push('CommandOrControl');
  }
  if (event.altKey) {
    modifiers.push('Alt');
  }
  if (event.shiftKey) {
    modifiers.push('Shift');
  }

  if (modifiers.length === 0) {
    return null;
  }

  const accelerator = [...modifiers, key].join('+');
  return isValidElectronAccelerator(accelerator) ? accelerator : null;
}

export function formatAcceleratorForDisplay(accelerator: string): string {
  return accelerator
    .split('+')
    .map((part) => {
      switch (part) {
        case 'CommandOrControl':
        case 'CmdOrCtrl':
        case 'Control':
          return 'Ctrl';
        case 'Command':
        case 'Cmd':
          return 'Cmd';
        case 'Option':
          return 'Alt';
        default:
          return part;
      }
    })
    .join(' + ');
}
