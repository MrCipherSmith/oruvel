// The inspector's answer about a house: will its people stay, since when, and what would
// mend what it lacks. Houses come from a real simulation; the town around them is given.
import type { Command, HouseAnswer, HouseNeed, NeedLine } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import ru from "../../../../packages/content/text/ru.json";
import { content, mapFromRows, rowPath, testSim } from "../loop/testSupport";
import { houseNeedsModel, type HouseNeedsFacts } from "./houseNeeds";
import { needWords } from "./needWords";
import { townFacts, type TownFacts } from "./townFacts";

const catalogue: Readonly<Record<string, string>> = ru;
const TICKS_PER_MONTH = content.calendar.ticksPerDay * content.calendar.daysPerMonth;
const rows = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);
const road: Command = { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) };
const lotFar: Command = { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 5, y1: 7 };
const lotNear: Command = { kind: "placeLots", building: "house_lot", x0: 20, y0: 6, x1: 21, y1: 7 };
const well: Command = { kind: "placeBuilding", building: "well", x: 22, y: 5 };

/** A town after some months, and the answer about its first house. */
function house(commands: readonly Command[], months: number): { house: HouseAnswer; town: TownFacts } {
  const sim = testSim(mapFromRows("needs-test", rows));
  for (const command of commands) sim.enqueue(command);
  expect(sim.applyCommands().rejected).toEqual([]);
  for (let tick = 0; tick < months * TICKS_PER_MONTH; tick++) sim.step();
  const answer = sim.view.house(0);
  if (answer === null) throw new Error("slot 0 is no house");
  return { house: answer, town: townFacts(sim.view, content) };
}

const facts = (from: { house: HouseAnswer; town: TownFacts }, more: Partial<HouseNeedsFacts> = {}): HouseNeedsFacts => ({
  ...from, content, dryDays: null, groundwaterNear: true, wellReach: 5, maxTier: 1, noWay: false, mood: 70, harvestMonth: "calendar.month.sickle", ...more,
});

