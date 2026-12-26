import { readFileSync } from "node:fs";

import { textCatalogues } from "@rc/content";
import { keeperTexts } from "@rc/content/keepers";
import { routeTexts } from "@rc/content/routes";
import { describe, expect, it } from "vitest";

import demoTexts from "../mock/demoTexts.json";
import { scanSource, type Finding } from "./sourceScan";

const allSources = import.meta.glob("../**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
// Vitest hands style sheets to tests as stubs: only the paths are taken from the glob.
const styleSheets: Record<string, string> = {};
for (const file of Object.keys(import.meta.glob("../**/*.css", { query: "?raw", import: "default", eager: true }))) {
  styleSheets[file] = readFileSync(new URL(file, import.meta.url), "utf8");
}
const paletteSource = import.meta.glob("../../../asset-kit/src/palette.ts", { query: "?raw", import: "default", eager: true });

/** Shipped source: no tests, no declarations, not the guard itself (it holds sample text). */
const shipped = Object.entries(allSources).filter(
  ([file]) => !file.endsWith(".test.ts") && !file.endsWith(".d.ts") && !file.startsWith("./"),
);

/** What the package may say: the shared texts, and those of the Keepers, which come with the first mission that has some. */
const shippedTexts = { ...textCatalogues.ru, ...keeperTexts.ru, ...routeTexts.ru };
const show = (findings: readonly Finding[]): string[] => findings.map((f) => `${f.file}:${f.line} ${f.rule}: ${f.detail}`);
const scan = (file: string, text: string): string[] => scanSource(file, text, textCatalogues.ru).map((f) => f.rule);

describe("interface source guard", () => {
  it("finds the component files", () => {
    const files = shipped.map(([file]) => file);
    expect(files).toContain("../components/StatusCluster.tsx");
    expect(files).toContain("../mount.ts");
    expect(files.length).toBeGreaterThan(15);
  });

  it("finds no literal text, unknown key or forbidden import in the package (UI-M4, UI-M6)", () => {
    // The mock has its own stand-in texts, which are not in the shipped catalogues.
    const catalogueOf = (file: string) => (file.startsWith("../mock/") ? { ...shippedTexts, ...demoTexts.ru } : shippedTexts);
    const findings = shipped.flatMap(([file, text]) => scanSource(file, text, catalogueOf(file)));
    expect(show(findings)).toEqual([]);
  });

  it("catches text between tags and in text attributes", () => {
    expect(scan("a.tsx", "const a = <p>Hello</p>;")).toEqual(["literal-text"]);
    expect(scan("a.tsx", "const a = <p> – </p>;")).toEqual(["literal-text"]);
    expect(scan("a.tsx", 'const a = <button title="Pause" />;')).toEqual(["literal-text"]);
    expect(scan("a.tsx", 'const a = <img aria-label={on ? "On" : "Off"} />;')).toEqual(["literal-text", "literal-text"]);
  });

  it("catches text rendered from an expression", () => {
    expect(scan("a.tsx", 'const a = <p>{"Hello"}</p>;')).toEqual(["literal-text"]);
    expect(scan("a.tsx", 'const a = <p>{ready ? "Yes" : <b />}</p>;')).toEqual(["literal-text"]);
    expect(scan("a.tsx", "const a = <p>{`${n} of ${m}`}</p>;")).toEqual(["literal-text"]);
    expect(scan("a.tsx", 'const a = <p>{name ?? "nobody"}</p>;')).toEqual(["literal-text"]);
  });

  it("catches Russian text anywhere in code", () => {
    expect(scan("a.ts", 'export const a = "Казна";')).toEqual(["literal-text"]);
    expect(scan("a.ts", "export const a = `Год ${year}`;")).toEqual(["literal-text"]);
  });

  it("accepts keys, names, numbers of code and markup that is not text", () => {
    const fine = [
      'const a = <p class={styles.a} data-kind="x">{t("ui.time.pause")}</p>;',
      'const b = <button type="button" title={t("ui.time.pause")} aria-pressed={on}>{label}</button>;',
      'const c = <svg viewBox="0 0 16 16" role="img"><path d="M0 0 1 1Z" /></svg>;',
      'const d = <span style={{ inlineSize: `${share}%` }}>{kind === "a" ? first : second}</span>;',
      "const e = <ul>{items.map((item) => <li key={item.id}>{t(item.key)}</li>)}</ul>;",
    ].join("\n");
    expect(scan("a.tsx", fine)).toEqual([]);
  });

  it("catches a key that is not in the Russian catalogue", () => {
    expect(scan("a.tsx", 'const a = <p>{t("ui.time.nope")}</p>;')).toEqual(["unknown-key", "unknown-key"]);
    expect(scan("a.ts", 'export const a = tp("ui.time.pause", 2);')).toEqual(["unknown-key"]);
    expect(scan("a.ts", 'export const keys = ["mood.step.0", "mood.step.99"];')).toEqual(["unknown-key"]);
    expect(scan("a.ts", 'export const a = tp("ui.status.residents", 2);')).toEqual([]);
  });

  it("catches imports of the engine, the save store, package internals and the running core", () => {
    expect(scan("a.ts", 'import { Engine } from "@babylonjs/core";')).toEqual(["import"]);
    expect(scan("a.ts", 'import { openStore } from "@rc/save";')).toEqual(["import"]);
    expect(scan("a.ts", 'import { step } from "@rc/sim-core/kernel/step";')).toEqual(["import"]);
    expect(scan("a.ts", 'import { createSim } from "@rc/sim-core";')).toEqual(["import"]);
    expect(scan("a.ts", 'import type { Command } from "@rc/sim-core";')).toEqual([]);
    expect(scan("a.ts", 'import { textCatalogues } from "@rc/content";')).toEqual([]);
  });
});

describe("interface theme", () => {
  const palette = new Set(
    Object.values(paletteSource).flatMap((text) => text.match(/#[0-9A-Fa-f]{6}\b/g) ?? []).map((hex) => hex.toUpperCase()),
  );
  const theme = styleSheets["../theme.css"] ?? "";
  const slots = new Map<string, string>();
  for (const match of theme.matchAll(/--rc-slot-([a-z-]+):\s*(#[0-9A-Fa-f]{6})\b/g)) {
    slots.set(match[1] ?? "", (match[2] ?? "").toUpperCase());
  }

  it("finds the style sheets", () => {
    expect(Object.keys(styleSheets)).toContain("../components/YearRing.module.css");
    expect(theme).toContain("--rc-plate");
  });

  it("takes every colour from the style guide palette", () => {
    expect(palette.size).toBeGreaterThan(30);
    expect(slots.size).toBeGreaterThan(5);
    for (const [name, hex] of slots) {
      expect(palette.has(hex), `${name} ${hex}`).toBe(true);
    }
    const hexes = (theme.match(/#[0-9A-Fa-f]{3,8}\b/g) ?? []).map((hex) => hex.toUpperCase());
    expect(hexes.filter((hex) => !palette.has(hex))).toEqual([]);
  });

  it("keeps raw colours and pixel sizes out of component styles (UI-S1, UI-X1)", () => {
    for (const [file, text] of Object.entries(styleSheets)) {
      if (file === "../theme.css") continue;
      const body = text.replace(/\/\*[\s\S]*?\*\//g, "");
      expect(body.match(/#[0-9A-Fa-f]{3,8}\b|\brgba?\(|\bhsla?\(/g) ?? [], file).toEqual([]);
      expect(body.match(/\b\d*\.?\d+px\b/g) ?? [], file).toEqual([]);
    }
  });

  it("meets WCAG AA contrast for its text and plate pairs (UI-M12)", () => {
    const luminance = (hex: string): number => {
      const channel = (offset: number): number => {
        const c = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
        return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
    };
    const contrast = (a: string, b: string): number => {
      const [high, low] = [luminance(slots.get(a) ?? ""), luminance(slots.get(b) ?? "")].sort((x, y) => y - x);
      return ((high ?? 0) + 0.05) / ((low ?? 0) + 0.05);
    };
    const pairs: readonly (readonly [string, string])[] = [
      ["lime-wash", "opening-dark"],
      ["lime-wash-shade", "opening-dark"],
      ["lime-wash", "soil-wet"],
      ["lime-wash-shade", "soil-wet"],
      ["opening-dark", "gold-leaf"],
    ];
    for (const [text, plate] of pairs) {
      expect(contrast(text, plate), `${text} on ${plate}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});
