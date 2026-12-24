import type { MenuItemConstructorOptions } from 'electron';

export interface TrayMenuCallbacks {
  readonly isWindowVisible: boolean;
  readonly isWidgetVisible?: boolean;
  readonly onOpen: () => void;
  readonly onHide: () => void;
  readonly onShow: () => void;
  readonly onShowWidget?: () => void;
  readonly onHideWidget?: () => void;
  readonly onQuit: () => void;
}

/**
 * Builds the system tray context menu reflecting current main window and
 * floating widget visibility states.
 */
export function buildTrayMenuTemplate(
  options: TrayMenuCallbacks,
): MenuItemConstructorOptions[] {
  const items: MenuItemConstructorOptions[] = [
    {
      label: 'Open Voiceflow AI',
      click: () => options.onOpen(),
    },
  ];

  if (options.onShowWidget && options.onHideWidget) {
    items.push(
      options.isWidgetVisible
        ? {
            label: 'Hide Floating Widget',
            click: () => options.onHideWidget?.(),
          }
        : {
            label: 'Show Floating Widget',
            click: () => options.onShowWidget?.(),
          },
    );
  } else {
    items.push(
      options.isWindowVisible
        ? {
            label: 'Hide Voiceflow AI',
            click: () => options.onHide(),
          }
        : {
            label: 'Show Voiceflow AI',
            click: () => options.onShow(),
          },
    );
  }

  items.push(
    { type: 'separator' },
    {
      label: 'Quit Voiceflow AI',
      click: () => options.onQuit(),
    },
  );

  return items;
}
