// `pnpm --filter @rc/settler question-scenes --out <folder> [--seed 2]`
// Writes the saves that `pnpm shot --question` opens (decision D_council_question), because a
// question comes only at the start of the second year and ends at the end of it:
//
//   question-eve.json     the last evening of year 1: the first question comes in two seconds
//   question-met.json     the last evening of a question that was taken on and is about to be met
//   question-missed.json  the last evening of one that was taken on and is about to be missed
//
// The town of the last two is the same; in one the settler works for the question, in the
// other it plays on as if nothing had been asked. Played by ordinary commands in the real
// core, without developer commands. A file holds what those of `scenes` hold.
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { createSim } from "@rc/sim-core";
import { planVariant } from "../plan";
import type { QuestionPolicy } from "../plan";
import { sceneWriter, type Kept } from "../sceneFile";
import { createSettler } from "../settler";
import { loadWorld } from "../world";

/** Ticks before the turn of a month at which a town is saved: two seconds at 1x. */
const TICKS_BEFORE = 20;
/** Years in which a question that ends as wanted must have come. */
const YEARS = 4;

const { values } = parseArgs({ args: process.argv.slice(2).filter((arg) => arg !== "--"), options: { out: { type: "string" }, seed: { type: "string", default: "2" } } });
if (values.out === undefined) throw new Error("--out <folder> is missing");
const out = resolve(values.out);
mkdirSync(out, { recursive: true });
const world = await loadWorld();
const { content, map, mission } = world.start;
const seed = Number(values.seed);
const write = sceneWriter(content, out);
const ticksPerMonth = content.calendar.ticksPerDay * content.calendar.daysPerMonth;

/** Plays a town and answers its last evening before the first event of a kind. */
function eveOf(questions: QuestionPolicy, wanted: "councilQuestionAsked" | "councilQuestionMet" | "councilQuestionMissed"): Kept {
  const sim = createSim(content, map, mission, seed);
  const { view } = sim;
  const settler = createSettler(content, mission, { ...planVariant(world.plan, "shipped"), questions }, seed);
  let kept: Kept | null = null;
  for (let tick = 0; tick < YEARS * content.calendar.months.length * ticksPerMonth; tick++) {
    if (view.tick % content.calendar.ticksPerDay === 0) {
      settler.decide({
        view,
        give(command) {
          const receipt = sim.enqueue(command);
          return receipt.queued ? (sim.applyCommands().rejected[0]?.reason ?? null) : receipt.reason;
        },
      });
    }
    if ((view.tick + TICKS_BEFORE) % ticksPerMonth === 0) kept = { doc: sim.serialize(), population: view.city().population, calendar: view.date() };
    for (const event of sim.step().events) {
      // Only an end at the turn of a month: that is where the saves are made.
      if (event.kind === wanted && kept !== null && (view.tick - 1) % ticksPerMonth === 0) return kept;
    }
  }
  throw new Error(`seed ${String(seed)}: no "${wanted}" in ${String(YEARS)} years`);
}

await write("question-eve", eveOf("take", "councilQuestionAsked"));
await write("question-met", eveOf("take", "councilQuestionMet"));
await write("question-missed", eveOf("ignore", "councilQuestionMissed"));
