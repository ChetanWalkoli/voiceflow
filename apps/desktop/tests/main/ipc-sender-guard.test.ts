import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  assertTrustedIpcSender,
  isMainWindowUrl,
  isTrustedAppUrl,
  isTrustedPackagedFileUrl,
} from '../../src/main/security/ipc-sender-guard.js';
import { isTrustedRendererOrigin } from '../../src/main/security/media-permissions.js';

describe('SEC-01 & SEC-03 — IPC sender guard and strict packaged file origin validation', () => {
  const rendererDir = join(process.cwd(), 'apps', 'desktop', 'out', 'renderer');
  const mainIndexUrl = pathToFileURL(join(rendererDir, 'index.html')).toString();
  const widgetUrl = pathToFileURL(join(rendererDir, 'widget.html')).toString();
  const siblingEvilUrl = pathToFileURL(
    join(`${rendererDir}-evil`, 'index.html'),
  ).toString();

  it('allows legitimate packaged renderer and widget URLs and rejects sibling prefix tricks', () => {
    expect(isTrustedPackagedFileUrl(mainIndexUrl, rendererDir)).toBe(true);
    expect(isTrustedPackagedFileUrl(widgetUrl, rendererDir)).toBe(true);
    expect(isTrustedPackagedFileUrl(siblingEvilUrl, rendererDir)).toBe(false);
    expect(isTrustedPackagedFileUrl('https://evil.example.com/index.html', rendererDir)).toBe(
      false,
    );
    expect(isTrustedPackagedFileUrl('javascript:alert(1)', rendererDir)).toBe(false);
  });

  it('rejects encoded path traversal and untrusted remote origins in media-permissions', () => {
    expect(isTrustedRendererOrigin(mainIndexUrl, null, rendererDir)).toBe(true);
    expect(isTrustedRendererOrigin(siblingEvilUrl, null, rendererDir)).toBe(false);
    expect(
      isTrustedRendererOrigin('file:///C:/app/renderer/%2e%2e/secret.txt', null, rendererDir),
    ).toBe(false);
    expect(
      isTrustedRendererOrigin('https://evil.example.com/widget.html', 'http://localhost:5173', rendererDir),
    ).toBe(false);
    expect(
      isTrustedRendererOrigin('http://localhost:5173/widget.html', 'http://localhost:5173', rendererDir),
    ).toBe(true);
  });

  it('validates senderFrame origin and restricts mainWindowOnly operations away from widget.html', () => {
    const policy = {
      allowedDevOrigin: 'http://localhost:5173',
      packagedRendererDir: rendererDir,
      mainWindowOnly: true,
    };

    expect(isMainWindowUrl(mainIndexUrl)).toBe(true);
    expect(isMainWindowUrl(widgetUrl)).toBe(false);

    expect(() =>
      assertTrustedIpcSender({ senderFrame: { url: mainIndexUrl } as never }, policy),
    ).not.toThrow();

    expect(() =>
      assertTrustedIpcSender(
        { senderFrame: { url: 'http://localhost:5173/index.html' } as never },
        policy,
      ),
    ).not.toThrow();

    // Floating widget must be blocked from mainWindowOnly IPC
    expect(() =>
      assertTrustedIpcSender({ senderFrame: { url: widgetUrl } as never }, policy),
    ).toThrow(/restricted to the main window/i);

    // Missing frame or untrusted URL must be rejected
    expect(() => assertTrustedIpcSender({ senderFrame: null }, policy)).toThrow(
      /Unauthorized IPC sender/i,
    );
    expect(() =>
      assertTrustedIpcSender(
        { senderFrame: { url: 'https://attacker.example.com' } as never },
        policy,
      ),
    ).toThrow(/Unauthorized IPC sender/i);

    expect(isTrustedAppUrl(widgetUrl, null, rendererDir)).toBe(true);
  });
});
