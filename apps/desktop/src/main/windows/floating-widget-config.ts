import type { BrowserWindowConstructorOptions } from 'electron';

export const FLOATING_WIDGET_DIMENSIONS = {
  width: 320,
  height: 124,
  margin: 20,
} as const;

export const WIDGET_POSITION_DEBOUNCE_MS = 400;

export function buildFloatingWidgetWindowOptions(
  preloadPath: string,
  position: { readonly x: number; readonly y: number },
): BrowserWindowConstructorOptions {
  return {
    title: 'Voiceflow AI Widget',
    width: FLOATING_WIDGET_DIMENSIONS.width,
    height: FLOATING_WIDGET_DIMENSIONS.height,
    minWidth: FLOATING_WIDGET_DIMENSIONS.width,
    maxWidth: FLOATING_WIDGET_DIMENSIONS.width,
    minHeight: FLOATING_WIDGET_DIMENSIONS.height,
    maxHeight: FLOATING_WIDGET_DIMENSIONS.height,
    x: position.x,
    y: position.y,
    frame: false,
    resizable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    hasShadow: true,
    autoHideMenuBar: true,
    webPreferences: {
      preload: preloadPath,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      spellcheck: false,
    },
  };
}
