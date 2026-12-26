import { readFileSync } from "node:fs";
import { parsePlan, runSettler } from "@rc/settler";
import { streetPath } from "../../../../settler/src/layout";
import { readDraft } from "../../../src/draft";
import { worldOf } from "../../../src/world";
const w0 = worldOf(readDraft("m05_thin_water"));
const w = { ...w0, plan: parsePlan({...JSON.parse(readFileSync("missions/m05_thin_water/settler-plan.json", "utf8")), ...JSON.parse(readFileSync(process.argv[2], "utf8"))}) };
const { log } = runSettler(w, 1, { years: 2, onDay: (view) => {
  if (view.tick !== w.start.content.calendar.ticksPerDay * 240 * Math.max(1, Math.trunc(view.tick / 9600))) return;
  console.log('year', view.tick / 9600 + 1);
  for (const [a, z] of [[-6, -12], [-6, -18], [-6, -24], [-6,-30], [12, 18], [18,24]] as const) {
    const bad: string[] = []; const p = streetPath({ row: 98, x0: 36, x1: 49 }, a, z);
    for (let i = 0; i < p.length; i += 2) { const r = view.canPlaceRoad("road_dirt", [p[i]!, p[i + 1]!]).reason; if (r !== null) bad.push(`${p[i]},${p[i + 1]} ${r}`); }
    console.log(a, z, view.canPlaceRoad("road_dirt", p).reason, bad.slice(0, 8).join("; "));
  }
} });
console.log(JSON.stringify(log.filter((d) => d.command !== null && d.command.kind === "placeRoad").slice(0, 3)).slice(0, 900));
