// `pnpm --filter @rc/map-tools ground -- --map m02_clay_and_reed` (a frozen map's folder), or
// `pnpm --filter @rc/map-tools ground -- --mission m02-soku-bend --seed 1 --count 24` (candidates)
//
// Prints how much ground takes a building (src/ground.ts), with mission 1's frozen map as the
// first line to compare with. Footprints and reaches come from the content's data set 2.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadMission2Content } from "@rc/content/mission-2";
import type { BuildingKindDef } from "@rc/content";
import { decodeMap } from "../codec";
import { generateMap } from "../generator/generate";
import { measureGround } from "../ground";
import type { FootprintAsk, GroundReport } from "../ground";
import { MAP_JSON_FILE, MAP_LAYERS_FILE } from "../model";
import type { MapData } from "../model";
import { parseMissionMapSpec } from "../params";
import { validateMap } from "../validator";

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const MISSIONS = resolve(PACKAGE_ROOT, "../content/data/missions");
const FIRST_MAP = "m01_first_furrow";
/** The buildings a town of mission 2 has to find room for, by content id. */
const ASKED = ["house_lot", "granary", "basket_weaver", "goods_yard", "steward_hall", "carrier_station", "clay_pit", "reed_camp"];

const content = loadMission2Content();
const asks: FootprintAsk[] = ASKED.map((id) => {
  const kind = content.buildings.find((b) => b.id === id) as BuildingKindDef;
  const site = kind.site === null ? {} : { site: { resources: kind.site.resources, terrain: kind.site.terrain.map((t) => String(content.terrain[t]?.id)), distance: kind.site.distance } };
  return { id, w: kind.w, h: kind.h, ...site };
});
const rules = {
  groundwaterDistance: content.flood.groundwaterDistance,
  groundwaterTerrain: content.flood.groundwaterTerrain.map((t) => String(content.terrain[t]?.id)),
  wellReach: Math.max(...content.buildings.map((b) => b.water?.radius ?? 0)),
};

function frozen(folder: string): MapData {
  const at = resolve(MISSIONS, folder);
  const loaded = decodeMap(readFileSync(resolve(at, MAP_JSON_FILE), "utf8"), new Uint8Array(readFileSync(resolve(at, MAP_LAYERS_FILE))));
  if (!loaded.ok) throw new Error(`${folder}: ${loaded.reason} ${loaded.detail}`);
  return loaded.value.map;
}

const share = (part: number, whole: number): string => `${String(whole === 0 ? 0 : Math.floor((100 * part) / whole))}%`;

function print(name: string, map: MapData, verdict: string): void {
  const report: GroundReport = measureGround(map, rules, asks);
  console.log(`${name}: ${String(map.width)}x${String(map.height)}, a well may be dug on ${String(report.wellTiles)} tiles${verdict}`);
  for (const f of report.footprints) {
    console.log(`  ${f.id.padEnd(16)} level ${String(f.level).padStart(5)} of ${String(f.positions).padStart(5)} (${share(f.level, f.positions).padStart(4)})`
      + `   a well could serve ${String(f.levelServable).padStart(5)} of ${String(f.servable).padStart(5)} (${share(f.levelServable, f.servable).padStart(4)})`
      + `   over groundwater ${String(f.levelOverGroundwater).padStart(5)} of ${String(f.overGroundwater).padStart(5)} (${share(f.levelOverGroundwater, f.overGroundwater).padStart(4)})`);
  }
}

function main(): void {
  const options = new Map<string, string>();
  const argv = process.argv.slice(2).filter((arg) => arg !== "--");
  for (let i = 0; i < argv.length; i += 2) options.set(String(argv[i]), String(argv[i + 1]));
  const whole = (flag: string, otherwise: number): number => {
    const n = Number(options.get(flag) ?? otherwise);
    if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${flag} must be a whole number`);
    return n;
  };
  print(FIRST_MAP, frozen(FIRST_MAP), "");
  const folder = options.get("--map");
  if (folder !== undefined && folder !== FIRST_MAP) print(folder, frozen(folder), "");
  const mission = options.get("--mission");
  if (mission === undefined) return;
  if (!/^[a-z0-9][a-z0-9-]*$/.test(mission)) throw new Error("--mission must be a mission file name without .json");
  const spec = parseMissionMapSpec(JSON.parse(readFileSync(resolve(PACKAGE_ROOT, "data/missions", `${mission}.json`), "utf8")) as unknown);
  const seed = whole("--seed", 1);
  for (let n = 0; n < whole("--count", 1); n++) {
    const { map } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed: seed + n, params: spec.generator });
    const problems = validateMap(map, spec.rules).problems.map((p) => `${p.code} (${p.detail})`);
    print(`seed ${String(seed + n)}`, map, problems.length === 0 ? "" : `, FAILS ${problems.join(", ")}`);
  }
}

main();
