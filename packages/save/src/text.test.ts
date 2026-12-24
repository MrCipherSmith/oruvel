// Every code this package can hand to the interface is a text key in both catalogues, and
// every failure comes with one next step (SAV-M13, FR-SAVE-10).
import { describe, expect, it } from "vitest";
import { missingTextKeys, textCatalogues } from "@rc/content";
import { CRASH_ACTIONS, CRASH_CODES } from "./crash";
import { SAVE_NEXT_STEPS, explainFailure } from "./explain";
import type { SaveActivity } from "./explain";
import { SAVE_FAILURE_KINDS, SAVE_FAILURE_REASONS, fail } from "./result";

const keys = [...SAVE_FAILURE_REASONS, ...SAVE_NEXT_STEPS, ...CRASH_CODES, ...CRASH_ACTIONS];
const activities: readonly SaveActivity[] = ["save", "load", "import"];

describe("texts of the save package", () => {
  it("exist in Russian and in English, and are not each other's copies", () => {
    expect(missingTextKeys(textCatalogues.ru, keys)).toEqual([]);
    expect(missingTextKeys(textCatalogues.en, keys)).toEqual([]);
    for (const key of keys) {
      expect(textCatalogues.ru[key], key).toMatch(/[а-яё]/i);
      expect(textCatalogues.en[key], key).toMatch(/^[^а-яё]+$/i);
    }
  });

  it("are all used: the catalogues hold no save or crash text without a code", () => {
    const known = new Set<string>(keys);
    expect(Object.keys(textCatalogues.ru).filter((key) => /^(save|crash)\./.test(key) && !known.has(key))).toEqual([]);
  });

  it("every reason has a kind and one next step for every activity, and every step is reachable", () => {
    const reached = new Set<string>();
    for (const reason of SAVE_FAILURE_REASONS) {
      expect(SAVE_FAILURE_KINDS).toContain(reason.split(".")[1]);
      expect(fail(reason).kind).toBe(reason.split(".")[1]);
      for (const during of activities) {
        const text = explainFailure(fail(reason), during);
        expect(text.message).toBe(reason);
        expect(SAVE_NEXT_STEPS).toContain(text.nextStep);
        reached.add(text.nextStep);
      }
    }
    expect([...reached].sort()).toEqual([...SAVE_NEXT_STEPS].sort());
  });

  it("the step fits what was being done", () => {
    const step = (reason: Parameters<typeof fail>[0], during: SaveActivity): string => explainFailure(fail(reason), during).nextStep;
    expect(activities.map((during) => step("save.corrupt.badChecksum", during))).toEqual(["save.next.tryAgain", "save.next.openOlder", "save.next.otherFile"]);
    expect(step("save.quota.full", "save")).toBe("save.next.freeSpace");
    expect(step("save.blocked.upgrade", "save")).toBe("save.next.closeOtherTabs");
    expect(step("save.unsupported.versionTooNew", "load")).toBe("save.next.updateGame");
  });
});
