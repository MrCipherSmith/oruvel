// The overview of the valley and the map's layers: the geometry, what each layer says of a
// town built by commands, the picture of the tiles, and how seldom it is drawn. No clock, no
// canvas: time is a number and the drawing function a note.
import { loadContentFor, loadOverview, textCatalogues, type MissionDef } from "@rc/content";
import { createSim, type Command, type Sim } from "@rc/sim-core";
import type { LayerRequest } from "@rc/render-babylon";
import type { OverviewFrame, OverviewSample } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { createFloodOutlook } from "../guide/floodOutlook";
import type { InputSettingsStore } from "../input/settings";
import { LAYER_KEYS } from "../input/hotkeys";
import { content, mapFromRows, openLand, rowPath, testSim } from "../loop/testSupport";
import { LAYER_IDS, LAYER_NAMES, layerOfKind, layerPicture, layerValue, offeredLayers, signed, type LayerId, type LayerPicture } from "./layers";
import { createOverview, type OverviewPose } from "./overview";
import { createProjection } from "./projection";
import { OVERVIEW_SETTINGS_KEY, keepOverviewOpen, readOverviewOpen } from "./settings";
import { roundPicture } from "./rounds";
import { firesOf, paintTiles } from "./tiles";

const tuning = loadOverview();
/** The second mission's town: it has workshops, gardens, carriers, healers and a tax of its own. */
const later = await loadContentFor("m02_clay_and_reed");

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
const layerOf = (sim: Sim, id: LayerId, of = content): LayerPicture => layerPicture(id, { view: sim.view, content: of, flood: createFloodOutlook(sim.view), tuning });
/** What the layer says at a tile, and over the building there, as keys of the legend. */
const groundAt = (sim: Sim, picture: LayerPicture, x: number, y: number): string | null =>
  picture.steps[(picture.tiles[y * sim.view.grid.width + x] ?? 0) - 1]?.labelKey ?? null;
const plateAt = (picture: LayerPicture, x: number, y: number): string | null => {
  const plate = picture.plates.find((one) => x >= one.x && x < one.x + one.w && y >= one.y && y < one.y + one.h);
  return picture.steps.find((step) => step.on === "building" && step.colour === plate?.colour && step.share === plate.share)?.labelKey ?? null;
};

