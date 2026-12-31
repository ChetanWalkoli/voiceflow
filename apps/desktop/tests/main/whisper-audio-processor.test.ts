import { describe, expect, it } from 'vitest';
import {
  computePcm16Rms,
  encodePcm16ToWav,
  WhisperAudioProcessor,
} from '../../src/main/services/speech/whisper/whisper-audio-processor.js';

describe('WhisperAudioProcessor', () => {
  it('encodes valid RIFF/WAV header matching PCM16 payload length', () => {
    const processor = new WhisperAudioProcessor(1024);
    const pcm = new Uint8Array(64);
    pcm.fill(0x10);
    expect(processor.append(pcm)).toBe(true);
    expect(processor.isSilence()).toBe(false);

    const wav = processor.toWavBuffer();
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.subarray(36, 40).toString('ascii')).toBe('data');
    expect(wav.readUInt32LE(40)).toBe(64);
    expect(wav.byteLength).toBe(44 + 64);

    // Must be byte-for-byte identical to encodePcm16ToWav(combinePcm())
    expect(wav.equals(encodePcm16ToWav(processor.combinePcm()))).toBe(true);
  });

  it('computes streaming RMS accurately across odd-length chunk boundaries', () => {
    const processor = new WhisperAudioProcessor(1024);
    const full = Buffer.alloc(64);
    for (let i = 0; i < 32; i++) {
      full.writeInt16LE(1200, i * 2);
    }

    // Split across odd byte boundaries
    processor.append(full.subarray(0, 13));
    processor.append(full.subarray(13, 30));
    processor.append(full.subarray(30));

    const expectedSilent = computePcm16Rms(full) < 0.004;
    expect(processor.isSilence(0.004)).toBe(expectedSilent);
    expect(processor.isSilence(0.9)).toBe(true);
    expect(processor.toWavBuffer().equals(encodePcm16ToWav(full))).toBe(true);
  });

  it('detects silence, enforces max buffer size, and clears cleanly', () => {
    const processor = new WhisperAudioProcessor(32);
    expect(processor.isSilence()).toBe(true);
    expect(processor.append(new Uint8Array(16))).toBe(true);
    expect(processor.isSilence()).toBe(true);
    expect(processor.append(new Uint8Array(32))).toBe(false);
    expect(processor.getBufferedBytes()).toBe(16);

    processor.clear();
    expect(processor.getBufferedBytes()).toBe(0);
    expect(processor.isSilence()).toBe(true);
  });
});
