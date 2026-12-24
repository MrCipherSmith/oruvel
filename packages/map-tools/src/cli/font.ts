// A 3x5 pixel face for the labels of map contact sheets, drawn for this tool: capitals,
// digits and a few marks. Lower-case letters are drawn as capitals.

const GLYPHS: Readonly<Record<string, readonly string[]>> = {
  A: ["###", "#.#", "###", "#.#", "#.#"],
  B: ["##.", "#.#", "##.", "#.#", "##."],
  C: ["###", "#..", "#..", "#..", "###"],
  D: ["##.", "#.#", "#.#", "#.#", "##."],
  E: ["###", "#..", "##.", "#..", "###"],
  F: ["###", "#..", "##.", "#..", "#.."],
  G: ["###", "#..", "#.#", "#.#", "###"],
  H: ["#.#", "#.#", "###", "#.#", "#.#"],
  I: [".#.", ".#.", ".#.", ".#.", ".#."],
  J: ["..#", "..#", "..#", "#.#", "###"],
  K: ["#.#", "#.#", "##.", "#.#", "#.#"],
  L: ["#..", "#..", "#..", "#..", "###"],
  M: ["#.#", "###", "###", "#.#", "#.#"],
  N: ["###", "#.#", "#.#", "#.#", "#.#"],
  O: ["###", "#.#", "#.#", "#.#", "###"],
  P: ["###", "#.#", "###", "#..", "#.."],
  Q: ["###", "#.#", "#.#", "###", "..#"],
  R: ["###", "#.#", "##.", "#.#", "#.#"],
  S: ["###", "#..", "###", "..#", "###"],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
  U: ["#.#", "#.#", "#.#", "#.#", "###"],
  V: ["#.#", "#.#", "#.#", "#.#", ".#."],
  W: ["#.#", "#.#", "###", "###", "#.#"],
  X: ["#.#", "#.#", ".#.", "#.#", "#.#"],
  Y: ["#.#", "#.#", ".#.", ".#.", ".#."],
  Z: ["###", "..#", ".#.", "#..", "###"],
  "0": [".#.", "#.#", "#.#", "#.#", ".#."],
  "1": [".#.", "##.", ".#.", ".#.", "###"],
  "2": ["##.", "..#", ".#.", "#..", "###"],
  "3": ["##.", "..#", ".#.", "..#", "##."],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "##.", "..#", "##."],
  "6": [".##", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", ".#.", ".#.", ".#."],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "##."],
  "#": ["#.#", "###", "#.#", "###", "#.#"],
  "-": ["...", "...", "###", "...", "..."],
  ".": ["...", "...", "...", "...", ".#."],
  ":": ["...", ".#.", "...", ".#.", "..."],
  "/": ["..#", "..#", ".#.", "#..", "#.."],
  "+": ["...", ".#.", "###", ".#.", "..."],
  ",": ["...", "...", "...", ".#.", "#.."],
  "(": ["..#", ".#.", ".#.", ".#.", "..#"],
  ")": ["#..", ".#.", ".#.", ".#.", "#.."],
};

const GLYPH_WIDTH = 3;
const GLYPH_HEIGHT = 5;

/** Width in pixels of a text at the given pixel size. */
export function textWidth(text: string, size: number): number {
  return text.length * (GLYPH_WIDTH + 1) * size;
}

/** Height in pixels of a line of text. */
export function textHeight(size: number): number {
  return GLYPH_HEIGHT * size;
}

/** Draws text into an RGBA picture; (x, y) is its top-left corner. */
export function drawText(
  rgba: Uint8Array, width: number, height: number, x: number, y: number, text: string, size: number,
  colour: readonly [number, number, number],
): void {
  let left = x;
  for (const ch of text.toUpperCase()) {
    const glyph = GLYPHS[ch];
    if (glyph !== undefined) {
      for (let gy = 0; gy < GLYPH_HEIGHT; gy++) {
        for (let gx = 0; gx < GLYPH_WIDTH; gx++) {
          if ((glyph[gy] ?? "")[gx] !== "#") continue;
          for (let py = y + gy * size; py < y + (gy + 1) * size; py++) {
            for (let px = left + gx * size; px < left + (gx + 1) * size; px++) {
              if (px < 0 || py < 0 || px >= width || py >= height) continue;
              const o = (py * width + px) * 4;
              rgba[o] = colour[0];
              rgba[o + 1] = colour[1];
              rgba[o + 2] = colour[2];
              rgba[o + 3] = 255;
            }
          }
        }
      }
    }
    left += (GLYPH_WIDTH + 1) * size;
  }
}
