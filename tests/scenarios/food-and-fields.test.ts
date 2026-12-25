// Food and fields (browser round 2; decision D_food_and_fields). Nobody won mission 1 in
// that round: the towns stalled on food. This file is the faults as numbers, on the shipped
// map of mission 1 with the seed of the first-time player's session, and the rules behind
// them as they stand.
//
//   A. Fields where the guide's old wording pointed ("on the green floodplain by a road")
//      lie on the highest band of the plain. Mission 1 draws a Generous flood, the only one
//      that covers that band, with weight 22 of 82. A harvest spends half of a tile's
//      fertility and the turn of the year leaves 35 % of the rest, so without a flood the
//      nine plots of the report give a harvest, a smaller one, and then nothing.
//   B. The goods goal counts what lies in storage buildings. Stalls fetch a buyer's load as
//      soon as they have room, so the granary reads 0 of 60 while the stall holds barley and
//      the houses have food.
//   C. The same town with its plots on ground every flood covers (what the guide asks for
//      now, and what the plot tool marks as good) is fed year after year.
//   D. As the rules stand a mission can be won by a town in which nobody ever ate: a
//      watered house of the first step needs no food, mood stays above the level at which
//      families come, and the whole harvest stays in the granary where the goal counts it.
//      Recorded here for the owner; nothing in this change builds on it.
import { describe, expect, it } from "vitest";
import type { MissionDef } from "../../packages/content/src/index";
import { createSim } from "../../packages/sim-core/src/index";
import type { Command, SimView } from "../../packages/sim-core/src/index";
import { loadWorld } from "../../tools/settler/src/index";
import { placeBuilding, placeLots, placePlot, placeRoad } from "./dsl";
import { TICKS_PER_DAY, TICKS_PER_YEAR, TOWN, content, goodIndex, monthStart, slotsOf, strictMission, townOf, valley } from "./town";
import type { Town } from "./town";

const world = await loadWorld();
const BARLEY = goodIndex("barley");
const SEED = 1;
const strengthId = (index: number): string => content.flood?.strengths[index]?.id ?? "";

/** What the first-time player built before her fields (docs/playtest/browser-round-2/first-time-player.md, D-1), by day of play. */
const TOWN_OF_THE_REPORT: readonly (readonly [number, readonly Command[]])[] = [
  [10, [placeRoad("road_dirt", [45, 15], [51, 15]), placeRoad("road_dirt", [51, 16], [51, 18])]],
  [20, [[46, 13], [46, 16], [49, 16], [51, 12], [52, 14], [52, 16]].map(([x, y]) => placeBuilding("house_lot", x as number, y as number))],
  [28, [placeBuilding("well", 50, 14)]],
  [45, [placeBuilding("granary", 52, 18)]],
  [57, [placeBuilding("food_stall", 48, 14)]],
  [67, [placeBuilding("watch_post", 49, 14)]],
  [70, [placeBuilding("house_lot", 47, 8), placeBuilding("house_lot", 46, 20)]],
];
/** Her fields: a path along the edge of the green and nine plots of 2 x 2 beside it, on day 30. */
const FIELDS_BY_THE_ROAD: readonly Command[] = [
  placeRoad("road_dirt", [45, 9], [45, 21]),
  ...[7, 9, 11, 13, 15, 17, 19, 21, 23].map((y) => placePlot("flood_plot", 43, y, 44, y + 1)),
];

interface YearOfFields {
  readonly flood: string;
  /** Mean fertility of the plots on the first day of the growing season, in percent. */
  readonly fertility: number;
  /** Units cut in the year. */
  readonly harvest: number;
}

