import type { Session } from 'electron';
import { describe, expect, it, vi } from 'vitest';
import {
  applyMediaPermissionPolicy,
  isAudioOnlyMediaRequest,
  isTrustedRendererOrigin,
} from '../../src/main/security/media-permissions.js';

describe('Media permission policy', () => {
  it('trusts file:// and configured dev origin URLs only', () => {
    expect(isTrustedRendererOrigin('file:///app/index.html', null)).toBe(true);
    expect(isTrustedRendererOrigin('file:///app/widget.html', null)).toBe(true);
    expect(
      isTrustedRendererOrigin('http://localhost:5173', 'http://localhost:5173'),
    ).toBe(true);
    expect(
      isTrustedRendererOrigin('http://localhost:5173/', 'http://localhost:5173'),
    ).toBe(true);
    expect(
      isTrustedRendererOrigin(
        'http://localhost:5173/widget.html',
        'http://localhost:5173',
      ),
    ).toBe(true);
    expect(
      isTrustedRendererOrigin(
        'http://localhost:5173.evil.example.com/widget.html',
        'http://localhost:5173',
      ),
    ).toBe(false);
    expect(
      isTrustedRendererOrigin('https://evil.example.com', 'http://localhost:5173'),
    ).toBe(false);
    expect(isTrustedRendererOrigin('not-a-valid-url', 'http://localhost:5173')).toBe(
      false,
    );
    expect(isTrustedRendererOrigin('', null)).toBe(false);
  });

  it('allows audio-only media requests and denies video or other permissions', () => {
    expect(isAudioOnlyMediaRequest('media', ['audio'])).toBe(true);
    expect(isAudioOnlyMediaRequest('media', undefined)).toBe(true);
    expect(isAudioOnlyMediaRequest('media', ['video'])).toBe(false);
    expect(isAudioOnlyMediaRequest('media', ['audio', 'video'])).toBe(false);
    expect(isAudioOnlyMediaRequest('geolocation', ['audio'])).toBe(false);
    expect(isAudioOnlyMediaRequest('notifications')).toBe(false);
  });

  it('approves floating widget dev URL audio request and denies video or untrusted origins', () => {
    let checkHandler:
      | ((
          wc: unknown,
          permission: string,
          origin: string,
          details: Record<string, unknown>,
        ) => boolean)
      | undefined;
    let requestHandler:
      | ((
          wc: unknown,
          permission: string,
          callback: (granted: boolean) => void,
          details: Record<string, unknown>,
        ) => void)
      | undefined;

    const mockSession = {
      setPermissionCheckHandler: vi.fn((fn) => {
        checkHandler = fn;
      }),
      setPermissionRequestHandler: vi.fn((fn) => {
        requestHandler = fn;
      }),
    } as unknown as Session;

    applyMediaPermissionPolicy(mockSession, 'http://localhost:5173');

    const widgetAudioCb = vi.fn();
    requestHandler?.(
      {},
      'media',
      widgetAudioCb,
      {
        requestingUrl: 'http://localhost:5173/widget.html',
        mediaTypes: ['audio'],
      },
    );
    expect(widgetAudioCb).toHaveBeenCalledWith(true);

    const videoCb = vi.fn();
    requestHandler?.(
      {},
      'media',
      videoCb,
      {
        requestingUrl: 'http://localhost:5173/widget.html',
        mediaTypes: ['video'],
      },
    );
    expect(videoCb).toHaveBeenCalledWith(false);

    const untrustedCb = vi.fn();
    requestHandler?.(
      {},
      'media',
      untrustedCb,
      {
        requestingUrl: 'https://evil.example.com/widget.html',
        mediaTypes: ['audio'],
      },
    );
    expect(untrustedCb).toHaveBeenCalledWith(false);

    expect(
      checkHandler?.({}, 'media', 'http://localhost:5173/widget.html', {
        mediaType: 'audio',
      }),
    ).toBe(true);
    expect(
      checkHandler?.({}, 'media', 'http://localhost:5173/widget.html', {
        mediaType: 'video',
      }),
    ).toBe(false);
  });
});
