// The list of missions (packages/content/src/missions.ts) and what follows it. A made-up third
// level is put through it: the two things that nobody would notice on the page, its files in the
// first download and models that are not shipped, must stop a check or a build.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { build } from "vite";
import { afterAll, describe, expect, it } from "vitest";

import { LATER_MISSION_FILE, laterMissionNames, laterMissionOf, laterMissionsApart } from "../apps/game/build/laterMissions.js";
import {
  MISSIONS, compileContent, contentTextKeys, loadBaseContent, loadBuildingModels, loadContentFor, loadContentOfSave, loadTextsFor, missingTextKeys, textCatalogues, type BuildingKindDef, type ContentDb, type RawContent,
} from "../packages/content/src/index.js";
import { loadMission2Content, rawMission2Content } from "../packages/content/src/mission2.js";
import { missionSet } from "../packages/content/src/missionSet.js";
import { withoutModel } from "../packages/render-babylon/src/game/modelTable.js";
import { shippedModels } from "./shippedModels.js";

type Json = Record<string, unknown>;

describe("the list of missions", () => {
  it("has every mission folder of the content, and no other", () => {
    const folders = readdirSync(new URL("../packages/content/data/missions", import.meta.url)).sort();
    expect(MISSIONS.map(({ id }) => id)).toEqual(folders);
    for (const [index, id] of folders.entries()) expect(id).toMatch(new RegExp(`^m${String(index + 1).padStart(2, "0")}_[a-z0-9_]+$`));
  });

  it("gives every mission a content that holds it, a new one each time", async () => {
    for (const { id } of MISSIONS) {
      const content = await loadContentFor(id);
      expect(content.missions.map((mission) => mission.id)).toEqual([id]);
      expect(await loadContentFor(id)).not.toBe(content);
    }
  });

  it("refuses a mission it does not have, and opens a kept town without a mission on data set 1", async () => {
    for (const id of ["m03_left_out", "m0_sandbox", ""]) {
      await expect(loadContentFor(id)).rejects.toThrow("missions.ts");
      expect((await loadContentOfSave(id)).dataVersion).toBe(loadBaseContent().dataVersion);
    }
    for (const { id } of MISSIONS) expect((await loadContentOfSave(id)).missions[0]?.id).toBe(id);
  });
});

describe("the texts of the missions", () => {
  const shared = (language: "ru" | "en"): Json => JSON.parse(readFileSync(new URL(`../packages/content/text/${language}.json`, import.meta.url), "utf8")) as Json;

  it("stand once: the names in the shared texts, for the lists, and what only one mission says in its folder", async () => {
    for (const language of ["ru", "en"] as const) {
      const said = new Map<string, Set<string>>(Object.entries(shared(language)).map(([key, text]) => [key, new Set([String(text)])]));
      const places = new Map<string, string[]>(Object.keys(shared(language)).map((key) => [key, ["shared"]]));
      for (const { id } of MISSIONS) {
        for (const [key, text] of Object.entries((await loadTextsFor(id))[language])) {
          places.set(key, [...(places.get(key) ?? []), id]);
          said.set(key, (said.get(key) ?? new Set<string>()).add(text));
        }
      }
      // Two missions may both have the words of the Keepers or of great works, out of one file: then the words are the same.
      expect([...said].filter(([, texts]) => texts.size > 1).map(([key]) => key)).toEqual([]);
      expect([...places].filter(([, at]) => at.length > 1 && at.includes("shared"))).toEqual([]);
      const folders = MISSIONS.map(({ id }) => `../packages/content/data/missions/${id}/text.${language}.json`).filter((path) => existsSync(new URL(path, import.meta.url)));
      const own = folders.flatMap((path) => Object.keys(JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as Json));
      expect(own.filter((key, index) => own.indexOf(key) !== index)).toEqual([]);
      const ofMissions = [...places].filter(([key]) => key.startsWith("mission."));
      for (const [key, [at]] of ofMissions) expect(at, key).toBe(/\.(town|title)$/.test(key) ? "shared" : key.split(".")[1]);
      expect(ofMissions.filter(([, [at]]) => at === "shared")).toHaveLength(2 * MISSIONS.length);
    }
  });

  it("are all there once a mission is opened, in both languages, its letters too", async () => {
    for (const { id, readsVictory } of MISSIONS) {
      const own = await loadTextsFor(id);
      const keys = [...contentTextKeys(await loadContentFor(id)), `mission.${id}.letter`, ...(readsVictory ? [`mission.${id}.victory`] : [])];
      for (const language of ["ru", "en"] as const) expect(missingTextKeys({ ...textCatalogues[language], ...own[language] }, keys), `${id} ${language}`).toEqual([]);
    }
  });

  it("of an unknown mission are refused", async () => {
    await expect(loadTextsFor("m03_left_out")).rejects.toThrow("missions.ts");
  });
});

