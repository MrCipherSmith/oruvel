// The marks under a tool in hand (decision D_food_and_fields): which tiles carry one is the
// core's placement check, and the grade says how well the thing would work there.
import type { MapDoc, MissionDef } from "@rc/content";
import { createSim } from "@rc/sim-core";
import type { Command, Sim } from "@rc/sim-core";
import { describe, expect, it } from "vitest";

import { createFloodOutlook } from "../guide/floodOutlook";
import { content, mapFromRows, rowPath } from "../loop/testSupport";
import { createSimToolCommands, createSimToolWorld } from "./simPorts";
import type { ToolPreview, ToolSink } from "./ports";
import { createToolController } from "./toolMachine";
import { PLACE_FAIR, PLACE_GOOD, PLACE_NONE, PLACE_POOR, PLACE_ROAD_FIRST, placeMarks } from "./placeMarks";

const strengths = content.flood.strengths;
const indexOf = (id: string): number => strengths.findIndex((strength) => strength.id === id);
const peakOf = (id: string): number => content.flood.lowWaterLevel + (strengths[indexOf(id)]?.peakLevelSteps ?? 0);

const LAND = 26;
const ROWS = 12;
/** Dry land (x 0..25), then four columns of plain at the Generous, Fair, Low and Low peaks, then the river. */
function valley(levels = [peakOf("generous"), peakOf("fair"), peakOf("low"), peakOf("low")]): MapDoc {
  const map = mapFromRows("marks-test", Array.from({ length: ROWS }, () => `${".".repeat(LAND)}ffff~~`));
  const height = Uint8Array.from(map.layers.height);
  for (let y = 0; y < map.height; y++) levels.forEach((level, i) => (height[y * map.width + LAND + i] = level));
  return { ...map, layers: { ...map.layers, height } };
}
/** Floods are Low in 2 years of 10, Fair in 5 and Generous in 3; the first is Fair. A strict city: a well needs groundwater. */
const town = (map = valley()): Sim => createSim(content, map, {
  id: "marks-test", startFunds: 3000, firstFloodStrength: indexOf("fair"),
  floodWeights: strengths.map((strength) => ({ low: 2, fair: 5, generous: 3 } as Record<string, number>)[strength.id] ?? 0),
} as MissionDef, 3);
const marksOf = (sim: Sim, kind: string): Uint8Array => placeMarks(sim.view, content, kind, createFloodOutlook(sim.view))?.marks ?? new Uint8Array(0);
const at = (sim: Sim, marks: Uint8Array, x: number, y: number): number => marks[y * sim.view.grid.width + x] ?? -1;
const ok = (sim: Sim, ...commands: Command[]): void => {
  for (const command of commands) sim.enqueue(command);
  expect(sim.applyCommands().rejected).toEqual([]);
};
const well = content.buildings.find((kind) => kind.id === "well");
const reach = well?.water?.radius ?? 0;

