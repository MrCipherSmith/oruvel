// The overview of the valley and the map's layers: the geometry, what each layer says of a
// town built by commands, the picture of the tiles, and how seldom it is drawn. No clock, no
// canvas: time is a number and the drawing function a note.
import { loadOverview, textCatalogues } from "@rc/content";
import type { Command, Sim } from "@rc/sim-core";
import type { LayerRequest } from "@rc/render-babylon";
import type { OverviewFrame, OverviewSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createFloodOutlook } from "../guide/floodOutlook";
import type { InputSettingsStore } from "../input/settings";
import { LAYER_KEYS } from "../input/hotkeys";
import { content, mapFromRows, openLand, rowPath, testSim } from "../loop/testSupport";
import { LAYER_IDS, LAYER_NAMES, layerPicture, type LayerId, type LayerPicture } from "./layers";
import { createOverview, type OverviewPose } from "./overview";
import { createProjection } from "./projection";
import { OVERVIEW_SETTINGS_KEY, keepOverviewOpen, readOverviewOpen } from "./settings";
import { firesOf, paintTiles } from "./tiles";

const tuning = loadOverview();

describe("the overview's projection", () => {
  it("shows the whole valley from every heading, and gives a point back as it took it", () => {
    for (let heading = 0; heading < 4; heading++) {
      const projection = createProjection(96, 96, heading, 240, 140, 0.03);
      for (const [x, y] of [[0, 0], [95, 0], [0, 95], [95, 95], [40, 12]] as const) {
        const at = projection.toCanvas(x, y);
        expect(at.x, String(heading)).toBeGreaterThan(0);
        expect(at.x).toBeLessThan(240);
        expect(at.y).toBeGreaterThan(0);
        expect(at.y).toBeLessThan(140);
        const back = projection.toMap(at.x, at.y);
        expect(back.x).toBeCloseTo(x, 6);
        expect(back.y).toBeCloseTo(y, 6);
      }
      const middle = projection.toCanvas(47.5, 47.5);
      expect([middle.x, middle.y]).toEqual([expect.closeTo(120, 6), expect.closeTo(70, 6)]);
    }
  });

  it("turns with the view: the corner that is up on the screen is up on the overview", () => {
    // The eye stands in the north-east at quarter turn 0 and looks to the south-west: that corner is up.
    const tops = [0, 1, 2, 3].map((heading) => {
      const projection = createProjection(96, 96, heading, 240, 140);
      const corners = [["north-west", 0, 0], ["north-east", 95, 0], ["south-east", 95, 95], ["south-west", 0, 95]] as const;
      return [...corners].sort((a, b) => projection.toCanvas(a[1], a[2]).y - projection.toCanvas(b[1], b[2]).y)[0]?.[0];
    });
    expect(tops).toEqual(["south-west", "south-east", "north-east", "north-west"]);
  });

  it("frames what the window shows: twice the pixels for a tile, half the frame", () => {
    const projection = createProjection(96, 96, 0, 240, 140);
    const far = projection.frame({ x: 47.5, y: 47.5 }, 1200, 700, 20);
    const near = projection.frame({ x: 47.5, y: 47.5 }, 1200, 700, 40);
    expect(far.width).toBeCloseTo(near.width * 2, 9);
    expect(far.left + far.width / 2).toBeCloseTo(0.5, 9);
    expect(far.top + far.height / 2).toBeCloseTo(0.5, 9);
  });
});

function town(sim: Sim, commands: readonly Command[]): Sim {
  for (const command of commands) sim.enqueue(command);
  sim.step();
  return sim;
}
const build = (building: string, x: number, y: number): Command => ({ kind: "placeBuilding", building, x, y });
const road = (x0: number, x1: number, y: number): Command => ({ kind: "placeRoad", road: "road_dirt", path: rowPath(x0, x1, y) });
const layerOf = (sim: Sim, id: LayerId): LayerPicture => layerPicture(id, { view: sim.view, content, flood: createFloodOutlook(sim.view), tuning });
/** What the layer says at a tile, and over the building there, as keys of the legend. */
const groundAt = (sim: Sim, picture: LayerPicture, x: number, y: number): string | null =>
  picture.steps[(picture.tiles[y * sim.view.grid.width + x] ?? 0) - 1]?.labelKey ?? null;
