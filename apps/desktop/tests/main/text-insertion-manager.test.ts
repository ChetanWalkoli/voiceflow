import { describe, expect, it, vi } from 'vitest';
import type { TranscriptSegment } from '@voiceflow/shared-types';
import {
  ClipboardManager,
  type ClipboardLike,
} from '../../src/main/insertion/clipboard-manager.js';
import { TargetWindowManager } from '../../src/main/insertion/target-window-manager.js';
import { TextInsertionManager } from '../../src/main/insertion/text-insertion-manager.js';
import type { Win32BridgeLike } from '../../src/main/insertion/win32-bridge.js';

function makeSegment(overrides: Partial<TranscriptSegment> = {}): TranscriptSegment {
  return {
    sessionId: 'sess-1',
    sequence: 0,
    text: 'Hello world',
    isFinal: true,
    speechFinal: true,
    confidence: 0.99,
    start: 0,
    end: 1,
    timestamp: new Date().toISOString(),
    ...overrides,
  };
}

function createHarness(options?: {
  autoInsert?: boolean;
  sendOk?: boolean;
  supported?: boolean;
}) {
  let clipText = 'previous';
  const clipboardApi: ClipboardLike = {
    readText: async () => clipText,
    writeText: vi.fn(async (text: string) => {
      clipText = text;
    }),
    clear: vi.fn(() => {
      clipText = '';
    }),
  };

  const bridge: Win32BridgeLike = {
    isSupported: vi.fn(() => options?.supported ?? true),
    getForegroundWindow: vi.fn(() => ({
      handle: '100',
      title: 'Notepad',
      processId: 1234,
    })),
    isWindowValid: vi.fn(() => true),
    focusWindow: vi.fn(() => true),
    sendCtrlV: vi.fn(() => options?.sendOk ?? true),
  };

  const targetManager = new TargetWindowManager({ bridge, ownProcessId: 9999 });
  const clipboardManager = new ClipboardManager(clipboardApi);
  const manager = new TextInsertionManager({
    bridge,
    targetManager,
    clipboardManager,
    getSettings: () => ({
      autoInsertEnabled: options?.autoInsert ?? true,
      lockTargetWindow: true,
      restoreClipboardAfterInsert: true,
    }),
    focusDelayMs: 0,
    restoreDelayMs: 15,
  });

  manager.captureTarget();
  return { manager, bridge, clipboardApi, getClip: () => clipText };
}

describe('TextInsertionManager', () => {
  it('inserts finalized English, Hindi Unicode, and Hinglish text and restores clipboard', async () => {
    const { manager, bridge, getClip } = createHarness();

    const res1 = await manager.handleFinalTranscript(
      makeSegment({ sequence: 0, text: 'Hello from Voiceflow!' }),
    );
    expect(res1.ok).toBe(true);
    expect(res1.status.state).toBe('sent');
    expect(bridge.sendCtrlV).toHaveBeenCalledTimes(1);

    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(getClip()).toBe('previous');

    const res2 = await manager.handleFinalTranscript(
      makeSegment({ sequence: 1, text: 'नमस्ते, यह एक test है।' }),
    );
    expect(res2.ok).toBe(true);
    expect(bridge.sendCtrlV).toHaveBeenCalledTimes(2);
  });

  it('ignores interim, duplicate, empty, and cancelled-session transcripts', async () => {
    const { manager, bridge } = createHarness();

    const interim = await manager.handleFinalTranscript(
      makeSegment({ isFinal: false, text: 'partial' }),
    );
    expect(interim.ok).toBe(false);

    const empty = await manager.handleFinalTranscript(
      makeSegment({ sequence: 1, text: '   ' }),
    );
    expect(empty.errorCode).toBe('empty-text');

    await manager.handleFinalTranscript(makeSegment({ sequence: 2, text: 'Once' }));
    const dup = await manager.handleFinalTranscript(
      makeSegment({ sequence: 2, text: 'Once' }),
    );
    expect(dup.errorCode).toBe('duplicate');

    manager.cancelSession('sess-cancelled');
    const late = await manager.handleFinalTranscript(
      makeSegment({ sessionId: 'sess-cancelled', sequence: 0, text: 'Too late' }),
    );
    expect(late.errorCode).toBe('session-cancelled');
    expect(bridge.sendCtrlV).toHaveBeenCalledTimes(1);
  });

  it('respects autoInsertEnabled=false and handles UIPI SendInput failure', async () => {
    const disabled = createHarness({ autoInsert: false });
    const resDisabled = await disabled.manager.handleFinalTranscript(makeSegment());
    expect(resDisabled.ok).toBe(false);
    expect(resDisabled.errorCode).toBe('disabled');
    expect(disabled.bridge.sendCtrlV).not.toHaveBeenCalled();

    const blocked = createHarness({ sendOk: false });
    const resBlocked = await blocked.manager.handleFinalTranscript(makeSegment());
    expect(resBlocked.ok).toBe(false);
    expect(resBlocked.errorCode).toBe('input-failed');
    expect(resBlocked.status.error).toContain('Administrator');
  });
});
