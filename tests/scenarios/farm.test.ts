// M1-16: flood plots (PRD 7.3: FR-FARM-01, 02, 03, 07). The acceptance criteria of PRD 7.3
// that are about plots are the tests marked "PRD 7.3". Expected yields are worked out here
// from the shipped data, not read back from the core.
import { describe, expect, it } from "vitest";
import type { MapDoc, MissionDef } from "../../packages/content/src/index";
import { PLOT_CUT, PLOT_IDLE, PLOT_SOWN, createSim } from "../../packages/sim-core/src/index";
import type { Sim, SimEvent } from "../../packages/sim-core/src/index";
import { demolishArea, placeBuilding, placeLots, placePlot, placeRoad, slotAt } from "./dsl";
import {
  DAYS_PER_MONTH, TICKS_PER_DAY, TICKS_PER_MONTH, TICKS_PER_YEAR, buildingKind, content, goodIndex, monthStart, sandboxMission,
  strengthIndex, strictMission, valley, withFertility,
} from "./town";

const plotRules = buildingKind("flood_plot").plot;
const BARLEY = goodIndex("barley");
const YIELD_PER_TILE = plotRules?.crops.find((crop) => crop.good === BARLEY)?.yieldPerTile ?? 0;
const TILES_PER_WORKER = plotRules?.tilesPerWorker ?? 0;
const SPEND = plotRules?.harvestSpendPercent ?? 0;
const GREENING_DAYS = 4 * DAYS_PER_MONTH;
const CAP = content.flood?.fertilityCap ?? 0;
const CARRY_OVER = content.flood?.fertilityCarryOverPercent ?? 0;

interface Farm {
  sim: Sim;
  events: { tick: number; event: SimEvent }[];
  step(untilTick: number): void;
}

function farm(map: MapDoc, mission: MissionDef, seed = 5): Farm {
  const sim = createSim(content, map, mission, seed);
  const events: { tick: number; event: SimEvent }[] = [];
  return {
    sim,
    events,
    step(untilTick) {
      while (sim.view.tick < untilTick) {
        const tick = sim.view.tick;
        for (const event of sim.step().events) events.push({ tick, event });
        if (tick % TICKS_PER_DAY === 0) expect(sim.debugCheck()).toEqual([]);
      }
    },
  };
}

function harvests(run: Farm, id: number): number[] {
  return run.events.flatMap((e) => (e.event.kind === "plotHarvested" && e.event.id === id ? [e.event.amount] : []));
}

describe("flood plots: data", () => {
  it("reads its numbers from data", () => {
    expect([YIELD_PER_TILE, TILES_PER_WORKER, SPEND, CAP, CARRY_OVER, plotRules?.minSide, plotRules?.maxSide]).toEqual([6, 4, 50, 255, 35, 2, 6]);
    expect(content.calendar.seasons[plotRules?.growSeason ?? -1]?.id).toBe("greening");
    expect(content.calendar.months[plotRules?.harvestMonth ?? -1]?.id).toBe("sickle");
  });
});

