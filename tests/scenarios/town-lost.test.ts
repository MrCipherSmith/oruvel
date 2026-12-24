// How a town is lost, and how it is saved (decision D_town_lost; rule in sim-core
// systems/mission/trouble.ts, rows in systems/mission/annals.ts): famine, thirst, the people
// who stay away, the count of nearly empty months, the end, saves in the middle of it, and
// the annals. The town is the small one of town.ts; what it is robbed of is said in each test.
import { describe, expect, it } from "vitest";
import type { MissionDef } from "@rc/content";
import { ANNAL_FIELDS, MISSION_STATUSES, TOWN_STAGES, createSim, loadSim } from "../../packages/sim-core/src/index";
import type { SaveDoc } from "../../packages/sim-core/src/index";
import { compileContent, missingTextKeys, rawBaseContent, textCatalogues } from "../../packages/content/src/index";
import { demolishArea, placeBuilding, placeRoad } from "./dsl";
import { DAYS_PER_MONTH, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, TOWN, content, foundTown, sandboxMission, slotsOf, strictMission, tierIndex, townOf, valley } from "./town";
import type { Town } from "./town";

const rule = content.trouble;
const STALL = placeBuilding("food_stall", TOWN.stall[0], TOWN.stall[1]);
const WELLS = TOWN.wells.map(([x, y]) => placeBuilding("well", x, y));
const noStall = demolishArea(TOWN.stall[0], TOWN.stall[1], TOWN.stall[0], TOWN.stall[1]);
const noWells = TOWN.wells.map(([x, y]) => demolishArea(x, y, x, y));

