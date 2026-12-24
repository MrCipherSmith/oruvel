import type { JsonValue } from "@rc/save";
import { describe, expect, it } from "vitest";

import { INPUT_SETTINGS_KEY, inputSettingsFrom, keepInputSettings, nextPanPace, nextScrollGesture, readInputSettings, type InputSettingsStore } from "./settings";

const memory = (start: Record<string, JsonValue> = {}): InputSettingsStore & { readonly kept: Record<string, JsonValue> } => {
  const kept = { ...start };
  return {
    kept,
    readMeta: (key) => Promise.resolve({ ok: true, value: kept[key] ?? null }),
    writeMeta: (key, value) => {
      kept[key] = value;
      return Promise.resolve({ ok: true, value: null });
    },
  };
};

const USUAL = { scrollGesture: "auto", edgeScroll: true, panPace: "usual" } as const;

describe("the player's input settings", () => {
  it("reads what was kept with care, each part for itself: anything else is its default", () => {
    for (const odd of [null, "pan", [], { scrollGesture: "sideways", edgeScroll: 1, panPace: "wild" }]) expect(inputSettingsFrom(odd)).toEqual(USUAL);
    // What an earlier version kept: one setting, and the others are new.
    expect(inputSettingsFrom({ scrollGesture: "pan" })).toEqual({ ...USUAL, scrollGesture: "pan" });
    expect(inputSettingsFrom({ edgeScroll: false, panPace: "quick", more: 1 })).toEqual({ ...USUAL, edgeScroll: false, panPace: "quick" });
  });

  it("keeps the settings among the storage's small values and reads them back", async () => {
    const store = memory();
    expect(await readInputSettings(store)).toEqual(USUAL);
    const chosen = { scrollGesture: "pan", edgeScroll: false, panPace: "calm" } as const;
    keepInputSettings(store, chosen);
    expect(store.kept[INPUT_SETTINGS_KEY]).toEqual(chosen);
    expect(await readInputSettings(store)).toEqual(chosen);
  });

  it("goes on with the defaults when the storage cannot be read or written", async () => {
    const broken: InputSettingsStore = { readMeta: () => Promise.reject(new Error("closed")), writeMeta: () => Promise.reject(new Error("closed")) };
    expect(await readInputSettings(broken)).toEqual(USUAL);
    expect(() => keepInputSettings(broken, USUAL)).not.toThrow();
  });

  it("goes round the three gestures and the three paces", () => {
    expect([nextScrollGesture("auto"), nextScrollGesture("zoom"), nextScrollGesture("pan")]).toEqual(["zoom", "pan", "auto"]);
    expect([nextPanPace("calm"), nextPanPace("usual"), nextPanPace("quick")]).toEqual(["usual", "quick", "calm"]);
  });
});
