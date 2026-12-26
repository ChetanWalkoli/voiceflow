import { describe, expect, it } from 'vitest';
import {
  computePcm16Rms,
  encodePcm16ToWav,
  WhisperAudioProcessor,
} from '../../src/main/services/speech/whisper/whisper-audio-processor.js';

describe('WhisperAudioProcessor', () => {
  it('buffers PCM16 chunks up to maxBytes and encodes a valid 16 kHz mono WAV header', () => {
    const processor = new WhisperAudioProcessor(16);
    const sample = new Int16Array([0, 1000, -1000, 2000]);
    const bytes = new Uint8Array(sample.buffer);

    expect(processor.append(bytes)).toBe(true);
    expect(processor.append(bytes)).toBe(true);
    expect(processor.append(new Uint8Array([1, 2]))).toBe(false); // exceeds 16 bytes
    expect(processor.getBufferedBytes()).toBe(16);

    const wav = processor.toWavBuffer();
    expect(wav.subarray(0, 4).toString('ascii')).toBe('RIFF');
    expect(wav.subarray(8, 12).toString('ascii')).toBe('WAVE');
    expect(wav.readUInt32LE(24)).toBe(16000);
    expect(wav.readUInt16LE(22)).toBe(1);
    expect(wav.readUInt32LE(40)).toBe(16);

    processor.clear();
    expect(processor.getBufferedBytes()).toBe(0);
    expect(processor.isSilence()).toBe(true);
  });

  it('detects silence accurately using RMS amplitude', () => {
    const silence = new Uint8Array(200);
    expect(computePcm16Rms(silence)).toBe(0);

    const tone = new Int16Array(100).fill(5000);
    const toneBytes = new Uint8Array(tone.buffer);
    expect(computePcm16Rms(toneBytes)).toBeGreaterThan(0.1);

    const processor = new WhisperAudioProcessor();
    processor.append(silence);
    expect(processor.isSilence()).toBe(true);
    processor.append(toneBytes);
    expect(processor.isSilence()).toBe(false);

    const wav = encodePcm16ToWav(toneBytes);
    expect(wav.byteLength).toBe(44 + toneBytes.byteLength);
  });
});
