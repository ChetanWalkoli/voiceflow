import {
  Menu,
  Tray,
  nativeImage,
  type MenuItemConstructorOptions,
  type NativeImage,
} from 'electron';
import { logger } from '../services/logger.js';
import { resolveTrayIconPath, TRAY_TOOLTIP } from './tray-config.js';
import { buildTrayMenuTemplate } from './tray-menu.js';

export interface TrayLike {
  setToolTip: (toolTip: string) => void;
  setContextMenu: (menu: Menu) => void;
  on: (event: string, listener: (...args: unknown[]) => void) => unknown;
  removeAllListeners: () => unknown;
  destroy: () => void;
  isDestroyed: () => boolean;
}

export interface TrayManagerOptions {
  readonly isPackaged: boolean;
  readonly isWindowVisible: () => boolean;
  readonly isWidgetVisible?: () => boolean;
  readonly onOpen: () => void;
  readonly onHide: () => void;
  readonly onShowWidget?: () => void;
  readonly onHideWidget?: () => void;
  readonly onQuit: () => void;
  readonly resolveIconPath?: (isPackaged: boolean) => string;
  readonly loadIcon?: (iconPath: string) => NativeImage;
  readonly createTray?: (icon: NativeImage) => TrayLike;
  readonly buildMenu?: (template: MenuItemConstructorOptions[]) => Menu;
}

/**
 * Owns the Electron system tray icon, tooltip, visibility-aware context menu,
 * click handling, and idempotent disposal.
 */
export class TrayManager {
  private tray: TrayLike | null = null;
  private readonly options: TrayManagerOptions;

  constructor(options: TrayManagerOptions) {
    this.options = options;
  }

  isInitialized(): boolean {
    return this.tray !== null && !this.tray.isDestroyed();
  }

  initialize(): boolean {
    if (this.isInitialized()) {
      logger.debug('TrayManager already initialized; skipping duplicate creation');
      return true;
    }

    const resolveIcon = this.options.resolveIconPath ?? resolveTrayIconPath;
    const loadIcon =
      this.options.loadIcon ?? ((path: string) => nativeImage.createFromPath(path));
    const createTray =
      this.options.createTray ??
      ((icon: NativeImage) => new Tray(icon) as unknown as TrayLike);

    try {
      const iconPath = resolveIcon(this.options.isPackaged);
      const icon = loadIcon(iconPath);

      if (icon.isEmpty()) {
        logger.error({ iconPath }, 'Tray icon image is empty or could not be loaded');
        return false;
      }

      const tray = createTray(icon);
      tray.setToolTip(TRAY_TOOLTIP);
      tray.on('click', () => {
        this.options.onOpen();
      });

      this.tray = tray;
      this.updateMenu();

      logger.info({ iconPath, tooltip: TRAY_TOOLTIP }, 'System tray initialized');
      return true;
    } catch (error) {
      logger.error({ err: error }, 'Failed to initialize system tray');
      this.tray = null;
      return false;
    }
  }

  updateMenu(): void {
    if (!this.tray || this.tray.isDestroyed()) {
      return;
    }

    const buildMenu =
      this.options.buildMenu ??
      ((template: MenuItemConstructorOptions[]) => Menu.buildFromTemplate(template));

    const template = buildTrayMenuTemplate({
      isWindowVisible: this.options.isWindowVisible(),
      ...(this.options.isWidgetVisible
        ? { isWidgetVisible: this.options.isWidgetVisible() }
        : {}),
      onOpen: this.options.onOpen,
      onHide: this.options.onHide,
      onShow: this.options.onOpen,
      ...(this.options.onShowWidget ? { onShowWidget: this.options.onShowWidget } : {}),
      ...(this.options.onHideWidget ? { onHideWidget: this.options.onHideWidget } : {}),
      onQuit: this.options.onQuit,
    });

    this.tray.setContextMenu(buildMenu(template));
  }

  dispose(): void {
    const tray = this.tray;
    this.tray = null;

    if (!tray || tray.isDestroyed()) {
      return;
    }

    try {
      tray.removeAllListeners();
      tray.destroy();
      logger.info('System tray disposed');
    } catch (error) {
      logger.error({ err: error }, 'Failed to dispose system tray cleanly');
    }
  }
}
