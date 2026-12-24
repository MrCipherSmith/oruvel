// Flat-colour images: every sample holds a colour key or nothing, and a pixel takes the key most
// of its samples hold. Edges against the background are smoothed by the alpha value; inside a
// drawing, colours never mix, so that every visible pixel is one known colour (the icon lint
// checks exactly that).

import { PNG } from "pngjs";

export const NO_KEY = -1;

export function encodeRgba(rgba: Uint8Array, width: number, height: number): Uint8Array {
  const png = new PNG({ width, height });
  png.data.set(rgba);
  return new Uint8Array(PNG.sync.write(png));
}

/**
 * Resolves `supersample` x `supersample` samples per pixel to RGBA8. Alpha is the share of
 * samples that hold a key; the colour is that of the most frequent key (the lowest key wins a
 * tie). Pixels with no sample are transparent black.
 */
export function resolveIndexed(
  samples: Int32Array, width: number, height: number, supersample: number,
  colourOf: (key: number) => readonly [number, number, number],
): Uint8Array {
  const ss = supersample;
  const w = width * ss;
  const out = new Uint8Array(width * height * 4);
  const keys: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      keys.length = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const key = samples[(y * ss + sy) * w + (x * ss + sx)] ?? NO_KEY;
          if (key !== NO_KEY) keys.push(key);
        }
      }
      if (keys.length === 0) continue;
      keys.sort((a, b) => a - b);
      let best = keys[0] ?? 0;
      let bestRun = 0;
      let run = 0;
      for (let i = 0; i < keys.length; i++) {
        run = i > 0 && keys[i] === keys[i - 1] ? run + 1 : 1;
        if (run > bestRun) {
          bestRun = run;
          best = keys[i] ?? 0;
        }
      }
      const [r, g, b] = colourOf(best);
      const o = (y * width + x) * 4;
      out[o] = r;
      out[o + 1] = g;
      out[o + 2] = b;
      out[o + 3] = Math.round((keys.length / (ss * ss)) * 255);
    }
  }
  return out;
}
