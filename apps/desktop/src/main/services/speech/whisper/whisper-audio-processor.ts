export const WHISPER_AUDIO_CONSTANTS = {
  sampleRate: 16000,
  channels: 1,
  bitsPerSample: 16,
  bytesPerSample: 2,
  /** Maximum buffered raw PCM16 audio (~5 minutes at 16 kHz mono = ~9.6 MB). */
  maxBufferBytes: 16000 * 2 * 60 * 5,
  /** RMS amplitude below which a recording is treated as silence (0..1). */
  silenceRmsThreshold: 0.004,
} as const;

/**
 * Encodes 16 kHz mono PCM16 bytes into an in-memory RIFF/WAV buffer suitable
 * for whisper.cpp CLI consumption.
 */
export function encodePcm16ToWav(
  pcmData: Uint8Array,
  sampleRate: number = WHISPER_AUDIO_CONSTANTS.sampleRate,
  channels: number = WHISPER_AUDIO_CONSTANTS.channels,
): Buffer {
  const bytesPerSample = WHISPER_AUDIO_CONSTANTS.bytesPerSample;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataLength = pcmData.byteLength - (pcmData.byteLength % blockAlign);
  const header = Buffer.alloc(44);

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(WHISPER_AUDIO_CONSTANTS.bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataLength, 40);

  return Buffer.concat([header, Buffer.from(pcmData.buffer, pcmData.byteOffset, dataLength)]);
}

/**
 * Computes normalized RMS amplitude (0..1) for little-endian signed PCM16 bytes.
 */
export function computePcm16Rms(pcmData: Uint8Array): number {
  const sampleCount = Math.floor(pcmData.byteLength / 2);
  if (sampleCount === 0) {
    return 0;
  }

  const view = new DataView(pcmData.buffer, pcmData.byteOffset, sampleCount * 2);
  let sumSquares = 0;
  for (let i = 0; i < sampleCount; i++) {
    const sample = view.getInt16(i * 2, true) / 32768;
    sumSquares += sample * sample;
  }

  return Math.sqrt(sumSquares / sampleCount);
}

/**
 * Bounded in-memory accumulator for PCM16 chunks reused from AudioEngine.
 * Raw audio is never persisted to SQLite or userData.
 */
export class WhisperAudioProcessor {
  private readonly chunks: Uint8Array[] = [];
  private totalBytes = 0;
  private readonly maxBytes: number;

  constructor(maxBytes: number = WHISPER_AUDIO_CONSTANTS.maxBufferBytes) {
    this.maxBytes = maxBytes;
  }

  append(chunk: Uint8Array): boolean {
    if (chunk.byteLength === 0) {
      return false;
    }

    if (this.totalBytes + chunk.byteLength > this.maxBytes) {
      return false;
    }

    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    this.chunks.push(copy);
    this.totalBytes += copy.byteLength;
    return true;
  }

  getBufferedBytes(): number {
    return this.totalBytes;
  }

  combinePcm(): Uint8Array {
    if (this.totalBytes === 0) {
      return new Uint8Array(0);
    }

    const combined = new Uint8Array(this.totalBytes);
    let offset = 0;
    for (const chunk of this.chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return combined;
  }

  isSilence(threshold: number = WHISPER_AUDIO_CONSTANTS.silenceRmsThreshold): boolean {
    const pcm = this.combinePcm();
    if (pcm.byteLength === 0) {
      return true;
    }
    return computePcm16Rms(pcm) < threshold;
  }

  toWavBuffer(): Buffer {
    return encodePcm16ToWav(this.combinePcm());
  }

  clear(): void {
    this.chunks.length = 0;
    this.totalBytes = 0;
  }
}
