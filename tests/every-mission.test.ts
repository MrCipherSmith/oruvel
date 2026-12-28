// What a level must have, asked of every mission in the list (packages/content/src/missions.ts), so
// that a new one is held to it from the day it is entered. The numbers of one mission stand in that
// mission's own tests (mission2.test.ts, closure-2.test.ts, frozen-m02.test.ts, settler-m02.test.ts);
// its texts, its folder and the files of a build in missions.test.ts and shipped-models.test.ts.
// The models of its buildings (modelTable.test.ts), the figures and portraits of its people
// (figures.test.ts, portraits.test.ts) and the budget of its town (budget.test.ts) are asked of the
// whole list as well, beside the tables they are about.
import { existsSync, readFileSync, readdirSync } from "node:fs";

import { beforeAll, describe, expect, it } from "vitest";

import { orderWords } from "../apps/game/src/guide/townSteps.js";
import { MISSIONS, closureLines, loadContentOfSave, loadTextsFor, missingTextKeys, textCatalogues, type ContentDb, type MissionSpec } from "../packages/content/src/index.js";
import {
  GENERATOR_VERSION, TERRAIN, decodeMap, generateMap, joinMapForSim, parseGeneratorParams, parseMissionMapSpec, validateMap, type DecodedMap, type MissionMapSpec,
} from "../packages/map-tools/src/index.js";
import { SAVE_FILE_EXTENSION, createMemoryStorage, createSaveService, detectCompression, openForTools, type SaveResult } from "../packages/save/src/index.js";
import { loadSim } from "../packages/sim-core/src/index.js";
import { runSettler, type RunResult } from "../tools/settler/src/run.js";
import { loadWorld, type World } from "../tools/settler/src/world.js";

const url = (path: string): URL => new URL(`../${path}`, import.meta.url);
const json = (path: string): unknown => JSON.parse(readFileSync(url(path), "utf8"));
function must<T>(result: SaveResult<T>): T {
  if (!result.ok) throw new Error(`${result.reason}: ${result.detail}`);
  return result.value;
}

const SPECS = "packages/map-tools/data/missions";
const specs: MissionMapSpec[] = readdirSync(url(SPECS)).map((name) => parseMissionMapSpec(json(`${SPECS}/${name}`)));
const RECORDS = "assets/origin-log";
const records = readdirSync(url(RECORDS)).flatMap((name) => readFileSync(url(`${RECORDS}/${name}`), "utf8").trim().split("\n").map((line) => JSON.parse(line) as Record<string, unknown>));
const FIXTURES = "packages/save/fixtures";
const compression = detectCompression();

