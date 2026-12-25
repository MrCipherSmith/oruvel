// M0-08: serialize -> loadSim -> N ticks hash-equals an uninterrupted run (SAV-M5); the
// SaveDoc holds simulation state only, with id tables that let content be reordered (SAV-M2).
import { describe, expect, it } from "vitest";
import { compileContent, loadBaseContent, rawBaseContent } from "../../packages/content/src/index";
import type { ContentDb, RawContent } from "../../packages/content/src/index";
import { SAVE_VERSION, SimLoadError, loadSim } from "../../packages/sim-core/src/index";
import type { SaveDoc, Sim } from "../../packages/sim-core/src/index";
import { buildingAt, placeBuilding, placeRoad, roadAt, undoLastPlacement } from "./dsl";
import { firstStreets } from "./first-streets";
import { TOWN, foundTown, goodIndex, goodsInTrade, monthStart, townSlot } from "./town";

const content = loadBaseContent();

/** The reference city, stopped at a tick where wardens are out and mid-step. */
function cityAt(tick: number): Sim {
  return firstStreets().runPrefix(tick).sim;
}

function stepMany(sim: Sim, ticks: number): number[] {
  const hashes: number[] = [];
  for (let i = 0; i < ticks; i++) {
    sim.step();
    hashes.push(sim.hash());
  }
  return hashes;
}

function loadError(doc: SaveDoc, with_: ContentDb = content): string {
  try {
    loadSim(with_, doc);
  } catch (error) {
    if (error instanceof SimLoadError) return error.code;
    throw error;
  }
  return "loaded";
}

