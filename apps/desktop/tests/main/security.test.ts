import { describe, expect, it } from 'vitest';
import { buildMainWindowOptions } from '../../src/main/app/window-manager.js';
import { buildContentSecurityPolicy } from '../../src/main/security/web-security.js';

describe('Electron security defaults', () => {
  it('enforces secure webPreferences on the main window', () => {
    const options = buildMainWindowOptions('/preload/index.cjs');

    expect(options.webPreferences?.contextIsolation).toBe(true);
    expect(options.webPreferences?.nodeIntegration).toBe(false);
    expect(options.webPreferences?.sandbox).toBe(true);
    expect(options.webPreferences?.webSecurity).toBe(true);
    expect(options.webPreferences?.allowRunningInsecureContent).toBe(false);
    expect(options.webPreferences?.preload).toBe('/preload/index.cjs');
  });

  it('builds a strict production CSP without unsafe directives for scripts', () => {
    const csp = buildContentSecurityPolicy(false);

    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toContain("'unsafe-eval'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("frame-ancestors 'none'");
  });

  it('allows localhost HMR websocket only in development CSP', () => {
    const devCsp = buildContentSecurityPolicy(true);
    const prodCsp = buildContentSecurityPolicy(false);

    expect(devCsp).toContain('ws://localhost:*');
    expect(prodCsp).not.toContain('ws://localhost:*');
  });
});