describe.each(MISSIONS)("mission $id", ({ id, content: contentOf }) => {
  const folder = `packages/content/data/missions/${id}`;
  let content: ContentDb;
  let mission: MissionSpec;
  beforeAll(async () => {
    content = await contentOf();
    mission = content.missions[0] as MissionSpec;
  });
  const kinds = (): ContentDb["buildings"] => mission.allowedBuildings.map((index) => content.buildings[index] as ContentDb["buildings"][number]);

  it("tells the name of its map, and a line on every building's card in both languages", async () => {
    const own = await loadTextsFor(id);
    // The card's line is found by the name's key (`purposeKeyOf` in the game's simBridge.ts).
    const purposes = [...kinds(), ...mission.allowedRoads.map((index) => content.roads[index] as ContentDb["roads"][number])].map(({ nameKey }) => nameKey.replace(/\.name$/, ".purpose"));
    expect(purposes.length).toBeGreaterThan(6);
    for (const language of ["ru", "en"] as const) {
      expect(missingTextKeys({ ...textCatalogues[language], ...own[language] }, [`map.${mission.mapId}.name`, ...purposes]), language).toEqual([]);
    }
  });

  it("does not speak of another town's yearly order where nobody orders", async () => {
    const own = await loadTextsFor(id);
    if (mission.wareOrder !== null || !kinds().some((kind) => kind.id === "goods_yard")) return;
    for (const language of ["ru", "en"] as const) {
      const texts = { ...textCatalogues[language], ...own[language] };
      const keys = ["guide.step.craft", "guide.step.craft.yard", "building.goods_yard.purpose"].map((key) => orderWords(mission, key));
      expect(missingTextKeys(texts, keys), language).toEqual([]);
      for (const key of keys) expect(texts[key], key).not.toMatch(/Naveth|Навеф/);
    }
  });

  it("closes its sums, but for the lines its own.json accepts with a reason", () => {
    const path = `${folder}/own.json`;
    const { accepted = {} } = existsSync(url(path)) ? (json(path) as { readonly accepted?: Readonly<Record<string, string>> }) : {};
    const lines = closureLines(content);
    expect(lines.length).toBeGreaterThan(0);
    const missed = new Map(lines.filter((line) => !line.pass && line.reported !== true).map((line) => [line.id, `${line.subject}: ${line.detail}`]));
    expect([...missed].filter(([line]) => accepted[line] === undefined)).toEqual([]);
    // One that closes again is taken off the list; one without a reason is not accepted.
    expect(Object.entries(accepted).filter(([line, reason]) => !missed.has(line) || reason.trim() === "")).toEqual([]);
  });

  describe("the frozen map", () => {
    const files = [`${folder}/map.json`, `${folder}/layers.bin`] as const;
    const frozen = (): DecodedMap => {
      const decoded = decodeMap(readFileSync(url(files[0]), "utf8"), new Uint8Array(readFileSync(url(files[1]))), { expectedHash: String(mission.mapHash) });
      if (!decoded.ok) throw new Error(`${decoded.reason}: ${decoded.detail}`);
      return decoded.value;
    };
    const spec = (): MissionMapSpec => {
      const found = specs.filter((one) => one.mapId === mission.mapId);
      expect(found, `parameter files for ${mission.mapId}`).toHaveLength(1);
      return found[0] as MissionMapSpec;
    };

    it("is the one the mission names, passes its rules, and joins with the data", () => {
      const decoded = frozen();
      const { map } = decoded;
      expect([map.id, map.width, map.height, map.nameKey]).toEqual([mission.mapId, mission.mapWidth, mission.mapHeight, `map.${mission.mapId}.name`]);
      expect(validateMap(map, spec().rules).problems).toEqual([]);
      expect(joinMapForSim(content, decoded, mission)).toMatchObject({ ok: true });
    });

    it("shows the river and the floodplain in the first view, in every window the mission names one for", () => {
      const { startLook } = mission;
      if (startLook === null) return;
      const { map } = frozen();
      // The part of each window that no bar covers, from its middle, in pixels; the renderer's zoom steps from the nearest.
      const windows = [
        { look: startLook, left: -640, right: 640, top: -260, bottom: 330 },
        { look: startLook.tall, left: -201, right: 201, top: -300, bottom: 270 },
        { look: startLook.low, left: -413, right: 413, top: -140, bottom: 120 },
      ];
      const pixels = [120, 81, 54, 36, 24, 16];
      for (const { look, left, right, top, bottom } of windows) {
        if (look === null) continue;
        const tile = pixels[look.zoomStep ?? 2] ?? 0;
        const seen = (ground: number): number => {
          let count = 0;
          map.layers.terrain.forEach((at, index) => {
            if (at !== ground) return;
            const dx = (index % map.width) - look.x;
            const dy = Math.floor(index / map.width) - look.y;
            const x = (dx - dy) * tile * Math.SQRT1_2;
            const y = ((dx + dy) * tile * Math.SQRT1_2) / 2;
            if (x > left && x < right && y > top && y < bottom) count += 1;
          });
          return count;
        };
        expect(seen(TERRAIN.river)).toBeGreaterThan(5);
        expect(seen(TERRAIN.floodplain)).toBeGreaterThan(20);
      }
    });

    it("is what its generator makes from the parameters it records, which are the parameter file's", () => {
      const { map } = frozen();
      const params = parseGeneratorParams(map.generator?.params);
      expect(spec().generator).toEqual(params);
      // A later generator version makes other maps from the same seed; the frozen files stay.
      if (map.generator?.version !== GENERATOR_VERSION) return;
      expect(generateMap({ id: map.id, nameKey: map.nameKey, seed: map.seed, params }).map).toEqual(map);
    });

    it("has one origin record, with both files, the seed and the hash", () => {
      const { map, hash } = frozen();
      const own = records.filter((record) => files.some((file) => (record["paths"] as readonly string[]).includes(file)));
      expect(own).toHaveLength(1);
      expect(own[0]).toMatchObject({ id: `map.${map.id}`, kind: "map", seed: map.seed, licence: "own-work", paths: [...files] });
      expect(JSON.stringify(own[0]?.["originalityCheck"])).toContain(hash);
    });
  });

  describe("the settler's first year", () => {
    const SEED = 1;
    let world: World;
    let played: RunResult;
    beforeAll(async () => {
      world = await loadWorld(id);
      played = runSettler(world, SEED, { years: 1 });
    });

    it("follows a plan that names only what the mission allows and the data knows", () => {
      const { plan } = world;
      const buildings = [
        plan.house, plan.well, plan.granary, plan.stall, plan.post, plan.plot, ...(plan.chains ?? []).map((entry) => entry.building),
        ...(plan.purse === undefined ? [] : [plan.purse.hall, plan.purse.reckoner]), ...(plan.streetsOfTheBest === undefined ? [] : [plan.streetsOfTheBest.garden]),
      ];
      const roads = [plan.road, ...(plan.streetsOfTheBest === undefined ? [] : [plan.streetsOfTheBest.paved])];
      const allowed = kinds().map((kind) => kind.id);
      expect(buildings.filter((building) => !allowed.includes(building))).toEqual([]);
      const allowedRoads = mission.allowedRoads.map((index) => content.roads[index]?.id);
      expect(roads.filter((road) => !allowedRoads.includes(road))).toEqual([]);
      const sectors = content.labour.sectors.map((sector) => sector.id);
      expect([...(plan.sectors?.first ?? []), ...(plan.sectors?.whenShort ?? [])].filter((sector) => !sectors.includes(sector))).toEqual([]);
      const goods = content.goods.map((good) => good.id);
      expect((plan.crops ?? []).map((crop) => goods.indexOf(crop.good)).filter((good) => !(mission.allowedCrops ?? []).includes(good))).toEqual([]);
      expect((plan.limits ?? []).filter(({ building, good }) => !allowed.includes(building) || !goods.includes(good))).toEqual([]);
      if (plan.sectors !== undefined) expect(content.goods.map((good) => good.id)).toContain(plan.sectors.whileHeld.good);
    });

    it("founds a town that people live in and eat in, with no order refused and nothing broken", () => {
      const { report, sim } = played;
      expect(report.invariantProblems).toEqual([]);
      expect(report.refusedCommands).toEqual({});
      expect(report.commands).toBeGreaterThan(0);
      expect(sim.view.city().population).toBeGreaterThan(0);
      expect(report.firstFedDay).not.toBeNull();
    });

    it("goes the same way when the town is saved and loaded on the road", () => {
      const { ticksPerDay, daysPerMonth, months } = content.calendar;
      const saveAtTick = Math.trunc((ticksPerDay * daysPerMonth * months.length * 7) / 8) + 5;
      expect(saveAtTick).toBeGreaterThan(played.sim.view.start.startTick);
      expect(runSettler(world, SEED, { years: 1, saveAtTick }).report).toEqual(played.report);
    });

    it("can be kept and opened again with the data its save names", async () => {
      const { sim } = played;
      const { view } = sim;
      const service = createSaveService({ storage: createMemoryStorage(), compression });
      const { yearIndex, monthIndex, dayIndex } = view.date();
      must(await service.save("town", sim.serialize(), {
        gameVersion: "0.0.0-test", createdAt: 1, slotKind: "manual", calendar: { yearIndex, monthIndex, dayIndex }, population: view.city().population, playtimeMs: 0, devCommandsUsed: false,
      }));
      const { value: doc, header } = must(await service.load("town"));
      expect(header.missionId).toBe(id);
      const again = loadSim(await loadContentOfSave(header.missionId), doc);
      expect(again.hash()).toBe(sim.hash());
      for (let i = 0; i < 200; i++) again.step();
      expect(again.debugCheck()).toEqual([]);
    });
  });

  it("has a kept town of the players' format among the fixtures, which every later version must open", async () => {
    const names = readdirSync(url(FIXTURES)).filter((name) => name.endsWith(SAVE_FILE_EXTENSION));
    const missions = await Promise.all(names.map(async (name) => must(await openForTools(new Uint8Array(readFileSync(url(`${FIXTURES}/${name}`))), { compression })).header.missionId));
    // packages/save/src/fixtures/fixtures.test.ts opens each and plays it on.
    expect(missions).toContain(id);
  });
});