const kiln = (rawMission2Content.buildingRules[1] as { readonly kinds: readonly Json[] }).kinds.find((kind) => kind["id"] === "kiln");
/** Mission 2 under another name, with further buildings to build. */
const thirdMission = (...buildings: readonly string[]): Json => {
  const mission = rawMission2Content.missions[0] as Json;
  return { ...mission, id: "m03_made_up", order: 3, allowedBuildings: [...(mission["allowedBuildings"] as string[]), ...buildings] };
};

describe("a level that builds on mission 2", () => {
  const set2 = loadMission2Content();
  const kinds = (own: Json): RawContent => missionSet(rawMission2Content, thirdMission(), { own: { _note: "A made-up level.", ...own } });

  it("without anything of its own has mission 2's documents, each in its place", () => {
    const raw = kinds({});
    expect({ ...raw, missions: [] }).toEqual({ ...rawMission2Content, missions: [] });
    for (const [i, file] of rawMission2Content.buildingRules.entries()) expect(raw.buildingRules[i]).toBe(file);
  });

  it("adds kinds behind those there are, and changes others where they stand", () => {
    const own = compileContent(kinds({
      buildings: [{ ...kiln, id: "made_up_press" }, { ...kiln, cost: 7 }], walkers: [{ id: "rider", nameKey: "walker.rider.name", behaviour: "destination" }],
      crops: [{ good: "flax", yieldPerTile: 9 }], changes: { well: { cost: 3 }, made_up_press: { workers: 1 } },
    }));
    expect(own.buildings.map(({ id }) => id)).toEqual([...set2.buildings.map(({ id }) => id), "made_up_press"]);
    expect(own.walkers.kinds.map(({ id }) => id)).toEqual([...set2.walkers.kinds.map(({ id }) => id), "rider"]);
    const of = (id: string): BuildingKindDef | undefined => own.buildings.find((kind) => kind.id === id);
    expect([of("kiln")?.cost, of("well")?.cost, of("made_up_press")?.workers]).toEqual([7, 3, 1]);
    expect(of("flood_plot")?.plot?.crops.filter(({ good }) => own.goods[good]?.id === "flax").map(({ yieldPerTile }) => yieldPerTile)).toEqual([9]);
  });

  it("is refused when its own file says what would not be heard", () => {
    expect(() => kinds({ changes: { no_such: { cost: 1 } } })).toThrow("no_such");
    expect(() => kinds({ models: { well: ["buildings/well"] } })).toThrow("building-models.json");
    expect(() => kinds({ goods: [] })).toThrow("goods");
    expect(() => missionSet(rawMission2Content, thirdMission(), { own: {} })).toThrow("note");
  });
});

describe("the models of a new level", () => {
  /** Mission 2's data with a further workshop, in a mission of its own. */
  const third = (): ContentDb => compileContent(missionSet(rawMission2Content, thirdMission("made_up_press"), { own: { _note: "A made-up level.", buildings: [{ ...kiln, id: "made_up_press" }] } }));

  it("are missed when it has a building without one, and shipped apart from the first download when it has", () => {
    const contents = [loadBaseContent(), loadMission2Content(), third()];
    expect(withoutModel(third())).toEqual(["made_up_press"]);
    const models = { ...loadBuildingModels(), made_up_press: { stages: ["buildings/made_up_press"], perTile: false } };
    expect(withoutModel(third(), models)).toEqual([]);
    // tests/shipped-models.test.ts holds the build's lists to these: they are out of date until the model is in them.
    const before = shippedModels(contents.slice(0, 2), models);
    expect(shippedModels(contents, models)).toEqual({ first: before.first, later: [...before.later, "buildings/made_up_press"].sort() });
  });
});

