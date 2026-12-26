// The town's watch on a real simulation: what it tells the Herald when a family comes, when
// a house has neither water nor food, when its people leave, and what it keeps quiet about.
import type { MissionDef } from "@rc/content";
import { createSim, loadSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import ru from "../../../../packages/content/text/ru.json";
import { content, mapFromRows, rowPath, testSim } from "../loop/testSupport";
import { createGroundwater, freeRoom, townFacts, waterReach } from "../guide/townFacts";
import type { HeraldMessage } from "./herald";
import { createTownWatch } from "./watch";

const catalogue: Readonly<Record<string, string>> = ru;
const TICKS_PER_DAY = content.calendar.ticksPerDay;
const DAYS_PER_MONTH = content.calendar.daysPerMonth;

// Dry land in the west, a strip of floodplain and the river in the east. Wells find
// groundwater near the plain only.
const ROWS = Array.from({ length: 16 }, () => `${".".repeat(26)}ffff~~`);

const road: Command = { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 24, 8) };
const lotFarFromWater: Command = { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 5, y1: 7 };
const lotNearPlain: Command = { kind: "placeLots", building: "house_lot", x0: 20, y0: 6, x1: 21, y1: 7 };
const wellNearPlain: Command = { kind: "placeBuilding", building: "well", x: 22, y: 5 };

const granaryAt = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "granary", x, y });

/** A city in which labour is counted and the purse is real, unlike the shell's test city. */
const strictSim = (): Sim => createSim(content, mapFromRows("watch-test", ROWS), { id: "watch-strict", startFunds: 3000 } as MissionDef, 7);

function town(commands: readonly Command[], sim: Sim = testSim(mapFromRows("watch-test", ROWS))) {
  for (const command of commands) sim.enqueue(command);
  const applied = sim.applyCommands();
  expect(applied.rejected).toEqual([]);
  const watch = createTownWatch({ view: sim.view, content });
  const told: HeraldMessage[] = [...watch.events(applied.events)];
  const days = (count: number): void => {
    for (let tick = 0; tick < count * TICKS_PER_DAY; tick++) {
      told.push(...watch.events(sim.step().events));
      told.push(...watch.look());
    }
  };
  const topics = (): string[] => told.map((message) => message.topic);
  return { sim, watch, told, days, topics };
}

describe("the town's watch", () => {
  it("tells of the first family, then of the others, with the place of their house", () => {
    const { days, told, sim } = town([road, lotFarFromWater, lotNearPlain, wellNearPlain]);
    days(DAYS_PER_MONTH * 2);
    const arrivals = told.filter((message) => message.topic.startsWith("arrived"));
    // Once "the first family", then plain arrivals: one more family for the second lot, and the people who fill the houses up.
    expect(arrivals[0]?.topic).toBe("arrived.first");
    expect(arrivals.length).toBeGreaterThanOrEqual(2);
    expect(new Set(arrivals.slice(1).map((message) => message.topic))).toEqual(new Set(["arrived"]));
    expect(arrivals[0]).toMatchObject({ severity: "notice", textKey: "herald.arrived.first", adviceKey: "herald.arrived.first.advice" });
    const place = arrivals[0]?.place;
    expect(place).toBeDefined();
    expect(sim.view.buildings.slotOf(place?.building ?? -1)).toBeGreaterThanOrEqual(0);
  });

  it("warns about a house with neither water nor food, and says why its people left", () => {
    const { days, told, watch } = town([road, lotFarFromWater]);
    days(DAYS_PER_MONTH);
    const dry = told.find((message) => message.topic === "houseDry");
    // The lot stands far from the plain: no well could reach it, and the advice does not send the player to dig one.
    expect(dry).toMatchObject({
      severity: "warning", textKey: "herald.houseDry", adviceKey: "herald.advice.noWaterNoFood.far",
      textParams: { months: { key: "guide.span.months", count: content.housing.abandonMonths } },
    });
    const house = dry?.place?.building ?? -1;
    expect(watch.dryDays(house)).toBeGreaterThan(0);

    days(DAYS_PER_MONTH * (content.housing.abandonMonths + 1));
    const left = told.filter((message) => message.topic === "left.noWaterNoFood");
    expect(left.length).toBeGreaterThanOrEqual(1);
    expect(left[0]).toMatchObject({ severity: "warning", textKey: "herald.left.noWaterNoFood", manyKey: "herald.left.noWaterNoFood.many", place: { building: house } });
    expect(left[0]?.adviceKey).toBe("herald.advice.noWaterNoFood.far");
    // When the last dry house is empty, its warning is over.
    expect(watch.over()).toContain("houseDry");
    expect(watch.over()).toEqual([]);
    // The warning came before the departure, and only once for one stay.
    expect(told.indexOf(dry as HeraldMessage)).toBeLessThan(told.indexOf(left[0] as HeraldMessage));
  });

  it("advises a well where a well could reach the house", () => {
    const { days, told } = town([road, lotNearPlain]);
    days(DAYS_PER_MONTH);
    expect(told.find((message) => message.topic === "houseDry")).toMatchObject({
      adviceKey: "herald.advice.noWaterNoFood", adviceParams: { reach: { key: "guide.span.tiles", count: 5 } },
    });
  });

  it("says nothing of the kind about a house a well reaches", () => {
    const { days, topics } = town([road, lotNearPlain, wellNearPlain]);
    days(DAYS_PER_MONTH * (content.housing.abandonMonths + 2));
    expect(topics().filter((topic) => topic === "houseDry" || topic.startsWith("left."))).toEqual([]);
    expect(topics()).toContain("arrived.first");
  });

  it("tells a standing trouble once, not every day", () => {
    const { days, topics } = town([road, lotFarFromWater]);
    days(DAYS_PER_MONTH * 2);
    expect(topics().filter((topic) => topic === "houseDry")).toHaveLength(1);
  });

  it("keeps quiet about workers in a town nobody lives in yet", () => {
    const { days, topics } = town([road, { kind: "placeBuilding", building: "granary", x: 10, y: 9 }]);
    days(3);
    expect(topics().filter((topic) => topic === "noWorkers")).toEqual([]);
  });

  it("looks at a loaded city in silence, then tells only what changes", () => {
    const { sim, days } = town([road, lotFarFromWater]);
    days(DAYS_PER_MONTH);
    // A second watch, as after loading a save: the dry house stands, and is not told again.
    const later = createTownWatch({ view: sim.view, content });
    expect(later.prime()).toContainEqual(expect.objectContaining({ topic: "houseDry", standing: 1 }));
    const told: HeraldMessage[] = [];
    for (let tick = 0; tick < 5 * TICKS_PER_DAY; tick++) {
      told.push(...later.events(sim.step().events), ...later.look());
    }
    expect(told.filter((message) => message.topic === "houseDry" || message.topic === "arrived.first")).toEqual([]);
  });

  it("remembers what happens once in a city's life", () => {
    const { watch, days } = town([road, lotFarFromWater]);
    days(DAYS_PER_MONTH);
    const none = { noHands: false, noRoad: false, fireRisk: false, noGoods: false, worn: false, sick: false };
    expect(watch.memory()).toEqual({ arrived: true, harvested: false, stored: false, offered: false, signs: none });
    const { watch: fresh } = town([road]);
    fresh.remember({ arrived: true, harvested: true, stored: "yes", signs: { noRoad: true, fireRisk: 1 } });
    expect(fresh.memory()).toEqual({ arrived: true, harvested: true, stored: false, offered: false, signs: { ...none, noRoad: true } });
  });

  it("explains each sign over buildings once: on the card about the same trouble, or on one of its own", () => {
    const { days, told, watch, topics } = town([road, granaryAt(10, 9), granaryAt(14, 9), granaryAt(10, 2)], strictSim());
    days(4);
    // Nobody lives there: that nobody works is no news, but the sign over the granary is.
    expect(topics().filter((topic) => topic === "sign:noHands")).toHaveLength(1);
    expect(topics()).not.toContain("noWorkers");
    expect(told.find((message) => message.topic === "sign:noHands")).toMatchObject({ textKey: "herald.sign.noHands", adviceKey: "sign.noHands.empty" });
    // The granary far from the road has a card already: the sign is one sentence more on it.
    expect(told.filter((message) => message.noteKey === "herald.sign.noRoad").map((message) => message.topic)).toEqual(["noRoad"]);
    expect(topics()).not.toContain("sign:noRoad");
    expect(watch.memory().signs).toEqual({ noHands: true, noRoad: true, fireRisk: false, noGoods: false, worn: false, sick: false });
  });

  it("uses only text keys the catalogue has", () => {
    const { days, told } = town([road, lotFarFromWater, lotNearPlain, wellNearPlain, { kind: "placeBuilding", building: "granary", x: 10, y: 9 }]);
    days(DAYS_PER_MONTH * 5);
    expect(told.length).toBeGreaterThan(3);
    for (const message of told) {
      expect(catalogue[message.textKey], message.textKey).toBeDefined();
      if (message.adviceKey !== undefined) expect(catalogue[message.adviceKey], message.adviceKey).toBeDefined();
      if (message.manyKey !== undefined) expect(catalogue[`${message.manyKey}.few`], message.manyKey).toBeDefined();
    }
  });
});

