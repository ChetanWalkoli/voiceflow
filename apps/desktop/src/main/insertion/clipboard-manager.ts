import { clipboard } from 'electron';

export interface ClipboardSnapshot {
  readonly text: string;
}

export interface ClipboardLike {
  readText: () => Promise<string>;
  writeText: (text: string) => Promise<void>;
  clear: () => void;
}

const defaultClipboard: ClipboardLike = {
  readText: () => clipboard.readText(),
  writeText: (text) => clipboard.writeText(text),
  clear: () => clipboard.clear(),
};

/**
 * Safely snapshots, writes, and conditionally restores plain-text clipboard
 * contents using Electron 45's async Clipboard API.
 *
 * Never logs or persists clipboard data. Non-text clipboard formats (images,
 * rich HTML/RTF) are not preserved by plain-text snapshots.
 */
export class ClipboardManager {
  private readonly api: ClipboardLike;

  constructor(api: ClipboardLike = defaultClipboard) {
    this.api = api;
  }

  async snapshot(): Promise<ClipboardSnapshot> {
    const text = await this.api.readText();
    return { text };
  }

  async writeText(text: string): Promise<void> {
    await this.api.writeText(text);
  }

  /**
   * Restores the previous snapshot ONLY if the clipboard still holds the exact
   * text Voiceflow wrote, avoiding clobbering concurrent user/app clipboard edits.
   */
  async restoreIfUnchanged(
    expectedText: string,
    snapshot: ClipboardSnapshot,
  ): Promise<boolean> {
    const current = await this.api.readText();
    if (current !== expectedText) {
      return false;
    }

    if (!snapshot.text) {
      this.api.clear();
      return true;
    }

    await this.api.writeText(snapshot.text);
    return true;
  }
}
