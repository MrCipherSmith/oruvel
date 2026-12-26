// What a field remembers of its crop (PRD FR-FARM-01; decision D_works): the good that ripened on it this year. A crop of the content
// may rest the soil (`carryOverPercent`): the ground it grew on keeps that share of its fertility to the next year.
import { NO_ENTITY, resolveId } from "../../entities/stores";
import type { SimContext } from "../../kernel/state";
import { kindOf } from "../city/rules";
import { COL_GREW, rowOf, setRow } from "./works-state";

/** Percent of its fertility a tile keeps when the year turns; `usual` for ground on which nothing special grew. */
export function keepOfTile(ctx: SimContext, tile: number, usual: number): number {
  const { grid, buildings: b, works } = ctx.state;
  const id = grid.layers.occupant[tile] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(b, id);
  const grew = slot < 0 ? 0 : rowOf(works, slot, COL_GREW);
  if (grew === 0) return usual;
  return kindOf(ctx.content, b, slot).plot?.crops.find((crop) => crop.good === grew - 1)?.carryOverPercent ?? usual;
}

/** The year has turned: the fields begin anew. */
export function forgetCrops(ctx: SimContext): void {
  const { buildings: b, works } = ctx.state;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1) setRow(works, i, COL_GREW, 0);
}
