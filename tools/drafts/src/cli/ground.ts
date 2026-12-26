// `pnpm draft ground --mission <id> --spec m03-tehal [--seed 1] [--count 24]`: how much room candidates of a map have for the buildings the draft allows.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { generateMap, measureGround, parseMissionMapSpec, validateMap } from "@rc/map-tools";
import type { FootprintAsk } from "@rc/map-tools";
import { REPO_ROOT, contentOf, readDraft } from "../draft";

const { values } = parseArgs({
  args: process.argv.slice(2).filter((arg) => arg !== "--"),
  options: { mission: { type: "string" }, spec: { type: "string" }, seed: { type: "string", default: "1" }, count: { type: "string", default: "12" } },
});
if (values.mission === undefined || values.spec === undefined || !/^[a-z0-9-]+$/.test(values.spec)) throw new Error("--mission <id> and --spec <file name without .json> are needed");
const content = contentOf(readDraft(values.mission));
const spec = parseMissionMapSpec(JSON.parse(readFileSync(resolve(REPO_ROOT, "packages/map-tools/data/missions", `${values.spec}.json`), "utf8")) as unknown);
const terrainName = (index: number): string => String(content.terrain[index]?.id);
const asks = (content.missions[0]?.allowedBuildings ?? []).flatMap((index): FootprintAsk[] => {
  const kind = content.buildings[index];
  if (kind === undefined || kind.plot !== null) return [];
  return [{ id: kind.id, w: kind.w, h: kind.h, ...(kind.site === null ? {} : { site: { resources: kind.site.resources, terrain: kind.site.terrain.map(terrainName), distance: kind.site.distance } }) }];
});
const rules = {
  groundwaterDistance: content.flood.groundwaterDistance, groundwaterTerrain: content.flood.groundwaterTerrain.map(terrainName),
  wellReach: Math.max(...content.buildings.map((kind) => kind.water?.radius ?? 0)),
};
for (let n = 0; n < Number(values.count); n++) {
  const seed = Number(values.seed) + n;
  const { map } = generateMap({ id: spec.mapId, nameKey: spec.nameKey, seed, params: spec.generator });
  const problems = validateMap(map, spec.rules).problems.map((problem) => problem.code);
  const report = measureGround(map, rules, asks);
  console.log(`\nseed ${String(seed)}: ${String(map.width)}x${String(map.height)}, wells on ${String(report.wellTiles)} tiles${problems.length === 0 ? "" : `, FAILS ${problems.join(", ")}`}`);
  console.log(report.footprints.map((f) => `${f.id} ${String(f.level)}/${String(f.positions)}`).join("  "));
}