const plateAt = (picture: LayerPicture, x: number, y: number): string | null => {
  const plate = picture.plates.find((one) => x >= one.x && x < one.x + one.w && y >= one.y && y < one.y + one.h);
  return picture.steps.find((step) => step.on === "building" && step.colour === plate?.colour && step.share === plate.share)?.labelKey ?? null;
};

describe("the map's layers", () => {
  it("are as many as they have keys, each with a name, a sentence and a legend in both languages", () => {
    expect(LAYER_IDS.length).toBe(LAYER_KEYS);
    const sim = testSim(openLand(32, 16));
    for (const id of LAYER_IDS) {
      const picture = layerOf(sim, id);
      expect(picture.steps.length, id).toBeGreaterThan(1);
      for (const key of [LAYER_NAMES[id], picture.aboutKey, ...picture.steps.map((step) => step.labelKey)]) {
        for (const language of ["ru", "en"] as const) expect(textCatalogues[language][key], `${language} ${key}`).toBeTruthy();
      }
    }
  });

  it("tell no two steps of a kind by the colour's hue alone: plates differ in size or stand for a source, ground in lightness", () => {
    const light = (hex: string): number => [0.299, 0.587, 0.114].reduce((sum, part, i) => sum + part * Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0);
    const sim = testSim(openLand(32, 16));
    for (const id of LAYER_IDS) {
      const { steps } = layerOf(sim, id);
      for (const [i, a] of steps.entries()) {
        for (const b of steps.slice(i + 1)) {
          if (a.on !== b.on) continue;
          const apart = Math.abs(light(a.colour) - light(b.colour));
          expect(a.share !== b.share || apart > 24, `${id}: ${a.labelKey} and ${b.labelKey}, ${apart.toFixed(0)} apart`).toBe(true);
        }
      }
    }
  });

  it("water: the ground a well serves, the well, and a home without water by the greater plate", () => {
    const sim = town(testSim(openLand(32, 16)), [road(1, 28, 3), build("house_lot", 4, 4), build("well", 20, 4)]);
    // A lot nobody lives on needs nothing yet.
    expect(plateAt(layerOf(sim, "water"), 4, 4)).toBeNull();
    for (let tick = 0; tick < 6000 && sim.view.city().population === 0; tick++) sim.step();
    const picture = layerOf(sim, "water");
    expect(plateAt(picture, 20, 4)).toBe("ui.layer.water.source");
    expect(plateAt(picture, 4, 4)).toBe("ui.layer.water.none");
    expect(groundAt(sim, picture, 21, 5)).toBe("ui.layer.water.reach");
  });

  it("fire: every building that can burn by its risk, the post apart from them", () => {
    const sim = town(testSim(openLand(32, 16)), [road(1, 28, 3), build("house_lot", 4, 4), build("watch_post", 12, 4)]);
    const picture = layerOf(sim, "fire");
    expect(plateAt(picture, 4, 4)).toBe("ui.layer.fire.low");
    expect(plateAt(picture, 12, 4)).toBe("ui.layer.fire.source");
    // The risk is the core's own number: some months later it has grown, and the layer says so.
    const slot = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[4 * 32 + 4] ?? -1);
    for (let i = 0; i < 400_000 && (sim.view.buildings.fireRisk[slot] ?? 0) < tuning.riskRising && sim.view.buildings.alive[slot] === 1; i++) sim.step();
    if ((sim.view.buildings.fireRisk[slot] ?? 0) >= tuning.riskRising) expect(plateAt(layerOf(sim, "fire"), 4, 4)).toBe("ui.layer.fire.rising");
  });

  it("food: a store is marked, and a lot where nobody lives yet is not called hungry", () => {
    const sim = town(testSim(openLand(32, 16)), [road(1, 28, 3), build("house_lot", 4, 4), build("granary", 12, 4)]);
    const picture = layerOf(sim, "food");
    expect(plateAt(picture, 12, 4)).toBe("ui.layer.food.source");
    expect(plateAt(picture, 4, 4)).toBeNull();
    for (let tick = 0; tick < 6000 && sim.view.city().population === 0; tick++) sim.step();
    const slot = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[4 * 32 + 4] ?? -1);
    const larder = (sim.view.house(slot)?.larder ?? []).reduce((sum, held) => sum + held.monthsTenths, 0);
    expect(plateAt(layerOf(sim, "food"), 4, 4)).toBe(larder === 0 ? "ui.layer.food.none" : larder < tuning.foodMonthsTenths ? "ui.layer.food.short" : "ui.layer.food.has");
  });

  it("silt and flood speak of ground only, the silt in rising steps", () => {
    const sim = testSim(mapFromRows("layers", Array.from({ length: 12 }, () => `${".".repeat(12)}ffffff~~`)));
    for (const id of ["silt", "flood"] as const) expect(layerOf(sim, id).plates).toEqual([]);
    const silt = layerOf(sim, "silt");
    const { fertility } = sim.view.grid.layers;
    for (let tile = 0; tile < silt.tiles.length; tile++) {
      expect(silt.tiles[tile]).toBe(tuning.siltSteps.filter((step) => (fertility[tile] ?? 0) >= step).length);
    }
  });
});