describe("the year of a plot (FR-FARM-02)", () => {
  // 10 columns of land, 8 of floodplain, the road along row 5 out onto the plain.
  const run = farm(valley(10, 8, 11), sandboxMission("fair"));
  run.sim.enqueue(placeRoad("road_dirt", [0, 5], [17, 5]));
  run.sim.enqueue(placePlot("flood_plot", 11, 1, 14, 4)); // 4 x 4, touching the road
  run.step(1);
  const view = run.sim.view;
  const plot = slotAt(view, 11, 1);
  const id = view.buildings.idAt(plot);
  const changes = (): [number, number][] =>
    run.events.flatMap((e) => (e.event.kind === "plotChanged" && e.event.id === id ? [[e.tick, e.event.state] as [number, number]] : []));

  it("is idle while its tiles are under water and needs nobody", () => {
    run.step(monthStart("brim") + 5 * TICKS_PER_DAY);
    expect(view.grid.layers.flood[1 * view.grid.width + 11]).toBeGreaterThan(0);
    expect(view.buildings.state[plot]).toBe(PLOT_IDLE);
    expect(view.buildings.workersNeeded(plot)).toBe(0);
    expect(view.plot(plot)).toMatchObject({ state: PLOT_IDLE, tiles: 16, good: BARLEY, fullYield: 16 * YIELD_PER_TILE, handsNeeded: 4 });
    run.step(monthStart("mudfoot"));
    expect(changes()).toEqual([]);
  });

  it("is sown when the water has left, on the first day of Mudfoot in a Fair year", () => {
    run.step(monthStart("mudfoot") + TICKS_PER_DAY);
    // Its daily turn is tick `slot` of the day.
    expect(changes()).toEqual([[monthStart("mudfoot") + plot, PLOT_SOWN]]);
    expect(view.buildings.workersNeeded(plot)).toBe(16 / TILES_PER_WORKER);
    expect(view.buildings.workers(plot)).toBe(4);
    // The first Swell left the plain at full fertility.
    expect(view.plot(plot)).toMatchObject({ state: PLOT_SOWN, fertilityPermille: 1000, staffingPermille: 1000, floodReachPermille: 1000, expected: 96 });
  });

  it("PRD 7.3: fully staffed in a Fair year it yields tiles x base yield x fertility, cut once in Sickle", () => {
    run.step(monthStart("sickle"));
    expect(harvests(run, id)).toEqual([]);
    const forecast = view.plot(plot);
    run.step(monthStart("sickle") + TICKS_PER_DAY);
    const cut = harvests(run, id);
    expect(cut).toHaveLength(1);
    const full = 16 * YIELD_PER_TILE; // fertility 100 %
    expect(cut[0]).toBeGreaterThanOrEqual(Math.ceil(full * 0.95));
    expect(cut[0]).toBeLessThanOrEqual(full);
    expect(cut[0]).toBe(96);
    // The forecast of the day before named the same number, and how many people it feeds for a year.
    expect(forecast?.expected).toBe(cut[0]);
    expect(forecast?.feedsResidents).toBe(Math.floor((96 * content.housing.foodResidentsPerUnitMonth) / content.calendar.months.length));
    expect(view.buildings.state[plot]).toBe(PLOT_CUT);
    expect(view.buildings.stock(plot, BARLEY)).toBe(96);
    // The harvest spends fertility: every tile keeps (100 - harvestSpendPercent) %.
    expect(view.grid.layers.fertility[1 * view.grid.width + 11]).toBe(Math.floor((CAP * (100 - SPEND)) / 100));
  });

  it("with no store to take it the harvest stays on the plot, the plot says so, and nothing is lost when the next year comes", () => {
    run.step(monthStart("thresh"));
    expect(harvests(run, id)).toHaveLength(1); // cut once, not again on later days of Sickle
    expect(view.buildings.report(plot)).toBe("report.cart.nowhere");
    expect(view.buildings.state[plot]).toBe(PLOT_CUT);
    expect(view.buildings.workersNeeded(plot)).toBe(4); // the hands wait with the harvest
    run.step(TICKS_PER_YEAR + TICKS_PER_DAY);
    // The Gathering is over: the hands are free, the barley is still there.
    expect(view.buildings.state[plot]).toBe(PLOT_IDLE);
    expect(view.buildings.workersNeeded(plot)).toBe(0);
    expect(view.buildings.stock(plot, BARLEY)).toBe(96);
  });

  it("is sown and cut once in the second year too, and the old harvest is carted with the new", () => {
    run.step(monthStart("thresh", 1));
    const cut = harvests(run, id);
    expect(cut).toHaveLength(2);
    expect(view.buildings.stock(plot, BARLEY)).toBe(96 + (cut[1] ?? 0));
    expect(changes().map(([, state]) => state)).toEqual([PLOT_SOWN, PLOT_CUT, PLOT_IDLE, PLOT_SOWN, PLOT_CUT]);
    // Fair years settle at full fertility at sowing: half spent, 35 % of that carried over, the Swell fills it up.
    expect(cut[1]).toBe(96);
  });
});