/** Plays the town of the report with the given fields for whole years; `at` is called at the end of each day of play. */
function play(fields: (view: SimView) => readonly Command[], years: number, at: (town: Town, day: number) => void = () => undefined): { town: Town; yearly: YearOfFields[] } {
  const { map, mission } = world.start;
  const town = townOf(createSim(content, map, mission, SEED));
  const start = town.view.tick;
  const yearly: YearOfFields[] = [];
  const growing = content.buildings.find((kind) => kind.plot !== null)?.plot?.growSeason ?? 0;
  let seen = 0;
  for (let day = 0; town.view.tick < start + years * TICKS_PER_YEAR; day++) {
    for (const [when, commands] of TOWN_OF_THE_REPORT) if (when === day) expect(town.order(...commands), `day ${String(day)}`).toEqual([]);
    if (day === 30) expect(town.order(...fields(town.view)), "fields").toEqual([]);
    town.run(town.view.tick + TICKS_PER_DAY);
    at(town, day);
    const date = town.view.date();
    // The first day of the growing season after the fields were marked out: the ground as the flood left it.
    if (date.seasonIndex === growing && date.dayIndex === 0 && town.view.date().monthIndex === content.calendar.seasons.slice(0, growing).reduce((sum, season) => sum + season.monthCount, 0) || day === 30) {
      const plots = slotsOf(town.view, "flood_plot").map((slot) => town.view.plot(slot)?.fertilityPermille ?? 0);
      const harvested = town.eventsOf("plotHarvested");
      if (yearly.length > 0) {
        const last = yearly[yearly.length - 1] as YearOfFields;
        yearly[yearly.length - 1] = { ...last, harvest: harvested.slice(seen).reduce((sum, event) => sum + event.amount, 0) };
        seen = harvested.length;
      }
      yearly.push({ flood: strengthId(town.view.flood.strength), fertility: Math.round(plots.reduce((sum, value) => sum + value, 0) / Math.max(1, plots.length) / 10), harvest: 0 });
    }
  }
  const harvested = town.eventsOf("plotHarvested");
  const last = yearly[yearly.length - 1] as YearOfFields;
  yearly[yearly.length - 1] = { ...last, harvest: harvested.slice(seen).reduce((sum, event) => sum + event.amount, 0) };
  return { town, yearly };
}

const stallFood = (view: SimView): number => slotsOf(view, "food_stall").reduce((sum, slot) => sum + view.buildings.stock(slot, BARLEY), 0);
const granaryFood = (view: SimView): number => slotsOf(view, "granary").reduce((sum, slot) => sum + view.buildings.stock(slot, BARLEY), 0);
const barleyGoal = (view: SimView): { current: number; target: number; met: boolean } => {
  const goal = view.goals().find((found) => found.kind === "stock");
  if (goal === undefined) throw new Error("mission 1 has a goods goal");
  return goal;
};

describe("A: fields on the green by the road feed the town for one year (first-time player D-1)", () => {
  it("the flood of mission 1 and the bands of its plain: the top band is covered only in a Generous year, 22 of 82", () => {
    const view = createSim(content, world.start.map, world.start.mission, SEED).view;
    const weights = view.flood.weights();
    expect(Object.fromEntries(weights.map((weight, index) => [strengthId(index), weight]))).toEqual({ meagre: 0, low: 20, fair: 40, generous: 22, wild: 0 });
    const covers = (strength: string, x: number, y: number): boolean => view.flood.reach(content.flood?.strengths.findIndex((found) => found.id === strength) ?? -1)[y * view.grid.width + x] === 1;
    // Her nine plots, columns 43 and 44: under a Generous flood and no weaker one.
    for (let y = 7; y <= 24; y++) {
      for (const x of [43, 44]) expect([covers("low", x, y), covers("fair", x, y), covers("generous", x, y)], `${String(x)},${String(y)}`).toEqual([false, false, true]);
    }
    // Ground every flood of the mission covers begins some way into the green: on her row, 11 tiles from the dry edge.
    const row = 15;
    let first = -1;
    for (let x = 44; x >= 0 && first < 0; x--) if (covers("low", x, row)) first = x;
    expect(44 - first).toBe(10);
  });

  it("nine plots beside the path at the edge of the green: fertility and harvest fall year by year to nothing, and the town goes hungry", () => {
    let hungryDays = 0;
    const { town, yearly } = play(() => FIELDS_BY_THE_ROAD, 4, (now, day) => {
      const city = now.view.city();
      if (day >= 2 * 240 && city.population > 0 && city.fedResidents === 0) hungryDays += 1;
    });
    expect(slotsOf(town.view, "flood_plot")).toHaveLength(9);
    // No year of this run was Generous: the plots never went under water.
    expect(yearly.map((year) => year.flood)).not.toContain("generous");
    const fertility = yearly.map((year) => year.fertility);
    const harvest = yearly.map((year) => year.harvest);
    // The year she arrived the ground still held what the map gave it: about 60 %.
    expect(fertility[0]).toBeGreaterThanOrEqual(55);
    expect(fertility[0]).toBeLessThanOrEqual(65);
    // Half spent by the harvest, 35 % of the rest kept at the turn of the year: about a sixth each year.
    expect(fertility[1]).toBeLessThanOrEqual(12);
    expect(fertility[2]).toBeLessThanOrEqual(3);
    expect(fertility[3]).toBeLessThanOrEqual(1);
    expect(harvest[0]).toBeGreaterThan(20);
    expect(harvest[1]).toBeLessThan(harvest[0] as number);
    expect(harvest[2]).toBe(0);
    expect(harvest[3]).toBe(0);
    // Residents ate about 1 unit per 10 in a month: the two harvests together are less than one year's food for 50 people.
    expect((harvest[0] as number) + (harvest[1] as number)).toBeLessThan(60);
    // From the third year on nobody in the town has food, on most days of the two years.
    expect(hungryDays).toBeGreaterThan(300);
    expect(town.view.city().population).toBeLessThan(80);
    // Two years without a harvest and without a new field: the town is lost (D_town_lost), but
    // the famine is told of long before, and every nearly empty month as well.
    expect(town.view.mission.status).toBe("lost");
    const [famine] = town.eventsOf("townWant");
    const [lost] = town.eventsOf("townLost");
    expect((lost?.tick ?? 0) - (famine?.tick ?? 0)).toBeGreaterThanOrEqual(10 * 24 * TICKS_PER_DAY);
    expect(town.eventsOf("townFew").map((event) => event.monthsLeft).slice(-5)).toEqual([4, 3, 2, 1, 0]);
  });
});

