// `pnpm --filter @rc/settler works-scenes --out <folder> [--seed 3]`
// Writes towns of mission 3 (decisions D_works and D_mission_3), as the browser walks open them:
//
//   works-crews.json          the second stage of the stair: crews out with blocks, a plot of lentils and one of sesame
//   works-crews.rcsave        that town as a save, for `pnpm --filter @rc/save fixture mission-3 --from`
//   works-won.json            the same town on the day the mission is won
//   works-places.json         where its great works stand: the middle of each building, for the camera
//   first-stage.replay.json   its orders up to the end of the first stage, the record behind tests/replays/m3-first-stage.replay.json
//
// Played by the scripted settler with ordinary commands in the real core, without developer commands.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, recordReplay } from "@rc/sim-core";
import type { ReplayCheckpoint, SiteAnswer } from "@rc/sim-core";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "3" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld("m03_keepers_hill");
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const YEAR = ticksPerDay * daysPerMonth * months.length;
/** Years until the town must be won. */
const YEARS = 13;

const sim = createSim(content, map, mission, seed);
const { view } = sim;
const settler = createSettler(content, mission, world.plan, seed);
const checkpoints: ReplayCheckpoint[] = [];
const keep = (): Kept => ({ doc: sim.serialize(), population: view.city().population, calendar: view.date() });
const play = (what: string, until: () => boolean): void => {
  while (!until()) {
    if (view.tick >= YEARS * YEAR) throw new Error(`seed ${String(seed)}: not ${what} in ${String(YEARS)} years`);
    if (view.tick % ticksPerDay === 0) {
      settler.decide({
        view,
        give: (command) => {
          const receipt = sim.enqueue(command);
          return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
        },
      });
    }
    sim.step();
    if (view.tick % (YEAR / 2) === 0) checkpoints.push({ tick: view.tick, hash: sim.hash() });
  }
};
const site = (): SiteAnswer | null => {
  const b = view.buildings;
  for (let slot = 0; slot < b.slots; slot++) {
    const answer = view.works.site(slot);
    if (answer !== null) return answer;
  }
  return null;
};

play("past the first stage", () => (site()?.stage ?? 0) >= 1 && view.tick % ticksPerDay === 1);
writeFileSync(resolve(out, "first-stage.replay.json"), JSON.stringify(recordReplay(sim, checkpoints)));

const lift = (): SiteAnswer["stages"][number] | undefined => site()?.stages[1];
play("in the second stage", () => (lift()?.labourDone ?? 0) > 0 && (lift()?.materials[0]?.underWay ?? 0) > 0 && view.tick % ticksPerDay === 1);
const crews = keep();
await write("works-crews", crews);
const places: Record<string, { x: number; y: number }> = {};
const sown = (slot: number): string => content.goods[view.works.crop(slot)?.now ?? -1]?.id ?? "";
for (let slot = 0; slot < view.buildings.slots; slot++) {
  const b = view.buildings;
  if (b.alive[slot] !== 1) continue;
  const id = content.buildings[b.kind[slot] ?? -1]?.id ?? "";
  places[sown(slot) === "" ? id : sown(slot)] = { x: (b.x[slot] ?? 0) + (b.w[slot] ?? 1) / 2, y: (b.y[slot] ?? 0) + (b.h[slot] ?? 1) / 2 };
}
writeFileSync(resolve(out, "works-places.json"), JSON.stringify(places));
const packed = await sealEnvelope(crews.doc, {
  gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: crews.calendar, population: crews.population, playtimeMs: 0, devCommandsUsed: false, start: view.start,
}, { compression: detectCompression() });
if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
const file = envelopeToFile(packed.value);
if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
writeFileSync(resolve(out, "works-crews.rcsave"), file.value);

play("won", () => view.mission.status !== "playing");
await write("works-won", keep());
