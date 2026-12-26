// `pnpm exec tsx missions/m05_thin_water/measure/seek.ts --maps 1,2,3 --years 6 [--games 1] [--plan '{...}'] [--mission '{...}']`
// (from tools/drafts). Plays the settler on every candidate map that `gen` left in assets/built/maps, and prints one row a map:
// which map feeds and houses a town. The pick of the frozen map rests on this table and on the generator's own score.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { MissionSpec } from "@rc/content";
import { decodeMap, joinMapForSim } from "@rc/map-tools";
import { parsePlan, runSettler } from "@rc/settler";
import { restful } from "./restful";
import { contentOf, readDraft } from "../../../src/draft";

type Json = Record<string, unknown>;
const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { maps: { type: "string", default: "1" }, years: { type: "string", default: "6" }, games: { type: "string", default: "1" }, plan: { type: "string", default: "{}" }, mission: { type: "string", default: "{}" } } });
function over(base: unknown, more: unknown): unknown {
  if (typeof base !== "object" || base === null || Array.isArray(base) || typeof more !== "object" || more === null || Array.isArray(more)) return more;
  const out: Json = { ...(base as Json) };
  for (const [key, value] of Object.entries(more as Json)) out[key] = over(out[key], value);
  return out;
}
const draft = readDraft("m05_thin_water");
const content = contentOf(draft);
const plan = parsePlan(over(JSON.parse(readFileSync(resolve(draft.folder, "settler-plan.json"), "utf8")), JSON.parse(values.plan)));
for (const map of values.maps.split(",")) {
  const folder = resolve(draft.folder, "../../../../assets/built/maps/m05-orrin-marsh", `seed-${map}`);
  const text = readFileSync(resolve(folder, "map.json"), "utf8");
  const decoded = decodeMap(text, new Uint8Array(readFileSync(resolve(folder, "layers.bin"))));
  if (!decoded.ok) { console.log(`map ${map}: ${decoded.detail}`); continue; }
  const mission = { ...(content.missions[0] as object), ...(JSON.parse(values.mission) as object), mapHash: (JSON.parse(text) as { hash: string }).hash } as unknown as MissionSpec;
  const joined = joinMapForSim(content, decoded.value, mission);
  if (!joined.ok) { console.log(`map ${map}: ${joined.detail}`); continue; }
  for (const game of values.games.split(",").map(Number)) {
    const kinds = new Map<string, number>();
    const run = runSettler({ start: joined.value, plan }, game, { years: Number(values.years), by: restful(joined.value, plan, game), onDay: (view) => {
      kinds.clear();
      const b = view.buildings;
      for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1) { const id = content.buildings[b.kind[i] as number]?.id ?? ""; kinds.set(id, (kinds.get(id) ?? 0) + 1); }
    } });
    const y = run.report.yearly;
    console.log(`map ${map} g${String(game)} people ${y.map((r) => r.population).join(" ")} | cut ${y.map((r) => r.harvested).join(" ")} | rings ${y.map((r) => r.funds).join(" ")} | plots ${String(kinds.get("flood_plot") ?? 0)} jetties ${String(kinds.get("fishing_jetty") ?? 0)} lots ${String(kinds.get("house_lot") ?? 0)}`);
  }
}