describe("the town's watch on a harvest (defect D-1 of the owner's first session)", () => {
  const SICKLE_DAYS = content.calendar.months.findIndex((month) => month.id === "sickle") * DAYS_PER_MONTH;
  const plot: Command = { kind: "placePlot", building: "flood_plot", x0: 26, y0: 7, x1: 29, y1: 10 };
  const twoLots: Command = { kind: "placeLots", building: "house_lot", x0: 18, y0: 6, x1: 21, y1: 7 };
  const granaryByRoad: Command = { kind: "placeBuilding", building: "granary", x: 12, y: 9 };
  const stuck = (told: readonly HeraldMessage[]): HeraldMessage[] => told.filter((message) => message.topic === "harvestStuck");

  it("with too few hands and one granary the harvest comes in, and no 'harvest stuck' is told", () => {
    // Ten residents, three workers; the plot alone asks for four and the granary for six.
    const { days, told, sim } = town([road, twoLots, wellNearPlain, plot, granaryByRoad], strictSim());
    days(SICKLE_DAYS + DAYS_PER_MONTH);
    expect(sim.view.city().workforce).toBe(3);
    expect(stuck(told)).toEqual([]);
    expect(told.map((message) => message.topic)).toContain("harvest.first");
    const b = sim.view.buildings;
    let stored = 0;
    for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && content.buildings[b.kind[slot] ?? -1]?.id === "granary") stored += b.stockTotal(slot);
    expect(stored).toBeGreaterThan(20);
  });

  it("without any granary it says so", () => {
    const { days, told } = town([road, twoLots, wellNearPlain, plot], strictSim());
    days(SICKLE_DAYS + 3);
    expect(stuck(told)).toHaveLength(1);
    expect(stuck(told)[0]).toMatchObject({ severity: "warning", textKey: "herald.harvestStuck", adviceKey: "herald.harvestStuck.advice.none" });
  });

  it("with a granary no road reaches it says that, not that hands are missing", () => {
    const { days, told } = town([road, twoLots, wellNearPlain, plot, { kind: "placeBuilding", building: "granary", x: 12, y: 1 }], strictSim());
    days(SICKLE_DAYS + 3);
    expect(stuck(told).map((message) => message.adviceKey)).toEqual(["herald.harvestStuck.advice.noRoad"]);
  });

  it("with a full granary it says that", () => {
    const { days, told, sim } = town([road, twoLots, wellNearPlain, plot, granaryByRoad], strictSim());
    days(SICKLE_DAYS - 2);
    sim.enqueue({ kind: "devFillStorage", x: 12, y: 9, good: "barley" });
    days(5);
    expect(stuck(told).map((message) => message.adviceKey)).toEqual(["herald.harvestStuck.advice.full"]);
  });

  it("in a town with a single worker the granary cannot work, and it says that", () => {
    // One lot: five residents, one worker. The granary's smallest crew is two.
    const { days, told, sim } = town([road, lotNearPlain, wellNearPlain, plot, granaryByRoad], strictSim());
    days(SICKLE_DAYS + 3);
    expect(sim.view.city().workforce).toBe(1);
    expect(stuck(told).map((message) => message.adviceKey)).toEqual(["herald.harvestStuck.advice.idle"]);
  });
});