describe("B: the barley goal counts the granaries, not the stalls or the houses (first-time player D-2)", () => {
  it("on the first day of the first harvest month the goal reads 0 of 60 while the stall holds barley and houses have food", () => {
    const { map, mission } = world.start;
    const town = townOf(createSim(content, map, mission, SEED));
    const start = town.view.tick;
    for (let day = 0; day < 96; day++) {
      for (const [when, commands] of TOWN_OF_THE_REPORT) if (when === day) expect(town.order(...commands)).toEqual([]);
      if (day === 30) expect(town.order(...FIELDS_BY_THE_ROAD)).toEqual([]);
      town.run(start + (day + 1) * TICKS_PER_DAY);
    }
    const view = town.view;
    expect(content.calendar.months[view.date().monthIndex]?.id).toBe("sickle");
    // The Council's 20 units came to the granary, and the stall's buyer fetched them at once.
    expect(town.eventsOf("councilGrain").map((event) => event.amount)).toEqual([world.start.mission.councilGrain]);
    expect(barleyGoal(view)).toMatchObject({ current: 0, target: 60, met: false });
    expect(granaryFood(view)).toBe(0);
    expect(stallFood(view)).toBeGreaterThan(0);
    expect(view.city().fedResidents).toBeGreaterThan(0);
    // The goal's number is the granary's and nothing else.
    expect(barleyGoal(view).current).toBe(granaryFood(view));
  });
});

describe("C: the same town with its plots where every flood comes", () => {
  /** A path from her street into the green and nine plots of 2 x 2 beside it, each on ground the weakest flood of the mission covers. */
  const fieldsOnSureGround = (view: SimView): Command[] => {
    const weakest = view.flood.weights().findIndex((weight) => weight > 0);
    const reach = view.flood.reach(weakest);
    const sure = (x: number, y: number): boolean => [0, 1].every((dy) => [0, 1].every((dx) => reach[(y + dy) * view.grid.width + x + dx] === 1));
    const plots: Command[] = [];
    for (let x = 43; x >= 20 && plots.length < 9; x--) {
      for (const y of [13, 16]) {
        if (plots.length < 9 && sure(x, y) && view.canPlacePlot("flood_plot", x, y, x + 1, y + 1).reason === "reject.building.tooFarFromRoad" && !plots.some((made) => made.kind === "placePlot" && made.y0 === y && Math.abs(made.x0 - x) < 2)) {
          plots.push(placePlot("flood_plot", x, y, x + 1, y + 1));
        }
      }
    }
    const west = plots.reduce((least, plot) => (plot.kind === "placePlot" ? Math.min(least, plot.x0) : least), 44);
    // Her path along the edge stays (two of her later lots stand by it); only the plots lie elsewhere.
    return [placeRoad("road_dirt", [45, 9], [45, 21]), placeRoad("road_dirt", [44, 15], [west, 15]), ...plots];
  };

  it("the harvest does not fall away and the town is fed in its third and fourth year", () => {
    let fedDays = 0;
    let days = 0;
    const { town, yearly } = play(fieldsOnSureGround, 4, (now, day) => {
      const city = now.view.city();
      if (day < 2 * 240) return;
      days += 1;
      if (city.population > 0 && city.fedResidents > 0) fedDays += 1;
    });
    expect(slotsOf(town.view, "flood_plot")).toHaveLength(9);
    const harvest = yearly.map((year) => year.harvest);
    const fertility = yearly.map((year) => year.fertility);
    // Every flood lays new silt: after each of them the ground is richer than the report's fields ever were.
    for (const year of [1, 2, 3]) expect(fertility[year], `year ${String(year + 1)}`).toBeGreaterThanOrEqual(65);
    for (const year of [1, 2, 3]) expect(harvest[year], `year ${String(year + 1)}`).toBeGreaterThan(harvest[0] as number);
    expect(fedDays).toBeGreaterThan((days * 9) / 10);
  });
});

