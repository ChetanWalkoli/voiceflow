import { describe, expect, it, vi } from 'vitest';
import { AudioEngine } from '../../src/renderer/features/audio/audio-engine.js';

function createMockTrack() {
  const listeners = new Map<string, () => void>();
  return {
    stop: vi.fn(),
    addEventListener: vi.fn((event: string, cb: () => void) => {
      listeners.set(event, cb);
    }),
    emitEnded: () => listeners.get('ended')?.(),
  };
}

function createMockStream(track = createMockTrack()) {
  return {
    track,
    stream: {
      getTracks: () => [track],
    } as unknown as MediaStream,
  };
}

function createMockAudioContext() {
  const processor = {
    onaudioprocess: null as ((event: AudioProcessingEvent) => void) | null,
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const source = {
    connect: vi.fn(),
    disconnect: vi.fn(),
  };
  const ctx = {
    sampleRate: 48000,
    state: 'running',
    destination: {},
    createMediaStreamSource: vi.fn(() => source),
    createScriptProcessor: vi.fn(() => processor),
    close: vi.fn(async () => {
      ctx.state = 'closed';
    }),
  };

  return {
    ctx: ctx as unknown as AudioContext,
    mocks: { ctx, source, processor },
  };
}

describe('AudioEngine', () => {
  it('requests microphone permission and stops probe tracks immediately', async () => {
    const { track, stream } = createMockStream();
    const mediaDevices = {
      getUserMedia: vi.fn().mockResolvedValue(stream),
      enumerateDevices: vi.fn().mockResolvedValue([]),
    } as unknown as MediaDevices;

    const engine = new AudioEngine({
      getMediaDevices: () => mediaDevices,
      createAudioContext: () => createMockAudioContext().ctx,
    });

    const permission = await engine.requestPermission();
    expect(permission).toBe('granted');
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(engine.getState()).toBe('idle');
  });

  it('handles denied permission gracefully', async () => {
    const denied = new DOMException('Denied', 'NotAllowedError');
    const mediaDevices = {
      getUserMedia: vi.fn().mockRejectedValue(denied),
    } as unknown as MediaDevices;

    const engine = new AudioEngine({
      getMediaDevices: () => mediaDevices,
      createAudioContext: () => createMockAudioContext().ctx,
    });

    const permission = await engine.requestPermission();
    expect(permission).toBe('denied');
    expect(engine.getState()).toBe('error');
    expect(engine.getLastError()).toContain('denied');
  });

  it('enumerates only audioinput devices', async () => {
    const mediaDevices = {
      enumerateDevices: vi.fn().mockResolvedValue([
        { deviceId: 'default', kind: 'audioinput', label: 'Default Mic' },
        { deviceId: 'cam-1', kind: 'videoinput', label: 'Webcam' },
        { deviceId: 'mic-2', kind: 'audioinput', label: '' },
      ]),
    } as unknown as MediaDevices;

    const engine = new AudioEngine({
      getMediaDevices: () => mediaDevices,
      createAudioContext: () => createMockAudioContext().ctx,
    });

    const devices = await engine.getInputDevices();
    expect(devices).toEqual([
      { deviceId: 'default', label: 'Default Mic', isDefault: true },
      { deviceId: 'mic-2', label: 'Microphone 2', isDefault: false },
    ]);
  });

  it('starts capture, emits PCM16 chunks & levels, and cleans up on stop', async () => {
    const { track, stream } = createMockStream();
    const { ctx, mocks } = createMockAudioContext();
    const mediaDevices = {
      getUserMedia: vi.fn().mockResolvedValue(stream),
    } as unknown as MediaDevices;

    const chunks: Int16Array[] = [];
    const levels: number[] = [];

    const engine = new AudioEngine({
      getMediaDevices: () => mediaDevices,
      createAudioContext: () => ctx,
    });

    const started = await engine.startCapture({
      deviceId: 'mic-1',
      onChunk: (chunk) => chunks.push(chunk.data),
      onLevel: (level) => levels.push(level),
    });

    expect(started).toBe(true);
    expect(engine.getState()).toBe('capturing');

    // Simulate one audio processing callback
    mocks.processor.onaudioprocess?.({
      inputBuffer: {
        getChannelData: () => new Float32Array(480).fill(0.25),
      },
    } as unknown as AudioProcessingEvent);

    expect(chunks).toHaveLength(1);
    expect(chunks[0]?.length).toBe(160);
    expect(levels[0]).toBeGreaterThan(0);

    await engine.stopCapture();
    expect(engine.getState()).toBe('idle');
    expect(track.stop).toHaveBeenCalledTimes(1);
    expect(mocks.ctx.close).toHaveBeenCalledTimes(1);
  });
});