/** Steps to the next first tick of a month and through it. */
function monthOn(town: Town, months = 1): void {
  for (let i = 0; i < months; i++) town.run((Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH + 1);
}
/** The small town once it has stood: fed, with water, and counted. */
function standing(mission?: MissionDef): Town {
  const town = foundTown(mission);
  for (let i = 0; i < 20 && !town.view.trouble.stood; i++) monthOn(town);
  if (!town.view.trouble.stood) throw new Error("test: the town never stood");
  town.events.length = 0;
  return town;
}
/** Runs until the town's stage is `stage`, by months. */
function untilStage(town: Town, stage: string, months = 60): void {
  for (let i = 0; town.view.trouble.stage !== stage; i++) {
    if (i >= months) throw new Error(`test: stage ${stage} not reached, the town is at ${town.view.trouble.stage}`);
    monthOn(town);
  }
}
/** A saved town with some of its numbers changed: a moment that would take years to play. */
function altered(town: Town, change: (city: SaveDoc["city"], doc: SaveDoc) => void): Town {
  const doc = town.sim.serialize();
  change(doc.city, doc);
  return townOf(loadSim(content, doc));
}
/** The town with all but `keep` of its people gone at once. */
function emptied(town: Town, keep: number, change: (city: SaveDoc["city"]) => void = () => undefined): Town {
  return altered(town, (city, doc) => {
    let left = keep;
    const residents = doc.buildings.columns["residents"] as Uint16Array;
    for (let i = 0; i < residents.length; i++) {
      residents[i] = Math.min(residents[i] as number, left);
      left -= residents[i] as number;
    }
    city.migrantsDue = 0;
    change(city);
  });
}

describe("famine and thirst of the whole town", () => {
  it("without a stall: named in the first month with its time to go, nobody new comes, and from the fourth month families leave", () => {
    const town = standing();
    town.order(noStall);
    untilStage(town, "trouble");
    const told = town.eventsOf("townWant");
    expect(told.map(({ want, months, monthsUntilLeaving }) => [want, months, monthsUntilLeaving])).toEqual([["famine", 1, rule.famine.months - 1]]);
    expect(town.view.trouble).toMatchObject({ stage: "trouble", famineMonths: 1, famineUntilLeaving: 3, thirstMonths: 0, fewMonths: 0 });
    expect(town.view.trouble.hasFood()).toBe(false);
    expect(town.view.city().familiesIfMonthBegan).toBe(0);
    monthOn(town, rule.famine.months - 1);
    expect(town.view.trouble.stage).toBe("leaving");
    const rows = town.view.annals();
    // Not one family set out after the first month that was counted, and none was lost to hunger before the fourth.
    expect(rows.slice(-(rule.famine.months - 2)).map((row) => [row.came, row.leftHunger])).toEqual([[0, 0], [0, 0]]);
    monthOn(town, 3);
    expect(town.view.annals().slice(-3).reduce((sum, row) => sum + row.leftHunger, 0)).toBeGreaterThan(0);
    // A family is never bigger than one that comes.
    for (const event of town.eventsOf("residentsChanged")) if (event.change < 0 && event.tick > town.view.tick - 3 * TICKS_PER_MONTH) expect(-event.change).toBeLessThanOrEqual(content.housing.migrationFamilySize);
  });

  it("one month above the line ends the famine, and families come again", () => {
    const town = standing();
    town.order(noStall);
    untilStage(town, "leaving");
    expect(town.order(STALL)).toEqual([]);
    for (let i = 0; i < 6 && town.view.trouble.famineMonths > 0; i++) monthOn(town);
    expect(town.view.trouble).toMatchObject({ stage: "none", famineMonths: 0 });
    expect(town.eventsOf("townWant").at(-1)).toMatchObject({ want: "famine", months: 0, monthsUntilLeaving: 0 });
    monthOn(town, 2);
    expect(town.view.annals().slice(-3).reduce((sum, row) => sum + row.came, 0)).toBeGreaterThan(0);
  });

  it("without a well: thirst, and no family is sent to a lot without water", () => {
    const town = standing();
    town.order(...noWells);
    monthOn(town);
    expect(town.view.trouble).toMatchObject({ stage: "trouble", thirstMonths: 1 });
    expect(town.view.trouble.hasWater()).toBe(false);
    untilStage(town, "leaving");
    monthOn(town, 4);
    expect(town.view.annals().slice(-6).every((row) => row.came === 0)).toBe(true);
    expect(town.view.annals().reduce((sum, row) => sum + row.leftThirst + row.leftBoth, 0)).toBeGreaterThan(0);
  });

  it("is not counted before the town has stood: people still try a place without water while a town settles in", () => {
    const town = foundTown();
    town.order(noStall, ...noWells);
    monthOn(town, 12);
    expect(town.eventsOf("townWant")).toEqual([]);
    expect(town.view.trouble).toMatchObject({ stage: "none", stood: false });
    expect(town.view.annals().filter((row) => row.came > 0).length).toBeGreaterThan(2);
  });
});

describe("a nearly empty town", () => {
  it("is lost at the fifth month's end, with a word in every month before; the end takes no orders and brings nobody", () => {
    const town = emptied(standing(), 9);
    town.order(noStall, ...noWells);
    const stages: string[] = [];
    for (let i = 0; i < rule.fewMonths; i++) {
      monthOn(town);
      stages.push(town.view.trouble.stage);
    }
    expect(stages).toEqual(["few", "few", "few", "lastMonth", "lost"]);
    expect(town.eventsOf("townFew").map((event) => [event.months, event.monthsLeft])).toEqual([[1, 4], [2, 3], [3, 2], [4, 1], [5, 0]]);
    const lost = town.eventsOf("townLost");
    expect(lost.length).toBe(1);
    expect(lost[0]?.tick).toBe(town.view.tick - 1);
    expect(town.view.mission).toMatchObject({ status: "lost", wonTick: -1 });
    expect(town.order(STALL, placeRoad("road_dirt", [0, 1], [3, 1]), { kind: "devGrantFunds", amount: 5 } as never)).toEqual(["reject.mission.lost", "reject.mission.lost", "reject.mission.lost"]);
    monthOn(town, 3);
    expect(town.eventsOf("townLost").length).toBe(1);
    expect(town.view.city().familiesIfMonthBegan).toBe(0);
    expect(town.fork().sim.hash()).toBe(town.sim.hash());
  });

  it("twenty residents clear the count, and a month in which the town grew is passed over", () => {
    const town = standing();
    const four = emptied(town, 9, (city) => { city.fewMonths = 4; });
    // The annals say who lived there a month ago: fewer than now.
    const residents = ANNAL_FIELDS.indexOf("residents");
    const grew = altered(four, (city) => { city.annals[city.annals.length - ANNAL_FIELDS.length + residents] = 5; });
    grew.order(noStall, ...noWells);
    monthOn(grew);
    expect(grew.view.trouble).toMatchObject({ stage: "lastMonth", fewMonths: 4 });
    expect(grew.eventsOf("townFew")).toEqual([]);
    const enough = emptied(town, rule.fewResidents, (city) => { city.fewMonths = 4; });
    enough.order(noStall, ...noWells);
    monthOn(enough);
    expect(enough.view.trouble.fewMonths).toBe(0);
    expect(enough.eventsOf("townFew").map((event) => [event.months, event.monthsLeft])).toEqual([[0, 0]]);
  });

  it("is saved from nobody at all by what is built on the last day of the last month", () => {
    const start = standing();
    // Grain lies in the granary: a stall and a well are all that is missing.
    const town = altered(emptied(start, 0, (city) => { city.fewMonths = 4; }), (city) => { city.funds = 500; });
    expect(town.order({ kind: "devFillStorage", x: TOWN.granary[0], y: TOWN.granary[1], good: "barley" }, noStall, ...noWells)).toEqual([]);
    const left = town.fork();
    const lastDay = (Math.floor(town.view.tick / TICKS_PER_MONTH) + 1) * TICKS_PER_MONTH - TICKS_PER_DAY;
    town.run(lastDay);
    expect(town.view.trouble.stage).toBe("lastMonth");
    expect(town.order(STALL, ...WELLS)).toEqual([]);
    expect([town.view.trouble.hasFood(), town.view.trouble.hasWater()]).toEqual([true, true]);
    monthOn(town);
    monthOn(left);
    expect([town.view.mission.status, left.view.mission.status]).toEqual(["playing", "lost"]);
    monthOn(town, 6);
    expect(town.view.trouble).toMatchObject({ stage: "none", fewMonths: 0 });
    expect(town.view.city().population).toBeGreaterThanOrEqual(rule.fewResidents);
  });

  it("goes on after a victory, which stays recorded", () => {
    const won = standing({ ...strictMission(1500, "fair", tierIndex("mud_hut")), goals: [{ kind: "population", atLeast: 30 }] } as unknown as MissionDef);
    expect(won.view.mission.status).toBe("won");
    const wonTick = won.view.mission.wonTick;
    expect(won.order({ kind: "continueMission", choice: "stayAndGovern" })).toEqual([]);
    const town = emptied(won, 4);
    town.order(noStall, ...noWells);
    monthOn(town, rule.fewMonths);
    expect(town.view.mission).toMatchObject({ status: "lost", wonTick });
    expect(town.fork().view.mission).toMatchObject({ status: "lost", wonTick });
    expect(town.view.mission.canContinue("moveOn")).toBe("reject.mission.notWon");
  });

  it("a sandbox city is never lost, and neither is a town that never stood", () => {
    for (const town of [foundTown(sandboxMission("fair")), foundTown()]) {
      town.order(noStall, ...noWells);
      town.run(3 * TICKS_PER_YEAR);
      expect(town.view.mission.status).toBe("playing");
      expect([...town.eventsOf("townWant"), ...town.eventsOf("townFew"), ...town.eventsOf("townLost")]).toEqual([]);
    }
  });

  it("a save in the middle of the count goes on to the same end in the same tick", () => {
    const town = emptied(standing(), 9);
    town.order(noStall, ...noWells);
    monthOn(town, 2);
    const twin = town.fork();
    const end = town.view.tick + 5 * DAYS_PER_MONTH * TICKS_PER_DAY;
    for (const each of [town, twin]) each.run(end);
    expect(twin.view.mission.status).toBe("lost");
    expect(twin.sim.hash()).toBe(town.sim.hash());
    expect(twin.eventsOf("townLost")).toEqual(town.eventsOf("townLost"));
  });
});

describe("the annals", () => {
  it("one row for every month, whose people add up", () => {
    const town = standing();
    town.order(noStall);
    monthOn(town, 14);
    const rows = town.view.annals();
    expect(rows.map((row) => row.month)).toEqual(rows.map((_, i) => i));
    let people = 0;
    for (const row of rows) {
      people += row.came - row.leftFire - row.leftHunger - row.leftThirst - row.leftBoth - row.leftFall - row.leftCleared;
      expect(row.residents, `month ${String(row.month)}`).toBe(people);
      expect([row.fed <= row.residents, row.watered <= row.residents]).toEqual([true, true]);
    }
    expect(rows.at(-1)).toMatchObject({ posts: 1, wells: 2, stores: 1, stalls: 0, plots: 1, funds: town.view.funds });
    expect(rows.reduce((sum, row) => sum + row.harvestCut, 0)).toBeGreaterThan(0);
  });

  it("a fire is written down: the sign, the start, the house, its people, the new house", () => {
    // Every building at the brink, no post, and a sure chance.
    const risky = compileContent({ ...rawBaseContent, risk: { ...(rawBaseContent.risk as object), eventChancePercentPerMonth: 100 } });
    const doc = standing().sim.serialize();
    (doc.buildings.columns["fireRisk"] as Uint8Array).fill(content.risk.markerAt - 1);
    const town = townOf(loadSim(risky, doc));
    town.order(demolishArea(TOWN.post[0], TOWN.post[1], TOWN.post[0], TOWN.post[1]));
    const from = town.view.annals().length;
    monthOn(town, 14);
    const rows = town.view.annals().slice(from);
    const sum = (field: (typeof ANNAL_FIELDS)[number]): number => rows.reduce((total, row) => total + row[field], 0);
    expect(sum("marked")).toBe(town.eventsOf("fireRiskMarked").length);
    expect(sum("fires")).toBe(town.eventsOf("fireStarted").length);
    expect(sum("firesSpread")).toBe(town.eventsOf("fireStarted").filter((event) => event.spreadFrom >= 0).length);
    expect(sum("burntHouses") + sum("burntStores") + sum("burntOthers")).toBe(town.eventsOf("buildingBurnt").length);
    expect(sum("burntHouses")).toBeGreaterThan(0);
    expect(sum("leftFire")).toBeGreaterThan(0);
    expect(rows.at(-1)?.posts).toBe(0);
    const lot = slotsOf(town.view, "house_lot").find((slot) => town.view.buildings.ruin[slot] === 1);
    if (lot === undefined) throw new Error("test: no rubble");
    expect(town.order({ kind: "rebuild", x: town.view.buildings.x[lot] as number, y: town.view.buildings.y[lot] as number })).toEqual([]);
    monthOn(town);
    expect(town.view.annals().at(-1)?.rebuilt).toBe(1);
  });

  it("a house the player clears is written down as cleared", () => {
    const town = standing();
    const slot = slotsOf(town.view, "house_lot").find((lot) => (town.view.buildings.residents[lot] as number) > 0) as number;
    const people = town.view.buildings.residents[slot] as number;
    const x = town.view.buildings.x[slot] as number, y = town.view.buildings.y[slot] as number;
    town.order(demolishArea(x, y, x, y));
    monthOn(town);
    expect(town.view.annals().at(-1)?.leftCleared).toBe(people);
  });
});

describe("the data and the vocabulary", () => {
  it("values that make no sense are refused", () => {
    const altered = (change: object): object => ({ ...(rawBaseContent.trouble as object), ...change });
    for (const bad of [
      altered({ lost: { stoodAt: 20, fewResidents: 20, fewMonths: 5 } }), altered({ lost: { stoodAt: 60, fewResidents: 20, fewMonths: 1 } }),
      altered({ famine: { townSharePercent: 101, months: 4, leaveChancePercent: 25 } }), altered({ thirst: { townSharePercent: 33, months: 0, leaveChancePercent: 25 } }),
      altered({ extra: 1 }),
    ]) expect(() => compileContent({ ...rawBaseContent, trouble: bad }), JSON.stringify(bad)).toThrow("trouble");
  });

  it("the reason has a text, and a lost state that cannot be is refused", () => {
    for (const catalogue of [textCatalogues.ru, textCatalogues.en]) expect(missingTextKeys(catalogue, ["reject.mission.lost"])).toEqual([]);
    expect([MISSION_STATUSES.length, TOWN_STAGES.length]).toEqual([5, 6]);
    const doc = createSim(content, valley(20, 6, 14), strictMission(100), 1).serialize();
    expect(() => loadSim(content, { ...doc, city: { ...doc.city, missionStatus: 4 } })).toThrow("load.inconsistent");
    expect(() => loadSim(content, { ...doc, city: { ...doc.city, annalNow: new Int32Array(3) } })).toThrow("load.badShape");
    expect(() => loadSim(content, { ...doc, idTables: { ...doc.idTables, annalFields: doc.idTables.annalFields.map((name, i) => (i === 1 ? "nobody" : name)) } })).toThrow("load.unknownContentId");
  });
});
