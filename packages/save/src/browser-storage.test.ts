// persist() and estimate() wrappers (SAV-M8, SAV-S2): typed results whether the API is
// there, missing, refusing or failing.
import { describe, expect, it } from "vitest";
import { estimateStorage, headroomFor, isPersisted, platformStorageManager, requestPersistence } from "./browser-storage";
import type { SaveResult } from "./result";

function reason(result: SaveResult<unknown>): string {
  return result.ok ? "ok" : result.reason;
}

const failing = (): Promise<never> => Promise.reject(new Error("not allowed here"));

describe("persist() and estimate()", () => {
  it("answer `unsupported` when the platform has no such API", async () => {
    expect(platformStorageManager()).toBeUndefined(); // Node: no navigator.storage
    for (const manager of [undefined, {}]) {
      const results = [await requestPersistence(manager), await isPersisted(manager), await estimateStorage(manager)];
      expect(results.map(reason)).toEqual(["save.unsupported.noPersistApi", "save.unsupported.noPersistApi", "save.unsupported.noEstimateApi"]);
      for (const result of results) expect(result.ok ? "" : result.kind).toBe("unsupported");
    }
    expect(reason(await requestPersistence())).toBe("save.unsupported.noPersistApi");
    expect(reason(await estimateStorage())).toBe("save.unsupported.noEstimateApi");
  });

  it("report the browser's answer, granted or declined", async () => {
    let asked = 0;
    const granted = { persist: () => { asked++; return Promise.resolve(true); }, persisted: () => Promise.resolve(true) };
    const declined = { persist: () => Promise.resolve(false), persisted: () => Promise.resolve(false) };
    expect(await requestPersistence(granted)).toEqual({ ok: true, value: true });
    expect(asked).toBe(1);
    expect(await isPersisted(granted)).toEqual({ ok: true, value: true });
    expect(asked).toBe(1); // asking about the state does not request it
    expect(await requestPersistence(declined)).toEqual({ ok: true, value: false }); // a refusal is an answer, not an error
    expect(await isPersisted(declined)).toEqual({ ok: true, value: false });
  });

  it("answer `blocked` when the call fails", async () => {
    const manager = { persist: failing, persisted: failing, estimate: failing };
    for (const result of [await requestPersistence(manager), await isPersisted(manager), await estimateStorage(manager)]) {
      expect(reason(result)).toBe("save.blocked.denied");
      expect(result.ok ? "" : result.detail).toContain("not allowed here");
    }
  });

  it("turn an estimate into usage, quota and headroom, with missing numbers as null", async () => {
    const full = await estimateStorage({ estimate: () => Promise.resolve({ usage: 3000000, quota: 10000000 }) });
    expect(full).toEqual({ ok: true, value: { usage: 3000000, quota: 10000000, headroom: 7000000 } });
    const over = await estimateStorage({ estimate: () => Promise.resolve({ usage: 12, quota: 10 }) });
    expect(over.ok && over.value.headroom).toBe(0);
    const partial = await estimateStorage({ estimate: () => Promise.resolve({ usage: 5 }) });
    expect(partial).toEqual({ ok: true, value: { usage: 5, quota: null, headroom: null } });
    const odd = await estimateStorage({ estimate: () => Promise.resolve({ usage: Number.NaN, quota: -1 }) });
    expect(odd).toEqual({ ok: true, value: { usage: null, quota: null, headroom: null } });
    const none = await estimateStorage({ estimate: () => Promise.resolve(undefined as never) });
    expect(none).toEqual({ ok: true, value: { usage: null, quota: null, headroom: null } });
  });

  it("judge headroom for a save of a given size", () => {
    const report = { usage: 0, quota: 10000, headroom: 10000 };
    expect(headroomFor(report, 2000, 5000)).toBe("enough");
    expect(headroomFor(report, 2000, 8000)).toBe("enough");
    expect(headroomFor(report, 2001, 8000)).toBe("low");
    expect(headroomFor({ usage: null, quota: null, headroom: null }, 2000, 5000)).toBe("unknown");
  });
});
