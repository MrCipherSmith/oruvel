// The top bar's numbers and the mission's goals, read from plain facts and from a small city.
import type { MissionSpec } from "@rc/content";
import type { GoalAnswer } from "@rc/sim-core";
import { createSim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import en from "../../../../packages/content/text/en.json";
import ru from "../../../../packages/content/text/ru.json";

import { createDoneReader, createGoalReader, createMonthlyChange, moodSample, storedUnits } from "./cityReadings";
import { content, openLand, rowPath, testSim } from "./testSupport";

describe("moodSample", () => {
  it("names five steps of equal width from 0 to 100", () => {
    expect([0, 19, 20, 50, 79, 80, 100].map((mood) => moodSample(mood).step)).toEqual([1, 1, 2, 3, 4, 5, 5]);
    expect(moodSample(50)).toEqual({ nameKey: "mood.step.2", step: 3, steps: 5 });
  });
  it("a town that food or water does not reach is 'Uneasy' at best, however high work lifts the number", () => {
    expect(moodSample(70, true)).toEqual({ nameKey: "mood.step.1", step: 2, steps: 5 });
    expect(moodSample(10, true).step).toBe(1);
  });
  it("hears the granary: 'Calm' at best while the food falls short of the harvest, 'Uneasy' at best without any, and says why", () => {
    const food = (state: "short" | "lasts" | "harvest" | "close", gone = false) => ({ state, gone });
    expect(moodSample(95, false, food("short"))).toEqual({ nameKey: "mood.step.2", step: 3, steps: 5, heldKey: "ui.status.mood.held.short" });
    expect(moodSample(95, false, food("short", true))).toEqual({ nameKey: "mood.step.1", step: 2, steps: 5, heldKey: "ui.status.mood.held.gone" });
    // A harvest that lies on the plots does not feed a town without a crumb.
    expect(moodSample(95, false, food("harvest", true)).step).toBe(2);
    for (const state of ["lasts", "close", "harvest"] as const) expect(moodSample(95, false, food(state))).toEqual(moodSample(95));
    // A mood that is low for reasons of its own is left as it is, and so is the word of famine.
    expect(moodSample(45, false, food("short"))).toEqual(moodSample(45));
    expect(moodSample(95, true, food("short"))).toEqual(moodSample(95, true));
  });
});

describe("createMonthlyChange", () => {
  const at = (yearIndex: number, monthIndex: number) => ({ yearIndex, monthIndex });
  it("counts what the month added to the year's ledger", () => {
    const change = createMonthlyChange(10, 3);
    expect(change.note(at(0, 3), -40)).toBe(-40); // the month of the founding: all of it
    expect(change.note(at(0, 3), -300)).toBe(-300);
    expect(change.note(at(0, 4), -300)).toBe(0);
    expect(change.note(at(0, 4), -250)).toBe(50);
  });
  it("begins again with the year, whose ledger begins at nothing", () => {
    const change = createMonthlyChange(10, 3);
    change.note(at(0, 9), -500);
    expect(change.note(at(1, 0), -20)).toBe(-20);
    expect(change.note(at(1, 1), -50)).toBe(-30);
    // A month skipped over the turn of the year: the new ledger is all that is known.
    expect(change.note(at(2, 1), 15)).toBe(15);
  });
  it("counts from the loading on when a city is loaded in the middle of a month", () => {
    const change = createMonthlyChange(10, 3);
    expect(change.note(at(4, 6), 120)).toBe(0);
    expect(change.note(at(4, 6), 100)).toBe(-20);
  });
  it("agrees with the purse of a real city", () => {
    const mission = content.missions[0] as MissionSpec;
    const { view, enqueue, applyCommands } = createSim(content, openLand(12, 8), mission, 3);
    const change = createMonthlyChange(content.calendar.months.length, mission.startMonth);
    const before = view.funds;
    enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(1, 6, 3) });
    applyCommands();
    expect(view.funds).toBeLessThan(before);
    expect(change.note(view.date(), view.ledger().thisYearTotal)).toBe(view.funds - before);
  });
});

