// A 3x5 pixel font for contact-sheet labels, drawn for this project: capitals, digits and a few
// marks. Lower-case letters are shown as capitals, except "x" (used in footprints such as 2x2).

const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: [".#.", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: [".##", "#..", "#..", "#..", ".##"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: [".##", "#..", "#.#", "#.#", ".##"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: ["###", ".#.", ".#.", ".#.", "###"],
  J: ["..#", "..#", "..#", "#.#", ".#."],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "#.#", "#.#", "#.#"],
  N: ["##.", "#.#", "#.#", "#.#", "#.#"],
  O: [".#.", "#.#", "#.#", "#.#", ".#."],
  P: ["##.", "#.#", "##.", "#..", "#.."],
  Q: [".#.", "#.#", "#.#", ".#.", "..#"],
  R: ["##.", "#.#", "##.", "#.#", "#.#"],
  S: [".##", "#..", ".#.", "..#", "##."],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#.#", "#.#", "#.#", "###", "#.#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", ".##", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  _: ["...", "...", "...", "...", "###"],
  "-": ["...", "...", "###", "...", "..."],
  ".": ["...", "...", "...", "...", ".#."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  ":": ["...", ".#.", "...", ".#.", "..."],
  x: ["...", "#.#", ".#.", "#.#", "..."],
};

export const GLYPH_WIDTH = 3;
export const GLYPH_HEIGHT = 5;

/** Width in pixels of a text at the given pixel scale. */
export function textWidth(text: string, scale: number): number {
  return text.length * (GLYPH_WIDTH + 1) * scale;
}

/** Draws text into an RGBA8 image; (x, y) is the top-left corner. */
export function drawText(
  rgba: Uint8Array, width: number, height: number, x: number, y: number, text: string, scale: number,
  colour: readonly [number, number, number],
): void {
  let cx = x;
  for (const ch of text) {
    const glyph = GLYPHS[ch] ?? GLYPHS[ch.toUpperCase()];
    if (glyph !== undefined) {
      for (let gy = 0; gy < GLYPH_HEIGHT; gy++) {
        const row = glyph[gy] ?? "";
        for (let gx = 0; gx < GLYPH_WIDTH; gx++) {
          if (row[gx] !== "#") continue;
          for (let py = 0; py < scale; py++) {
            for (let px = 0; px < scale; px++) {
              const ix = cx + gx * scale + px;
              const iy = y + gy * scale + py;
              if (ix < 0 || iy < 0 || ix >= width || iy >= height) continue;
              const o = (iy * width + ix) * 4;
              rgba[o] = colour[0];
              rgba[o + 1] = colour[1];
              rgba[o + 2] = colour[2];
              rgba[o + 3] = 255;
            }
          }
        }
      }
    }
    cx += (GLYPH_WIDTH + 1) * scale;
  }
}
