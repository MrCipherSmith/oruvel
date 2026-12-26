import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";

import { loadAllTexts } from "@rc/content";
import { describe, expect, it } from "vitest";

/** The texts of every mission, not only those of the first download. */
const textCatalogues = await loadAllTexts();
const here = new URL(".", import.meta.url);
const theme = readFileSync(new URL("../theme.css", here), "utf8");
const fontFiles = readdirSync(here).filter((name) => name.endsWith(".woff2"));
const faces = theme.match(/@font-face\s*\{[^}]*\}/g) ?? [];

/** All font files together (roadmap M1-07). */
const BUDGET_BYTES = 150_000;

function packageFile(family: string, path: string): URL {
  return new URL(path, pathToFileURL(createRequire(import.meta.url).resolve(`@fontsource-variable/${family}/package.json`)));
}

function rangesOf(face: string): [number, number][] {
  const list = /unicode-range:([^;]*);/.exec(face)?.[1] ?? "";
  return [...list.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].map((m) => [parseInt(m[1] ?? "", 16), parseInt(m[2] ?? m[1] ?? "", 16)]);
}

describe("bundled fonts (FR-I18N-05)", () => {
  it("are the unchanged files of the recorded packages, with their licence text", () => {
    expect(fontFiles.length).toBeGreaterThan(0);
    for (const name of fontFiles) {
      const family = name.split("-")[0] ?? "";
      expect(readFileSync(new URL(name, here)).equals(readFileSync(packageFile(family, `files/${name}`))), name).toBe(true);
      expect(readFileSync(new URL(`${family}-OFL.txt`, here), "utf8")).toBe(readFileSync(packageFile(family, "LICENSE"), "utf8"));
    }
  });

  it("stay inside the size budget", () => {
    const total = fontFiles.reduce((sum, name) => sum + readFileSync(new URL(name, here)).length, 0);
    expect(total).toBeLessThanOrEqual(BUDGET_BYTES);
  });

  it("are each named by one swapping face of the theme, by a local address", () => {
    expect(faces.map((face) => /url\("\.\/fonts\/([^"]+)"\)/.exec(face)?.[1]).sort()).toEqual([...fontFiles].sort());
    for (const face of faces) expect(face).toMatch(/font-display:\s*swap/);
    expect(theme).not.toMatch(/https?:|\/\/fonts/);
  });

  it("claim every character of both text catalogues, in every family", () => {
    const used = new Set(Object.values(textCatalogues).flatMap((catalogue) => [...JSON.stringify(catalogue)]));
    for (const letter of "ёЁ«»–—№") used.add(letter);
    for (const family of ["Onest", "Piazzolla"]) {
      const ranges = faces.filter((face) => face.includes(`"${family}"`)).flatMap(rangesOf);
      const missing = [...used].filter((c) => !ranges.some(([low, high]) => (c.codePointAt(0) ?? 0) >= low && (c.codePointAt(0) ?? 0) <= high));
      expect(missing, family).toEqual([]);
    }
  });
});
