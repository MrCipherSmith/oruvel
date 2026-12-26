import { describe, expect, it } from "vitest";

import { textCatalogues } from "./index";
import { keeperTexts } from "./keepersSet";
import { routeTexts } from "./routesSet";
import { compileTownSheet, loadTownSheet, rawTownSheet } from "./townSheet";

const raw = rawTownSheet as Record<string, unknown> & { readonly advice: readonly Record<string, unknown>[] };
const withFirst = (patch: object): unknown => ({ ...raw, advice: [{ ...raw.advice[0], ...patch }, ...raw.advice.slice(1)] });

describe("the tunables of the town's sheet", () => {
  it("compile, and every advice has its words in both languages", () => {
    const { advice } = loadTownSheet();
    for (const words of [{ ...textCatalogues.ru, ...keeperTexts.ru, ...routeTexts.ru }, { ...textCatalogues.en, ...keeperTexts.en, ...routeTexts.en }] as readonly Readonly<Record<string, string>>[]) for (const { id } of advice) expect(words[`council.advice.${id}`], id).toBeTruthy();
  });

  it("put what costs the town something before what may wait", () => {
    const { advice } = loadTownSheet();
    const waits = advice.findIndex((row) => !row.opens);
    expect(waits).toBeGreaterThan(0);
    expect(advice.slice(waits).some((row) => row.opens)).toBe(false);
  });

  it("refuse a missing note, an unknown key, fact or page, and a matter that is named twice", () => {
    expect(() => compileTownSheet({ ...raw, _note: "" })).toThrow("note");
    expect(() => compileTownSheet({ ...raw, more: 1 })).toThrow("more");
    expect(() => compileTownSheet(withFirst({ fact: "gossip" }))).toThrow("fact");
    expect(() => compileTownSheet(withFirst({ page: "overview" }))).toThrow("page");
    expect(() => compileTownSheet(withFirst({ atLeast: 0 }))).toThrow("atLeast");
    expect(() => compileTownSheet(withFirst({ id: "thirst" }))).toThrow("once");
  });
});