describe("the marks under a tool in hand", () => {
  it("a well: marked exactly where the core would dig one, never on the plain; an unknown kind has no marks", () => {
    const sim = town();
    const marks = marksOf(sim, "well");
    const { width, height } = sim.view.grid;
    let marked = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const allowed = sim.view.canPlaceBuilding("well", x, y) === null;
        expect(at(sim, marks, x, y), `${String(x)},${String(y)}`).toBe(allowed ? PLACE_GOOD : PLACE_NONE);
        if (allowed) marked += 1;
      }
    }
    // A strip of dry ground beside the plain, and nothing far from it or on it.
    expect(marked).toBeGreaterThan(0);
    expect(at(sim, marks, LAND - 1, 3)).toBe(PLACE_GOOD);
    expect(at(sim, marks, LAND, 3)).toBe(PLACE_NONE);
    expect(at(sim, marks, 0, 3)).toBe(PLACE_NONE);
    expect(placeMarks(sim.view, content, "no_such_kind", createFloodOutlook(sim.view))).toBeNull();
    const found = placeMarks(sim.view, content, "well", createFloodOutlook(sim.view));
    expect(found).toMatchObject({ accepted: marked, needRoad: 0 });
  });

  it("a well, while a house has no water: the places that would give it water are told from the rest", () => {
    const sim = town();
    ok(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(0, LAND - 1, 5) }, { kind: "placeBuilding", building: "house_lot", x: 20, y: 6 });
    const marks = marksOf(sim, "well");
    // Within the well's reach of the house, and beyond it; both on ground the core accepts.
    expect(sim.view.canPlaceBuilding("well", 22, 8)).toBeNull();
    expect(sim.view.canPlaceBuilding("well", 22, 0)).toBeNull();
    expect(at(sim, marks, 22, 8)).toBe(PLACE_GOOD);
    expect(reach).toBeLessThan(6);
    expect(at(sim, marks, 22, 0)).toBe(PLACE_FAIR);
    // With the house served, every place is as good as another again.
    ok(sim, { kind: "placeBuilding", building: "well", x: 22, y: 8 });
    for (let tick = 0; tick < 2 * content.calendar.ticksPerDay; tick++) sim.step();
    expect(at(sim, marksOf(sim, "well"), 22, 0)).toBe(PLACE_GOOD);
  });

  it("a house lot: served by a well that stands, within reach of one that could be dug, or beyond every well; fainter where a road must come first", () => {
    const sim = town();
    const width = sim.view.grid.width;
    ok(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(0, LAND - 1, 5) }, { kind: "placeBuilding", building: "well", x: 22, y: 8 });
    const marks = marksOf(sim, "house_lot");
    // Beside the road and inside the well's reach.
    expect(at(sim, marks, 20, 6)).toBe(PLACE_GOOD);
    // Beside the road, outside this well's reach, where another could be dug near enough.
    const wells = sim.view.placeable("well");
    let westmost = width;
    for (let x = 0; x < width; x++) if (wells[3 * width + x] === 1) westmost = Math.min(westmost, x);
    expect(westmost).toBeGreaterThan(reach + 4);
    expect(at(sim, marks, westmost - reach, 3)).toBe(PLACE_FAIR);
    // Beside the road, farther from the plain than any well's water goes.
    expect(at(sim, marks, westmost - reach - 2, 3)).toBe(PLACE_POOR);
    expect(sim.view.canPlaceBuilding("house_lot", westmost - reach - 3, 3)).toBeNull();
    // Away from the road: the same grades, marked as "a road first".
    expect(sim.view.canPlaceBuilding("house_lot", 20, 10)).toBe("reject.building.tooFarFromRoad");
    expect(at(sim, marks, 20, 10)).toBe(PLACE_GOOD + PLACE_ROAD_FIRST);
    expect(at(sim, marks, 2, 10)).toBe(PLACE_POOR + PLACE_ROAD_FIRST);
    // The road, the well and the plain take no house.
    expect(at(sim, marks, 10, 5)).toBe(PLACE_NONE);
    expect(at(sim, marks, 22, 8)).toBe(PLACE_NONE);
    expect(at(sim, marks, LAND, 3)).toBe(PLACE_NONE);
  });

  it("a plot: ground every flood covers, ground this year's flood covers, and ground it does not", () => {
    const sim = town();
    // A path into the green, so that the bands are near a road.
    ok(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(0, LAND + 3, 5) });
    const marks = marksOf(sim, "flood_plot");
    // The Low bands (two columns): a 2 x 2 plot fits on one level there, and every flood covers it.
    expect(at(sim, marks, LAND + 2, 2)).toBe(PLACE_GOOD);
    expect(at(sim, marks, LAND + 3, 2)).toBe(PLACE_GOOD);
    // The Fair and the Generous band are one column each: no plot of the smallest size lies on one level there.
    expect(sim.view.canPlacePlot("flood_plot", LAND, 2, LAND + 1, 3).reason).toBe("reject.building.uneven");
    expect(at(sim, marks, LAND, 2)).toBe(PLACE_NONE);
    expect(at(sim, marks, LAND + 1, 2)).toBe(PLACE_NONE);
    // Dry land takes no plot.
    expect(at(sim, marks, LAND - 1, 2)).toBe(PLACE_NONE);
  });

  it("a plot on bands wide enough to hold one: the three grades", () => {
    // Two columns each at the Generous, the Fair and the Low peak.
    const map = mapFromRows("marks-wide", Array.from({ length: ROWS }, () => `${".".repeat(LAND)}ffffff~~`));
    const height = Uint8Array.from(map.layers.height);
    const levels = [peakOf("generous"), peakOf("generous"), peakOf("fair"), peakOf("fair"), peakOf("low"), peakOf("low")];
    for (let y = 0; y < map.height; y++) levels.forEach((level, i) => (height[y * map.width + LAND + i] = level));
    const sim = createSim(content, { ...map, layers: { ...map.layers, height } }, {
      id: "marks-wide", startFunds: 3000, firstFloodStrength: indexOf("fair"),
      floodWeights: strengths.map((strength) => ({ low: 2, fair: 5, generous: 3 } as Record<string, number>)[strength.id] ?? 0),
    } as MissionDef, 3);
    ok(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(0, LAND + 5, 5) });
    const marks = marksOf(sim, "flood_plot");
    expect(at(sim, marks, LAND + 4, 2)).toBe(PLACE_GOOD);
    expect(at(sim, marks, LAND + 2, 2)).toBe(PLACE_FAIR);
    expect(at(sim, marks, LAND, 2)).toBe(PLACE_POOR);
    // Far from the path: the same, fainter.
    expect(at(sim, marks, LAND + 4, 10)).toBe(PLACE_GOOD + PLACE_ROAD_FIRST);
    expect(at(sim, marks, LAND, 10)).toBe(PLACE_POOR + PLACE_ROAD_FIRST);
  });
});

