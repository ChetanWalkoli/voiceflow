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

function writeWavHeader(
  target: Buffer,
  dataLength: number,
  sampleRate: number,
  channels: number,
): void {
  const bytesPerSample = WHISPER_AUDIO_CONSTANTS.bytesPerSample;
  const blockAlign = channels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;

  target.write('RIFF', 0);
  target.writeUInt32LE(36 + dataLength, 4);
  target.write('WAVE', 8);
  target.write('fmt ', 12);
  target.writeUInt32LE(16, 16); // PCM subchunk size
  target.writeUInt16LE(1, 20); // PCM format
  target.writeUInt16LE(channels, 22);
  target.writeUInt32LE(sampleRate, 24);
  target.writeUInt32LE(byteRate, 28);
  target.writeUInt16LE(blockAlign, 32);
  target.writeUInt16LE(WHISPER_AUDIO_CONSTANTS.bitsPerSample, 34);
  target.write('data', 36);
  target.writeUInt32LE(dataLength, 40);
}

/**
 * Encodes 16 kHz mono PCM16 bytes into an in-memory RIFF/WAV buffer suitable
 * for whisper.cpp CLI consumption using a single Buffer allocation.
 */
export function encodePcm16ToWav(
  pcmData: Uint8Array,
  sampleRate: number = WHISPER_AUDIO_CONSTANTS.sampleRate,
  channels: number = WHISPER_AUDIO_CONSTANTS.channels,
): Buffer {
  const blockAlign = channels * WHISPER_AUDIO_CONSTANTS.bytesPerSample;
  const dataLength = pcmData.byteLength - (pcmData.byteLength % blockAlign);
  const wav = Buffer.allocUnsafe(44 + dataLength);
  writeWavHeader(wav, dataLength, sampleRate, channels);
  if (dataLength > 0) {
    wav.set(pcmData.subarray(0, dataLength), 44);
  }
  return wav;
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

  /**
   * Computes RMS directly over buffered chunks without allocating a combined PCM buffer.
   */
  isSilence(threshold: number = WHISPER_AUDIO_CONSTANTS.silenceRmsThreshold): boolean {
    if (this.totalBytes < 2) {
      return true;
    }

    let sumSquares = 0;
    let sampleCount = 0;
    let carryValid = false;
    let carryByte = 0;

    for (const chunk of this.chunks) {
      let start = 0;
      if (carryValid && chunk.byteLength > 0) {
        const raw = (chunk[0]! << 8) | carryByte;
        const signed = raw >= 0x8000 ? raw - 0x10000 : raw;
        const normalized = signed / 32768;
        sumSquares += normalized * normalized;
        sampleCount += 1;
        carryValid = false;
        start = 1;
      }

      const remaining = chunk.byteLength - start;
      const pairs = Math.floor(remaining / 2);
      if (pairs > 0) {
        const view = new DataView(chunk.buffer, chunk.byteOffset + start, pairs * 2);
        for (let i = 0; i < pairs; i++) {
          const sample = view.getInt16(i * 2, true) / 32768;
          sumSquares += sample * sample;
        }
        sampleCount += pairs;
      }

      if (remaining % 2 === 1) {
        carryValid = true;
        carryByte = chunk[chunk.byteLength - 1]!;
      }
    }

    if (sampleCount === 0) {
      return true;
    }
    return Math.sqrt(sumSquares / sampleCount) < threshold;
  }

  /**
   * Encodes buffered PCM16 chunks into a RIFF/WAV buffer in a single allocation
   * without creating intermediate combined PCM buffers.
   */
  toWavBuffer(
    sampleRate: number = WHISPER_AUDIO_CONSTANTS.sampleRate,
    channels: number = WHISPER_AUDIO_CONSTANTS.channels,
  ): Buffer {
    const blockAlign = channels * WHISPER_AUDIO_CONSTANTS.bytesPerSample;
    const dataLength = this.totalBytes - (this.totalBytes % blockAlign);
    const wav = Buffer.allocUnsafe(44 + dataLength);
    writeWavHeader(wav, dataLength, sampleRate, channels);

    let offset = 44;
    let remaining = dataLength;
    for (const chunk of this.chunks) {
      if (remaining <= 0) {
        break;
      }
      const copyLen = Math.min(chunk.byteLength, remaining);
      wav.set(copyLen === chunk.byteLength ? chunk : chunk.subarray(0, copyLen), offset);
      offset += copyLen;
      remaining -= copyLen;
    }

    return wav;
  }

  clear(): void {
    this.chunks.length = 0;
    this.totalBytes = 0;
  }
}
