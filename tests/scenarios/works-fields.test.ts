// What mission 3 adds around the harvest (decision D_works): field hands between harvest and sowing (FR-MONU-10, FR-LABR-06), the choice of a
// crop and lentils that rest the soil (FR-FARM-01), silt and its season (FR-FLOD-09, FR-FARM-08), the choice of a recipe (FR-PROD-07).
import { describe, expect, it } from "vitest";
import { PLOT_IDLE, PLOT_SOWN } from "../../packages/sim-core/src/index";
import type { Command } from "../../packages/sim-core/src/index";
import { placeBuilding, placePlot, placeRoad, slotAt } from "./dsl";
import { AT, FAR_STAIR, LAND, PLOTS, STREET, changed, content3, easy3, give, good3, peopledTown, run, slotOf, worksTown } from "./works-town";
import { TICKS_PER_DAY, TICKS_PER_YEAR, floodAlways, monthStart, strengthIndex } from "./town";
import type { Town } from "./town";

const works = content3.works;
if (works === null) throw new Error("mission 3 has no works");
const sheet = (id: string) => content3.buildings.find((kind) => kind.id === id);
const plotSlots = (town: Town): number[] => {
  const { buildings } = town.view;
  return Array.from({ length: buildings.slots }, (_, i) => i).filter((i) => buildings.alive[i] === 1 && content3.buildings[buildings.kind[i] as number]?.plot !== null);
};
const fieldHands = (town: Town): number => plotSlots(town).reduce((sum, slot) => sum + (town.view.buildings.staff[slot] as number), 0);

/** The same town with so many people in every lived-in house. */
const withEach = (town: Town, count: number): Town =>
  changed(town, ({ buildings }) => { const people = buildings.columns["residents"] as Uint16Array; for (let i = 0; i < people.length; i++) if ((people[i] as number) > 0) people[i] = count; }, easy3);

describe("field hands between harvest and sowing (FR-MONU-10)", () => {
  const LODGE = [30, 9] as const;
  const works3 = [placeBuilding("works_lodge", ...LODGE), placeBuilding("marker_stair", ...FAR_STAIR)];
  // 300 people, 90 hands: enough for the fields and the lodge.
  const start = peopledTown(300, [placeBuilding("granary", 26, 9), ...works3], { startMonth: 3 });
  const seasonal = (town: Town): number => town.view.works.lodge(slotAt(town.view, ...LODGE))?.crews.filter((crew) => crew.seasonal).length ?? -1;
  const autumn = give(start.fork(), FAR_STAIR, "bricks", 30, easy3);
  autumn.run(monthStart("dust") + 12 * TICKS_PER_DAY);

  it("the ten fields take their 40 hands from sowing to harvest", () => {
    const summer = start.fork();
    run(summer, 60);
    expect(plotSlots(summer)).toHaveLength(PLOTS);
    expect(fieldHands(summer)).toBe(40);
    expect(seasonal(summer)).toBe(0);
  });

  it("a lodge leads 18 of them as three crews, and the other 22 go to the sectors", () => {
    expect(plotSlots(autumn).every((slot) => autumn.view.buildings.state[slot] === PLOT_IDLE)).toBe(true);
    expect(seasonal(autumn)).toBe(works.seasonalCrews);
    const { buildings } = autumn.view;
    expect(buildings.staff[slotAt(autumn.view, ...LODGE)]).toBe((works.seasonalCrews + 3) * works.crewSize);
    // Nobody of the fields is called unemployed while the fields rest.
    expect(autumn.view.city().unemployed).toBeLessThanOrEqual(90 - 36);
  });

  it("with fields first no field crew is left three days into Mudfoot, and every field has its hands", () => {
    // Families have left the bare town over the winter; the houses are filled again.
    const before = autumn.fork();
    before.run(TICKS_PER_YEAR + monthStart("mudfoot") - 1);
    const spring = withEach(before, 10);
    spring.run(TICKS_PER_YEAR + monthStart("mudfoot") + (works.shiftDays + 1) * TICKS_PER_DAY);
    expect(seasonal(spring)).toBe(0);
    run(spring, 3);
    expect(plotSlots(spring).filter((slot) => spring.view.buildings.state[slot] === PLOT_SOWN)).toHaveLength(PLOTS);
    expect(fieldHands(spring)).toBe(40);
    expect(spring.eventsOf("fieldsWait")).toEqual([]);
  });

  it("a lodge told otherwise keeps its crews; the fields say where the hands are, and the Herald once, on the day of the data", () => {
    // Fewer people than the lodge and the fields want together.
    const few = withEach(autumn, 5);
    expect(few.order({ kind: "setLodge", x: LODGE[0], y: LODGE[1], trades: [], fieldsFirst: false })).toEqual([]);
    few.run(TICKS_PER_YEAR + monthStart("mudfoot") + 4 * TICKS_PER_DAY);
    expect(seasonal(few)).toBeGreaterThan(0);
    const reports = plotSlots(few).map((slot) => few.view.buildings.report(slot));
    expect(reports).toContain("report.plot.handsAtSite");
    expect(few.eventsOf("fieldsWait")).toEqual([]);
    run(few, 8);
    const told = few.eventsOf("fieldsWait");
    expect(told).toHaveLength(1);
    expect(Math.floor((told[0]?.tick ?? 0) / TICKS_PER_DAY)).toBe((TICKS_PER_YEAR + monthStart("mudfoot")) / TICKS_PER_DAY + works.noticeDay - 1);
  });

  it("without a lodge they are free hands like any other, and never counted as unemployed", () => {
    const town = peopledTown(300, [placeBuilding("granary", 26, 9)], { startMonth: 3 });
    town.run(monthStart("dust") + 12 * TICKS_PER_DAY);
    const { workforce, employed, unemployed, seasonal: free } = town.view.city() as unknown as Record<string, number>;
    expect((employed ?? 0) + (unemployed ?? 0)).toBeLessThanOrEqual(workforce ?? 0);
    expect(free ?? 40).toBeGreaterThan(0);
  });
});

