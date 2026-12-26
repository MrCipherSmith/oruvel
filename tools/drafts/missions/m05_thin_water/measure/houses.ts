// Scratch: what the houses lack.
import { runSettler } from "@rc/settler";
import { restful } from "./restful";
import { readDraft } from "../../../src/draft";
import { worldOf } from "../../../src/world";
import { readFileSync } from "node:fs";
import { parsePlan } from "@rc/settler";
const w0 = worldOf(readDraft("m05_thin_water"));
const w = { ...w0, plan: parsePlan({ ...(JSON.parse(readFileSync("missions/m05_thin_water/settler-plan.json", "utf8")) as object), ...(process.argv[5] ? (JSON.parse(readFileSync(process.argv[5], "utf8")) as object) : {}) }) };
const [seed, years, from] = process.argv.slice(2).map(Number);
const c = w.start.content;
runSettler(w, seed ?? 1, { by: restful(w.start, w.plan, seed ?? 1), years: years ?? 7, onDay: (view) => {
  const day = view.tick / c.calendar.ticksPerDay;
  if (day % 24 !== 0 || day < (from ?? 5) * 240) return;
  const b = view.buildings; const m = new Map<string, number>(); let empty = 0; const dry: string[] = []; const noWater: string[] = [];
  const idle = new Map<string, number>(); const goods = new Map<string, number>();
  for (let i = 0; i < b.slots; i++) { if (b.alive[i] !== 1) continue; const k = c.buildings[b.kind[i] as number];
    if (k === undefined) continue;
    if (k.role !== "house") { const n = b.workersNeeded(i); if (n > 0) { const key = `${k.id}`; idle.set(key, (idle.get(key) ?? 0) + (b.staff?.[i] ?? 0) - n); }
      c.goods.forEach((g, gi) => { const s = b.stock(i, gi); if (s > 0 && k.storage !== null) goods.set(g.id, (goods.get(g.id) ?? 0) + s); }); continue; }
    if ((b.residents[i] as number) === 0) { empty++; const h0 = view.house(i); dry.push(`${String(b.x[i])},${String(b.y[i])}:w${String(h0?.waterLevel)}`); continue; }
    const h = view.house(i) as unknown as { waterLevel: number; needs?: { need: string; met: boolean; good: number; service: number }[]; nextNeeds?: { need: string; met: boolean; good: number; service: number; have: number }[] };
    const line = (list: { need: string; met: boolean; good: number; service: number }[] | undefined, tag: string): void => { for (const n of list ?? []) if (!n.met) { const key = `${tag}${String(b.tier[i])}:${n.need.slice(5)}${n.good >= 0 ? `/${c.goods[n.good]?.id ?? ""}` : ""}${n.service >= 0 ? `/${c.services[n.service]?.id ?? ""}` : ""}`; m.set(key, (m.get(key) ?? 0) + 1); } };
    const keys = Object.keys(h); if (day % 2400 === 0 && i < 40) noWater.push(keys.join(","));
    line(h.needs, "="); line(h.nextNeeds ?? undefined, "+"); }
  const city = view.city();
  console.log(`y${(day / 240 + 1).toFixed(1)} ${view.date().monthIndex} pop ${city.population} vac ${city.vacancy} empty ${empty} funds ${view.funds} mood ${city.mood} | ${[...m].sort((p, q) => q[1] - p[1]).slice(0, 9).map(([k, n]) => `${k} ${n}`).join("; ")} | short hands ${[...idle].filter(([, n]) => n < 0).map(([k, n]) => `${k} ${n}`).join(" ")} | ${[...goods].map(([k, n]) => `${k} ${n}`).join(" ")}`);
  if (view.date().monthIndex === 5) { console.log('empty', dry.join(' ')); const cs: string[] = []; for (let i = 0; i < b.slots; i++) if (b.alive[i] === 1 && c.buildings[b.kind[i] as number]?.id === 'carrier_station') cs.push(`${String(b.x[i])},${String(b.y[i])}:${String(b.staff?.[i] ?? 0)}`); console.log('empty C', cs.join(' ')); }
} });
