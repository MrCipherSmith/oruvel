// Producers (PRD 7.5; FR-PROD-01, 02, 07; docs/planning/m2-build-plan.md, line 2): the pits and
// camps that take what the ground gives, and the workshops that make one good out of others.
// What a building makes, from what, how long it takes and how much room it has is data
// (`kind.producer`); a new chain needs no code.
//
// THE CYCLE. "goods.produce" looks at every producer once a day. A day on which it can work
// adds its hands to `work`, the worker-days of the running cycle; when they reach the days of
// the recipe times the whole crew, the cycle is done: in that moment the inputs leave the
// building's stock and the output enters it, and what was worked beyond it counts for the
// next. So half the hands take twice the days (FR-LABR-04), and no unit is ever between two
// places: what is being worked on still lies in the input room. A cycle is worked on only while
// its inputs lie there and its output has room.
//
// A BOON (systems/keepers/boons.ts) adds worker-days to those of the hands, for the makers of one good: it makes the cycles
// shorter and asks for more input with every cycle done, like more hands would.
//
// ONE REASON. A producer that stands still names one main reason, the first that holds in the
// order of PRODUCER_IDLE: the steward switched it off, no road, too few hands to work at all,
// an input is missing, the output room is full. Where that leads the player is answered by
// supply.ts: a missing input to the store or the maker it should come from, a full room to the
// store that does not take it.
//
// A WORKING SEASON (FR-PROD-06). A producer with `months` rests outside them: it needs nobody, and it is no fault. So a road
// that is missing is named before it and hands that are missing after it. One that `gathers` takes what the flood left
// (systems/works/silt.ts), and when nothing is left it rests until the next year.
// A GROVE has no cycles: it grows for years and is picked once a year (grove.ts).
//
// What it made leaves with its carter (cartage.ts), who is one of its hands and no extra worker.
import type { BuildingKindDef, ProducerDef, RecipeDef } from "@rc/content";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { hasRoadAccess, inSeason, isSwitchedOff, isWorking, kindOf, restsForSeason, staffOf, workersNeededBy } from "../city/rules";
import { moreWork } from "../keepers/boons";
import { gather } from "../works/silt";
import { BOOK_MADE, BOOK_USED, enter } from "./book";
import { tendGrove } from "./grove";

/** Why a producer stands still. The first five in the order in which they are asked; the two of the season come between the road and the hands. */
export const PRODUCER_IDLE = ["switchedOff", "noRoad", "noWorkers", "noInput", "outputFull", "outOfSeason", "nothingLeft"] as const;
export type ProducerIdle = (typeof PRODUCER_IDLE)[number];

/** The recipe a producer works by: the one chosen for it, else the first of its kind. */
export function recipeOf(ctx: SimContext, slot: number, producer: ProducerDef): RecipeDef {
  return (producer.recipes[ctx.state.buildings.state[slot] as number] ?? producer.recipes[0]) as RecipeDef;
}

/** Units of a good a building holds. */
export function unitsHeld(ctx: SimContext, slot: number, good: number): number {
  return ctx.state.stock.data[slot * ctx.state.stock.width + good] as number;
}

/** The first input of which too little lies there for one cycle, as a good index, or -1. */
export function missingInput(ctx: SimContext, slot: number, recipe: RecipeDef): number {
  for (let i = 0; i < recipe.inputs.length; i++) {
    const input = recipe.inputs[i] as RecipeDef["output"];
    if (unitsHeld(ctx, slot, input.good) < input.units) return input.good;
  }
  return -1;
}

/** The one main reason why the producer in a slot stands still; null while it works. */
export function producerIdle(ctx: SimContext, slot: number, producer: ProducerDef): ProducerIdle | null {
  if (isSwitchedOff(ctx, slot)) return "switchedOff";
  if (!hasRoadAccess(ctx, slot)) return "noRoad";
  if (restsForSeason(ctx, slot, producer)) return inSeason(ctx, producer) ? "nothingLeft" : "outOfSeason";
  if (!isWorking(ctx, slot)) return "noWorkers";
  // A grove picks once a year, and its fruit always finds room (grove.ts).
  if (producer.grove !== null) return null;
  const recipe = recipeOf(ctx, slot, producer);
  if (missingInput(ctx, slot, recipe) >= 0) return "noInput";
  if (unitsHeld(ctx, slot, recipe.output.good) + recipe.output.units > producer.outputRoom) return "outputFull";
  return null;
}

/** Worker-days one cycle takes. */
export function cycleWork(kind: BuildingKindDef, recipe: RecipeDef): number {
  return recipe.cycleDays * (kind.workers > 0 ? kind.workers : 1);
}

function produce(ctx: SimContext, phase: number, period: number): void {
  if (ctx.content.town === null) return;
  const state = ctx.state;
  const b = state.buildings;
  const stock = state.stock;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const kind = kindOf(ctx.content, b, i);
    const producer = kind.producer;
    if (producer === null) continue;
    if (producer.grove !== null) {
      tendGrove(ctx, i, kind, producer.grove, recipeOf(ctx, i, producer));
      continue;
    }
    if (producerIdle(ctx, i, producer) !== null) continue;
    const recipe = recipeOf(ctx, i, producer);
    const needed = cycleWork(kind, recipe);
    const hands = workersNeededBy(ctx, i) === 0 ? 1 : staffOf(ctx, i);
    const work = (b.work[i] as number) + hands + moreWork(ctx, recipe.output.good, hands, recipe.inputs.length > 0);
    if (work < needed) {
      b.work[i] = work;
      continue;
    }
    b.work[i] = work - needed;
    const row = i * stock.width;
    for (let k = 0; k < recipe.inputs.length; k++) {
      const input = recipe.inputs[k] as RecipeDef["output"];
      stock.data[row + input.good] = (stock.data[row + input.good] as number) - input.units;
      enter(ctx, BOOK_USED, input.good, input.units);
    }
    const out = recipe.output;
    const units = producer.gathers === null ? out.units : gather(ctx, i, producer.gathers, out.units);
    stock.data[row + out.good] = (stock.data[row + out.good] as number) + units;
    enter(ctx, BOOK_MADE, out.good, units);
  }
}

export const goodsProduceSystem: SystemDef<SimContext> = { id: "goods.produce", cadence: "daily", staggered: true, run: produce };