describe("yield and its factors (FR-FARM-02, FR-FARM-07)", () => {
  it("PRD 7.3: staffed for half the Greening days it yields half", () => {
    const run = farm(valley(10, 8, 11), sandboxMission("fair"));
    run.sim.enqueue(placeRoad("road_dirt", [0, 5], [17, 5]));
    run.sim.enqueue(placePlot("flood_plot", 11, 1, 14, 4));
    const half = monthStart("mudfoot") + (GREENING_DAYS / 2) * TICKS_PER_DAY;
    run.step(half);
    const plot = slotAt(run.sim.view, 11, 1);
    expect(run.sim.view.plot(plot)).toMatchObject({ staffingPermille: 1000, expected: 96 });
    // The road goes on the first tick of the second half: without road access no hand comes (FR-LABR-02).
    run.sim.enqueue(demolishArea(0, 5, 17, 5));
    run.step(half + 3 * TICKS_PER_DAY);
    expect(run.sim.view.buildings.hasRoadAccess(plot)).toBe(false);
    expect(run.sim.view.buildings.workers(plot)).toBe(0);
    expect(run.sim.view.buildings.report(plot)).toBe("report.noRoad");
    // The forecast follows: the days worked so far count, the days to come have no hands.
    expect(run.sim.view.plot(plot)).toMatchObject({ staffingPermille: 500, expected: 48, hands: 0 });
    run.step(monthStart("thresh"));
    expect(harvests(run, run.sim.view.buildings.idAt(plot))).toEqual([48]);
  });

  it("PRD 7.3: a 2x2 plot and a 6x6 plot give the same yield per tile", () => {
    const run = farm(valley(6, 10, 14), sandboxMission("fair"));
    run.sim.enqueue(placeRoad("road_dirt", [0, 6], [15, 6]));
    run.sim.enqueue(placePlot("flood_plot", 7, 4, 8, 5));
    run.sim.enqueue(placePlot("flood_plot", 9, 7, 14, 12));
    run.step(monthStart("thresh"));
    const view = run.sim.view;
    const small = slotAt(view, 7, 4);
    const large = slotAt(view, 9, 7);
    expect([view.buildings.workersNeeded(small), view.buildings.workersNeeded(large)]).toEqual([1, 9]);
    const cutSmall = harvests(run, view.buildings.idAt(small));
    const cutLarge = harvests(run, view.buildings.idAt(large));
    expect(cutSmall).toEqual([4 * YIELD_PER_TILE]);
    expect(cutLarge).toEqual([36 * YIELD_PER_TILE]);
    expect((cutSmall[0] ?? 0) / 4).toBe((cutLarge[0] ?? 0) / 36);
  });

  it("yield follows the fertility of the tiles, and the forecast shows the three factors apart", () => {
    // A Meagre flood stays in the river bed here (the plain lies 3 steps up), so the tiles keep
    // the fertility the map gives them: 102 of 255, which is 40 %.
    const high: MapDoc = { ...valley(10, 8, 11) };
    const heights = Uint8Array.from(high.layers.height, (h, t) => (high.layers.terrain[t] === high.terrainIds.indexOf("floodplain") ? 3 : h));
    const map = withFertility({ ...high, layers: { ...high.layers, height: heights } }, 102);
    const run = farm(map, sandboxMission("meagre"));
    run.sim.enqueue(placeRoad("road_dirt", [0, 5], [17, 5]));
    run.sim.enqueue(placePlot("flood_plot", 11, 1, 14, 4));
    run.step(monthStart("brim") + 12 * TICKS_PER_DAY);
    const view = run.sim.view;
    const plot = slotAt(view, 11, 1);
    expect(view.grid.layers.flood[1 * view.grid.width + 11]).toBe(0);
    expect(view.plot(plot)).toMatchObject({ state: PLOT_IDLE, fertilityPermille: 400, floodReachPermille: 0 });
    run.step(monthStart("ear"));
    const forecast = view.plot(plot);
    const expected = Math.floor((16 * YIELD_PER_TILE * 16 * 102) / (16 * CAP)); // 96 x 40 %
    expect(expected).toBe(38);
    expect(forecast).toMatchObject({ state: PLOT_SOWN, fertilityPermille: 400, staffingPermille: 1000, floodReachPermille: 0, expected });
    run.step(monthStart("thresh"));
    expect(harvests(run, view.buildings.idAt(plot))).toEqual([expected]);
  });

  it("PRD 7.3: in a Meagre year the highest band is not flooded and its plot yields at most the carry-over share of its Fair-year yield", () => {
    // Bands of floodplain two tiles wide, one height step each, rising away from the river:
    // band b lies b steps above low water. A Fair flood (4 steps) reaches band 4, a Meagre one (2) only band 2.
    const fair = content.flood?.strengths[strengthIndex("fair")]?.peakLevelSteps ?? 0;
    const meagre = content.flood?.strengths[strengthIndex("meagre")]?.peakLevelSteps ?? 0;
    expect([fair, meagre]).toEqual([4, 2]);
    const low = content.flood?.lowWaterLevel ?? 0;
    const width = 6 + 2 * fair + 2;
    const height = 9;
    const terrain = new Uint8Array(width * height);
    const elevation = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const t = y * width + x;
        if (x < 6) { terrain[t] = 0; elevation[t] = low + fair + 1; }
        else if (x < 6 + 2 * fair) { terrain[t] = 1; elevation[t] = low + fair - ((x - 6) >> 1); }
        else { terrain[t] = 2; elevation[t] = 0; }
      }
    }
    const map: MapDoc = { id: "bands", width, height, terrainIds: ["land", "floodplain", "river"], layers: { terrain, height: elevation } };
    const meagreOnly = (content.flood?.strengths ?? []).map((_, i) => (i === strengthIndex("meagre") ? 1 : 0));
    const mission = { id: "fair-then-meagre", firstFloodStrength: strengthIndex("fair"), floodWeights: meagreOnly } as MissionDef;
    const run = farm(map, mission);
    run.sim.enqueue(placeRoad("road_dirt", [0, 4], [width - 3, 4]));
    run.sim.enqueue(placePlot("flood_plot", 6, 2, 7, 3)); // band 4, the highest a Fair flood reaches
    run.sim.enqueue(placePlot("flood_plot", 10, 2, 11, 3)); // band 2
    run.step(monthStart("thresh"));
    const view = run.sim.view;
    const top = slotAt(view, 6, 2);
    const lower = slotAt(view, 10, 2);
    const fairTop = harvests(run, view.buildings.idAt(top))[0] ?? 0;
    const fairLower = harvests(run, view.buildings.idAt(lower))[0] ?? 0;
    expect(fairTop).toBeGreaterThan(0);
    // The lower band stood under water longer, so it is the richer one.
    expect(fairLower).toBeGreaterThan(fairTop);
    expect(fairLower).toBeLessThanOrEqual(4 * YIELD_PER_TILE);
    // The Meagre year: the water never stands on the highest band.
    let topFlooded = false;
    let lowerFlooded = false;
    while (view.tick < monthStart("mudfoot", 1)) {
      run.step(view.tick + TICKS_PER_DAY);
      if ((view.grid.layers.flood[2 * width + 6] ?? 0) > 0) topFlooded = true;
      if ((view.grid.layers.flood[2 * width + 10] ?? 0) > 0) lowerFlooded = true;
    }
    expect(view.flood.strength).toBe(strengthIndex("meagre"));
    expect(topFlooded).toBe(false);
    expect(lowerFlooded).toBe(true);
    expect(view.plot(top)?.floodReachPermille).toBe(0);
    expect(view.plot(lower)?.floodReachPermille).toBe(1000);
    run.step(monthStart("thresh", 1));
    const meagreTop = harvests(run, view.buildings.idAt(top))[1] ?? -1;
    expect(meagreTop).toBeGreaterThanOrEqual(0);
    expect(meagreTop * 100).toBeLessThanOrEqual(fairTop * CARRY_OVER);
    expect(TICKS_PER_MONTH).toBe(960);
  });
});