describe("what a house needs", () => {
  it("warns that people will leave a house with neither water nor food, since when, and names the well", () => {
    const from = house([road, lotFar], 1);
    expect(from.house.residents).toBeGreaterThan(0);
    const answer = houseNeedsModel(facts(from, { dryDays: 14 }));
    expect(answer).toMatchObject({
      state: "warning", verdictKey: "guide.house.verdict.leaving",
      verdictParams: { months: { key: "guide.span.months", count: content.housing.abandonMonths } },
      sinceKey: "guide.house.since.days", sinceParams: { days: { key: "guide.span.days", count: 14 } },
    });
    expect(answer.lines.map((line) => [line.id, line.met, line.fixKey])).toEqual([
      ["water", false, "guide.fix.well"],
      ["food", false, "guide.fix.food.plot"],
    ]);
    expect(answer.lines[0]?.fixParams).toEqual({ reach: { key: "guide.span.tiles", count: 5 } });
  });

  it("does not say \"for 0 days\"", () => {
    const from = house([road, lotFar], 1);
    expect(houseNeedsModel(facts(from, { dryDays: 0 }))).toMatchObject({ state: "warning", sinceKey: null });
    expect(houseNeedsModel(facts(from, { dryDays: null }))).toMatchObject({ state: "warning", sinceKey: null });
  });

  it("counts the months that are left down as the dry days pass, never below one", () => {
    const from = house([road, lotFar], 1);
    const monthsLeft = (dryDays: number): unknown => houseNeedsModel(facts(from, { dryDays })).verdictParams?.["months"];
    const days = content.calendar.daysPerMonth;
    expect(monthsLeft(0)).toEqual({ key: "guide.span.months", count: 3 });
    expect(monthsLeft(days)).toEqual({ key: "guide.span.months", count: 2 });
    expect(monthsLeft(days * 2 + 3)).toEqual({ key: "guide.span.months", count: 1 });
    expect(monthsLeft(days * 9)).toEqual({ key: "guide.span.months", count: 1 });
  });

  it("says when no well can help: no groundwater near the house", () => {
    const from = house([road, lotFar], 1);
    const answer = houseNeedsModel(facts(from, { groundwaterNear: false }));
    expect(answer.lines[0]).toMatchObject({ id: "water", met: false, fixKey: "guide.fix.wellNoGroundwater" });
    // Where carriers water empty lots too, the house is not lost: a carrier can help.
    const carried = houseNeedsModel(facts(from, { groundwaterNear: false, carriersWaterLots: true }));
    expect(carried.lines[0]).toMatchObject({ met: false, fixKey: "guide.fix.wellNoGroundwater.carried" });
  });

  it("names the first missing link between the field and the larder", () => {
    const from = house([road, lotFar], 1);
    const fix = (town: Partial<TownFacts>): unknown => houseNeedsModel(facts({ house: from.house, town: { ...from.town, ...town } })).lines[1]?.fixKey;
    expect(fix({})).toBe("guide.fix.food.plot");
    expect(fix({ plots: 1 })).toBe("guide.fix.food.granary");
    expect(fix({ plots: 1, storages: 1 })).toBe("guide.fix.food.stall");
    expect(fix({ plots: 1, storages: 1, stalls: 1 })).toBe("guide.fix.food.harvest");
    expect(fix({ plots: 1, storages: 1, stalls: 1, storedFood: 30 })).toBe("guide.fix.food.vendor");
    // Browser round 2, first-time player D-2: the granaries are empty and the stalls are not. "The town has food" would
    // contradict the goal's "0 of 60"; the line says where the food is, by the town's own count.
    const stallOnly = houseNeedsModel(facts({ house: from.house, town: { ...from.town, plots: 1, storages: 1, stalls: 1, storedFood: 0, stallFood: 14 } })).lines[1];
    expect(stallOnly).toMatchObject({ fixKey: "guide.fix.food.vendor.stallOnly", fixParams: { stalls: 14 } });
    expect(catalogue["guide.fix.food.vendor.stallOnly"]).toContain("{stalls}");
    expect(houseNeedsModel(facts({ house: from.house, town: { ...from.town, plots: 1, storages: 1, stalls: 1 } }, { harvestMonth: null })).lines[1]?.fixKey).toBe("guide.fix.food.wait");
  });

  it("is calm about a house with water: its people stay", () => {
    const from = house([road, lotNear, well], 1);
    expect(from.house.waterLevel).toBeGreaterThan(0);
    const answer = houseNeedsModel(facts(from));
    expect(answer).toMatchObject({ state: "fine", verdictKey: "guide.house.verdict.waterOnly", sinceKey: null });
    expect(answer.lines[0]).toMatchObject({ id: "water", met: true, fixKey: null, stateKey: "guide.house.water.yes" });
    expect(answer.lines[1]).toMatchObject({ id: "food", met: false });
  });

  it("speaks of a lot nobody lives on: free, awaited, cut off, or a town nobody comes to", () => {
    const from = house([road, lotFar], 0);
    expect(from.house.residents).toBe(0);
    const verdict = (more: Partial<HouseNeedsFacts>, answer: Partial<HouseAnswer> = {}): string => houseNeedsModel(facts({ house: { ...from.house, ...answer }, town: from.town }, more)).verdictKey;
    expect(verdict({}, { arriving: 0 })).toBe("guide.house.verdict.vacant");
    expect(verdict({}, { arriving: 4 })).toBe("guide.house.verdict.awaited");
    expect(verdict({ noWay: true }, { arriving: 0 })).toBe("guide.house.verdict.noWay");
    expect(verdict({ mood: content.housing.migrationMinMood - 1 }, { arriving: 0 })).toBe("guide.house.verdict.noOneComes");
    expect(houseNeedsModel(facts(from)).state).toBe("empty");
  });

  it("tells of a house about to fall a step with the need and the months left", () => {
    const from = house([road, lotNear, well], 1);
    const need = (id: HouseNeed, met: boolean, more: Partial<NeedLine> = {}): NeedLine => ({ need: id, met, good: -1, service: -1, have: met ? 1 : 0, want: 1, ...more });
    const falling: HouseAnswer = { ...from.house, warning: true, failingNeed: "need.food", checksUntilFall: 2, needs: [need("need.water", true), need("need.food", false)] };
    expect(houseNeedsModel(facts({ house: falling, town: from.town }))).toMatchObject({
      state: "warning", verdictKey: "guide.house.verdict.falling",
      verdictParams: { need: { key: "need.food" }, months: { key: "guide.span.months", count: 2 } },
      sinceKey: "guide.house.since.checks", sinceParams: { count: content.housing.fallGraceMonths - 2, limit: content.housing.fallGraceMonths },
    });
    // Everything is there again, and the core counts only at the month's end: no word against the lines below it (evening builder D-3).
    const back: HouseAnswer = { ...falling, needs: falling.needs.map((line) => ({ ...line, met: true })) };
    expect(houseNeedsModel(facts({ house: back, town: from.town }))).toMatchObject({ state: "fine", verdictKey: "guide.house.verdict.recovering", sinceKey: null });
  });

  it("calls a need by one name: clean water by the one who carries it, a good and a service by their own (evening builder D-4, D-14, D-15)", () => {
    const line = (need: HouseNeed, more: Partial<NeedLine> = {}): NeedLine => ({ need, met: false, good: -1, service: -1, have: 0, want: 1, ...more });
    expect(needWords(content, line("need.water"))).toEqual({ labelKey: "need.water" });
    expect(needWords(content, line("need.water", { have: 1, want: 2 }))).toEqual({ labelKey: "service.clean_water.name", stateKey: "ui.inspector.need.failing.carried" });
    expect(needWords(content, line("need.good", { good: 0 }))).toEqual({ labelKey: content.goods[0]?.nameKey });
    expect(needWords(content, line("need.service", { service: 0 }))).toEqual({ labelKey: content.services[0]?.nameKey });
    expect(needWords(content, line("need.desirability", { met: true }))).toEqual({ labelKey: "need.desirability", stateKey: "ui.inspector.need.enough" });
  });

  it("has every sentence it can say in the catalogue", () => {
    const keys = [
      "guide.house.verdict.leaving", "guide.house.verdict.falling", "guide.house.verdict.recovering", "ui.inspector.need.failing.carried", "ui.inspector.need.enough", "guide.house.verdict.waterOnly", "guide.house.verdict.foodOnly", "guide.house.verdict.rising",
      "guide.house.verdict.content", "guide.house.verdict.vacant", "guide.house.verdict.awaited", "guide.house.verdict.noOneComes", "guide.house.verdict.noWay",
      "guide.house.since.days", "guide.house.since.checks", "guide.house.water.yes", "guide.house.water.no", "guide.house.food.yes", "guide.house.food.low", "guide.house.food.no",
      "guide.fix.well", "guide.fix.wellNoGroundwater", "guide.fix.food.plot", "guide.fix.food.granary", "guide.fix.food.stall", "guide.fix.food.harvest", "guide.fix.food.wait", "guide.fix.food.vendor",
    ];
    for (const key of keys) expect(catalogue[key], key).toBeDefined();
  });
});