describe("a mark keeps its promise (D_round_3_first_player)", () => {
  it("a click on ANY marked tile places the thing in hand over that tile, exactly where the ghost stood; a faint mark is refused for the road alone", () => {
    // The plain in two bands of one level each, so that a plot fits on either and never across the step.
    const sim = town(valley([peakOf("fair"), peakOf("fair"), peakOf("low"), peakOf("low")]));
    ok(sim, { kind: "placeRoad", road: "road_dirt", path: rowPath(2, LAND - 1, 5) }, { kind: "placeBuilding", building: "house_lot", x: 20, y: 6 }, { kind: "placeBuilding", building: "food_stall", x: 14, y: 4 });
    const { width } = sim.view.grid;
    const world = createSimToolWorld(sim.view, content);
    for (const id of ["granary", "house_lot", "well", "food_stall", "flood_plot"]) {
      const marks = marksOf(sim, id);
      const sent: Command[] = [];
      const seen: { preview: ToolPreview | null } = { preview: null };
      const sink: ToolSink = {
        preview: (preview) => void (seen.preview = preview), send: (command) => sent.push(command), refuse: () => undefined,
        askConfirm: () => undefined, closeConfirm: () => undefined, offerUndo: () => undefined, toolChanged: () => undefined, select: () => undefined,
      };
      const tools = createToolController({ world, commands: createSimToolCommands(), sink });
      tools.choose({ kind: "building", id });
      let clicks = 0;
      marks.forEach((mark, tile) => {
        if (mark === PLACE_NONE) return;
        const pointer = { x: tile % width, y: Math.floor(tile / width) };
        const name = `${id} ${String(pointer.x)},${String(pointer.y)}`;
        tools.hover(pointer, { flipBend: false });
        const ghost = seen.preview?.pieces[0];
        expect(ghost !== undefined && pointer.x >= ghost.x && pointer.x < ghost.x + ghost.w && pointer.y >= ghost.y && pointer.y < ghost.y + ghost.h, name).toBe(true);
        if (mark >= PLACE_ROAD_FIRST) {
          expect(seen.preview?.reason, name).toBe("reject.building.tooFarFromRoad");
          return;
        }
        expect(seen.preview?.valid, name).toBe(true);
        clicks += 1;
        tools.press(pointer, { flipBend: false });
        tools.release(pointer, { flipBend: false });
        const command = sent[sent.length - 1] as { x?: number; y?: number; x0?: number; y0?: number };
        expect([command.x ?? command.x0, command.y ?? command.y0], name).toEqual([ghost?.x, ghost?.y]);
      });
      expect(clicks, id).toBeGreaterThan(0);
      // A building off the road brings its path along by a command of its own.
      expect(sent.filter((command) => command.kind !== "placeRoad"), id).toHaveLength(clicks);
    }
  });
});