describe("counts of what stands wrong now (first-time player D-3, D-5; breaker D-5)", () => {
  const farLots: Command = { kind: "placeLots", building: "house_lot", x0: 4, y0: 6, x1: 9, y1: 7 };
  const houseCount = (sim: Sim, test: (slot: number) => boolean): number => {
    let found = 0;
    for (let slot = 0; slot < sim.view.buildings.slots; slot++) {
      if (sim.view.buildings.alive[slot] === 1 && content.buildings[sim.view.buildings.kind[slot] ?? -1]?.role === "house" && test(slot)) found += 1;
    }
    return found;
  };
  const standingOf = (watch: ReturnType<typeof createTownWatch>, topic: string): number => watch.standing().find((state) => state.topic === topic)?.count ?? 0;

  it("every 'house without water and food' message says how many houses are in that state now, never more than there are", () => {
    // Three lots no well can reach; families come and leave again and again.
    const { days, told, sim, watch } = town([road, farLots]);
    days(DAYS_PER_MONTH * (content.housing.abandonMonths + 3) * 2);
    const dry = told.filter((message) => message.topic === "houseDry");
    // More messages than houses: the old card added them up.
    expect(dry.length).toBeGreaterThan(3);
    for (const message of dry) {
      expect(message.standing).toBeGreaterThanOrEqual(1);
      expect(message.standing).toBeLessThanOrEqual(3);
    }
    // And at any moment the count is the count of lived-in houses whose panel says neither water nor food.
    const dryNow = houseCount(sim, (slot) => {
      const house = sim.view.house(slot);
      return house !== null && house.residents > 0 && house.waterLevel === 0 && house.larder.length === 0;
    });
    expect(standingOf(watch, "houseDry")).toBe(dryNow);
  });

  it("with water at every house nothing stands as dry, and the topic is over", () => {
    const { days, sim, watch } = town([road, lotFarFromWater, lotNearPlain]);
    days(DAYS_PER_MONTH);
    expect(standingOf(watch, "houseDry")).toBe(houseCount(sim, (slot) => (sim.view.buildings.residents[slot] ?? 0) > 0));
    watch.over();
    // A well by the plain reaches one of the two; the other is cleared away.
    sim.enqueue(wellNearPlain);
    sim.enqueue({ kind: "demolishArea", x0: 4, y0: 6, x1: 5, y1: 7 });
    sim.applyCommands();
    // Counted at once, without a new day: the card follows the map also while the clock stands.
    expect(standingOf(watch, "houseDry")).toBe(0);
    days(1);
    expect(watch.over()).toContain("houseDry");
  });

  it("a building without a road is a warning that stands until a road touches it", () => {
    const { days, told, sim, watch } = town([road, lotNearPlain, wellNearPlain, { kind: "placeBuilding", building: "granary", x: 12, y: 1 }], strictSim());
    days(3);
    const card = told.find((message) => message.topic === "noRoad");
    expect(card).toMatchObject({ severity: "warning", textKey: "herald.noRoad", adviceKey: "herald.noRoad.advice", standing: 1 });
    expect(standingOf(watch, "noRoad")).toBe(1);
    watch.over();
    const path: number[] = [];
    for (let y = 4; y <= 8; y++) path.push(12, y);
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
    sim.applyCommands();
    expect(standingOf(watch, "noRoad")).toBe(0);
    days(1);
    expect(watch.over()).toContain("noRoad");
  });

  it("D-5: 'no workers' with free places standing empty does not ask for more lots", () => {
    // One lived-in lot by the well, a granary and a watch post: nine jobs for one or two workers, and no free place.
    const full = town([road, lotNearPlain, wellNearPlain, granaryAt(12, 9), { kind: "placeBuilding", building: "watch_post", x: 16, y: 9 }], strictSim());
    full.days(DAYS_PER_MONTH);
    const short = full.told.find((message) => message.topic === "noWorkers");
    expect(full.sim.view.city().vacancy).toBe(0);
    expect(short).toMatchObject({ adviceKey: "herald.noWorkers.advice" });
    expect(short?.standing).toBeGreaterThanOrEqual(1);

    // The same town with lots that no well reaches standing free: more lots are not the remedy.
    const empty = town([road, lotNearPlain, wellNearPlain, granaryAt(12, 9), { kind: "placeBuilding", building: "watch_post", x: 16, y: 9 }], strictSim());
    empty.days(DAYS_PER_MONTH);
    empty.sim.enqueue(farLots);
    empty.sim.applyCommands();
    empty.told.length = 0;
    // The post's report changes from "idle" to "no workers" or back when hands are shared out again; force a fresh telling.
    const fresh = createTownWatch({ view: empty.sim.view, content });
    const again = fresh.look();
    const advice = again.find((message) => message.topic === "noWorkers")?.adviceKey;
    expect(empty.sim.view.city().vacancy).toBeGreaterThan(0);
    // The free lots lie beyond any well: "dig a well near the houses without water" would be
    // advice nobody can follow (browser round 2, breaker D-7), so the card asks for food or nearer lots.
    expect(["herald.noWorkers.advice.needsFood", "herald.noWorkers.advice.noOneComes"]).toContain(advice);
    expect(catalogue[advice ?? ""]).not.toMatch(/разметьте ещё/i);
    expect(catalogue["herald.noWorkers.advice.needsFood"]).not.toMatch(/Выройте колодец/);
    for (const key of ["herald.noWorkers.advice.coming", "herald.noWorkers.advice.needs", "herald.noWorkers.advice.needsFood", "herald.noWorkers.advice.noOneComes"]) {
      expect(catalogue[key], key).toMatch(/Свободные участки есть/);
    }
  });
});

describe("round 3, efficiency player D-2: missing hands and lots without water", () => {
  const post = (x: number): Command => ({ kind: "placeBuilding", building: "watch_post", x, y: 9 });
  /** Out of the well's reach, and near enough to the plain for another well. */
  const dryLot: Command = { kind: "placeLots", building: "house_lot", x0: 14, y0: 6, x1: 15, y1: 7 };
  const byTheWell: Command = { kind: "placeLots", building: "house_lot", x0: 18, y0: 9, x1: 23, y1: 10 };
  const adviceIn = (sim: Sim): string | undefined => createTownWatch({ view: sim.view, content }).look().find((message) => message.topic === "noWorkers")?.adviceKey;
  const roomIn = (sim: Sim) => freeRoom(sim.view, content, createGroundwater(sim.view, waterReach(content)));
  const settled = (more: Command): Sim => {
    const { sim, days } = town([road, lotNearPlain, wellNearPlain, granaryAt(4, 9), post(8)], strictSim());
    days(DAYS_PER_MONTH);
    for (const command of [dryLot, more]) sim.enqueue(command);
    expect(sim.applyCommands().rejected).toEqual([]);
    return sim;
  };

  it("one dry lot beside free places with water: the card says that people are coming, and names no well", () => {
    const sim = settled(byTheWell);
    expect(roomIn(sim)).toMatchObject({ dryLots: 1, emptyDryLots: 1, dryLotsBeyond: 0 });
    expect(roomIn(sim).watered).toBeGreaterThan(0);
    expect(adviceIn(sim)).toBe("herald.noWorkers.advice.coming");
  });

  it("only dry lots free: water is what keeps hands away, and the card says so", () => {
    const sim = settled({ kind: "placeLots", building: "house_lot", x0: 12, y0: 6, x1: 13, y1: 7 });
    expect(roomIn(sim)).toEqual({ watered: 0, dryLots: 2, dryLotsBeyond: 0, emptyDryLots: 2 });
    expect(adviceIn(sim)).toBe("herald.noWorkers.advice.needs");
  });
});

