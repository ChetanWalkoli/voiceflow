import { describe, expect, it } from 'vitest';
import {
  canTransitionUpdateStatus,
  classifyUpdateError,
  compareSemver,
  isEligibleUpdateVersion,
  sanitizeReleaseNotes,
} from '../../src/main/services/updates/update-state-machine.js';

describe('update-state-machine', () => {
  it('enforces valid and invalid state transitions', () => {
    expect(canTransitionUpdateStatus('idle', 'checking')).toBe(true);
    expect(canTransitionUpdateStatus('checking', 'available')).toBe(true);
    expect(canTransitionUpdateStatus('available', 'downloading')).toBe(true);
    expect(canTransitionUpdateStatus('downloading', 'downloaded')).toBe(true);
    expect(canTransitionUpdateStatus('downloaded', 'installing')).toBe(true);

    expect(canTransitionUpdateStatus('idle', 'installing')).toBe(false);
    expect(canTransitionUpdateStatus('up-to-date', 'downloaded')).toBe(false);
    expect(canTransitionUpdateStatus('installing', 'downloading')).toBe(false);
  });

  it('compares semantic versions accurately and rejects malformed input', () => {
    expect(compareSemver('0.2.0', '0.1.0')).toBe(1);
    expect(compareSemver('0.1.0', '0.2.0')).toBe(-1);
    expect(compareSemver('1.0.0', '1.0.0')).toBe(0);
    expect(compareSemver('1.0.0', '1.0.0-beta.1')).toBe(1);
    expect(compareSemver('1.0.0-beta.2', '1.0.0-beta.1')).toBe(1);
    expect(compareSemver('not-a-version', '1.0.0')).toBeNull();
  });

  it('prevents downgrades and blocks prereleases on stable channel', () => {
    expect(isEligibleUpdateVersion('0.2.0', '0.1.0', 'stable')).toBe(true);
    expect(isEligibleUpdateVersion('0.1.0', '0.1.0', 'stable')).toBe(false);
    expect(isEligibleUpdateVersion('0.0.9', '0.1.0', 'stable')).toBe(false);
    expect(isEligibleUpdateVersion('0.2.0-beta.1', '0.1.0', 'stable')).toBe(false);
    expect(isEligibleUpdateVersion('0.2.0-beta.1', '0.1.0', 'beta')).toBe(true);
    expect(isEligibleUpdateVersion('invalid', '0.1.0', 'beta')).toBe(false);
  });

  it('sanitizes HTML from release notes and classifies errors safely', () => {
    expect(sanitizeReleaseNotes('<p>Bug <b>fixes</b></p>')).toBe('Bug fixes');
    expect(sanitizeReleaseNotes([{ note: '<div>Added offline mode</div>' }])).toBe(
      'Added offline mode',
    );
    expect(sanitizeReleaseNotes(null)).toBeNull();

    expect(classifyUpdateError(new Error('getaddrinfo ENOTFOUND github.com')).category).toBe('dns');
    expect(classifyUpdateError(new Error('ENOSPC: no space left on device')).category).toBe(
      'disk-space',
    );
    expect(classifyUpdateError(new Error('sha512 checksum mismatch')).category).toBe(
      'checksum-failed',
    );
    expect(classifyUpdateError(new Error('Authenticode signature invalid')).category).toBe(
      'signature-failed',
    );
    expect(classifyUpdateError(new Error('request timeout')).category).toBe('timeout');
    const fallback = classifyUpdateError(new Error('C:\\secret\\path\\token=xyz'));
    expect(fallback.category).toBe('unknown');
    expect(fallback.message).not.toContain('secret');
    expect(fallback.message).not.toContain('token');
  });
});
