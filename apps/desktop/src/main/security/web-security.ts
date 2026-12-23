import type { BrowserWindow, Session } from 'electron';
import { logger } from '../services/logger.js';

export function buildContentSecurityPolicy(isDev: boolean): string {
  const directives = [
    "default-src 'self'",
    isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self' data:",
    isDev ? "connect-src 'self' ws://localhost:* http://localhost:*" : "connect-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "frame-ancestors 'none'",
  ];

  return directives.join('; ');
}

export function applyContentSecurityPolicy(session: Session, isDev: boolean): void {
  const csp = buildContentSecurityPolicy(isDev);

  session.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [csp],
      },
    });
  });
}

export function attachNavigationGuards(window: BrowserWindow, allowedOrigin: string | null): void {
  window.webContents.setWindowOpenHandler(({ url }) => {
    logger.warn({ url }, 'Blocked external window.open request');
    return { action: 'deny' };
  });

  window.webContents.on('will-navigate', (event, targetUrl) => {
    if (allowedOrigin && targetUrl.startsWith(allowedOrigin)) {
      return;
    }

    if (targetUrl.startsWith('file://')) {
      return;
    }

    logger.warn({ targetUrl }, 'Blocked unexpected renderer navigation');
    event.preventDefault();
  });
}