describe("D-2: the card about a harvest that stays names the store at fault", () => {
  const SICKLE_DAYS = content.calendar.months.findIndex((month) => month.id === "sickle") * DAYS_PER_MONTH;
  const plot: Command = { kind: "placePlot", building: "flood_plot", x0: 26, y0: 7, x1: 29, y1: 10 };
  const twoLots: Command = { kind: "placeLots", building: "house_lot", x0: 18, y0: 6, x1: 21, y1: 7 };

  it("'show me' leads to the granary that has no road, and the advice follows the cause as it changes", () => {
    const { days, told, sim, watch } = town([road, twoLots, wellNearPlain, plot, granaryAt(12, 1)], strictSim());
    days(SICKLE_DAYS + 3);
    const granary = sim.view.grid.layers.occupant[1 * sim.view.grid.width + 12] ?? -1;
    const first = told.filter((message) => message.topic === "harvestStuck");
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ adviceKey: "herald.harvestStuck.advice.noRoad", place: { building: granary }, standing: 1 });
    expect(watch.standing().find((state) => state.topic === "harvestStuck")).toMatchObject({ count: 1, place: { building: granary } });
    // The player lays the road. Until the next sharing of hands the cause is "nobody works there", then the crop goes.
    const path: number[] = [];
    for (let y = 4; y <= 8; y++) path.push(12, y);
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path });
    sim.applyCommands();
    watch.over();
    days(6);
    expect(watch.standing().some((state) => state.topic === "harvestStuck")).toBe(false);
    expect(watch.over()).toContain("harvestStuck");
  });

  it("without any granary 'show me' leads to the plot", () => {
    const { days, told, sim } = town([road, twoLots, wellNearPlain, plot], strictSim());
    days(SICKLE_DAYS + 3);
    const field = sim.view.grid.layers.occupant[7 * sim.view.grid.width + 26] ?? -1;
    expect(told.find((message) => message.topic === "harvestStuck")).toMatchObject({ adviceKey: "herald.harvestStuck.advice.none", place: { building: field } });
  });
});


