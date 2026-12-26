// The block `guests` of a mission (D_far_guests; compile/guests.ts): what mission 2 ships, and that broken terms are refused.
import { describe, expect, it } from "vitest";
import { ContentError, compileContent } from "./index";
import type { MissionSpec } from "./index";
import { loadMission2Content, rawMission2Content } from "./mission2";

const set2 = loadMission2Content();
const { guests, visitors } = set2.missions[0] as MissionSpec;
if (guests === null) throw new Error("mission 2 names no guests");
type Row = Record<string, unknown>;

describe("the guests of mission 2", () => {
  it("three peoples, one choice of two each, from the third year on and not every year, in a month no caravan has", () => {
    expect(guests.peoples.map((people) => set2.walkers.kinds[people.walker]?.id)).toEqual(["ilmeshta", "dorruvan", "berrolum"]);
    for (const { choices } of guests.peoples) expect(choices).toHaveLength(2);
    expect(guests.firstFrom).toBe(3);
    expect(guests.gapFrom).toBeGreaterThan(1);
    expect(visitors?.months).not.toContain(guests.month);
    // They are gone again before a caravan that fell due while they were here has waited too long.
    expect(guests.stayDays).toBeLessThanOrEqual(visitors?.waitDays ?? 0);
  });

  it("they never keep a caravan waiting, and with it the grain it brings: both visits before the next one fit, with every day of waiting used", () => {
    const { calendar } = set2;
    const [months, days] = [calendar.months.length, calendar.daysPerMonth];
    const way = 8; // Days from the edge of the valley to the granary, as the settler's towns have it.
    if (visitors === null) throw new Error("no caravan calls on mission 2");
    const visit = (from: number, one: { readonly waitDays: number; readonly stayDays: number }): number => from + one.waitDays + 2 * way + one.stayDays;
    for (const month of visitors.months) {
      const next = Math.min(...visitors.months.map((other) => (other - month + months - 1) % months + 1)) * days;
      const due = ((guests.month - month + months) % months) * days;
      // Only the caravan before them stands between them and their month.
      if (due < next) expect(visit(Math.max(due, visit(0, visitors)), guests), String(month)).toBeLessThan(next);
    }
  });

  it("a gift that lasts is over before the next guests can come, and what is taken is what is paid for", () => {
    const { calendar } = set2;
    const year = calendar.months.length * calendar.daysPerMonth;
    for (const choice of guests.peoples.flatMap((people) => people.choices)) {
      expect(choice.days).toBeLessThan(guests.gapFrom * year);
      expect(choice.units > 0).toBe(choice.good >= 0);
    }
  });
});

describe("broken terms are refused", () => {
  const altered = (change: (guests: Row, mission: Row) => void) => (): unknown => {
    const missions = JSON.parse(JSON.stringify(rawMission2Content.missions)) as Row[];
    const [mission] = missions;
    if (mission === undefined) throw new Error("no mission");
    change(mission["guests"] as Row, mission);
    return compileContent({ ...rawMission2Content, missions });
  };
  const choice = (at: number, change: (row: Row) => void) => altered((terms) => {
    change((((terms["peoples"] as Row[])[at] as Row)["choices"] as Row[])[0] as Row);
  });

  it.each([
    ["the caravan's month", altered((terms) => { terms["month"] = "thresh"; })],
    ["years the wrong way round", altered((terms) => { terms["gapYears"] = { from: 5, to: 3 }; })],
    ["a people twice", altered((terms) => { (terms["peoples"] as Row[])[1] = (terms["peoples"] as Row[])[0] as Row; })],
    ["the caravan's own leader", altered((terms) => { ((terms["peoples"] as Row[])[0] as Row)["walker"] = "naveth_carter"; })],
    ["three choices", altered((terms) => { const list = ((terms["peoples"] as Row[])[0] as Row)["choices"] as Row[]; list.push({ kind: "harvest", percent: 5, days: 240 }); })],
    ["a gift without an end", choice(0, (row) => { row["days"] = 5000; })],
    ["an unknown gift", choice(0, (row) => { row["kind"] = "luck"; })],
    ["a number of another gift", choice(0, (row) => { row["rings"] = 5; })],
    ["a good nobody keeps", choice(1, (row) => { row["good"] = "moonlight"; })],
  ])("%s", (_, make) => {
    expect(make).toThrow(ContentError);
  });
});
