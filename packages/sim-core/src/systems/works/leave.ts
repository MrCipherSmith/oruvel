// What a workshop leaves to the stalls (decision D_dry_season). A drying floor asks for fish only while the stores of the town have
// a number of fish or more to give, so that it never takes the last meal of a thin year to make a later one of it. The number
// is data (`producer.leaves`) until the steward names another at the building. Fish a granary keeps back for a lean year
// (reserve.ts) does not count: the stalls cannot have it either. It is a gate and no share: a load that was asked for in time comes.
import type { SetLeavesCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { kindOf } from "../city/rules";
import { standing } from "./orders";
import { forSale } from "./reserve";
import { COL_LEAVES, MOST_LEFT, rowOf, setRow } from "./works-state";

/** Units of a good all stores of the town give to whoever asks. */
export function inStores(ctx: SimContext, good: number): number {
  const { buildings: b } = ctx.state;
  let units = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] === 1 && b.ruin[i] !== RUIN_RUBBLE && kindOf(ctx.content, b, i).storage !== null) units += forSale(ctx, i, good);
  }
  return units;
}

/** Units the workshop in a slot leaves to the stalls; -1 for one that leaves nothing. */
export function leftBy(ctx: SimContext, slot: number): number {
  const leaves = kindOf(ctx.content, ctx.state.buildings, slot).producer?.leaves;
  if (leaves === undefined) return -1;
  const told = rowOf(ctx.state.works, slot, COL_LEAVES);
  return told === 0 ? leaves.units : told - 1;
}

/** True while a workshop does not ask for a good, because the stalls have too little of it. */
export function leavesIt(ctx: SimContext, slot: number, good: number): boolean {
  if (kindOf(ctx.content, ctx.state.buildings, slot).producer?.leaves?.good !== good) return false;
  return inStores(ctx, good) < leftBy(ctx, slot);
}

export function setLeaves(ctx: SimContext, cmd: SetLeavesCommand): Failure | null {
  const slot = ctx.state.works.on === 0 ? -1 : standing(ctx, cmd.x, cmd.y);
  if (slot < 0 || leftBy(ctx, slot) < 0) return fail("reject.recipe.none", cmd.x, cmd.y);
  if (cmd.units < 0 || cmd.units > MOST_LEFT) return fail("reject.policy.badLimit", cmd.x, cmd.y);
  setRow(ctx.state.works, slot, COL_LEAVES, cmd.units + 1);
  return null;
}