describe("the town's watch on the purse (FR-ECON-06: debt with a safety net)", () => {
  const DAYS_PER_YEAR = DAYS_PER_MONTH * content.calendar.months.length;
  const RESCUE = content.economy.rescueGift;
  const lot = (x: number): Command => ({ kind: "placeLots", building: "house_lot", x0: x, y0: 6, x1: x + 1, y1: 7 });
  /** A city held to a purse, with the low-funds line and the yearly allowance of mission 1. The road costs 69 rings. */
  const purseSim = (funds: number): Sim =>
    createSim(content, mapFromRows("watch-test", ROWS), { id: "watch-purse", startFunds: funds, lowFunds: 100, yearlyAllowance: 130 } as MissionDef, 7);
  const about = (told: readonly HeraldMessage[], ...topics: string[]): HeraldMessage[] => told.filter((message) => topics.includes(message.topic));
  const inCatalogue = (told: readonly HeraldMessage[]): void => {
    for (const message of told) {
      expect(catalogue[message.textKey], message.textKey).toBeDefined();
      if (message.adviceKey !== undefined) expect(catalogue[message.adviceKey], message.adviceKey).toBeDefined();
    }
  };

  it("says once that few rings are left, with the Council's next allowance, and again only after the purse was fine", () => {
    const { days, told, sim } = town([road, lot(4)], purseSim(170));
    expect([sim.view.funds, sim.view.city().fundsState]).toEqual([91, "funds.low"]);
    days(3);
    expect(about(told, "fundsLow")).toEqual([{
      topic: "fundsLow", severity: "warning", standing: 1, textKey: "herald.fundsLow",
      adviceKey: "herald.fundsLow.advice.allowance", adviceParams: { amount: 130 },
    }]);
    // No sum on a card that stands while the purse goes on changing: the top bar has it (browser round 3, efficiency player D-6).
    for (const key of ["herald.fundsLow", "herald.fundsDebt", "herald.fundsDebt.town"]) expect(catalogue[key], key).not.toMatch(/\{/);
    // The turn of the year brings 130: 221 rings is twice the line, the purse is fine again.
    days(DAYS_PER_YEAR);
    expect(about(told, "council.allowance")).toEqual([{ topic: "council.allowance", severity: "info", textKey: "herald.council.allowance", textParams: { amount: 130 } }]);
    expect(sim.view.funds).toBe(221);
    sim.enqueue(lot(6));
    for (let x = 8; x <= 18; x += 2) sim.enqueue(lot(x));
    days(2);
    expect(sim.view.funds).toBe(151);
    for (let x = 4; x <= 14; x += 2) sim.enqueue({ kind: "placeLots", building: "house_lot", x0: x, y0: 9, x1: x + 1, y1: 10 });
    days(2);
    expect([sim.view.funds, about(told, "fundsLow").length]).toEqual([91, 2]);
    inCatalogue(told);
  });

  it("tells of the Council's rescue gift with its reason, and does not call a rescued town indebted", () => {
    const { days, told, sim } = town([road, lot(4)], purseSim(80));
    expect(sim.view.funds).toBe(1);
    days(1);
    expect(about(told, "fundsLow").length).toBe(1);
    sim.enqueue(lot(6));
    days(1);
    expect(sim.view.funds).toBe(RESCUE - 9);
    expect(about(told, "council.rescue")).toEqual([{
      topic: "council.rescue", severity: "warning", textKey: "herald.council.rescue", textParams: { amount: RESCUE }, adviceKey: "herald.council.rescue.advice",
    }]);
    expect(about(told, "fundsDebt")).toEqual([]);
    inCatalogue(told);
  });

  it("says once per crossing that the town builds on debt, with the limit and the next allowance", () => {
    // A town whose rescue gift is spent, 50 rings in debt.
    const before = purseSim(200);
    before.enqueue(road);
    before.applyCommands();
    const doc = before.serialize();
    const { days, told, sim } = town([], loadSim(content, { ...doc, city: { ...doc.city, funds: -50, rescueGiftSent: 1 } }));
    days(3);
    expect(about(told, "fundsDebt", "fundsLow", "council.rescue")).toEqual([{
      topic: "fundsDebt", severity: "warning", standing: 1, textKey: "herald.fundsDebt",
      adviceKey: "herald.fundsDebt.advice.allowance", adviceParams: { limit: -content.economy.debtLimit, amount: 130 },
    }]);
    // The allowance lifts the purse to 80: no longer in debt, and the low purse is no news to a town that was in debt.
    days(DAYS_PER_YEAR);
    expect([sim.view.funds, sim.view.city().fundsState]).toEqual([80, "funds.low"]);
    expect(about(told, "fundsDebt", "fundsLow").length).toBe(1);
    // Below zero again: told again.
    for (let x = 4; x <= 20; x += 2) sim.enqueue(lot(x));
    days(2);
    expect(sim.view.funds).toBe(-10);
    expect(about(told, "fundsDebt").length).toBe(2);
    expect(about(told, "council.rescue")).toEqual([]);
    inCatalogue(told);
  });

  it("tells each deed the Council pays for, with the next one as advice, and sends a town short of rings to its deeds", () => {
    const start = (steps: object[]): Sim => createSim(content, mapFromRows("watch-test", ROWS), {
      id: "watch-deeds", startFunds: 5000, lowFunds: 100, yearlyAllowance: 130, debtLimit: -100, rescueGift: 0, councilSteps: steps,
    } as never, 7);
    const { days, told, sim } = town([road, lot(4), lot(6), lot(8)], start([
      { kind: "population", atLeast: 5, rings: 70 }, { kind: "fire_free_days", days: 3, residents: 1, rings: 20 }, { kind: "stock", good: 0, atLeast: 900, rings: 9 },
    ]));
    days(70);
    const cards = told.filter((message) => message.topic.startsWith("council.step"));
    expect(cards.map((card) => [card.topic, card.severity, card.textKey, card.textParams?.["amount"], card.adviceKey])).toEqual([
      ["council.step.0", "notice", "herald.council.step.population", 70, "council.next.fire_free_days"],
      ["council.step.1", "notice", "herald.council.step.fire_free_days", 20, "council.next.stock"],
    ]);
    const doc = sim.serialize();
    const poor = town([], loadSim(content, { ...doc, city: { ...doc.city, funds: 30 } }));
    poor.days(1);
    expect(about(poor.told, "fundsLow")[0]?.adviceKey).toBe("herald.fundsLow.advice.steps");
    const owing = town([], loadSim(content, { ...doc, city: { ...doc.city, funds: -30 } }));
    owing.days(1);
    expect(about(owing.told, "fundsDebt")[0]).toMatchObject({ adviceKey: "herald.fundsDebt.advice.steps", adviceParams: { limit: 100 } });
    inCatalogue([...told, ...poor.told, ...owing.told]);
  });

  it("without an allowance the advice names the limit alone", () => {
    const before = createSim(content, mapFromRows("watch-test", ROWS), { id: "watch-purse", startFunds: 200, lowFunds: 100 } as MissionDef, 7);
    const doc = before.serialize();
    const { days, told } = town([], loadSim(content, { ...doc, city: { ...doc.city, funds: -1, rescueGiftSent: 1 } }));
    days(1);
    expect(about(told, "fundsDebt").map((message) => [message.adviceKey, message.adviceParams])).toEqual([["herald.fundsDebt.advice", { limit: -content.economy.debtLimit }]]);
    inCatalogue(told);
  });
});

describe("the town's watch on fire (browser round 1, efficiency player D-1; PRD FR-RISK-08)", () => {
  // Three lots wall to wall by the plain, a well that reaches them, no watch post.
  const lots: Command = { kind: "placeLots", building: "house_lot", x0: 16, y0: 6, x1: 21, y1: 7 };
  const MONTH = DAYS_PER_MONTH;
  const HOUSE_RISE = content.buildings.find((kind) => kind.id === "house_lot")?.fireRisePerMonth ?? 0;
  const MONTHS_TO_MARK = Math.ceil(content.risk.markerAt / HOUSE_RISE);
  const MONTHS_TO_CAP = Math.ceil(content.risk.eventAt / HOUSE_RISE);
  const about = (told: readonly HeraldMessage[], topic: string): HeraldMessage[] => told.filter((message) => message.topic === topic);
  const rubbleOnMap = (sim: Sim): number => {
    let count = 0;
    for (let slot = 0; slot < sim.view.buildings.slots; slot++) if (sim.view.buildings.alive[slot] === 1 && sim.view.buildings.report(slot) === "report.fire.rubble") count += 1;
    return count;
  };
  /** Plays until the first building has burnt down; fails if none does in four years after the cap. */
  const untilBurnt = (run: ReturnType<typeof town>): void => {
    run.days(MONTH * (MONTHS_TO_CAP - 1));
    for (let month = 0; month < 40 && about(run.told, "fire.rubble").length === 0; month++) run.days(MONTH);
    expect(about(run.told, "fire.rubble").length).toBeGreaterThan(0);
  };

  it("says that fire risk is marked, how many buildings show the mark now, and that the town has no watch post", () => {
    const run = town([road, lots, wellNearPlain]);
    run.days(MONTH * (MONTHS_TO_MARK - 1));
    expect(about(run.told, "fire.risk")).toEqual([]);
    // Each house counts from the day its family came; the last of the three is settled some months after the first.
    run.days(MONTH * 5);
    const marked = about(run.told, "fire.risk");
    expect(marked.length).toBeGreaterThanOrEqual(1);
    expect(marked[marked.length - 1]).toMatchObject({
      severity: "warning", textKey: "herald.fire.risk", manyKey: "herald.fire.risk.many", adviceKey: "herald.fire.risk.advice.noPost", standing: 3,
    });
    expect(run.sim.view.buildings.slotOf(marked[0]?.place?.building ?? -1)).toBeGreaterThanOrEqual(0);
    expect(run.watch.standing().find((state) => state.topic === "fire.risk")?.count).toBe(3);
  });

  it("with a watch post that no warden leaves, the advice names what the post lacks, not 'build one'", () => {
    // The post stands away from any road: it has no round.
    const run = town([road, lots, wellNearPlain, { kind: "placeBuilding", building: "watch_post", x: 2, y: 13 }]);
    run.days(MONTH * (MONTHS_TO_MARK + 1));
    expect(about(run.told, "fire.risk").pop()?.adviceKey).toBe("herald.fire.risk.advice.noRoad");
  });

  it("with a working post whose round ends short of the houses, the advice says how far the houses are and how far the watchman walks", () => {
    // A second street joins the first far to the west; the post stands at its far end, beyond its watchman's steps.
    const budget = content.buildings.find((kind) => kind.id === "watch_post")?.patrol?.stepBudget ?? 0;
    const longRoad: Command = { kind: "placeRoad", road: "road_dirt", path: [...rowPath(2, 2, 8), ...Array.from({ length: 5 }, (_, i) => [2, 9 + i]).flat(), ...rowPath(3, 24, 13)] };
    const run = town([road, longRoad, lots, wellNearPlain, { kind: "placeBuilding", building: "watch_post", x: 24, y: 12 }]);
    run.days(MONTH * (MONTHS_TO_MARK + 1));
    const last = about(run.told, "fire.risk").pop();
    expect(last?.adviceKey).toBe("herald.fire.risk.advice.far");
    const steps = (last?.adviceParams?.["steps"] as { count: number }).count;
    expect(steps).toBeGreaterThan(budget);
    expect(last?.adviceParams?.["budget"]).toEqual({ key: "book.n.tiles", count: budget });
  });

  it("tells of every fire, of every building it took and of the people who lost their home, and never calls that 'a house came down a step'", () => {
    const run = town([road, lots, wellNearPlain]);
    untilBurnt(run);
    const { told, sim, watch } = run;
    const burning = about(told, "fire.burning");
    expect(burning.length).toBeGreaterThanOrEqual(1);
    expect(burning[0]).toMatchObject({ severity: "warning", textKey: "herald.fire.burning", adviceKey: "herald.fire.burning.advice.noPost", pressing: true });
    expect(burning[0]?.standing).toBeGreaterThanOrEqual(1);
    const burnt = about(told, "fire.rubble");
    expect(burnt[0]).toMatchObject({
      severity: "warning", textKey: "herald.fire.burnt", manyKey: "herald.fire.burnt.many", adviceKey: "herald.fire.burnt.advice.noPost",
      adviceParams: { percent: content.risk.rebuildCostPercent },
    });
    // The card counts the rubble that lies on the map now, and "show me" leads to it.
    expect(burnt[burnt.length - 1]?.standing).toBe(rubbleOnMap(sim));
    expect(watch.standing().find((state) => state.topic === "fire.rubble")?.count).toBe(rubbleOnMap(sim));
    expect(sim.view.buildings.slotOf(burnt[burnt.length - 1]?.place?.building ?? -1)).toBeGreaterThanOrEqual(0);
    // People lived there: their leaving is told as what it was.
    const homeless = about(told, "left.fire");
    expect(homeless.length).toBeGreaterThanOrEqual(1);
    expect(homeless[0]).toMatchObject({ severity: "warning", textKey: "herald.left.fire", manyKey: "herald.left.fire.many", adviceKey: "herald.left.fire.advice" });
    expect(homeless[0]?.place).toBeDefined();
    expect(told.filter((message) => message.topic.startsWith("left.fell"))).toEqual([]);
    for (const message of told) {
      expect(catalogue[message.textKey], message.textKey).toBeDefined();
      if (message.adviceKey !== undefined) expect(catalogue[message.adviceKey], message.adviceKey).toBeDefined();
      if (message.manyKey !== undefined) expect(catalogue[`${message.manyKey}.other`], message.manyKey).toBeDefined();
    }
  });

  it("rubble that is rebuilt leaves the count, and the rebuilding is told", () => {
    const run = town([road, lots, wellNearPlain]);
    untilBurnt(run);
    const place = about(run.told, "fire.rubble").pop()?.place;
    const before = rubbleOnMap(run.sim);
    run.sim.enqueue({ kind: "rebuild", x: place?.x ?? -1, y: place?.y ?? -1 });
    const applied = run.sim.applyCommands();
    expect(applied.rejected).toEqual([]);
    expect(run.watch.events(applied.events).map((message) => message.topic)).toContain("fire.rebuilt");
    expect(run.watch.standing().find((state) => state.topic === "fire.rubble")?.count ?? 0).toBe(before - 1);
  });
});

describe("the purse is told at once, also while the clock stands (browser round 1, efficiency player D-2)", () => {
  const lot = (x: number): Command => ({ kind: "placeLots", building: "house_lot", x0: x, y0: 6, x1: x + 1, y1: 7 });
  const purseSim = (funds: number): Sim =>
    createSim(content, mapFromRows("watch-test", ROWS), { id: "watch-purse", startFunds: funds, lowFunds: 100, yearlyAllowance: 130 } as MissionDef, 7);

  it("a purchase made in a pause that takes the purse below zero raises the debt card with the commands' own events, and names the Council's one gift", () => {
    const { sim, watch } = town([road], purseSim(75));
    expect(sim.view.funds).toBe(6);
    sim.enqueue(lot(4));
    // The clock stands: commands are applied, no tick runs, no daily look happens.
    const applied = sim.applyCommands();
    expect(sim.view.funds).toBe(-4);
    const told = watch.events(applied.events);
    expect(told.filter((message) => message.topic === "fundsDebt")).toEqual([{
      topic: "fundsDebt", severity: "warning", standing: 1, textKey: "herald.fundsDebt",
      adviceKey: "herald.fundsDebt.advice.gift", adviceParams: { limit: -content.economy.debtLimit, amount: content.economy.rescueGift },
    }]);
    expect(catalogue["herald.fundsDebt.advice.gift"]).toBeDefined();
    // Time runs on: the gift arrives as a warning card that stays, and the debt card may go.
    const next = watch.events(sim.step().events);
    expect(next.find((message) => message.topic === "council.rescue")).toMatchObject({ severity: "warning", textParams: { amount: content.economy.rescueGift } });
    expect(watch.over()).toContain("fundsDebt");
  });

  it("few rings left is told with the purchase that left them, not a day later", () => {
    const { sim, watch } = town([road], purseSim(200));
    sim.enqueue(lot(4));
    sim.enqueue(lot(6));
    sim.enqueue(lot(8));
    sim.enqueue(lot(10));
    const applied = sim.applyCommands();
    expect(sim.view.funds).toBe(91);
    expect(watch.events(applied.events).map((message) => message.topic)).toContain("fundsLow");
    // Once per crossing: the daily look does not repeat it.
    const later: HeraldMessage[] = [];
    for (let tick = 0; tick < TICKS_PER_DAY * 2; tick++) later.push(...watch.events(sim.step().events), ...watch.look());
    expect(later.filter((message) => message.topic === "fundsLow")).toEqual([]);
  });
});

describe("the town's watch on the Council's grain (decision D_fire_milder_and_council_grain)", () => {
  const GRAIN = 20;
  const barley = content.goods.findIndex((good) => good.id === "barley");
  const grainSim = (councilGrain: number): Sim =>
    createSim(content, mapFromRows("watch-test", ROWS), { id: "watch-grain", startFunds: 3000, councilGrain } as MissionDef, 7);

  it("tells of the grain once, as a notice with the granary's place, the good and the amount, and says that it comes only once", () => {
    const { days, told, sim } = town([road, granaryAt(10, 9)], grainSim(GRAIN));
    days(3);
    const cards = told.filter((message) => message.topic === "council.grain");
    expect(cards).toHaveLength(1);
    expect(cards[0]).toMatchObject({
      severity: "notice", textKey: "herald.council.grain", textParams: { good: { key: "good.barley.name" }, amount: GRAIN }, adviceKey: "herald.council.grain.advice",
    });
    expect(sim.view.buildings.slotOf(cards[0]?.place?.building ?? -1)).toBeGreaterThanOrEqual(0);
    expect(sim.view.buildings.stock(sim.view.buildings.slotOf(cards[0]?.place?.building ?? -1), barley)).toBe(GRAIN);
    expect(catalogue["herald.council.grain"]).toContain("{amount}");
    expect(catalogue["herald.council.grain.advice"]).toBeDefined();
  });

  it("does not call the Council's grain 'the first goods in store': that card is kept for the town's own first load", () => {
    const { days, told, topics, watch } = town([road, granaryAt(10, 9)], grainSim(GRAIN));
    days(3);
    expect(topics()).not.toContain("stored.first");
    // A carter's load, as the core reports it, is still told once.
    const id = told.find((message) => message.topic === "council.grain")?.place?.building ?? -1;
    const own = watch.events([{ kind: "goodsStored", id, good: barley, amount: 12 }]);
    expect(own.map((message) => message.topic)).toEqual(["stored.first"]);
    expect(watch.events([{ kind: "goodsStored", id, good: barley, amount: 12 }])).toEqual([]);
  });

  it("a mission that promises no grain gets no such card", () => {
    const { days, topics } = town([road, granaryAt(10, 9)], grainSim(0));
    days(3);
    expect(topics()).not.toContain("council.grain");
  });
});

describe("the town's watch on food that left the granaries, and on hands that are still to be shared out (browser round 2; decision D_food_and_fields)", () => {
  const GRAIN = 20;
  const barley = content.goods.findIndex((good) => good.id === "barley");
  const lots: Command = { kind: "placeLots", building: "house_lot", x0: 14, y0: 6, x1: 21, y1: 7 };
  const stallAt = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "food_stall", x, y });
  /** A town whose goods goal is met by the Council's grain alone: 15 barley in store. */
  const foodSim = (): Sim => createSim(content, mapFromRows("watch-test", ROWS), {
    id: "watch-food", startFunds: 3000, councilGrain: GRAIN, goals: [{ kind: "stock", good: barley, atLeast: 15 }, { kind: "population", atLeast: 9999 }],
  } as MissionDef, 7);
  const stockOf = (sim: Sim, kindId: string): number => {
    const b = sim.view.buildings;
    let held = 0;
    for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && content.buildings[b.kind[slot] ?? -1]?.id === kindId) held += b.stock(slot, barley);
    return held;
  };

  it("first-time player D-2, efficiency player D-1: when the stall has fetched the grain, a card says that the goal no longer holds and another where the food is; neither says that the town has no food", () => {
    const { sim, told, watch } = town([road, lots, wellNearPlain, granaryAt(10, 9), stallAt(14, 9)], foodSim());
    let stallEmptyWhileStocked = 0;
    let lostAt: { stall: number; fed: number; residents: number } | null = null;
    for (let tick = 0; tick < 4 * DAYS_PER_MONTH * TICKS_PER_DAY && told.every((message) => message.topic !== "storesEmpty"); tick++) {
      const before = told.length;
      told.push(...watch.events(sim.step().events), ...watch.look());
      for (const message of told.slice(before)) {
        if (message.topic === "stallEmpty" && stockOf(sim, "food_stall") > 0) stallEmptyWhileStocked += 1;
        if (message.topic === "storesEmpty") lostAt = { stall: townFacts(sim.view, content).stallFood, fed: sim.view.city().fedResidents, residents: sim.view.city().population };
      }
    }
    // The grain came, the goal held, the stall's buyer took a load, the goal stopped holding.
    expect(sim.view.goals()[0]).toMatchObject({ current: 0, target: 15, met: false });
    const lost = told.find((message) => message.topic === "goal.lost.0");
    expect(lost).toMatchObject({
      severity: "notice", textKey: "herald.goal.lost.stock", textParams: { good: { key: "good.barley.name" }, value: 0, target: 15 },
      adviceKey: "herald.goal.lost.stock.advice", adviceParams: { target: 15 },
    });
    // The stores are empty and the town is not: the card is no warning, and its numbers are those of the stall and the census.
    const empty = told.find((message) => message.topic === "storesEmpty");
    expect(lostAt).not.toBeNull();
    const seen = lostAt as unknown as { stall: number; fed: number; residents: number };
    // The buyer's load counts as the stalls' food from the moment it leaves the granary.
    expect(seen.stall).toBe(GRAIN);
    expect(empty).toMatchObject({
      severity: "notice", textKey: "herald.storesEmpty.elsewhere", adviceKey: "herald.storesEmpty.elsewhere.advice",
      adviceParams: { stalls: seen.stall, fed: seen.fed, residents: seen.residents },
    });
    expect(stallEmptyWhileStocked).toBe(0);
    // When the goal holds again its card may go.
    expect(watch.events([{ kind: "goalChanged", goal: 0, met: true }])).toEqual([]);
    expect(watch.over()).toContain("goal.lost.0");
    for (const key of ["herald.goal.lost.stock", "herald.goal.lost.stock.advice", "herald.goal.lost.population", "herald.goal.lost", "herald.storesEmpty.elsewhere", "herald.storesEmpty.elsewhere.advice", "herald.storesEmpty.elsewhere.advice.noMonth"]) {
      expect(catalogue[key], key).toBeDefined();
    }
    expect(catalogue["herald.storesEmpty.elsewhere.advice"]).toContain("{stalls}");
  });

  it("with nothing left in stalls or houses either, the card about the stores is the warning it was", () => {
    const { sim, told, days } = town([road, lots, wellNearPlain, granaryAt(10, 9), stallAt(14, 9)], foodSim());
    // Until the houses have eaten what the stall handed out and the stall is empty too.
    const eaten = (): boolean => stockOf(sim, "food_stall") === 0 && stockOf(sim, "granary") === 0 && sim.view.city().fedResidents === 0 && told.some((message) => message.topic === "storesEmpty");
    for (let month = 0; month < 30 && !eaten(); month++) days(DAYS_PER_MONTH);
    expect(stockOf(sim, "granary") + stockOf(sim, "food_stall")).toBe(0);
    expect(sim.view.city().fedResidents).toBe(0);
    // A fresh watch that has seen food come into the stores tells the plain fact.
    const fresh = createTownWatch({ view: sim.view, content });
    fresh.events([{ kind: "goodsStored", id: sim.view.buildings.idAt(0), good: barley, amount: 1 }]);
    const card = fresh.look().find((message) => message.topic === "storesEmpty");
    expect(card).toMatchObject({ severity: "warning", textKey: "herald.storesEmpty" });
  });

  it("evening builder D-3: a plot sown today has no hands until tomorrow's sharing-out; with free hands in town that is no news", () => {
    const plot: Command = { kind: "placePlot", building: "flood_plot", x0: 26, y0: 6, x1: 27, y1: 7 };
    const { sim, told, watch } = town([road, lots, wellNearPlain, plot], strictSim());
    const growing = content.buildings.find((kind) => kind.plot !== null)?.plot?.growSeason ?? 0;
    const firstMonth = content.calendar.seasons.slice(0, growing).reduce((sum, season) => sum + season.monthCount, 0);
    let seenUnstaffed = false;
    // To the fifth day of the growing season.
    while (!(sim.view.date().monthIndex === firstMonth && sim.view.date().dayIndex === 4)) {
      told.push(...watch.events(sim.step().events), ...watch.look());
      const b = sim.view.buildings;
      for (let slot = 0; slot < b.slots; slot++) {
        if (b.alive[slot] === 1 && content.buildings[b.kind[slot] ?? -1]?.plot != null && b.report(slot) === "report.noWorkers") seenUnstaffed = true;
      }
    }
    const city = sim.view.city();
    expect(city.workforce).toBeGreaterThanOrEqual(city.jobs);
    // The plot did stand a day without hands, and has them now; nobody was told that it has no workers.
    expect(seenUnstaffed).toBe(true);
    expect(told.filter((message) => message.topic === "noWorkers")).toEqual([]);
    expect(watch.standing().filter((state) => state.topic === "noWorkers")).toEqual([]);
  });
});

