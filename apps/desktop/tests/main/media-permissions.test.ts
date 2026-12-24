import { describe, expect, it } from 'vitest';
import {
  isAudioOnlyMediaRequest,
  isTrustedRendererOrigin,
} from '../../src/main/security/media-permissions.js';

describe('Media permission policy', () => {
  it('trusts file:// and configured dev origin only', () => {
    expect(isTrustedRendererOrigin('file:///app/index.html', null)).toBe(true);
    expect(
      isTrustedRendererOrigin('http://localhost:5173', 'http://localhost:5173'),
    ).toBe(true);
    expect(
      isTrustedRendererOrigin('https://evil.example.com', 'http://localhost:5173'),
    ).toBe(false);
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
});
