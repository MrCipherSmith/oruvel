// `pnpm --filter @rc/settler far-guests-scenes --out <folder> [--seed 1]`
// Writes the saves that `pnpm shot --far-guests` opens (decision D_far_guests): one town of mission 2 in the
// year its first guests come, once with each of the three peoples.
//
//   guests-<people>-coming.json     they are a few steps from the granary
//   guests-<people>-standing.json   they have just arrived
//   guests-dorruvan-leaving.json    the last evening of a visit
//   guests-planted.rcsave           a sapling has been planted, for `pnpm --filter @rc/save fixture mission-2 --from`
//
// The town is played by ordinary commands in the real core up to the eve of their month. Who comes is drawn, so for
// the pictures the two others are written down there, by hand, as having been here once.
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { detectCompression, envelopeToFile, sealEnvelope } from "@rc/save";
import { createSim, loadSim } from "@rc/sim-core";
import type { SaveDoc, Sim } from "@rc/sim-core";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** Ticks before the moment at which a town is saved: two seconds at 1x and a little. */
const TICKS_BEFORE = 24;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "1" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld("m02_clay_and_reed");
const { content, map, mission } = world.start;
const { guests } = mission;
if (guests === null) throw new Error("the mission names no guests");
const seed = Number(values.seed);
const write = sceneWriter(content, out);
const { ticksPerDay, daysPerMonth, months } = content.calendar;
const keep = (of: Sim): Kept => ({ doc: of.serialize(), population: of.view.city().population, calendar: of.view.date() });

const sim = createSim(content, map, mission, seed);
const settler = createSettler(content, mission, { ...world.plan, trade: "off" }, seed);
// The day before their month in the last of the first years: a town with a garden bed.
const eve = (((guests.firstTo - 1) * months.length + guests.month) * daysPerMonth - 1) * ticksPerDay;
/** The guests stay away until then: their first year is not before it. */
const doc0 = sim.serialize();
doc0.systems.guests.numbers.year = guests.firstTo;
let town = loadSim(content, doc0);
while (town.view.tick < eve) {
  if (town.view.tick % ticksPerDay === 0) {
    settler.decide({
      view: town.view,
      give(command) {
        const receipt = town.enqueue(command);
        return receipt.queued ? (town.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
      },
    });
  }
  town.step();
}
const before: SaveDoc = town.serialize();

const look = async (name: string, kept: Kept | undefined): Promise<void> => {
  if (kept === undefined) throw new Error(`seed ${String(seed)}: no town "${name}"`);
  const seen = loadSim(content, kept.doc).view;
  const store = seen.buildings.slotOf(seen.mission.guests()?.store ?? -1);
  await write(name, kept, { x: (seen.buildings.x[store] ?? 0) + 2, y: (seen.buildings.y[store] ?? 0) + 2 });
};
for (const [index, people] of guests.peoples.entries()) {
  const name = content.walkers.kinds[people.walker]?.id ?? "";
  const doc = loadSim(content, before).serialize();
  doc.systems.guests.peoples.forEach((one, i) => { one.visits = i === index ? 0 : 1; });
  town = loadSim(content, doc);
  let kept: Kept[] = [];
  let [arrived, left] = [false, false];
  for (let tick = 0; tick < 2 * daysPerMonth * ticksPerDay && !(name === "dorruvan" ? left : arrived); tick++) {
    if (town.view.mission.guests() !== null && town.view.tick % (TICKS_BEFORE / 2) === 0) kept = [...kept.slice(-2), keep(town)];
    for (const event of town.step().events) {
      if (event.kind === "guestsArrived") {
        arrived = true;
        await look(`guests-${name}-coming`, kept[0]);
        await look(`guests-${name}-standing`, keep(town));
        if (name === "dorruvan") {
          const planted = loadSim(content, town.serialize());
          planted.enqueue({ kind: "answerGuests", choice: 0 });
          const refused = planted.applyCommands().rejected[0]?.reason;
          if (refused !== undefined) throw new Error(`the sapling for the fixture was refused: ${refused}`);
          const packed = await sealEnvelope(planted.serialize(), {
            gameVersion: "scene", createdAt: 0, slotKind: "auto", calendar: planted.view.date(), population: planted.view.city().population, playtimeMs: 0, devCommandsUsed: false, start: planted.view.start,
          }, { compression: detectCompression() });
          if (!packed.ok) throw new Error(`${packed.reason}: ${packed.detail}`);
          const file = envelopeToFile(packed.value);
          if (!file.ok) throw new Error(`${file.reason}: ${file.detail}`);
          writeFileSync(resolve(out, "guests-planted.rcsave"), file.value);
        }
      }
      if (event.kind === "guestsLeft") {
        left = true;
        await look("guests-dorruvan-leaving", kept[0]);
      }
    }
  }
  if (!arrived) throw new Error(`seed ${String(seed)}: the ${name} did not arrive`);
}
