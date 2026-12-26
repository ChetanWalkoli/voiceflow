import { describe, expect, it } from 'vitest';
import {
  ClipboardManager,
  type ClipboardLike,
} from '../../src/main/insertion/clipboard-manager.js';

function createFakeClipboard(initialText = 'original') {
  let text = initialText;
  const api: ClipboardLike = {
    readText: async () => text,
    writeText: async (next) => {
      text = next;
    },
    clear: () => {
      text = '';
    },
  };
  return { api, getText: () => text };
}

describe('ClipboardManager', () => {
  it('restores previous clipboard text when content is unchanged', async () => {
    const fake = createFakeClipboard('keep me');
    const manager = new ClipboardManager(fake.api);

    const snapshot = await manager.snapshot();
    await manager.writeText('inserted transcript ');
    expect(fake.getText()).toBe('inserted transcript ');

    const restored = await manager.restoreIfUnchanged('inserted transcript ', snapshot);
    expect(restored).toBe(true);
    expect(fake.getText()).toBe('keep me');
  });

  it('does NOT overwrite clipboard if another app modified it during paste', async () => {
    const fake = createFakeClipboard('old');
    const manager = new ClipboardManager(fake.api);

    const snapshot = await manager.snapshot();
    await manager.writeText('voiceflow text');
    await fake.api.writeText('user copied value');

    const restored = await manager.restoreIfUnchanged('voiceflow text', snapshot);
    expect(restored).toBe(false);
    expect(fake.getText()).toBe('user copied value');
  });

  it('clears clipboard if previous snapshot was empty', async () => {
    const fake = createFakeClipboard('');
    const manager = new ClipboardManager(fake.api);

    const snapshot = await manager.snapshot();
    await manager.writeText('temp');

    expect(await manager.restoreIfUnchanged('temp', snapshot)).toBe(true);
    expect(fake.getText()).toBe('');
  });
});
