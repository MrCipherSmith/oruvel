// What a building wants brought to it by the carters (PRD FR-PROD-04; decision D_hill_rules): the inputs of a workshop's recipe, the
// tools of a quarry (upkeep.ts), and what a post uses up with its rounds. The cartage asks here and
// treats them all alike: one room for each good, and more is asked for while no more than `askAtPercent` of it is there or on the way.
import type { RecipeDef } from "@rc/content";
import type { SimContext } from "../../kernel/state";
import { kindOf } from "../city/rules";
import { recipeOf } from "../goods/production";

/** The so manieth good a building wants, from 0 on, as an index into `ContentDb.goods`; -1 behind the last. */
export function needAt(ctx: SimContext, slot: number, at: number): number {
  const { producer, consumes } = kindOf(ctx.content, ctx.state.buildings, slot);
  if (producer === null) return at === 0 && consumes !== null ? consumes.good : -1;
  const { inputs } = recipeOf(ctx, slot, producer);
  if (at < inputs.length) return (inputs[at] as RecipeDef["output"]).good;
  return at === inputs.length && producer.upkeep !== null ? producer.upkeep.good : -1;
}

/** The most units of a good a building keeps for its own use; 0 for one it does not want. */
export function needRoom(ctx: SimContext, slot: number, good: number): number {
  const { producer, consumes } = kindOf(ctx.content, ctx.state.buildings, slot);
  if (producer === null) return consumes !== null && consumes.good === good ? consumes.room : 0;
  if (producer.upkeep !== null && producer.upkeep.good === good) return producer.upkeep.room;
  const { inputs } = recipeOf(ctx, slot, producer);
  for (let i = 0; i < inputs.length; i++) if ((inputs[i] as RecipeDef["output"]).good === good) return producer.inputRoom;
  return 0;
}
