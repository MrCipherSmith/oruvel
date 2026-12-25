// The drawn parts of the clay and the cords (src/clay): their colours are slots of the palette, they
// are small and never move, and the build leaves them files. The page's security policy takes
// pictures from its own address only, so one written into a style sheet as data would not be drawn.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8");
const pictures = Object.keys(import.meta.glob("../clay/*.svg", { query: "?raw", import: "default", eager: true }));
const sheets = Object.keys(import.meta.glob("../components/**/*.css", { query: "?raw", import: "default", eager: true }));
const palette = new Set([...read("../../../asset-kit/src/palette.ts").matchAll(/#[0-9a-f]{6}/gi)].map(([hex]) => hex.toUpperCase()));

describe("the clay and the cords", () => {
  it("take a slab's edge away in words the build keeps", () => {
    // The build's style compressor empties the short form, and the edge would stay.
    for (const file of sheets) expect(read(file), file).not.toMatch(/border-image:\s*none/);
  });

  it("are drawn in the palette, in small still pictures", () => {
    expect(pictures.length).toBeGreaterThan(5);
    for (const file of pictures) {
      const text = read(file);
      const colours = [...text.matchAll(/#[0-9a-f]{3,8}\b/gi)].map(([hex]) => hex.toUpperCase());
      expect(colours.length, file).toBeGreaterThan(0);
      for (const colour of colours) expect(palette.has(colour), `${file} ${colour}`).toBe(true);
      expect(text.length, file).toBeLessThan(2048);
      expect(text, file).not.toMatch(/<(?:filter|animate|script|image)/);
    }
  });

  it("are files of their own, and every one is used", () => {
    const asked = sheets.flatMap((file) => [...read(file).matchAll(/clay\/([a-z-]+\.svg)([^"]*)"/g)].map(([, name, query]) => ({ file, name, query })));
    for (const { file, name, query } of asked) expect(query, `${file} ${name ?? ""}`).toBe("?no-inline");
    expect([...new Set(asked.map(({ name }) => name))].sort()).toEqual(pictures.map((file) => file.replace("../clay/", "")).sort());
  });
});