describe("the map's layers", () => {
  it("have each a name, a sentence and a legend in both languages", () => {
    const sim = createSim(later, openLand(32, 16), { id: "shell-test" }, 7);
    for (const id of LAYER_IDS) {
      const picture = layerOf(sim, id, later);
      expect(picture.steps.length, id).toBeGreaterThan(1);
      for (const key of [LAYER_NAMES[id], picture.aboutKey, ...picture.steps.map((step) => step.labelKey)]) {
        for (const language of ["ru", "en"] as const) expect(textCatalogues[language][key], `${language} ${key}`).toBeTruthy();
      }
    }
  });

  const light = (hex: string): number => [0.299, 0.587, 0.114].reduce((sum, part, i) => sum + part * Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16), 0);
  /** The least difference in lightness (0 to 255) between two steps of the ground: about a tenth of the way from black to white. */
  const LEAST_APART = 24;

  it("tell no two steps of a kind by the colour's hue alone: plates differ in size, ground in lightness", () => {
    const sim = createSim(later, openLand(32, 16), { id: "shell-test" }, 7);
    for (const id of LAYER_IDS) {
      const { steps } = layerOf(sim, id, later);
      for (const [i, a] of steps.entries()) {
        for (const b of steps.slice(i + 1)) {
          if (a.on !== b.on) continue;
          const apart = Math.abs(light(a.colour) - light(b.colour));
          expect(a.share !== b.share || a.bars !== b.bars || apart > LEAST_APART, `${id}: ${a.labelKey} and ${b.labelKey}, ${apart.toFixed(0)} apart`).toBe(true);
          if (a.on === "ground") expect(apart, `${id}: ${a.labelKey} and ${b.labelKey}`).toBeGreaterThan(LEAST_APART);
        }
      }
    }
  });

  it("keep their order in greyscale: the ramps of the ground run one way, and trouble has the greater plate and more bars", () => {
    const sim = testSim(openLand(32, 16));
    const ramps: Partial<Record<LayerId, number>> = { silt: 3, flood: 3, wanted: 5 };
    for (const id of LAYER_IDS) {
      const { steps } = layerOf(sim, id, later);
      const ground = steps.filter((step) => step.on === "ground").map((step) => light(step.colour));
      if (ramps[id] !== undefined) {
        expect(ground.length, id).toBe(ramps[id]);
        const rises = (ground[1] ?? 0) > (ground[0] ?? 0);
        for (let i = 1; i < ground.length; i++) expect(((ground[i] ?? 0) - (ground[i - 1] ?? 0)) * (rises ? 1 : -1), `${id}, step ${String(i)}`).toBeGreaterThan(LEAST_APART);
      }
      // The first plate of a layer with a source is the source; the rest go from well to trouble.
      const plates = steps.filter((step) => step.on === "building" && !step.labelKey.endsWith(".source"));
      for (let i = 1; i < plates.length; i++) {
        expect(plates[i]?.share ?? 0, id).toBeGreaterThan(plates[i - 1]?.share ?? 1);
        expect(plates[i]?.bars ?? 0, id).toBeGreaterThan(plates[i - 1]?.bars ?? 0);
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

  it("wear: every building that wears by the core's own number, the mender's yard apart from them, and the number in words", () => {
    const sim = town(createSim(later, openLand(32, 16), { id: "shell-test" }, 7), [road(1, 28, 3), build("granary", 4, 4), build("mender_yard", 14, 4), build("well", 22, 4)]);
    const slot = sim.view.buildings.slotOf(sim.view.grid.layers.occupant[4 * 32 + 4] ?? -1);
    expect(plateAt(layerOf(sim, "wear", later), 4, 4)).toBe("ui.layer.wear.low");
    expect(plateAt(layerOf(sim, "wear", later), 14, 4)).toBe("ui.layer.wear.source");
    // A well does not wear, and nothing is said of it.
    expect(plateAt(layerOf(sim, "wear", later), 22, 4)).toBeNull();
    const said = layerValue(layerOf(sim, "wear", later), { view: sim.view, content: later, flood: createFloodOutlook(sim.view), tuning }, { slot, tile: 0 });
    expect(said?.value).toEqual({ key: "ui.layer.wear.value", params: { percent: sim.view.buildings.wear[slot] ?? -1 } });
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

  /** A town with one family, and a post that has sent its wardens round. */
  const watched = (): { sim: Sim; house: number; post: number } => {
    const sim = town(testSim(openLand(32, 16)), [road(1, 28, 3), build("house_lot", 4, 4), build("watch_post", 12, 4)]);
    const slotAt = (x: number, y: number): number => sim.view.buildings.slotOf(sim.view.grid.layers.occupant[y * 32 + x] ?? -1);
    for (let tick = 0; tick < 12_000 && sim.view.city().population === 0; tick++) sim.step();
    for (let tick = 0; tick < 12_000 && sim.view.buildings.traces(slotAt(12, 4)).length < 3; tick++) sim.step();
    return { sim, house: slotAt(4, 4), post: slotAt(12, 4) };
  };

  it("a service: how long the last visit counts, by the core's own timer, and in words on a press", () => {
    const { sim, house, post } = watched();
    const service = content.risk.fireService;
    const all = (content.services[service]?.durationDays ?? 0) * content.calendar.ticksPerDay;
    const seen = new Set<string>();
    for (let tick = 0; tick < 6000 && seen.size < 2; tick++) {
      sim.step();
      const left = sim.view.buildings.serviceTicksLeft(house, service);
      const want = left <= 0 ? "none" : left < (all * tuning.serviceLowPercent) / 100 ? "low" : "covered";
      if (seen.has(want)) continue;
      seen.add(want);
      const picture = layerOf(sim, "watch");
      expect(plateAt(picture, 4, 4)).toBe(`ui.layer.service.${want}`);
      const said = layerValue(picture, { view: sim.view, content, flood: createFloodOutlook(sim.view), tuning }, { slot: house, tile: 0 });
      expect(said?.step?.labelKey).toBe(`ui.layer.service.${want}`);
      expect(said?.value ?? null).toEqual(left <= 0 ? null : { key: "ui.layer.service.value", params: { days: { key: "guide.span.days", count: Math.ceil(left / content.calendar.ticksPerDay) } } });
    }
    expect(plateAt(layerOf(sim, "watch"), 12, 4)).toBe("ui.layer.watch.source");
    expect(groundAt(sim, layerOf(sim, "watch"), 13, 5)).toBe("ui.layer.watch.reach");
    expect(post).toBeGreaterThanOrEqual(0);
  });

  it("the walks of a post: the core's traces, newest first, and a mark over every home in their reach", () => {
    const { sim, house, post } = watched();
    const rounds = roundPicture(sim.view, content, tuning, post) ?? expect.unreachable("a post has rounds");
    // One that has only just left the door is no walk yet.
    expect(rounds.walks).toEqual(sim.view.buildings.traces(post).filter((walk) => walk.length > 1).reverse());
    const answer = sim.view.buildings.roundHouses(post);
    expect(answer.map((one) => sim.view.buildings.slotOf(one.building))).toEqual([house]);
    expect([rounds.passed, rounds.missed]).toEqual(answer[0]?.passed === 0 ? [0, 1] : [1, 0]);
    expect(rounds.plates.length).toBe(1);
    expect(roundPicture(sim.view, content, tuning, house)).toBeNull();
    expect(roundPicture(sim.view, content, tuning, -1)).toBeNull();
  });

  it("staffing: a building without hands by the greatest plate", () => {
    const commands = [road(1, 28, 3), build("watch_post", 12, 4)];
    expect(plateAt(layerOf(town(testSim(openLand(32, 16)), commands), "staffing"), 12, 4)).toBe("ui.layer.staffing.full");
    // Where hands are counted a town without people has none.
    const strict = town(createSim(content, openLand(32, 16), { id: "shell-test", startFunds: 2000 } as MissionDef, 7), commands);
    expect(plateAt(layerOf(strict, "staffing"), 12, 4)).toBe("ui.layer.staffing.nobody");
  });

  it("the place: the ground by the core's own number, and its sign in the words", () => {
    const sim = town(createSim(later, openLand(32, 16), { id: "shell-test" }, 7), [road(1, 28, 3), build("kiln", 12, 5), build("garden_bed", 24, 5)]);
    const picture = layerOf(sim, "wanted", later);
    const [low = 0, mid = 0, high = 0] = tuning.desirabilitySteps;
    const names = new Set<string | null>();
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 32; x++) {
        const value = sim.view.grid.layers.desirability[y * 32 + x] ?? 0;
        const want = value === 0 ? null : `ui.layer.wanted.${value <= low ? "worst" : value < 0 ? "poor" : value < mid ? "some" : value < high ? "good" : "best"}`;
        expect(groundAt(sim, picture, x, y)).toBe(want);
        names.add(want);
      }
    }
    expect(names.size).toBeGreaterThan(3);
    expect([8, 0, -12].map(signed)).toEqual(["+8", "0", "\u221212"]);
  });

  it("are offered where the town has what they speak of, and each building kind leads to its own", () => {
    const { view } = createSim(later, openLand(16, 16), { id: "shell-test" }, 7);
    expect(offeredLayers(view, later)).toEqual(LAYER_IDS);
    const first = ["house_lot", "well", "flood_plot", "granary", "food_stall", "watch_post"];
    const young = { mission: { allowsBuilding: (id: string) => first.includes(id) } } as unknown as typeof view;
    expect(offeredLayers(young, later)).toEqual(["water", "food", "watch", "fire", "staffing", "silt", "flood"]);
    const leads = Object.fromEntries(later.buildings.map((kind) => [kind.id, layerOfKind(kind, later)]));
    expect(leads).toMatchObject({
      house_lot: null, well: "water", flood_plot: "silt", granary: "food", food_stall: "food", watch_post: "watch", carrier_station: "carriers",
      healer_hut: "healing", mender_yard: "wear", reckoner_office: "tax", steward_hall: "tax", garden_bed: "wanted", kiln: "wanted",
    });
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

function joined(startsOpen = true, of = content, commands: readonly Command[] = []) {
  const sim = createSim(of, openLand(32, 16), { id: "shell-test" }, 7);
  if (commands.length > 0) town(sim, commands);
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
    view: sim.view, content: of, flood: createFloodOutlook(sim.view), tuning,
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

  it("goes round the three at hand with one key, takes one off with its own key, and tells the view each time", () => {
    const game = joined(false);
    expect(game.sample().layers.length).toBe(LAYER_KEYS);
    const shown: (string | undefined)[] = [];
    for (let i = 0; i < 4; i++) {
      game.overview.nextLayer();
      shown.push(game.sample().layer?.id);
    }
    expect(shown).toEqual(["water", "food", "fire", undefined]);
    game.overview.layerAt(2);
    expect(game.sample().layer?.id).toBe("fire");
    game.overview.layerAt(2);
    expect(game.sample().layer).toBeNull();
    game.overview.toggleLayer("silt");
    game.overview.clearLayer();
    game.overview.clearLayer();
    expect(game.layers.length).toBe(8);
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

  it("puts a layer from the list in the place of the one unused longest, and moves no other", () => {
    const game = joined(false, later);
    const row = (): string[] => game.sample().layers.map((layer) => layer.id);
    game.overview.toggleLayer("water");
    game.overview.toggleLayer("tax");
    expect(row()).toEqual(["water", "food", "tax"]);
    game.overview.toggleLayer("silt");
    expect(row()).toEqual(["water", "silt", "tax"]);
    game.overview.toggleLayer("water");
    game.overview.toggleLayer("wanted");
    expect(row()).toEqual(["water", "silt", "wanted"]);
    expect(game.sample().groups.flatMap((group) => group.layers.map((layer) => layer.id)).sort()).toEqual([...LAYER_IDS].sort());
  });

  it("offers the layer that fits what is in hand and shows it only when asked; the key then takes it off", () => {
    const game = joined(false, later);
    game.overview.aim(null, "watch_post");
    expect(game.sample().offer?.id).toBe("watch");
    expect(game.sample().layer).toBeNull();
    game.overview.nextLayer();
    expect(game.sample().layer?.id).toBe("watch");
    game.overview.nextLayer();
    expect(game.sample().layer).toBeNull();
    game.overview.aim(null, "house_lot");
    expect(game.sample().offer).toBeNull();
    expect(game.overview.wordsFor({ kind: "tile", x: 3, y: 3 })).toEqual({});
    game.overview.toggleLayer("wanted");
    expect(game.overview.wordsFor({ kind: "tile", x: 3, y: 3 }).layer).toMatchObject({ nameKey: "ui.layer.wanted", step: null, value: { params: { value: "0" } } });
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

describe("the way of a good on the map", () => {
  // Two weavers far apart and a yard between them.
  const weavers = [road(0, 31, 8), build("basket_weaver", 1, 9), build("basket_weaver", 26, 9), build("goods_yard", 14, 9)];

  it("lays plates over every building with a part in it, each part unlike the others, and says the part of a building at the pointer", () => {
    const game = joined(false, later, weavers);
    game.overview.showChain?.("baskets");
    game.pass(16);
    expect(game.sample().chain).toMatchObject({ good: "baskets", parts: [{ role: "makes", count: 2 }, { role: "stores", count: 1 }] });
    expect(game.layers.at(-1)?.plates).toHaveLength(3);
    const steps = game.sample().chain?.parts.map((part) => part.step) ?? [];
    expect(new Set(steps.map((step) => `${step.colour} ${String(step.share)}`)).size).toBe(steps.length);
    for (const step of steps) for (const language of ["ru", "en"] as const) expect(textCatalogues[language][step.labelKey]).toBeTruthy();
    expect(game.overview.wordsFor({ kind: "tile", x: 3, y: 3 }).layer).toBeUndefined();
  });

  it("goes from one building of a part to the next and begins again after the last", () => {
    const game = joined(false, later, weavers);
    game.overview.showChain?.("baskets");
    const from = game.moves.length;
    for (let press = 0; press < 3; press++) game.overview.nextInChain?.("makes");
    const [first, second, third] = game.moves.slice(from).map(([x]) => x);
    expect(first).not.toBe(second);
    expect(third).toBe(first);
    game.overview.nextInChain?.("waits");
    expect(game.moves.length).toBe(from + 3);
  });

  it("ends with a null, with a layer of the map, and shows nothing for a good that does not exist", () => {
    const game = joined(false, later, weavers);
    game.overview.showChain?.("baskets");
    game.overview.showChain?.(null);
    expect([game.sample().chain, game.layers.at(-1)]).toEqual([null, null]);
    game.overview.showChain?.("baskets");
    game.overview.toggleLayer("water");
    expect([game.sample().chain, game.sample().layer?.id]).toEqual([null, "water"]);
    game.overview.showChain?.("no_such_good");
    expect(game.sample().chain ?? null).toBeNull();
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
