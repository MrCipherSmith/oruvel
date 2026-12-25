// `pnpm --filter @rc/settler music-scenes --out <folder>`
// Writes the save that `pnpm shot --music` opens for the first turn of the music's mood
// (D_music_moods): the settler's town of the shipped plan some days before it has the
// residents that end the opening (`rule.startResidents` of data/music.json). The town of the
// trouble is `r1-fire` of round1-scenes. Played by ordinary commands in the real core.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { loadMusic } from "@rc/content";
import { sealEnvelope } from "@rc/save";
import { createSim } from "@rc/sim-core";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** Residents that are still missing in the save: about one family. */
const SHORT_BY = 4;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld();
const { content, map, mission } = world.start;
const { ticksPerDay } = content.calendar;
const { startResidents, startDays } = loadMusic().rule;

const sim = createSim(content, map, mission, 1);
const settler = createSettler(content, mission, world.plan, 1);
const last = sim.view.tick + startDays * ticksPerDay;
while (sim.view.city().population < startResidents - SHORT_BY && sim.view.tick < last) {
  if (sim.view.tick % ticksPerDay === 0) {
    settler.decide({
      view: sim.view,
      give(command) {
        const receipt = sim.enqueue(command);
        return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
      },
    });
  }
  sim.step();
}
const residents = sim.view.city().population;
if (residents < startResidents - SHORT_BY || residents >= startResidents) throw new Error(`the town stands at ${String(residents)} residents, not just under ${String(startResidents)}`);
const { yearIndex, monthIndex, dayIndex } = sim.view.date();
const sealed = await sealEnvelope(sim.serialize(), {
  gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: { yearIndex, monthIndex, dayIndex },
  population: residents, playtimeMs: 0, devCommandsUsed: false, start: sim.view.start, ui: {},
});
if (!sealed.ok) throw new Error(`${sealed.reason}: ${sealed.detail}`);
const { payload, ...envelope } = sealed.value;
writeFileSync(resolve(out, "music-start.json"), JSON.stringify({ tiles: {}, envelope, payload: Buffer.from(payload).toString("base64") }));
console.log(`music-start: day ${String(Math.trunc((sim.view.tick - sim.view.start.startTick) / ticksPerDay))}, ${String(residents)} people`);
