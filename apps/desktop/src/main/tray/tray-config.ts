import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { APP_CONFIG } from '@voiceflow/config/constants';

export const TRAY_TOOLTIP = APP_CONFIG.name;
export const TRAY_ICON_FILENAME = 'tray-icon.png';

/**
 * Resolves the tray icon path for both development/unpacked runs and packaged
 * electron-builder distributions (`extraResources`).
 */
export function resolveTrayIconPath(isPackaged: boolean): string {
  if (isPackaged) {
    return join(process.resourcesPath, TRAY_ICON_FILENAME);
  }

  const devPath = join(__dirname, '../../resources', TRAY_ICON_FILENAME);
  if (existsSync(devPath)) {
    return devPath;
  }

  return join(process.cwd(), 'resources', TRAY_ICON_FILENAME);
}