describe("the overview's tiles", () => {
  it("paint every tile, a road and a house unlike the land, and fade the land under a layer", () => {
    const sim = town(testSim(openLand(32, 16)), [road(1, 28, 3), build("house_lot", 4, 4)]);
    const plain = new Uint8ClampedArray(32 * 16 * 4);
    paintTiles(sim.view, content, null, tuning.greyPercent, plain);
    const at = (from: Uint8ClampedArray, x: number, y: number): string => from.slice((y * 32 + x) * 4, (y * 32 + x) * 4 + 4).join();
    expect(new Set([at(plain, 10, 10), at(plain, 10, 3), at(plain, 4, 4)]).size).toBe(3);
    for (let tile = 0; tile < 32 * 16; tile++) expect(plain[tile * 4 + 3]).toBe(255);
    const layered = new Uint8ClampedArray(plain.length);
    paintTiles(sim.view, content, layerOf(sim, "water"), tuning.greyPercent, layered);
    expect(at(layered, 10, 10)).not.toBe(at(plain, 10, 10));
    expect(at(layered, 4, 4)).not.toBe(at(plain, 4, 4));
    expect(firesOf(sim.view)).toEqual([]);
  });
});

function joined(startsOpen = true) {
  const sim = testSim(openLand(32, 16));
  let now = 0;
  const pose = { centreX: 15.5, centreY: 7.5, heading: 0, width: 1200, height: 700, tilePixels: 40 };
  const canvas = { clientWidth: 240, clientHeight: 140, width: 0, height: 0 } as HTMLCanvasElement;
  const moves: number[][] = [];
  const layers: (LayerRequest | null)[] = [];
  const kept: boolean[] = [];
  let samples = 0;
  let last: OverviewSample | null = null;
  const frames: OverviewFrame[] = [];
  const overview = createOverview({
    view: sim.view, content, flood: createFloodOutlook(sim.view), tuning,
    pose: (): OverviewPose => ({ ...pose }),
    moveView: (x, y) => void moves.push([Math.round(x), Math.round(y)]),
    showLayer: (layer) => void layers.push(layer),
    draw: () => undefined,
    pixelRatio: () => 2, now: () => now,
    caps: { layer: (slot) => `n${String(slot)}`, fold: "f", next: "l" },
    startsOpen, fullWindow: true, keepOpen: (open) => void kept.push(open),
  });
  overview.subscribe((sample) => {
    samples += 1;
    last = sample;
  });
  overview.watchFrame((frame) => void frames.push(frame));
  return {
    overview, pose, canvas, moves, layers, kept, frames,
    sample: (): OverviewSample => last ?? expect.unreachable("no sample"),
    samples: () => samples,
    pass(ms: number, times = 1) {
      for (let i = 0; i < times; i++) {
        now += ms;
        overview.frame();
      }
    },
  };
}

