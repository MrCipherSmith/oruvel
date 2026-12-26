// The town as letters after N years: tsx town.ts <seed> <years> [plan overlay file]
import { readFileSync } from "node:fs";
import { parsePlan, runSettler } from "@rc/settler";
import { restful } from "./restful";
import { readDraft } from "../../../src/draft";
import { worldOf } from "../../../src/world";
const w0 = worldOf(readDraft("m05_thin_water"));
const [seed, years] = process.argv.slice(2).map(Number);
const over = process.argv[4] === undefined ? {} : (JSON.parse(readFileSync(process.argv[4], "utf8")) as object);
const w = { ...w0, plan: parsePlan({ ...(JSON.parse(readFileSync("missions/m05_thin_water/settler-plan.json", "utf8")) as object), ...over }) };
const c = w.start.content;
let last: { text: string } = { text: "" };
const { log } = runSettler(w, seed ?? 1, { by: restful(w.start, w.plan, seed ?? 1), years: years ?? 9, onDay: (view) => {
  if ((view.tick / c.calendar.ticksPerDay) % 240 !== 239) return;
  const W = 128, g = Array.from({ length: W * W }, () => " ");
  const names = new Map<string, string>(); const b = view.buildings;
  for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1) {
    const k = c.buildings[b.kind[i] as number]; if (k === undefined) continue;
    let ch = k.role === "house" ? String((b.tier[i] as number) + 1) : k.id === "flood_plot" ? "#" : k.id === "well" ? "w" : names.get(k.id);
    if (k.role === "house" && b.residents[i] === 0) ch = "0";
    if (ch === undefined) { ch = String.fromCharCode(65 + names.size); names.set(k.id, ch); }
    const v = b as unknown as { x: number[]; y: number[]; w?: number[]; h?: number[] };
    const fw = v.w?.[i] ?? 2, fh = v.h?.[i] ?? 2;
    for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) g[(v.y[i]! + y) * W + v.x[i]! + x] = ch;
  }
  const roads = (view as unknown as { roads?: { alive?: unknown } }).roads;
  last = { text: Array.from({ length: W }, (_, y) => `${String(y).padStart(3)} ${g.slice(y * W + 14, y * W + 74).join("")}`).filter((l) => l.trim().length > 4).join("\n") + "\n" + [...names].map(([n, l]) => `${l} ${n}`).join(", ") + "\n" + Object.keys(roads ?? {}).join(",") };
} });
console.log(last.text);
const lots = log.filter((d) => d.rule === "lots" || d.rule === "well").slice(-6);
for (const d of log) if (d.rule === "lots" && (d.command === null || d.command.kind === "placeRoad")) console.log(d.tick / 9600 + 1, d.verdict, JSON.stringify(d.command ?? "").slice(0, 90));
