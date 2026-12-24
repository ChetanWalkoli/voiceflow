import { describe, expect, it } from 'vitest';
import {
  computeRmsLevel,
  downsampleFloat32,
  float32ToInt16,
} from '../../src/renderer/features/audio/audio-format.js';

describe('audio-format utilities', () => {
  it('downsamples 48kHz audio to 16kHz mono', () => {
    const input = new Float32Array(480).fill(0.5);
    const output = downsampleFloat32(input, 48000, 16000);
    expect(output.length).toBe(160);
    expect(output[0]).toBeCloseTo(0.5, 4);
  });

  it('converts Float32 samples to clamped Int16 PCM', () => {
    const input = new Float32Array([-2, -1, 0, 1, 2]);
    const pcm = float32ToInt16(input);
    expect(Array.from(pcm)).toEqual([-32768, -32768, 0, 32767, 32767]);
  });

  it('computes normalized RMS levels in [0, 1]', () => {
    expect(computeRmsLevel(new Float32Array([]))).toBe(0);
    expect(computeRmsLevel(new Float32Array(100).fill(0))).toBe(0);
    expect(computeRmsLevel(new Float32Array(100).fill(1))).toBe(1);
  });
});