describe("createGoalReader", () => {
  it("passes on the core's progress and verdict, with label objects that stay the same", () => {
    const answers: GoalAnswer[] = [
      { kind: "population", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: 3, target: 5, met: false },
      { kind: "housing_tier", good: -1, tier: 1, strand: -1, knot: -1, building: -1, current: 8, target: 8, met: true },
      { kind: "stock", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: 0, target: 9, met: false },
      { kind: "promises_kept", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: 1, target: 2, met: false },
    ];
    const read = createGoalReader({ goals: () => answers }, content);
    const first = read();
    expect(first).toMatchObject([
      { id: "population-0", labelKey: "goal.population.label", value: 3, target: 5, met: false },
      { id: "housing_tier-1", labelKey: "goal.housingTier.label", labelParams: { tier: { key: content.housing.tiers[1]?.nameKey } }, value: 8, target: 8, met: true },
      { labelKey: "goal.foodStock.label" },
      { labelKey: "goal.promisesKept.label", value: 1, target: 2 },
    ]);
    expect(read()[1]?.labelParams).toBe(first[1]?.labelParams);
  });
  it("a goods goal for a food says that it counts the granaries, and how much of the good the stalls hold beside it (browser round 2, first-time player D-2)", () => {
    const barley = content.goods.findIndex((good) => good.id === "barley");
    const stall = content.buildings.findIndex((kind) => kind.role === "vendor");
    const granary = content.buildings.findIndex((kind) => kind.role === "storage");
    // Two stalls with 9 and 5 (and 6 on the way to one), a granary with 30 (the goal's own count is the core's), and a slot that is no longer alive.
    const kinds = [stall, granary, stall, stall];
    const held = [9, 30, 5, 40];
    const alive = [1, 1, 1, 0];
    const buildings = { slots: 4, alive, kind: kinds, stock: (slot: number, good: number) => (good === barley ? (held[slot] ?? 0) : 0), slotOf: (id: number) => id };
    // A buyer of the first stall on the way with 6, a vendor of it on the round (its number is an allowance, not a load), and a carter of the granary.
    const buyer = content.walkers.kinds.findIndex((kind) => kind.behaviour !== "patrol");
    const vendor = content.walkers.kinds.findIndex((kind) => kind.behaviour === "patrol");
    const owners = [0, 0, 1];
    const walkers = { slots: 3, alive: [1, 1, 1], amount: [6, 30, 12], kind: [buyer, vendor, buyer], ownerOf: (slot: number) => owners[slot] ?? -1, goodOf: () => barley };
    const goals: GoalAnswer[] = [{ kind: "stock", good: barley, tier: -1, strand: -1, knot: -1, building: -1, current: 30, target: 60, met: false }, { kind: "population", good: -1, tier: -1, strand: -1, knot: -1, building: -1, current: 3, target: 5, met: false }];
    const read = createGoalReader({ goals: () => goals, buildings: buildings as never, walkers: walkers as never }, content);
    expect(read()[0]).toMatchObject({
      labelKey: "goal.stock.label.food", labelParams: { good: { key: "good.barley.name" } }, value: 30, target: 60, met: false,
      noteKey: "goal.stock.note", noteParams: { stalls: 20 },
    });
    // Other goals carry no such note; nor does a goods goal read without the buildings.
    expect(read()[1]).not.toHaveProperty("noteKey");
    expect(createGoalReader({ goals: () => goals }, content)()[0]).not.toHaveProperty("noteKey");
    for (const texts of [ru, en] as Record<string, string>[]) {
      expect(texts["goal.stock.label.food"]).toContain("{good}");
      expect(texts["goal.stock.note"]).toContain("{stalls}");
    }
  });
  it("counts the stores as the core's own goal does: a good or all food, in storage buildings that stand (storedUnits)", () => {
    const kindOf = (role: string): number => content.buildings.findIndex((kind) => kind.role === role);
    const good = (id: string): number => content.goods.findIndex((one) => one.id === id);
    const kinds = [kindOf("storage"), kindOf("vendor"), kindOf("storage"), kindOf("storage")];
    const alive = [1, 1, 1, 0];
    const buildings = { slots: 4, alive, kind: kinds, stock: (slot: number) => slot + 1 } as never;
    const foods = content.goods.filter((one) => one.category === "food").length;
    expect(storedUnits(buildings, content, good("barley"))).toBe(1 + 3);
    expect(storedUnits(buildings, content, -1)).toBe((1 + 3) * foods);
  });
  it("reads every figure a finished mission can have, and nothing while it is played", () => {
    const house = content.buildings.findIndex((kind) => kind.role === "house");
    const mission = (goals: MissionSpec["goals"]): MissionSpec => ({ ...(content.missions[0] as MissionSpec), goals });
    const status = { status: "playing" };
    const view = {
      mission: status, city: () => ({ population: 30, funds: -7 }), walkers: { slots: 0 },
      buildings: { slots: 3, alive: [1, 1, 0], kind: [house, house, house], tier: [0, 2, 2], residents: [12, 18, 99], stock: () => 0 },
    } as never;
    const goals = [
      { kind: "population", atLeast: 1 }, { kind: "housing_tier", tier: 1, residents: 1 }, { kind: "funds", atLeast: 1 }, { kind: "promises_kept", atLeast: 1 },
    ] as const;
    const read = createDoneReader(view, content, mission(goals));
    expect(read()).toBeNull();
    status.status = "governing";
    // The view keeps no count of promises outside a goal: no figure rather than a wrong one.
    expect(read()?.figures.map((figure) => [figure.kind, figure.value])).toEqual([["population", 30], ["housing_tier", 18], ["funds", -7]]);
    expect(createDoneReader(view, content, null)()).toBeNull();
  });
  it("gives no goals in a city without a mission", () => {
    expect(createGoalReader(testSim(openLand(12, 8)).view, content)()).toEqual([]);
  });
});