describe("the forecast promises what the town can deliver (browser round 1: efficiency player D-3, evening builder D-8)", () => {
  // A town held to its people: labour is counted (a sandbox city staffs every building in full).
  const counted = (): Farm => {
    const run = farm(withFertility(valley(10, 8, 11), CAP), strictMission(5000, "fair"));
    run.sim.enqueue(placeRoad("road_dirt", [0, 5], [17, 5]));
    return run;
  };

  it("with nobody in town an idle plot promises nothing, shows no staffing it does not have, and names the yield of a full crew apart", () => {
    const run = counted();
    run.sim.enqueue(placePlot("flood_plot", 11, 1, 14, 4));
    run.sim.applyCommands();
    const forecast = run.sim.view.plot(slotAt(run.sim.view, 11, 1));
    expect(run.sim.view.city().workforce).toBe(0);
    expect(forecast).toMatchObject({ state: PLOT_IDLE, handsNeeded: 4, hands: 0, staffingPermille: 0, expected: 0, feedsResidents: 0 });
    // What the same plot would give if the town found it a full crew for the days that are left.
    expect(forecast?.expectedFullCrew).toBe(16 * YIELD_PER_TILE);
  });

  it("the hands an idle plot may count on are what the town's workers leave after the buildings served before it", () => {
    const run = counted();
    // Two plots of four hands each; the older one is served first.
    run.sim.enqueue(placePlot("flood_plot", 11, 1, 14, 4));
    run.sim.applyCommands();
    run.step(TICKS_PER_DAY * 2);
    run.sim.enqueue(placePlot("flood_plot", 11, 6, 14, 9));
    run.sim.enqueue(placeLots("house_lot", 2, 3, 9, 4));
    run.sim.enqueue(placeBuilding("well", 10, 3));
    run.sim.applyCommands();
    const view = run.sim.view;
    // Families walk in during the first months; the plots lie idle until the water has come and gone.
    run.step(monthStart("brim") + 5 * TICKS_PER_DAY);
    const workforce = view.city().workforce;
    expect(workforce).toBeGreaterThan(0);
    expect(workforce).toBeLessThan(8);
    const older = view.plot(slotAt(view, 11, 1));
    const younger = view.plot(slotAt(view, 11, 6));
    expect(older?.state).toBe(PLOT_IDLE);
    expect(older?.hands).toBe(Math.min(4, workforce));
    expect(younger?.hands).toBe(Math.max(0, Math.min(4, workforce - 4)));
    expect((older?.expected ?? 0) + (younger?.expected ?? 0)).toBeLessThan((older?.expectedFullCrew ?? 0) + (younger?.expectedFullCrew ?? 0));
    // The promise is kept: what the plots give in Sickle is not above what was named now by more than the hands that came later.
    expect(older?.expectedFullCrew).toBe(16 * YIELD_PER_TILE);
  });

  it("a sandbox city, where labour is not counted, still counts on a full crew", () => {
    const run = farm(valley(10, 8, 11), sandboxMission("fair"));
    run.sim.enqueue(placeRoad("road_dirt", [0, 5], [17, 5]));
    run.sim.enqueue(placePlot("flood_plot", 11, 1, 14, 4));
    run.step(monthStart("mudfoot") - TICKS_PER_DAY);
    const forecast = run.sim.view.plot(slotAt(run.sim.view, 11, 1));
    expect(forecast).toMatchObject({ state: PLOT_IDLE, hands: 4, staffingPermille: 1000 });
    expect(forecast?.expected).toBe(forecast?.expectedFullCrew);
  });
});
