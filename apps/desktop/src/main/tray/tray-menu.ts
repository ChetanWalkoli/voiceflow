import type { MenuItemConstructorOptions } from 'electron';

export interface TrayMenuCallbacks {
  readonly isWindowVisible: boolean;
  readonly onOpen: () => void;
  readonly onHide: () => void;
  readonly onShow: () => void;
  readonly onQuit: () => void;
}

/**
 * Builds the system tray context menu reflecting the current main window
 * visibility state.
 */
export function buildTrayMenuTemplate(
  options: TrayMenuCallbacks,
): MenuItemConstructorOptions[] {
  const visibilityItem: MenuItemConstructorOptions = options.isWindowVisible
    ? {
        label: 'Hide Voiceflow AI',
        click: () => options.onHide(),
      }
    : {
        label: 'Show Voiceflow AI',
        click: () => options.onShow(),
      };

  return [
    {
      label: 'Open Voiceflow AI',
      click: () => options.onOpen(),
    },
    visibilityItem,
    { type: 'separator' },
    {
      label: 'Quit Voiceflow AI',
      click: () => options.onQuit(),
    },
  ];
}
