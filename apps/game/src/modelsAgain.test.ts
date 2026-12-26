import { describe, expect, it } from "vitest";
import { askForModelsAgain } from "./modelsAgain";

const settle = async (): Promise<void> => { for (let i = 0; i < 6; i++) await Promise.resolve(); };

describe("models that got lost", () => {
  it("are asked for again at longer and longer times until they are here", async () => {
    let left = 5;
    let drawn = 0;
    const waits: number[] = [];
    let call = (): void => undefined;
    const kit = { missing: [], get problems() { return left > 0 ? ["buildings/kiln"] : []; }, fetchLacking: () => Promise.resolve(--left === 0) };
    askForModelsAgain(kit, () => drawn++, (next, seconds) => { waits.push(seconds); call = next; });
    for (let i = 0; i < 5; i++) {
      call();
      await settle();
    }
    expect([waits, drawn]).toEqual([[3, 10, 30, 60, 60], 1]);
  });

  it("nothing is asked when nothing is missing, and a page that comes back asks at once", async () => {
    const timers: number[] = [];
    askForModelsAgain({ missing: [], problems: [], fetchLacking: () => Promise.reject(new Error("asked")) }, () => undefined, (_, s) => timers.push(s))();
    expect(timers).toEqual([]);
    let missing = ["buildings/kiln"];
    let drawn = 0;
    const now = askForModelsAgain({ get missing() { return missing; }, problems: [], fetchLacking: () => ((missing = []), Promise.resolve(true)) }, () => drawn++, () => undefined);
    now();
    now();
    await settle();
    expect(drawn).toBe(1);
  });
});