describe("the overview at work", () => {
  // The picture's bytes are the browser's `ImageData`; a stand-in is enough here.
  (globalThis as { ImageData?: unknown }).ImageData ??= class {
    readonly data: Uint8ClampedArray;
    constructor(readonly width: number, readonly height: number) {
      this.data = new Uint8ClampedArray(width * height * 4);
    }
  };

  it("draws once, and not again while nothing changed: a move of the view moves its frame only", () => {
    const game = joined();
    game.pass(16);
    expect(game.overview.facts().draws).toBe(0);
    game.overview.attach(game.canvas);
    game.pass(16, 100);
    expect(game.overview.facts().draws).toBe(1);
    expect(game.canvas.width).toBe(480);
    const told = game.frames.length;
    game.pose.centreX = 20;
    game.pass(16, 10);
    expect(game.overview.facts().draws).toBe(1);
    expect(game.frames.length).toBe(told + 1);
    // A quarter turn draws anew at once.
    game.pose.heading = 1;
    game.pass(16, 10);
    expect(game.overview.facts().draws).toBe(2);
  });

  it("draws a busy town no more often than the data allows, and a folded one never", () => {
    const game = joined();
    game.overview.attach(game.canvas);
    game.pass(16);
    for (let i = 0; i < 60; i++) {
      game.overview.touched();
      game.pass(1000 / 60);
    }
    expect(game.overview.facts().draws).toBeLessThanOrEqual(1 + Math.ceil(1000 / tuning.redrawMs));
    const drawn = game.overview.facts().draws;
    game.overview.toggle();
    game.overview.touched();
    game.pass(1000, 3);
    expect(game.overview.facts().draws).toBe(drawn);
    expect(game.sample().open).toBe(false);
    expect(game.kept).toEqual([false]);
    // A small window folds it and keeps nothing of what is done there; the full one gets its own back.
    game.overview.toggle();
    game.overview.windowChanged(false);
    expect(game.sample().open).toBe(false);
    game.overview.toggle();
    game.overview.toggle();
    game.overview.windowChanged(true);
    expect(game.sample().open).toBe(true);
    expect(game.kept).toEqual([false, true]);
  });

  it("goes round the layers with one key, takes one off with its own key, and tells the view each time", () => {
    const game = joined(false);
    const shown: (string | undefined)[] = [];
    for (let i = 0; i < 6; i++) {
      game.overview.nextLayer();
      shown.push(game.sample().layer?.id);
    }
    expect(shown).toEqual([...LAYER_IDS, undefined]);
    game.overview.layerAt(2);
    expect(game.sample().layer?.id).toBe("fire");
    game.overview.layerAt(2);
    expect(game.sample().layer).toBeNull();
    game.overview.toggleLayer("silt");
    game.overview.clearLayer();
    game.overview.clearLayer();
    expect(game.layers.length).toBe(10);
    expect(game.layers.at(-1)).toBeNull();
    // A layer is worked out anew after a change of the town, also with the overview folded.
    game.overview.layerAt(0);
    const runs = game.overview.facts().layerRuns;
    game.pass(1000, 3);
    expect(game.overview.facts().layerRuns).toBe(runs);
    game.overview.touched();
    game.pass(1000, 3);
    expect(game.overview.facts().layerRuns).toBe(runs + 1);
  });

  it("moves the view to the place under a press, and never off the map", () => {
    const game = joined();
    game.overview.attach(game.canvas);
    game.pass(16);
    game.overview.moveTo(0.5, 0.5);
    game.overview.moveTo(0, 0);
    game.overview.moveTo(1, 1);
    expect(game.moves[0]).toEqual([16, 8]);
    for (const [x = -1, y = -1] of game.moves) {
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(31);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(15);
    }
  });
});

describe("whether the overview stands open", () => {
  it("is kept with the player's settings; what cannot be read is 'open'", async () => {
    const kept: Record<string, unknown> = {};
    const store = {
      readMeta: (key: string) => Promise.resolve({ ok: true, value: kept[key] ?? null }),
      writeMeta: (key: string, value: unknown) => {
        kept[key] = value;
        return Promise.resolve({ ok: true, value: null });
      },
    } as unknown as InputSettingsStore;
    expect(await readOverviewOpen(store)).toBe(true);
    keepOverviewOpen(store, false);
    expect(kept[OVERVIEW_SETTINGS_KEY]).toEqual({ open: false });
    expect(await readOverviewOpen(store)).toBe(false);
    const broken = { readMeta: () => Promise.reject(new Error("closed")), writeMeta: () => Promise.reject(new Error("closed")) } as unknown as InputSettingsStore;
    expect(await readOverviewOpen(broken)).toBe(true);
    expect(() => keepOverviewOpen(broken, true)).not.toThrow();
  });
});
