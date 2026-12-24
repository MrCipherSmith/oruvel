// Reading a WAV master and measuring what needs no listening: length, peak, clipped
// samples, the silence at both ends and the longest pause inside. Plain arithmetic on the
// samples, so the check of the masters runs anywhere, also where no encoder is installed.

export interface Wav {
  readonly channels: number;
  readonly sampleRate: number;
  readonly bits: number;
  /** Sample frames. */
  readonly frames: number;
  /** The loudest channel of every frame, as a magnitude from 0 to 1 (1 is full scale). */
  readonly level: Float32Array;
}

const PCM = 1;
const FLOAT = 3;
const EXTENSIBLE = 0xfffe;

/** Reads integer PCM of 16, 24 or 32 bits and 32-bit float. Throws with the reason for anything else. */
export function readWav(bytes: Uint8Array): Wav {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number): string => String.fromCharCode(bytes[at] ?? 0, bytes[at + 1] ?? 0, bytes[at + 2] ?? 0, bytes[at + 3] ?? 0);
  if (bytes.length < 12 || tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Error("not a RIFF WAVE file");
  let format: { code: number; channels: number; sampleRate: number; blockAlign: number; bits: number } | null = null;
  let data: { at: number; size: number } | null = null;
  for (let at = 12; at + 8 <= bytes.length;) {
    const size = view.getUint32(at + 4, true);
    if (tag(at) === "fmt " && size >= 16) {
      let code = view.getUint16(at + 8, true);
      // The extensible form keeps the real code in the first two bytes of its sub-format.
      if (code === EXTENSIBLE && size >= 26) code = view.getUint16(at + 8 + 24, true);
      format = { code, channels: view.getUint16(at + 10, true), sampleRate: view.getUint32(at + 12, true), blockAlign: view.getUint16(at + 20, true), bits: view.getUint16(at + 22, true) };
    } else if (tag(at) === "data") {
      data = { at: at + 8, size: Math.min(size, bytes.length - at - 8) };
    }
    at += 8 + size + (size & 1);
  }
  if (format === null || data === null) throw new Error("no fmt or data chunk");
  const { code, channels, sampleRate, blockAlign, bits } = format;
  const width = bits / 8;
  const known = (code === PCM && (bits === 16 || bits === 24 || bits === 32)) || (code === FLOAT && bits === 32);
  if (!known || channels < 1 || blockAlign !== channels * width) throw new Error(`unsupported sample format (code ${String(code)}, ${String(bits)} bits)`);
  const frames = Math.floor(data.size / blockAlign);
  const level = new Float32Array(frames);
  const full = 2 ** (bits - 1);
  for (let frame = 0; frame < frames; frame++) {
    let loudest = 0;
    for (let channel = 0; channel < channels; channel++) {
      const at = data.at + frame * blockAlign + channel * width;
      let value: number;
      if (code === FLOAT) value = view.getFloat32(at, true);
      else if (bits === 16) value = view.getInt16(at, true) / full;
      else if (bits === 32) value = view.getInt32(at, true) / full;
      else value = (((bytes[at] ?? 0) | ((bytes[at + 1] ?? 0) << 8) | ((bytes[at + 2] ?? 0) << 16)) << 8 >> 8) / full;
      loudest = Math.max(loudest, Math.abs(value));
    }
    level[frame] = loudest;
  }
  return { channels, sampleRate, bits, frames, level };
}

export interface WavFacts {
  readonly seconds: number;
  /** The highest sample in dB below full scale; -Infinity for a silent file. */
  readonly peakDb: number;
  /** Samples at full scale: clipping, unless the count is 0. */
  readonly clipped: number;
  /** The first and the last frame louder than the threshold; -1 for a silent file. */
  readonly firstFrame: number;
  readonly lastFrame: number;
  readonly headMs: number;
  readonly tailMs: number;
  /** From the first to the last sound. */
  readonly speechSeconds: number;
  /** The longest run under the threshold between the first and the last sound. */
  readonly longestPauseMs: number;
}

export const toDb = (magnitude: number): number => (magnitude <= 0 ? Number.NEGATIVE_INFINITY : 20 * Math.log10(magnitude));

/** `thresholdDb`: a sample louder than this (dB below full scale) is sound. */
export function measureWav(wav: Wav, thresholdDb: number): WavFacts {
  const threshold = 10 ** (thresholdDb / 20);
  const clipAt = 1 - 1 / 2 ** (Math.min(wav.bits, 24) - 1);
  let peak = 0;
  let clipped = 0;
  let first = -1;
  let last = -1;
  let longest = 0;
  for (let frame = 0; frame < wav.frames; frame++) {
    const value = wav.level[frame] ?? 0;
    if (value > peak) peak = value;
    if (value >= clipAt) clipped += 1;
    if (value <= threshold) continue;
    if (first < 0) first = frame;
    else longest = Math.max(longest, frame - last - 1);
    last = frame;
  }
  const ms = (frames: number): number => (frames * 1000) / wav.sampleRate;
  return {
    seconds: wav.frames / wav.sampleRate,
    peakDb: toDb(peak),
    clipped,
    firstFrame: first,
    lastFrame: last,
    headMs: first < 0 ? ms(wav.frames) : ms(first),
    tailMs: last < 0 ? ms(wav.frames) : ms(wav.frames - 1 - last),
    speechSeconds: first < 0 ? 0 : (last - first + 1) / wav.sampleRate,
    longestPauseMs: ms(longest),
  };
}

/** A 16-bit mono WAV of the given samples (-1 to 1): for tests. */
export function writeWav16(samples: readonly number[], sampleRate: number): Uint8Array {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const view = new DataView(bytes.buffer);
  const put = (at: number, text: string): void => {
    for (let i = 0; i < text.length; i++) bytes[at + i] = text.charCodeAt(i);
  };
  put(0, "RIFF");
  view.setUint32(4, 36 + samples.length * 2, true);
  put(8, "WAVE");
  put(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, PCM, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  put(36, "data");
  view.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, i) => {
    view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(sample * 32768))), true);
  });
  return bytes;
}
