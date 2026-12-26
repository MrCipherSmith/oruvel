import { runSettler } from "@rc/settler";
import { restful } from "./restful";
import { readDraft } from "../../../src/draft";
import { worldOf } from "../../../src/world";
import { readFileSync } from "node:fs";
const base = worldOf(readDraft("m05_thin_water")); const o3 = process.argv[3]; const w = o3 === undefined ? base : { ...base, plan: { ...base.plan, ...JSON.parse(readFileSync(o3, "utf8")) as object } }; const c = w.start.content; let last = "";
const run = runSettler(w, 1, { by: restful(w.start, w.plan, 1), years: Number(process.argv[2] ?? 6), onDay: (view) => {
  const v = view.mission.visitors(); const o = v?.offer; const day = view.tick / c.calendar.ticksPerDay;
  const s = JSON.stringify({ ...v, offer: o === undefined || o === null ? null : { ours: o.ours, theirs: o.theirs, buys: o.buys, sells: o.sells.length } });
  if (s !== last && day % 6 === 0) { last = s; console.log((day / 240 + 1).toFixed(2), s.slice(0, 420)); }
} });
console.log(run.report.visits);