describe("save and load", () => {
  it("serialize -> load -> N ticks hash-equals an uninterrupted run", () => {
    for (const saveTick of [0, 57, 733, 1101]) {
      const original = cityAt(saveTick);
      const doc = original.serialize();
      const loaded = loadSim(content, doc);
      expect(loaded.hash()).toBe(original.hash());
      expect(loaded.view.tick).toBe(saveTick);
      // The same orders reach both from here on.
      for (const sim of [original, loaded]) {
        sim.enqueue(placeRoad("road_dirt", [2, 13], [12, 13]));
        sim.enqueue(placeBuilding("watch_post", 3, 12));
      }
      expect(stepMany(loaded, 1500)).toEqual(stepMany(original, 1500));
      expect(loaded.view.walkers.count).toBe(original.view.walkers.count);
    }
  });

  it("carries walkers in mid-step, random stream state and queued commands", () => {
    const original = cityAt(733);
    expect(original.view.walkers.count).toBeGreaterThan(0);
    original.enqueue(placeBuilding("well", 1, 1)); // queued, not applied, when the save is taken
    const doc = original.serialize();
    expect(doc.pendingCommands).toEqual([placeBuilding("well", 1, 1)]);
    const loaded = loadSim(content, doc);
    expect(loaded.view.pendingCommands).toBe(1);
    expect(loaded.hash()).toBe(original.hash());
    expect(Array.from(loaded.view.walkers.progress as ArrayLike<number>).slice(0, loaded.view.walkers.slots))
      .toEqual(Array.from(original.view.walkers.progress as ArrayLike<number>).slice(0, original.view.walkers.slots));
    expect(stepMany(loaded, 800)).toEqual(stepMany(original, 800));
    expect(buildingAt(loaded.view, content, 1, 1)).toBe("well");
    // A second generation of saves behaves the same.
    const again = loadSim(content, loaded.serialize());
    expect(stepMany(again, 300)).toEqual(stepMany(original, 300));
  });

  it("a freed slot is reused the same way after a load (lowest index, next generation)", () => {
    const original = cityAt(1200); // after the demolition at tick 1100
    const loaded = loadSim(content, original.serialize());
    for (const sim of [original, loaded]) sim.enqueue(placeBuilding("well", 1, 14));
    const a = original.step().events.find((e) => e.kind === "buildingAdded");
    const b = loaded.step().events.find((e) => e.kind === "buildingAdded");
    expect(a).toBeDefined();
    expect(b).toEqual(a);
  });

  it("the document is a copy made of plain data and typed arrays only", () => {
    const sim = cityAt(733);
    const doc = sim.serialize();
    const hashAtSave = sim.hash();
    const allowed = (value: unknown, path: string): void => {
      if (value === null || ["string", "number", "boolean"].includes(typeof value)) return;
      if (ArrayBuffer.isView(value)) return;
      if (Array.isArray(value)) return value.forEach((v, i) => allowed(v, `${path}[${String(i)}]`));
      if (typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
        for (const [key, v] of Object.entries(value)) allowed(v, `${path}.${key}`);
        return;
      }
      throw new Error(`not plain data at ${path}`);
    };
    allowed(doc, "doc");
    // Simulation state only: these sections and nothing else.
    expect(Object.keys(doc).sort()).toEqual([
      "buildings", "city", "contentVersion", "grid", "idTables", "mapId", "missionId", "pathQueue", "pendingCommands",
      "saveVersion", "stores", "systems", "walkers",
    ]);
    // People, goods and walkers' ways (M1-14 to M1-20) are state too: their side stores have a section of their own.
    expect(Object.keys(doc.stores).sort()).toEqual(["policy", "routes", "serviceUntil", "stock", "traces"]);
    expect(doc.saveVersion).toBe(SAVE_VERSION);
    // Stored layers only: the derived ones (flood, desirability, region) are rebuilt on load (MAP-M2).
    expect(Object.keys(doc.grid.layers)).toEqual(["terrain", "height", "road", "occupant", "resource", "fertility"]);
    expect(doc.grid.layers["occupant"]).toBeInstanceOf(Int32Array);
    // The simulation moving on does not change a document taken earlier...
    const frozen = structuredClone(doc);
    stepMany(sim, 200);
    expect(doc).toEqual(frozen);
    // ...and a structured clone (what IndexedDB stores) loads to the same state.
    expect(loadSim(content, frozen).hash()).toBe(hashAtSave);
  });

  it("stores string ids in id tables and remaps indices to reordered content", () => {
    const original = cityAt(733);
    const doc = original.serialize();
    expect(doc.idTables.buildings).toEqual(content.buildings.map((b) => b.id));
    expect(doc.idTables.terrain).toEqual(content.terrain.map((t) => t.id));
    expect(doc.idTables.roads).toEqual(["road_dirt", "road_paved"]);
    expect(doc.idTables.walkers).toEqual(content.walkers.kinds.map((w) => w.id));
    expect(doc.idTables.walkers[0]).toBe("warden");
    expect(doc.idTables.floodStrengths).toEqual(["meagre", "low", "fair", "generous", "wild"]);
    expect(doc.idTables.rngStreams).toEqual(["walkers", "flood", "events", "migration", "mission"]);

    // The same data with every table reversed and one new kind in front.
    const reversedKinds = (file: unknown, extra: object[] = []): object => {
      const f = file as { kinds: object[] };
      return { ...f, kinds: [...extra, ...[...f.kinds].reverse()] };
    };
    const reordered: RawContent = {
      ...rawBaseContent,
      terrain: reversedKinds(rawBaseContent.terrain),
      roads: reversedKinds(rawBaseContent.roads),
      buildings: [reversedKinds(rawBaseContent.buildings[0], [{ id: "shrine", nameKey: "building.shrine.name", footprint: { w: 2, h: 2 } }])],
      walkers: [reversedKinds(rawBaseContent.walkers[0], [{ id: "healer", nameKey: "walker.healer.name" }])],
    };
    const other = compileContent(reordered);
    expect(other.buildings.map((b) => b.id)).not.toEqual(content.buildings.map((b) => b.id));
    const loaded = loadSim(other, doc);
    // Same city, named by id, although every stored index changed.
    const { width, height } = original.view.grid;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        expect(buildingAt(loaded.view, other, x, y)).toBe(buildingAt(original.view, content, x, y));
        expect(roadAt(loaded.view, other, x, y)).toBe(roadAt(original.view, content, x, y));
        const t = y * width + x;
        expect(other.terrain[loaded.view.grid.layers.terrain[t] ?? -1]?.id).toBe(content.terrain[original.view.grid.layers.terrain[t] ?? -1]?.id);
      }
    }
    expect(other.walkers.kinds[loaded.view.walkers.kind[0] ?? -1]?.id).toBe("warden");
    // It plays on under the reordered content exactly as the original does under its own.
    for (let i = 0; i < 900; i++) {
      original.step();
      loaded.step();
    }
    expect(loaded.view.walkers.count).toBe(original.view.walkers.count);
    expect(Array.from(loaded.view.walkers.toTile as ArrayLike<number>).slice(0, loaded.view.walkers.slots))
      .toEqual(Array.from(original.view.walkers.toTile as ArrayLike<number>).slice(0, original.view.walkers.slots));
    // And a save written under the reordered content loads back under the shipped one.
    const back = loadSim(content, loaded.serialize());
    expect(back.hash()).toBe(original.hash());
  });

  it("refuses damaged, inconsistent, too-new and unknown-content documents with a text-key code", () => {
    const doc = (): SaveDoc => cityAt(733).serialize();
    expect(loadError(doc())).toBe("loaded");

    expect(loadError({ ...doc(), saveVersion: SAVE_VERSION + 1 })).toBe("load.versionTooNew");
    expect(loadError({ ...doc(), saveVersion: SAVE_VERSION - 1 })).toBe("load.versionTooOld");
    expect(loadError(null as unknown as SaveDoc)).toBe("load.badShape");
    expect(loadError({} as SaveDoc)).toBe("load.badShape");

    const truncated = doc();
    truncated.buildings.columns["x"] = (truncated.buildings.columns["x"] as Uint16Array).slice(0, 2);
    expect(loadError(truncated)).toBe("load.badShape");

    const wrongType = doc();
    wrongType.grid.layers["road"] = new Int32Array(wrongType.grid.width * wrongType.grid.height);
    expect(loadError(wrongType)).toBe("load.badShape");

    const missingColumn = doc();
    delete missingColumn.walkers.columns["stepsLeft"];
    expect(loadError(missingColumn)).toBe("load.badShape");

    const badQueue = doc();
    badQueue.pendingCommands.push({ kind: "placeRoad", road: "road_dirt", path: [1] });
    expect(loadError(badQueue)).toBe("load.badShape");

    const ghost = doc();
    (ghost.grid.layers["occupant"] as Int32Array)[0] = 12345; // names a building that does not exist
    expect(loadError(ghost)).toBe("load.inconsistent");

    const hole = doc();
    const occupant = hole.grid.layers["occupant"] as Int32Array;
    occupant[occupant.findIndex((id) => id !== -1)] = -1; // a building lost one tile
    expect(loadError(hole)).toBe("load.inconsistent");

    const renamed = doc();
    renamed.idTables.buildings = renamed.idTables.buildings.map((id) => (id === "watch_post" ? "watch_tower" : id));
    expect(loadError(renamed)).toBe("load.unknownContentId");

    // An id that the save lists but never uses may disappear without harm.
    const unusedGone = doc();
    unusedGone.idTables.terrain = unusedGone.idTables.terrain.map((id) => (id === "rock" ? "basalt" : id));
    expect(loadError(unusedGone)).toBe("load.unknownContentId"); // rock IS used by this map
    const unusedRoad = doc();
    unusedRoad.idTables.roads = ["road_dirt", "road_of_glass"];
    expect(loadError(unusedRoad)).toBe("load.unknownContentId"); // paved road is used after tick 500
    const early = cityAt(57).serialize();
    early.idTables.roads = ["road_dirt", "road_of_glass"]; // not used yet at tick 57
    expect(loadError(early)).toBe("loaded");
  });

  it("carries a town in mid-harvest: families, larders, service timers, stores, carters with loads, routes and traces", () => {
    const town = foundTown();
    // Sickle, 100 ticks after the cut: four carters are on the road with barley.
    town.run(monthStart("sickle") + 140);
    const original = town.sim;
    const view = original.view;
    const barley = goodIndex("barley");
    expect(view.city().population).toBeGreaterThan(40);
    const carters = Array.from({ length: view.walkers.slots }, (_, i) => i).filter((i) => view.walkers.alive[i] === 1 && view.walkers.goodOf(i) === barley);
    expect(carters.length).toBe(4);
    const doc = original.serialize();
    expect(doc.idTables.goods).toEqual(content.goods.map((g) => g.id));
    expect(doc.idTables.services).toEqual(content.services.map((s) => s.id));
    const loaded = loadSim(content, structuredClone(doc));
    expect(loaded.hash()).toBe(original.hash());
    expect(loaded.debugCheck()).toEqual([]);
    expect(loaded.view.city()).toEqual(view.city());
    const plot = townSlot(town, TOWN.plot);
    const post = townSlot(town, TOWN.post);
    expect(loaded.view.plot(plot)).toEqual(view.plot(plot));
    expect(loaded.view.buildings.traces(post)).toEqual(view.buildings.traces(post));
    expect(view.buildings.traces(post).length).toBeGreaterThan(0);
    for (const i of carters) {
      expect(loaded.view.walkers.amount[i]).toBe(view.walkers.amount[i]);
      expect(loaded.view.walkers.routeOf(i)).toEqual(view.walkers.routeOf(i));
      expect(loaded.view.walkers.targetOf(i)).toBe(view.walkers.targetOf(i));
    }
    for (const slot of [0, 1, 5]) expect(loaded.view.house(slot)).toEqual(view.house(slot));
    // Through the rest of the harvest, the buyer's and the vendor's rounds and three monthly checks.
    for (let i = 0; i < 3 * 960; i++) {
      original.step();
      loaded.step();
      if (i % 97 === 0) expect(loaded.hash()).toBe(original.hash());
    }
    expect(loaded.hash()).toBe(original.hash());
    expect(goodsInTrade(loaded.view, barley)).toBe(goodsInTrade(view, barley));
    // A second generation, taken at the end.
    expect(loadSim(content, loaded.serialize()).hash()).toBe(original.hash());
  });

  it("carries the undo record and the refund days of fresh road tiles", () => {
    const town = foundTown();
    town.run(200);
    expect(town.order(placeRoad("road_dirt", [3, 3], [3, 6]))).toEqual([]);
    const original = town.sim;
    const loaded = loadSim(content, original.serialize());
    expect(loaded.hash()).toBe(original.hash());
    expect(loaded.view.canUndo()).toEqual(original.view.canUndo());
    expect(loaded.view.canUndo()).toBeNull();
    expect(loaded.view.canDemolish(3, 3, 3, 6)).toEqual(original.view.canDemolish(3, 3, 3, 6));
    for (const sim of [original, loaded]) sim.enqueue(undoLastPlacement());
    expect(stepMany(loaded, 50)).toEqual(stepMany(original, 50));
    expect(roadAt(loaded.view, content, 3, 3)).toBeNull();
    expect(loaded.view.funds).toBe(original.view.funds);
  });
});
