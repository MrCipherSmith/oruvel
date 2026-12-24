// The rule of the music's mood on days that are made up: what is trouble, how long it must
// stand, and above all what is not trouble.
import { loadMusic } from "@rc/content";
import { describe, expect, it } from "vitest";

import { createMoodRule, type MoodFacts } from "./mood";

const { rule } = loadMusic();
/** A town past its opening on an ordinary day. */
const ORDINARY: MoodFacts = { day: 0, age: 400, residents: 150, foodTenths: 30, burning: 0, plots: 4, dryPlots: 0, floodMonth: false, inDebt: false, failing: false };

/** Plays days one after the other; `say` answers the mood of each day it was given. */
function town(start: Partial<MoodFacts> = {}) {
  const judge = createMoodRule(rule);
  let facts: MoodFacts = { ...ORDINARY, ...start };
  const say = (days: number, patch: Partial<MoodFacts> = {}): string[] => {
    const moods: string[] = [];
    for (let i = 0; i < days; i++) {
      facts = { ...facts, ...patch, day: facts.day + 1, age: facts.age + 1 };
      moods.push(judge(facts).mood);
    }
    return moods;
  };
  return { say, judge };
}
const only = (moods: readonly string[]): string => [...new Set(moods)].join();
const firstDay = (moods: readonly string[], mood: string): number => moods.indexOf(mood) + 1;

describe("the opening", () => {
  it("lasts until the town has its residents or its days, and an empty larder in it is no trouble", () => {
    const { say } = town({ age: 0, residents: 0, foodTenths: 0 });
    expect(only(say(60, { residents: 20 }))).toBe("start");
    expect(only(say(1, { residents: rule.startResidents, foodTenths: 25 }))).toBe("routine");
    const slow = town({ age: 0, residents: 12, foodTenths: 0 });
    expect(only(slow.say(rule.startDays - 1))).toBe("start");
    expect(only(slow.say(1, { foodTenths: 20 }))).toBe("routine");
  });

  it("does not come back when residents leave, and a fire breaks into it", () => {
    const { say } = town({ age: 0, residents: rule.startResidents });
    say(3);
    expect(only(say(3, { residents: rule.startResidents - 4 }))).toBe("routine");
    const young = town({ age: 0, residents: 10 });
    young.say(3);
    expect(young.say(rule.fireHoldDays + 1, { burning: 1 }).at(-1)).toBe("trouble");
    expect(young.say(rule.clearDays + 2, { burning: 0 }).at(-1)).toBe("start");
  });
});

describe("trouble", () => {
  it("comes with a fire after a day, with hunger after some days, with debt after a month", () => {
    expect(firstDay(town().say(40, { burning: 1 }), "trouble")).toBe(rule.fireHoldDays + 1);
    expect(firstDay(town().say(40, { foodTenths: rule.foodEnterTenths - 1 }), "trouble")).toBe(rule.foodHoldDays + 1);
    expect(firstDay(town().say(40, { inDebt: true }), "trouble")).toBe(rule.debtHoldDays + 1);
  });

  it("comes on the very day the town says that it empties, also in its opening", () => {
    expect(firstDay(town().say(3, { failing: true }), "trouble")).toBe(1);
    expect(firstDay(town({ age: 0, residents: 10 }).say(3, { failing: true }), "trouble")).toBe(1);
  });

  it("does not come with what passes at once, nor with an ordinary lean month", () => {
    const { say } = town();
    const days = [
      ...say(rule.fireHoldDays, { burning: 2 }), ...say(3, { burning: 0 }),
      ...say(rule.foodHoldDays, { foodTenths: 0 }), ...say(3, { foodTenths: 30 }),
      ...say(rule.debtHoldDays, { inDebt: true }), ...say(3, { inDebt: false }),
      ...say(100, { foodTenths: rule.foodEnterTenths }),
    ];
    expect(only(days)).toBe("routine");
  });

  it("comes when a tenth of the residents has gone within the window, not when two families of many did", () => {
    const { say } = town({ residents: 200 });
    say(5);
    expect(only(say(20, { residents: 188 }))).toBe("routine");
    expect(say(rule.leavingHoldDays + 1, { residents: 178 }).at(-1)).toBe("trouble");
    // The loss is news for as long as the window: after it the town is what it is.
    expect(only(say(200).slice(-60))).toBe("routine");
    const small = town({ residents: 55 });
    small.say(5);
    expect(only(small.say(60, { residents: 55 - rule.leavingMinResidents + 1 }))).toBe("routine");
  });

  it("comes when the flood left half of the plots dry, for that month only", () => {
    const { say } = town();
    expect(only(say(24, { floodMonth: true, dryPlots: 1 }))).toBe("routine");
    expect(only(say(60, { floodMonth: false, dryPlots: 4 }))).toBe("routine"); // the dry season after it
    expect(say(24, { floodMonth: true, dryPlots: 2 }).at(-1)).toBe("trouble");
    expect(say(rule.clearDays + 1, { floodMonth: false }).at(-1)).toBe("routine");
    expect(only(town({ plots: 1 }).say(24, { floodMonth: true, dryPlots: 1 }))).toBe("routine");
  });

  it("ends only when nothing has stood for a while, and hunger only with some food in hand", () => {
    const { say } = town();
    say(10, { burning: 1 });
    expect(only(say(rule.clearDays - 1, { burning: 0 }))).toBe("trouble");
    say(1, { burning: 1 }); // it starts again: the count starts again too
    expect(firstDay(say(40, { burning: 0 }), "routine")).toBe(rule.clearDays + 1);
    say(10, { foodTenths: 5 });
    expect(only(say(60, { foodTenths: rule.foodLeaveTenths - 1 }))).toBe("trouble");
    expect(firstDay(say(40, { foodTenths: rule.foodLeaveTenths }), "routine")).toBe(rule.clearDays + 1);
  });

  it("names its causes, and none while it only fades", () => {
    const judge = createMoodRule(rule);
    judge({ ...ORDINARY, day: 1, burning: 1, inDebt: true });
    expect(judge({ ...ORDINARY, day: 9, burning: 1, inDebt: true })).toEqual({ mood: "trouble", causes: ["fire"] }); // days may be left out
    expect(judge({ ...ORDINARY, day: 10 })).toEqual({ mood: "trouble", causes: [] });
  });
});
