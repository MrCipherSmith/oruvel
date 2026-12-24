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

describe("the flood and a piece of ground, in words", () => {
  it("in a Fair year: the low bands are reached, the Generous band is not, and the line names the flood that reaches it", () => {
    const outlook = createFloodOutlook(city("fair").view);
    expect(outlook({ x: 12, y: 2, w: 3, h: 2 })).toEqual([{ key: "ui.flood.plot.year.whole", params: { strength: nameOf("fair"), percent: 100 }, warn: false }]);
    expect(outlook({ x: 11, y: 2, w: 1, h: 2 })).toEqual([
      { key: "ui.flood.plot.year.none", params: { strength: nameOf("fair"), percent: 0 }, warn: true },
      { key: "ui.flood.plot.from", params: { strength: nameOf("generous") }, warn: false },
    ]);
    expect(outlook({ x: 11, y: 2, w: 2, h: 2 })).toEqual([
      { key: "ui.flood.plot.year.part", params: { strength: nameOf("fair"), percent: 50 }, warn: true },
      { key: "ui.flood.plot.from", params: { strength: nameOf("generous") }, warn: false },
    ]);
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
    const keys = ["year", "forecast"].flatMap((when) => ["whole", "part", "none"].map((share) => `ui.flood.plot.${when}.${share}`)).concat(["ui.flood.plot.from", "ui.flood.plot.never"]);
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