describe("the files of a new level in a build", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "rc-level-")));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const write = (path: string, data: string | Uint8Array): void => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), data);
  };
  const MAPS = "../../../packages/content/data/missions";
  for (const id of ["m01_first", "m02_second", "m03_made_up"]) {
    write(`packages/content/data/missions/${id}/map.json`, JSON.stringify({ map: id }));
    // Larger than what a build writes into the code itself, as every map's layers are.
    write(`packages/content/data/missions/${id}/layers.bin`, new TextEncoder().encode(id.repeat(1000)));
    write(`packages/content/data/missions/${id}/mission.json`, JSON.stringify({ id }));
  }
  // Two documents outside the folders: one of the third mission alone, and one that data set 1 has too.
  write("packages/content/data/tides.json", JSON.stringify({ tides: "of the third mission" }));
  write("packages/content/data/wells.json", JSON.stringify({ wells: "of every mission" }));
  write("packages/content/src/base.ts", 'import wells from "../data/wells.json"; export const base = wells;');
  write("packages/content/src/mission3.ts", 'import mission from "../data/missions/m03_made_up/mission.json"; import tides from "../data/tides.json"; import wells from "../data/wells.json"; export const data = [mission, tides, wells];');
  // As game/mission.ts and the list of missions fetch them.
  const PAGE = `import { base } from "../../../packages/content/src/base"; console.log(base); import first from "${MAPS}/m01_first/map.json?raw"; import firstLayers from "${MAPS}/m01_first/layers.bin?url";
const maps = import.meta.glob(["${MAPS}/*/map.json", "!**/m01_first/**"], { query: "?raw", import: "default" });
const layers = import.meta.glob(["${MAPS}/*/layers.bin", "!**/m01_first/**"], { query: "?url", import: "default", eager: true });
console.log(first, firstLayers, maps, layers);`;
  const built = async (page: string): Promise<string[]> => {
    write("apps/game/src/main.ts", page);
    const result = await build({
      root, configFile: false, logLevel: "silent", publicDir: false, plugins: [laterMissionsApart()],
      build: { write: false, rollupOptions: { input: join(root, "apps/game/src/main.ts"), output: laterMissionNames } },
    });
    if (!("output" in result)) throw new Error("expected one build");
    return result.output.map(({ fileName }) => fileName.replace(/-[\w-]{8}(?=\.\w+$)/, "")).sort();
  };

  it("carry its number, so that the first download leaves them out", async () => {
    const names = await built(`${PAGE} console.log(import("../../../packages/content/src/mission3"));`);
    expect(names).toEqual(["assets/layers.bin", "assets/main.js", "assets/mission2-layers.bin", "assets/mission2-map.js", "assets/mission3-layers.bin", "assets/mission3-map.js", "assets/mission3.js"]);
    for (const name of names.filter((one) => one.includes("mission"))) expect(`https://a.example/${name}`).toMatch(LATER_MISSION_FILE);
  });

  it("carry the number of the first mission that has what several share, which the bundler puts into a file of its own", async () => {
    write("packages/content/data/cranes.json", JSON.stringify({ cranes: "of the third mission and the fourth".repeat(40) }));
    write("packages/content/src/worksSet.ts", 'import cranes from "../data/cranes.json"; export const works = (name) => [name, cranes];');
    for (const n of [5, 6]) write(`packages/content/src/mission${String(n)}.ts`, `import { works } from "./worksSet"; export const data = works("${String(n)}");`);
    const names = await built(`${PAGE} console.log(import("../../../packages/content/src/mission5"), import("../../../packages/content/src/mission6"));`);
    expect(names.filter((name) => /mission[356]\w*(-\w+)?\.js/.test(name))).toEqual(["assets/mission3-map.js", "assets/mission3-worksSet.js", "assets/mission5.js", "assets/mission6.js"]);
  });

  it("stop the build when its map or its data slips into the first download", async () => {
    await expect(built(`${PAGE} import early from "${MAPS}/m03_made_up/map.json?raw"; console.log(early);`)).rejects.toThrow(/first download[^]*m03_made_up\/map\.json/);
    await expect(built(`${PAGE} import { data } from "../../../packages/content/src/mission3"; console.log(data);`)).rejects.toThrow(/first download[^]*m03_made_up\/mission\.json/);
  });

  it("stop the build when a document outside the folders does, unless data set 1 has it", async () => {
    const documents = "../../../packages/content/data";
    const later = `${PAGE} console.log(import("../../../packages/content/src/mission3"));`;
    await expect(built(`${later} import tides from "${documents}/tides.json"; console.log(tides);`)).rejects.toThrow(/first download[^]*data\/tides\.json/);
    await expect(built(`${later} import wells from "${documents}/wells.json"; console.log(wells);`)).resolves.toContain("assets/mission3.js");
  });

  it("are told by their folder alone, to the last mission there may be", () => {
    expect(["m01_a", "m02_a", "m12_long_name"].map((id) => laterMissionOf(`/x/packages/content/data/missions/${id}/layers.bin?url`))).toEqual([null, 2, 12]);
    expect(laterMissionOf("/x/packages/content/src/mission2.ts")).toBe(2);
    // The Keepers are shared by all missions from the third on.
    expect(laterMissionOf("/x/packages/content/src/keepersSet.ts")).toBe(3);
    // And partner towns from the fourth.
    expect(laterMissionOf("/x/packages/content/src/routesSet.ts")).toBe(4);
    expect(laterMissionOf("/x/packages/content/data/goods/core.json")).toBeNull();
  });
});
