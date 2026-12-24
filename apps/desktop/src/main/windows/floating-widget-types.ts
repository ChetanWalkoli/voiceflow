import type { BrowserWindow, BrowserWindowConstructorOptions } from 'electron';
import type { WidgetPosition } from '@voiceflow/shared-types';
import type { DisplayWorkArea } from './floating-widget-positioning.js';

export interface FloatingWidgetManagerDeps {
  readonly createBrowserWindow: (
    options: BrowserWindowConstructorOptions,
  ) => BrowserWindow;
  readonly getPreloadPath: () => string;
  readonly getWidgetFilePath: () => string;
  readonly getDevServerUrl: () => string | undefined;
  readonly getDisplayWorkAreas: () => readonly DisplayWorkArea[];
  readonly getPrimaryWorkArea: () => DisplayWorkArea;
  readonly getSavedPosition: () => WidgetPosition | null;
  readonly onPositionCommitted: (position: WidgetPosition) => void;
  readonly onVisibilityChange: (visible: boolean) => void;
  readonly debounceMs: number;
}
