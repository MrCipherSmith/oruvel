// Whether the flood reaches a rectangle, in words (browser round 1, evening builder D-1):
// a plain in four bands of height, so that each band is reached from a different strength on.
import type { MapDoc, MissionDef } from "@rc/content";
import { createSim } from "@rc/sim-core";
import type { Sim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import en from "../../../../packages/content/text/en.json";
import ru from "../../../../packages/content/text/ru.json";
import { createTownWatch } from "../herald/watch";
import { content, mapFromRows, rowPath } from "../loop/testSupport";
import { createFloodOutlook } from "./floodOutlook";

const strengths = content.flood.strengths;
const peakOf = (id: string): number => content.flood.lowWaterLevel + (strengths.find((strength) => strength.id === id)?.peakLevelSteps ?? 0);
const indexOf = (id: string): number => strengths.findIndex((strength) => strength.id === id);
const nameOf = (id: string): { key: string } => ({ key: strengths[indexOf(id)]?.nameKey ?? "" });

/** Land in the west (x 0..9), then six columns of plain: x 10 and 11 lie at the Generous peak, x 12 at the Fair peak, x 13 to 15 at the Low peak, so that a road can step down the bands; then the river. */
function bands(): MapDoc {
  const map = mapFromRows("bands", Array.from({ length: 12 }, () => `${".".repeat(10)}ffffff~~`));
  const height = Uint8Array.from(map.layers.height);
  const levels = [peakOf("generous"), peakOf("generous"), peakOf("fair"), peakOf("low"), peakOf("low"), peakOf("low")];
  for (let y = 0; y < map.height; y++) levels.forEach((level, i) => (height[y * map.width + 10 + i] = level));
  return { ...map, layers: { ...map.layers, height } };
}
const always = (id: string): { firstFloodStrength: number; floodWeights: number[] } => ({ firstFloodStrength: indexOf(id), floodWeights: strengths.map((_, i) => (i === indexOf(id) ? 1 : 0)) });
const city = (flood: string): Sim => createSim(content, bands(), { id: "outlook-test", ...always(flood) } as MissionDef, 3);
/** A valley whose floods are Low in 2 years of 10, Fair in 5 and Generous in 3; the first is Fair. */
const mixed = (): Sim => createSim(content, bands(), {
  id: "outlook-test", firstFloodStrength: indexOf("fair"),
  floodWeights: strengths.map((strength) => ({ low: 2, fair: 5, generous: 3 } as Record<string, number>)[strength.id] ?? 0),
} as MissionDef, 3);

describe("the flood and a piece of ground, in words", () => {
  it("in a Fair year: the low bands are reached, the Generous band is not, and the line names the flood that reaches it", () => {
    const outlook = createFloodOutlook(city("fair").view);
    expect(outlook({ x: 12, y: 2, w: 3, h: 2 })).toEqual([{ key: "ui.flood.plot.year.whole", params: { strength: nameOf("fair"), percent: 100 }, warn: false }]);
    // In this city every flood is Fair: a Generous one never comes, and the second line says so.
    expect(outlook({ x: 11, y: 2, w: 1, h: 2 })).toEqual([
      { key: "ui.flood.plot.year.none", params: { strength: nameOf("fair"), percent: 0 }, warn: true },
      { key: "ui.flood.plot.never", warn: true },
    ]);
    // Where floods differ from year to year, the line names the flood that covers the ground and how often it comes.
    const varied = createFloodOutlook(mixed().view);
    expect(varied({ x: 11, y: 2, w: 1, h: 2 })).toEqual([
      { key: "ui.flood.plot.year.none", params: { strength: nameOf("fair"), percent: 0 }, warn: true },
      { key: "ui.flood.plot.from", params: { strength: nameOf("generous"), years: 3 }, warn: false },
    ]);
    expect(varied({ x: 11, y: 2, w: 2, h: 2 })).toEqual([
      { key: "ui.flood.plot.year.part", params: { strength: nameOf("fair"), percent: 50 }, warn: true },
      { key: "ui.flood.plot.from", params: { strength: nameOf("generous"), years: 3 }, warn: false },
    ]);
    // Covered this year and still not sure: the Fair band misses the Low years.
    expect(varied({ x: 12, y: 2, w: 1, h: 2 })).toEqual([
      { key: "ui.flood.plot.year.whole", params: { strength: nameOf("fair"), percent: 100 }, warn: false },
      { key: "ui.flood.plot.from", params: { strength: nameOf("fair"), years: 8 }, warn: false },
    ]);
  });

  it("how often: the weakest flood that covers the ground, the years of ten in which one comes, and the ground every flood covers (browser round 2, first-time player D-1)", () => {
    const sim = mixed();
    const outlook = createFloodOutlook(sim.view);
    expect(sim.view.flood.weights()).toEqual(strengths.map((strength) => ({ low: 2, fair: 5, generous: 3 } as Record<string, number>)[strength.id] ?? 0));
    expect(outlook.chance({ x: 13, y: 2, w: 2, h: 2 })).toEqual({ from: indexOf("low"), years: 10, sure: true });
    expect(outlook.chance({ x: 12, y: 2, w: 2, h: 2 })).toEqual({ from: indexOf("fair"), years: 8, sure: false });
    expect(outlook.chance({ x: 10, y: 2, w: 2, h: 2 })).toEqual({ from: indexOf("generous"), years: 3, sure: false });
    expect(outlook.chance({ x: 9, y: 2, w: 2, h: 2 })).toEqual({ from: -1, years: 0, sure: false });
    // The sure ground is the three columns at the Low peak, row by row: what the plot tool marks as good.
    expect(outlook.sureRects()).toEqual(Array.from({ length: 12 }, (_, y) => ({ x: 13, y, w: 3, h: 1 })));
  });

  it("the plot tool's lines: sure ground is a plain line, other ground a warning with the years, and under both what the plot would give", () => {
    const sim = mixed();
    const outlook = createFloodOutlook(sim.view);
    const ground = (x: number, w: number) => sim.view.plotGround("flood_plot", x, 2, x + w - 1, 3);
    // Through the first flood (Fair), to the first day of the growing season: the low bands have silt now.
    const growSeason = content.buildings.find((kind) => kind.plot !== null)?.plot?.growSeason ?? 0;
    while (sim.view.date().seasonIndex !== growSeason) sim.step();
    const sure = ground(13, 2);
    expect(sure?.tiles).toBe(4);
    expect(sure?.thisYear).toBeGreaterThan(0);
    expect(outlook.ghostLines({ x: 13, y: 2, w: 2, h: 2 }, sure)).toEqual([
      { key: "ui.flood.plot.sure", warn: false },
      { key: "ui.flood.plot.yield", params: { amount: sure?.thisYear }, warn: false },
    ]);
    expect(outlook.ghostLines({ x: 10, y: 2, w: 2, h: 2 }, ground(10, 2))).toEqual([
      { key: "ui.flood.plot.rare", params: { strength: nameOf("generous"), years: 3 }, warn: true },
      { key: "ui.flood.plot.yield", params: { amount: ground(10, 2)?.thisYear }, warn: false },
    ]);
    expect(outlook.ghostLines({ x: 9, y: 2, w: 2, h: 2 }, null)).toEqual([{ key: "ui.flood.plot.never", warn: true }]);
    // After the harvest month nothing can be sown this year: the line says what a whole season would give.
    const calendar = content.calendar;
    const harvest = content.buildings.find((kind) => kind.plot !== null)?.plot?.harvestMonth ?? 0;
    while (sim.view.date().monthIndex !== harvest) sim.step();
    const late = ground(13, 2);
    expect(late?.thisYear).toBe(0);
    expect(late?.fullSeason).toBeGreaterThan(0);
    expect(outlook.ghostLines({ x: 13, y: 2, w: 2, h: 2 }, late)[1]).toEqual({ key: "ui.flood.plot.yield.next", params: { amount: late?.fullSeason }, warn: false });
    expect(calendar.months[harvest]).toBeDefined();
  });

  it("ground no flood covers says so; a city without a flood says nothing", () => {
    const outlook = createFloodOutlook(city("fair").view);
    // Half plain, half dry land: no flood covers all of it.
    expect(outlook({ x: 9, y: 2, w: 2, h: 2 }).map((line) => line.key)).toEqual(["ui.flood.plot.year.none", "ui.flood.plot.never"]);
  });

  it("after the Reading the sentence is about the coming flood as forecast", () => {
    const sim = city("meagre");
    const month = content.calendar.ticksPerDay * content.calendar.daysPerMonth;
    while (!sim.view.flood.forecastIsForNextYear && sim.view.tick < month * content.calendar.months.length) sim.step();
    expect(sim.view.flood.forecastIsForNextYear).toBe(true);
    const said = strengths[sim.view.flood.forecast];
    const lines = createFloodOutlook(sim.view)({ x: 12, y: 2, w: 1, h: 2 });
    expect(lines[0]?.key.startsWith("ui.flood.plot.forecast.")).toBe(true);
    expect(lines[0]?.params).toMatchObject({ strength: { key: said?.nameKey } });
  });

  it("every sentence is in both catalogues", () => {
    const keys = ["year", "forecast"].flatMap((when) => ["whole", "part", "none"].map((share) => `ui.flood.plot.${when}.${share}`)).concat(["ui.flood.plot.from", "ui.flood.plot.never", "ui.flood.plot.sure", "ui.flood.plot.rare", "ui.flood.plot.yield", "ui.flood.plot.yield.next"]);
    for (const key of keys) {
      expect((ru as Record<string, string>)[key], key).toBeDefined();
      expect((en as Record<string, string>)[key], key).toBeDefined();
    }
  });
});

describe("the Herald when the flood has left plots dry (evening builder D-1)", () => {
  it("when the water has gone, one warning counts the plots it never reached and leads to one of them", () => {
    const sim = city("fair");
    sim.enqueue({ kind: "placeRoad", road: "road_dirt", path: rowPath(2, 15, 6) });
    // One plot on the band only a Generous flood reaches, one on the low bands.
    sim.enqueue({ kind: "placePlot", building: "flood_plot", x0: 10, y0: 2, x1: 11, y1: 5 });
    sim.enqueue({ kind: "placePlot", building: "flood_plot", x0: 13, y0: 2, x1: 14, y1: 5 });
    const applied = sim.applyCommands();
    const watch = createTownWatch({ view: sim.view, content });
    const told = [...watch.events(applied.events)];
    const year = content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length;
    while (sim.view.tick < year && !told.some((message) => message.topic === "flood.gone")) told.push(...watch.events(sim.step().events), ...watch.look());
    // The lowest ground of this plain lies above the first level step: the core reports no "low water" level, and the watch still says that the water has gone.
    expect(told.map((message) => message.topic)).toContain("flood.gone");
    const dry = told.filter((message) => message.topic === "flood.dryPlot");
    expect(applied.rejected).toEqual([]);
    expect(dry).toHaveLength(1);
    expect(dry[0]).toMatchObject({
      severity: "warning", textKey: "herald.flood.dryPlot", manyKey: "herald.flood.dryPlot.many", adviceKey: "herald.flood.dryPlot.advice",
      adviceParams: { strength: nameOf("fair") }, place: { x: 10 },
    });
    for (const key of ["herald.flood.dryPlot", "herald.flood.dryPlot.many.other", "herald.flood.dryPlot.advice"]) expect((ru as Record<string, string>)[key], key).toBeDefined();
  });
});