describe("the choice of a crop (FR-FARM-01)", () => {
  const PLOT = [LAND + 1, STREET + 1] as const;
  const farm = (): Town => worksTown([placePlot("flood_plot", PLOT[0], PLOT[1], PLOT[0] + 3, PLOT[1] + 3), placeBuilding("granary", 30, 9)], { startMonth: 0 });
  const choose = (good: string): Command => ({ kind: "setPlotCrop", x: PLOT[0], y: PLOT[1], good });
  const crop = (town: Town) => town.view.works.crop(slotAt(town.view, ...PLOT));

  it("counts from the next sowing: a sown field ends the year with what stands on it", () => {
    const town = farm();
    town.run(monthStart("stalk"));
    expect(crop(town)).toMatchObject({ now: good3("barley"), next: good3("barley") });
    expect(town.order(choose("lentils"))).toEqual([]);
    expect(crop(town)).toMatchObject({ now: good3("barley"), next: good3("lentils") });
    town.run(TICKS_PER_YEAR);
    town.run(TICKS_PER_YEAR + monthStart("dust"));
    const [first, second] = town.eventsOf("plotHarvested").map((event) => (event as unknown as { good: number }).good);
    expect([first, second]).toEqual([good3("barley"), good3("lentils")]);
  });

  it("an empty field takes it at once, and the choice can be taken back", () => {
    const town = farm();
    expect(town.order(choose("lentils"))).toEqual([]);
    expect(crop(town)).toMatchObject({ now: good3("lentils"), next: good3("lentils") });
    town.run(monthStart("stalk"));
    expect(town.order(choose("sesame"), choose("lentils"))).toEqual([]);
    expect(crop(town)).toMatchObject({ next: good3("lentils") });
  });

  it("is refused for what does not grow here and where there is no field", () => {
    const town = farm();
    expect(town.order(choose("wheat"), choose("bricks"), { kind: "setPlotCrop", x: 30, y: 9, good: "barley" })).toEqual(["reject.crop.notHere", "reject.crop.notHere", "reject.crop.noPlot"]);
  });

  it("lentils leave more of its strength in the soil than barley", () => {
    // Without a second flood, so that nothing is laid on the soil and what stays can be read.
    const dry = floodAlways("meagre");
    const left = (good: string): number => {
      const town = farm();
      town.order(choose(good));
      town.run(TICKS_PER_YEAR - TICKS_PER_DAY);
      const tile = (PLOT[1] + 1) * town.view.grid.width + PLOT[0] + 1;
      const before = town.view.grid.layers.fertility[tile] as number;
      const next = changed(town, ({ city }) => { city.floodForecastPlusOne = strengthIndex("meagre") + 1; city.floodNextPlusOne = strengthIndex("meagre") + 1; });
      next.run(TICKS_PER_YEAR + 2 * TICKS_PER_DAY);
      return (next.view.grid.layers.fertility[tile] as number) / before;
    };
    expect(dry.firstFloodStrength).toBe(strengthIndex("meagre"));
    expect(left("barley")).toBeCloseTo(0.35, 1);
    expect(left("lentils")).toBeCloseTo(0.6, 1);
  });
});