describe("browser round 3, first-time player D-1 and D-2: one cause, and the place to act", () => {
  const stallAt = (x: number, y: number): Command => ({ kind: "placeBuilding", building: "food_stall", x, y });
  const homes: Command = { kind: "placeLots", building: "house_lot", x0: 18, y0: 6, x1: 21, y1: 7 };
  /** The road of the town with one tile left out at x 10; the granary stands west of the break. */
  const broken: readonly Command[] = [
    { kind: "placeRoad", road: "road_dirt", path: rowPath(2, 9, 8) }, { kind: "placeRoad", road: "road_dirt", path: rowPath(11, 24, 8) }, homes, wellNearPlain, granaryAt(3, 9),
  ];

  it("a stall beside a street that breaks off one tile short: 'not joined', the missing tile as the place, a warning; joined, the card goes", () => {
    const { sim, watch, told, days } = town([...broken, stallAt(14, 9)], strictSim());
    sim.enqueue({ kind: "devFillStorage", x: 3, y: 9, good: "barley" });
    sim.applyCommands();
    days(DAYS_PER_MONTH * 3);
    const cut = told.filter((message) => message.topic.startsWith("stallCut"));
    expect(cut[0]).toMatchObject({
      topic: "stallCut.apart", severity: "warning", textKey: "herald.stallCut.apart",
      adviceKey: "herald.haul.advice.apart", adviceParams: { tiles: { key: "guide.span.tiles", count: 1 } }, place: { x: 10, y: 8, building: -1 },
    });
    // Never that the granaries are empty: one of them is full.
    expect(told.map((message) => message.topic)).not.toContain("stallEmpty");
    // The sign over the stall says the same.
    const stall = sim.view.grid.layers.occupant[9 * sim.view.grid.width + 14] ?? -1;
    expect(watch.signAdvice(sim.view.buildings.slotOf(stall), "noGoods")).toMatchObject({ key: "herald.haul.advice.apart" });
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path: [10, 8] });
    sim.applyCommands();
    watch.over();
    days(DAYS_PER_MONTH);
    expect(watch.standing().some((state) => state.topic.startsWith("stallCut"))).toBe(false);
    expect(sim.view.buildings.stockTotal(sim.view.buildings.slotOf(stall))).toBeGreaterThan(0);
  });

  it("a crop beyond the break: the card names the break and leads to it, not to the granary that works", () => {
    const plot: Command = { kind: "placePlot", building: "flood_plot", x0: 26, y0: 7, x1: 29, y1: 10 };
    const { told, days } = town([...broken, plot], strictSim());
    days(content.calendar.months.findIndex((month) => month.id === "sickle") * DAYS_PER_MONTH + 5);
    const stuck = told.filter((message) => message.topic.startsWith("harvestStuck"));
    expect(stuck).toHaveLength(1);
    expect(stuck[0]).toMatchObject({ topic: "harvestStuck.apart", textKey: "report.cart.apart", place: { x: 10, y: 8, building: -1 } });
  });
});
