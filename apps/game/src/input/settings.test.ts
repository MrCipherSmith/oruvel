import type { JsonValue } from "@rc/save";
import { describe, expect, it } from "vitest";

import { INPUT_SETTINGS_KEY, inputSettingsFrom, keepInputSettings, nextScrollGesture, readInputSettings, type InputSettingsStore } from "./settings";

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

describe("the player's input setting", () => {
  it("reads what was kept with care: anything else is the default, 'by device'", () => {
    expect(inputSettingsFrom(null)).toEqual({ scrollGesture: "auto" });
    expect(inputSettingsFrom("pan")).toEqual({ scrollGesture: "auto" });
    expect(inputSettingsFrom({ scrollGesture: "sideways" })).toEqual({ scrollGesture: "auto" });
    expect(inputSettingsFrom({ scrollGesture: "pan" })).toEqual({ scrollGesture: "pan" });
    expect(inputSettingsFrom({ scrollGesture: "zoom", more: 1 })).toEqual({ scrollGesture: "zoom" });
  });

  it("keeps the setting among the storage's small values and reads it back", async () => {
    const store = memory();
    expect(await readInputSettings(store)).toEqual({ scrollGesture: "auto" });
    keepInputSettings(store, { scrollGesture: "pan" });
    expect(store.kept[INPUT_SETTINGS_KEY]).toEqual({ scrollGesture: "pan" });
    expect(await readInputSettings(store)).toEqual({ scrollGesture: "pan" });
  });

  it("goes on with the default when the storage cannot be read or written", async () => {
    const broken: InputSettingsStore = { readMeta: () => Promise.reject(new Error("closed")), writeMeta: () => Promise.reject(new Error("closed")) };
    expect(await readInputSettings(broken)).toEqual({ scrollGesture: "auto" });
    expect(() => keepInputSettings(broken, { scrollGesture: "zoom" })).not.toThrow();
  });

  it("goes round the three settings", () => {
    expect(nextScrollGesture("auto")).toBe("zoom");
    expect(nextScrollGesture("zoom")).toBe("pan");
    expect(nextScrollGesture("pan")).toBe("auto");
  });
});