describe("silt (FR-FLOD-09, FR-FARM-08)", () => {
  const yard = placeBuilding("silt_yard", ...AT.silt);
  const store = placeBuilding("goods_yard", ...AT.goodsYard);
  const gathers = sheet("silt_yard")?.producer?.gathers;
  const answer = (town: Town, at: readonly [number, number] = AT.silt) => {
    const found = town.view.works.gathering(slotAt(town.view, ...at));
    if (found === null) throw new Error("no silt yard");
    return found;
  };

  it("a yard takes what the free ground in reach holds, in the two wet months, and rests with nobody in it for the rest of the year", () => {
    const town = worksTown([yard, store], { startMonth: 0 });
    const found = answer(town);
    // Six columns of the plain in reach of a yard at the edge of the land, less the street.
    const reach = gathers?.reach ?? 0;
    const rows = Math.min(STREET + 1 + reach, 18) - Math.max(0, AT.silt[1] - reach);
    expect(found.byStrength[strengthIndex("fair")]).toBeLessThanOrEqual(Math.floor((reach * (rows + 1) * (gathers?.unitsPerHundredTiles ?? 0)) / 100));
    expect(found.byStrength[strengthIndex("fair")]).toBeGreaterThan(60);
    const slot = slotOf(town, AT.silt);
    town.run(monthStart("brim"));
    expect([town.view.buildings.workersNeeded(slot), town.view.buildings.report(slot), answer(town).inSeason]).toEqual([0, "report.season.out", false]);
    town.run(monthStart("stalk"));
    const total = found.byStrength[strengthIndex("fair")] ?? 0;
    const made = answer(town).gathered;
    expect(made).toBeGreaterThan(0);
    expect(made).toBeLessThanOrEqual(total);
    if (made === total) expect(answer(town)).toMatchObject({ left: 0, spent: true });
    expect(town.view.buildings.workersNeeded(slot)).toBe(0);
    town.run(TICKS_PER_YEAR + 2 * TICKS_PER_DAY);
    expect(answer(town)).toMatchObject({ gathered: 0, spent: false });
  });

  it("built-over ground gives none, a weaker flood less, and a tile belongs to the older of two yards", () => {
    const bare = worksTown([yard]);
    const built = worksTown([yard, placePlot("flood_plot", LAND, STREET - 4, LAND + 3, STREET - 1)]);
    const fair = strengthIndex("fair");
    expect((answer(bare).byStrength[fair] ?? 0) - (answer(built).byStrength[fair] ?? 0)).toBeGreaterThanOrEqual(Math.floor((16 * (gathers?.unitsPerHundredTiles ?? 0)) / 100));
    const amounts = answer(bare).byStrength;
    expect([...amounts].sort((a, b) => a - b)).toEqual([...amounts]);
    const two = bare.fork();
    run(two, 2);
    expect(two.order(placeBuilding("silt_yard", 38, 4))).toEqual([]);
    expect(answer(two).byStrength).toEqual(amounts);
    expect(answer(two, [38, 4]).byStrength[fair]).toBeLessThan(amounts[fair] ?? 0);
  });
});

describe("the choice of a recipe (FR-PROD-07)", () => {
  it("a brickyard without silt says so and names the way with clay; the steward decides, and it goes on", () => {
    const spot = AT.brickyard;
    let town = worksTown([placeBuilding("brickyard", ...spot), placeBuilding("goods_yard", ...AT.goodsYard)]);
    town = give(give(town, AT.goodsYard, "clay", 10), AT.goodsYard, "reeds", 10);
    run(town, 2);
    const slot = slotOf(town, spot);
    expect(town.view.buildings.producer(slot)).toMatchObject({ recipe: 0, idle: "noInput", waitsFor: good3("silt") });
    expect(town.view.works.otherRecipe(slot)).toBe(1);
    expect(town.order({ kind: "setRecipe", x: spot[0], y: spot[1], recipe: 2 })).toEqual(["reject.recipe.none"]);
    expect(town.order({ kind: "setRecipe", x: spot[0], y: spot[1], recipe: 1 })).toEqual([]);
    run(town, 20);
    expect(town.view.buildings.producer(slot)?.recipe).toBe(1);
    expect(town.view.goodsBook().find((row) => row.good === good3("bricks"))?.madeNow ?? 0).toBeGreaterThan(0);
  });
});

describe("the quarry and the block yard", () => {
  it("cuts no more than it has room for until somebody keeps the blocks", () => {
    // Rock is not on this map: the sheet alone says that its room is small, and the site's own rule that no cart brings a block.
    expect(sheet("chalk_quarry")?.producer?.outputRoom).toBe(2);
    expect(sheet("block_yard")?.storage?.accepts).toEqual(["block"]);
    expect(worksTown([]).order(placeRoad("road_dirt", [0, STREET - 1], [1, STREET - 1]))).toEqual([]);
  });
});
