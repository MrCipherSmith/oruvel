import { loadAllTexts } from "@rc/content";
import { describe, expect, it } from "vitest";

import { PLURAL_CATEGORIES } from "./format";
import { PSEUDO_LONG_FACTOR, pseudoLongCatalogue, pseudoLongText, visibleLength } from "./pseudoLong";

const parameters = (text: string): string[] => (text.match(/\{[A-Za-z][A-Za-z0-9]*\}/g) ?? []).sort();

const PLURAL_KEY = new RegExp(`^(.+)\\.(${PLURAL_CATEGORIES.join("|")})$`);

/** Bases of the countable messages of a catalogue: keys that end in a plural category. */
function pluralBases(keys: readonly string[]): string[] {
  const bases = new Set<string>();
  for (const key of keys) {
    const match = PLURAL_KEY.exec(key);
    if (match?.[1] !== undefined) bases.add(match[1]);
  }
  return [...bases].sort();
}

/** The texts of every mission, not only those of the first download. */
const textCatalogues = await loadAllTexts();

describe("text catalogues", () => {
  const ruKeys = Object.keys(textCatalogues.ru).sort();
  const enKeys = Object.keys(textCatalogues.en).sort();

  it("have identical key sets (UI-M7)", () => {
    expect(enKeys.filter((key) => !ruKeys.includes(key))).toEqual([]);
    expect(ruKeys.filter((key) => !enKeys.includes(key))).toEqual([]);
  });

  it("have no empty text, and keys are stable dotted ids", () => {
    for (const key of ruKeys) {
      expect(key, key).toMatch(/^[a-z][A-Za-z0-9]*(\.[A-Za-z0-9_]+)+$/);
      expect((textCatalogues.ru[key] ?? "").trim(), `ru ${key}`).not.toBe("");
      expect((textCatalogues.en[key] ?? "").trim(), `en ${key}`).not.toBe("");
    }
  });

  it("use the same parameters in both languages", () => {
    for (const key of ruKeys) {
      expect(parameters(textCatalogues.en[key] ?? ""), key).toEqual(parameters(textCatalogues.ru[key] ?? ""));
    }
  });

  it("give every countable message all four plural forms (UI-M8)", () => {
    const bases = pluralBases(ruKeys);
    expect(bases.length).toBeGreaterThan(0);
    for (const base of bases) {
      for (const category of PLURAL_CATEGORIES) {
        expect(textCatalogues.ru[`${base}.${category}`], `${base}.${category}`).toBeTypeOf("string");
        expect(textCatalogues.ru[`${base}.${category}`], `${base}.${category}`).toContain("{count}");
      }
    }
  });

  it("write Russian text in Cyrillic and keep the source language out of the English drafts", () => {
    // The one exception: the names of the languages, each in its own, so that whoever landed in
    // the wrong one finds the way back.
    for (const key of ruKeys.filter((key) => !key.startsWith("ui.settings.language"))) {
      const visible = (textCatalogues.ru[key] ?? "").replace(/\{[A-Za-z0-9]+\}/g, "");
      if (/\p{L}/u.test(visible)) expect(visible, `ru ${key}`).toMatch(/[\u0400-\u04FF]/);
      expect(textCatalogues.en[key] ?? "", `en ${key}`).not.toMatch(/[\u0400-\u04FF]/);
    }
  });
});

describe("pseudo-long catalogue (FR-I18N-06)", () => {
  const long = pseudoLongCatalogue(textCatalogues.ru);

  it("has the same keys and makes every text at least 40% longer", () => {
    expect(Object.keys(long).sort()).toEqual(Object.keys(textCatalogues.ru).sort());
    for (const key of Object.keys(long)) {
      const source = textCatalogues.ru[key] ?? "";
      expect(visibleLength(long[key] ?? ""), key).toBeGreaterThanOrEqual(Math.ceil(visibleLength(source) * PSEUDO_LONG_FACTOR));
      expect(visibleLength(long[key] ?? ""), key).toBeLessThanOrEqual(Math.ceil(visibleLength(source) * PSEUDO_LONG_FACTOR) + 1);
    }
  });

  it("keeps parameters and the original text", () => {
    for (const key of Object.keys(long)) {
      const source = textCatalogues.ru[key] ?? "";
      expect(parameters(long[key] ?? ""), key).toEqual(parameters(source));
      expect((long[key] ?? "").startsWith(source), key).toBe(true);
    }
    expect(pseudoLongText("Казна")).toBe("Казна к");
    expect(pseudoLongText("{speed}×")).toBe("{speed}× ·");
    expect(pseudoLongText("Цели: {met} из {total}")).toBe("Цели: {met} из {total} цел");
  });
});