describe("D: as the rules stand, a town that feeds nobody can win (for the owner; efficiency player D-1)", () => {
  it("twelve watered lots, a plot and a granary, and no stall: both goals hold at once and nobody has ever eaten", () => {
    const mission = { ...strictMission(1500), goals: [{ kind: "population", atLeast: 60 }, { kind: "stock", good: BARLEY, atLeast: 60 }] } as MissionDef;
    const town = townOf(createSim(content, valley(20, 6, TOWN.height), mission, 11));
    expect(town.order(
      placeRoad("road_dirt", [0, TOWN.street], [19, TOWN.street]),
      placeLots("house_lot", 6, 5, 17, 6), placeLots("house_lot", 6, 8, 17, 9),
      placeBuilding("well", TOWN.wells[0][0], TOWN.wells[0][1]), placeBuilding("well", TOWN.wells[1][0], TOWN.wells[1][1]),
      placeBuilding("granary", TOWN.granary[0], TOWN.granary[1]),
      placePlot("flood_plot", TOWN.plot[0], TOWN.plot[1], TOWN.plot[0] + 3, TOWN.plot[1] + 3),
    )).toEqual([]);
    let fedEver = 0;
    for (let tick = monthStart("mudfoot"); town.view.mission.status === "playing" && tick < 3 * TICKS_PER_YEAR; tick += TICKS_PER_DAY) {
      town.run(tick);
      fedEver = Math.max(fedEver, town.view.city().fedResidents);
    }
    expect(town.view.mission.status).toBe("won");
    expect(fedEver).toBe(0);
    expect(slotsOf(town.view, "food_stall")).toEqual([]);
    expect(town.view.city().population).toBeGreaterThanOrEqual(60);
    expect(granaryFood(town.view)).toBeGreaterThanOrEqual(60);
  });
});

