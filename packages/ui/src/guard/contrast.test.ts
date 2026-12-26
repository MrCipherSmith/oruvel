// Text and signs against the plates they stand on (FR-A11Y-02; WCAG 2.1 AA): 4.5 to 1 for text, 3 to 1
// for signs, edges that say something and the focus ring. Read from the style sheets themselves, so a
// colour changed in theme.css or in a component is judged at once.
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

const read = (file: string): string => readFileSync(new URL(file, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const theme = read("../theme.css");
const sheets = Object.keys(import.meta.glob("../components/**/*.css", { query: "?raw", import: "default", eager: true }));

type Colour = readonly [number, number, number];
const properties = new Map([...theme.matchAll(/(--rc-[a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [name ?? "", (value ?? "").trim()]));

/** The colour a value comes to, or null for one that is not plain (a gradient, something see-through). */
function colourOf(value: string): Colour | null {
  const text = value.trim();
  const hex = /^#([0-9a-f]{6})$/i.exec(text)?.[1];
  if (hex !== undefined) return [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as unknown as Colour;
  if (text === "black") return [0, 0, 0];
  if (text === "white") return [255, 255, 255];
  const name = /^var\((--rc-[a-z-]+)\)$/.exec(text)?.[1];
  if (name !== undefined) return colourOf(properties.get(name) ?? "");
  const mix = /^color-mix\(in srgb,\s*(.+?)\s+(\d+)%,\s*(.+)\)$/.exec(text);
  if (mix === null) return null;
  const [first, second] = [colourOf(mix[1] ?? ""), colourOf(mix[3] ?? "")];
  if (first === null || second === null) return null;
  const share = Number(mix[2]) / 100;
  return first.map((part, i) => part * share + (second[i] ?? 0) * (1 - share)) as unknown as Colour;
}

/** The same roles, with those a style sheet redefines for all that stands on its material. */
function within(rule: RegExp, sheet: string, judge: () => void): void {
  const own = [...(rule.exec(read(sheet))?.[1] ?? "").matchAll(/(--rc-[a-z-]+):\s*([^;]+);/g)].map(([, name, value]) => [name ?? "", (value ?? "").trim()] as const);
  expect(own.length, `${sheet} redefines roles`).toBeGreaterThan(0);
  const before = new Map(properties);
  for (const [name, value] of own) properties.set(name, value);
  try {
    judge();
  } finally {
    for (const [name, value] of before) properties.set(name, value);
  }
}

function light(colour: Colour): number {
  const [r, g, b] = colour.map((part) => (part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4)) as unknown as Colour;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(one: Colour, other: Colour): number {
  const [low, high] = [light(one), light(other)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
}
const role = (name: string): Colour => {
  const colour = colourOf(`var(--rc-${name})`);
  if (colour === null) throw new Error(`no plain colour --rc-${name}`);
  return colour;
};

const PLATES = ["plate", "plate-raised", "plate-sunk"] as const;

describe("contrast of the interface", () => {
  it("measures as the standard says", () => {
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([118, 118, 118], [255, 255, 255])).toBeCloseTo(4.54, 2);
  });

  it("ink is readable on linen, a seal's word on its clay, and a shop's words on the drovers' cloth", () => {
    within(/\.linen \{([^}]*)\}/, "../components/plate.module.css", () => {
      for (const plate of PLATES) for (const text of ["text", "text-muted", "active", "notice", "met"]) expect(contrast(role(text), role(plate)), `${text} on ${plate} of linen`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(role("on-active"), role("active"))).toBeGreaterThanOrEqual(4.5);
      for (const cord of ["cord", "cord-bare"]) expect(contrast(role(cord), role("plate")), `${cord} on linen`).toBeGreaterThanOrEqual(cord === "cord" ? 3 : 2);
    });
    expect(contrast(role("slot-lime-wash"), role("seal"))).toBeGreaterThanOrEqual(4.5);
    within(/\.head \{([^}]*)\}/, "../components/Shop.module.css", () => {
      for (const text of ["text", "text-muted"]) expect(contrast(role(text), role("cloth")), `${text} on the cloth`).toBeGreaterThanOrEqual(4.5);
    });
  });

  it("small words on clay have more than the least, and the signs of a lump stand out", () => {
    expect(contrast(role("text-muted"), role("plate"))).toBeGreaterThanOrEqual(6.5);
    expect(contrast(role("on-alarm"), role("alarm"))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(role("on-active"), role("notice"))).toBeGreaterThanOrEqual(4.5);
    for (const cord of ["cord", "cord-met", "cord-lacks"]) for (const plate of ["plate", "plate-sunk"]) expect(contrast(role(cord), role(plate)), `${cord} on ${plate}`).toBeGreaterThanOrEqual(3);
  });

  it("text is readable on every plate", () => {
    for (const plate of PLATES) for (const text of ["text", "text-muted", "active"]) expect(contrast(role(text), role(plate)), `${text} on ${plate}`).toBeGreaterThanOrEqual(4.5);
    for (const text of ["rising", "falling", "notice", "trouble", "met"]) expect(contrast(role(text), role("plate")), `${text} on plate`).toBeGreaterThanOrEqual(4.5);
  });

  it("signs, their edges and the focus ring stand out from every plate", () => {
    for (const plate of PLATES) {
      for (const sign of ["focus", "active", "notice", "trouble", "met", "rising", "falling", "water"]) expect(contrast(role(sign), role(plate)), `${sign} on ${plate}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("wherever a style sheet sets both, its text is readable on its own ground", () => {
    const found: string[] = [];
    let judged = 0;
    for (const file of sheets) {
      for (const [, selector, body] of read(file).matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const value = (name: string): string => [...(body ?? "").matchAll(/(?:^|;)\s*([a-z-]+):\s*([^;]+)/g)].filter(([, key]) => key === name).pop()?.[2] ?? "";
        const text = colourOf(value("color"));
        const ground = colourOf(value("background") === "" ? value("background-color") : value("background"));
        if (text === null || ground === null) continue;
        judged += 1;
        const ratio = contrast(text, ground);
        const name = `${file} ${(selector ?? "").trim().replace(/\s+/g, " ")}`;
        if (ratio < 4.5) found.push(`${name}: ${ratio.toFixed(2)}`);
      }
    }
    expect(judged).toBeGreaterThan(20);
    expect(found.join("\n")).toBe("");
  });
});
