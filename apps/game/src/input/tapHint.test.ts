// What is kept about the hint on tapping: a player who placed something by touch once is not told again.
import { describe, expect, it } from "vitest";

import type { InputSettingsStore } from "./settings";
import { TAP_HINT_KEY, keepTapKnown, readTapKnown } from "./tapHint";

const holding = (value: unknown): InputSettingsStore & { kept: Record<string, unknown> } => {
  const kept: Record<string, unknown> = { [TAP_HINT_KEY]: value };
  return {
    kept,
    readMeta: (key: string) => Promise.resolve({ ok: true, value: kept[key] ?? null }),
    writeMeta: (key: string, next: unknown) => {
      kept[key] = next;
      return Promise.resolve({ ok: true, value: null });
    },
  } as InputSettingsStore & { kept: Record<string, unknown> };
};

describe("the hint on tapping", () => {
  it("is not known until it was kept, and then it is", async () => {
    const store = holding(null);
    expect(await readTapKnown(store)).toBe(false);
    keepTapKnown(store);
    expect(await readTapKnown(store)).toBe(true);
  });

  it("anything else that was kept reads as not known", async () => {
    for (const odd of [1, "yes", [], {}, { placed: 1 }]) expect(await readTapKnown(holding(odd))).toBe(false);
  });

  it("a storage that cannot be read or written shows the hint again and breaks nothing", async () => {
    const broken: InputSettingsStore = { readMeta: () => Promise.reject(new Error("closed")), writeMeta: () => Promise.reject(new Error("closed")) };
    expect(await readTapKnown(broken)).toBe(false);
    expect(() => keepTapKnown(broken)).not.toThrow();
  });
});