// ---------------------------------------------------------------------------------------
// E. Where a tool may stand (the owner's session on a phone: "I cannot tell where to put the
//    well, nowhere is allowed"). The core answers for the whole map at once, by the check
//    that accepts or refuses the placement itself; the tools mark the answer on the ground.
describe("E: where a kind may stand, tile by tile, is the placement check's own answer (view.placeable)", () => {
  const { map, mission } = world.start;
  const fresh = (): Town => townOf(createSim(content, map, mission, SEED));
  const sizeOf = (id: string): { w: number; h: number } => {
    const kind = content.buildings.find((found) => found.id === id);
    return kind?.plot != null ? { w: kind.plot.minSide, h: kind.plot.minSide } : { w: kind?.w ?? 1, h: kind?.h ?? 1 };
  };
  /** The same answer the slow way: every footprint asked of the command's own check. */
  const slowly = (view: SimView, id: string): Uint8Array => {
    const { width, height } = view.grid;
    const { w, h } = sizeOf(id);
    const plot = content.buildings.find((found) => found.id === id)?.plot != null;
    const out = new Uint8Array(width * height);
    for (let y = 0; y + h <= height; y++) {
      for (let x = 0; x + w <= width; x++) {
        const refused = plot ? view.canPlacePlot(id, x, y, x + w - 1, y + h - 1).reason : view.canPlaceBuilding(id, x, y);
        if (refused !== null && refused !== "reject.funds.short") continue;
        for (let ty = y; ty < y + h; ty++) for (let tx = x; tx < x + w; tx++) out[ty * width + tx] = 1;
      }
    }
    return out;
  };

  it("on the shipped map, with the report's streets and a path into the green, every tile marked 1 lies under a footprint the command would take, and no other does", () => {
    const town = fresh();
    expect(town.order(placeRoad("road_dirt", [45, 15], [51, 15]), placeRoad("road_dirt", [51, 16], [51, 18]), placeRoad("road_dirt", [34, 15], [44, 15]), placeBuilding("well", 50, 14))).toEqual([]);
    for (const id of ["well", "granary", "food_stall", "watch_post", "house_lot", "flood_plot"]) {
      const fast = town.view.placeable(id);
      const slow = slowly(town.view, id);
      let differing = 0;
      let taken = 0;
      for (let t = 0; t < slow.length; t++) {
        if ((fast[t] === 1) !== (slow[t] === 1)) differing += 1;
        if (slow[t] === 1) taken += 1;
      }
      expect(differing, id).toBe(0);
      expect(taken, id).toBeGreaterThan(0);
    }
    expect(town.view.placeable("no_such_kind").every((cell) => cell === 0)).toBe(true);
  });

  it("a kind that must lie near a road is marked 2 where only the road is missing, and 1 once the road is there", () => {
    const town = fresh();
    const { width } = town.view.grid;
    // The report's first lot, before her street: refused for the road alone.
    expect(town.view.canPlaceBuilding("house_lot", 46, 13)).toBe("reject.building.tooFarFromRoad");
    expect(town.view.placeable("house_lot")[13 * width + 46]).toBe(2);
    expect(town.order(placeRoad("road_dirt", [45, 15], [51, 15]))).toEqual([]);
    expect(town.view.canPlaceBuilding("house_lot", 46, 13)).toBeNull();
    const after = town.view.placeable("house_lot");
    expect(after[13 * width + 46]).toBe(1);
    // The road's own tiles take nothing.
    expect(after[15 * width + 47]).toBe(0);
    // A well needs no road: it is never marked 2.
    expect(town.view.placeable("well").some((cell) => cell === 2)).toBe(false);
  });

  it("the purse is not asked: a town at the Council's limit has the same ground", () => {
    const rich = fresh();
    const poor = townOf(createSim(content, map, { ...mission, startFunds: content.economy.debtLimit } as MissionDef, SEED));
    expect(poor.view.canPlaceBuilding("well", 50, 14)).toBe("reject.funds.short");
    expect(Array.from(poor.view.placeable("well"))).toEqual(Array.from(rich.view.placeable("well")));
  });

  it("measured for the owner: a well may be dug on 854 tiles of the shipped map, a strip of dry ground 7 to 12 tiles wide along the green; none on the green itself, where the owner tried, and none within 12 tiles of where people walk in", () => {
    const town = fresh();
    const { width, height } = town.view.grid;
    const wells = town.view.placeable("well");
    const terrain = town.view.grid.layers.terrain;
    const plain = content.terrain.findIndex((kind) => kind.id === "floodplain");
    let all = 0;
    let onPlain = 0;
    let widest = 0;
    let narrowest = width;
    for (let y = 0; y < height; y++) {
      let inRow = 0;
      for (let x = 0; x < width; x++) {
        const t = y * width + x;
        if (wells[t] !== 1) continue;
        all += 1;
        inRow += 1;
        if (terrain[t] === plain) onPlain += 1;
      }
      widest = Math.max(widest, inRow);
      narrowest = Math.min(narrowest, inRow);
    }
    expect(onPlain).toBe(0);
    expect(all).toBe(854);
    expect([narrowest, widest]).toEqual([7, 12]);
    // The opening view looks from the entry some way to the middle of the valley (`game.ts`: 9 tiles).
    const entry = { x: town.view.entryTile % width, y: Math.floor(town.view.entryTile / width) };
    expect(town.view.entryTile).toBeGreaterThanOrEqual(0);
    const toMiddle = { x: width / 2 - entry.x, y: height / 2 - entry.y };
    const share = Math.min(1, 9 / Math.hypot(toMiddle.x, toMiddle.y));
    const centre = { x: Math.round(entry.x + toMiddle.x * share), y: Math.round(entry.y + toMiddle.y * share) };
    const nearest = (from: { x: number; y: number }): number => {
      let best = width + height;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) if (wells[y * width + x] === 1) best = Math.min(best, Math.max(Math.abs(x - from.x), Math.abs(y - from.y)));
      }
      return best;
    };
    // In tiles, as the larger of the two distances along the map's axes.
    expect(nearest(entry)).toBe(18);
    expect(nearest(centre)).toBe(14);
  });
});
