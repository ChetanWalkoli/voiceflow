export const TARGET_SAMPLE_RATE = 16000;

/**
 * Downsamples mono Float32 PCM audio from `inputSampleRate` to `targetSampleRate`
 * using simple averaging per bucket so chunks are directly compatible with
 * Deepgram streaming and whisper.cpp.
 */
export function downsampleFloat32(
  input: Float32Array,
  inputSampleRate: number,
  targetSampleRate: number = TARGET_SAMPLE_RATE,
): Float32Array {
  if (inputSampleRate <= 0 || targetSampleRate <= 0) {
    return input;
  }

  if (targetSampleRate >= inputSampleRate) {
    return input;
  }

  const ratio = inputSampleRate / targetSampleRate;
  const outputLength = Math.floor(input.length / ratio);
  const output = new Float32Array(outputLength);

  let outputOffset = 0;
  let inputOffset = 0;

  while (outputOffset < outputLength) {
    const nextInputOffset = Math.min(
      input.length,
      Math.round((outputOffset + 1) * ratio),
    );
    let sum = 0;
    let count = 0;

    for (let i = inputOffset; i < nextInputOffset; i += 1) {
      sum += input[i] ?? 0;
      count += 1;
    }

    output[outputOffset] = count > 0 ? sum / count : 0;
    outputOffset += 1;
    inputOffset = nextInputOffset;
  }

  return output;
}

/**
 * Converts normalized Float32 samples (-1.0..1.0) into signed 16-bit PCM.
 */
export function float32ToInt16(input: Float32Array): Int16Array {
  const output = new Int16Array(input.length);

  for (let i = 0; i < input.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, input[i] ?? 0));
    output[i] = sample < 0 ? Math.round(sample * 0x8000) : Math.round(sample * 0x7fff);
  }

  return output;
}

/**
 * Computes a normalized RMS input level in the range [0, 1].
 */
export function computeRmsLevel(input: Float32Array): number {
  if (input.length === 0) {
    return 0;
  }

  let sumSquares = 0;
  for (let i = 0; i < input.length; i += 1) {
    const sample = input[i] ?? 0;
    sumSquares += sample * sample;
  }

  const rms = Math.sqrt(sumSquares / input.length);
  return Math.max(0, Math.min(1, rms * 2.5));
}
