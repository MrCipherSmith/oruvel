// What the steward decides about fields, workshops, lodges and sites (PRD FR-FARM-01, FR-PROD-07, FR-MONU-04, 08; decision D_works).
// None of it costs rings. Setting a thing to what it is already is accepted and changes nothing.
import { TRADES } from "@rc/content";
import type { PauseSiteCommand, SetLodgeCommand, SetPlotCropCommand, SetRecipeCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { NO_ENTITY, resolveId } from "../../entities/stores";
import { wideRowSum } from "../../entities/tables";
import type { SimContext } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { PLOT_IDLE, kindOf } from "../city/rules";
import { ownCrews } from "./seasonal";
import { stageOf } from "./site";
import { COL_FIELDS_LAST, COL_NEXT_CROP, COL_ORDER, COL_PAUSED, COL_TRADES, setRow } from "./works-state";

/** The slot of what stands on a tile, or -1; rubble takes no orders. */
export function standing(ctx: SimContext, x: number, y: number): number {
  const { grid, buildings } = ctx.state;
  if (x < 0 || y < 0 || x >= grid.width || y >= grid.height) return -1;
  const id = grid.layers.occupant[y * grid.width + x] as number;
  const slot = id === NO_ENTITY ? -1 : resolveId(buildings, id);
  return slot < 0 || buildings.ruin[slot] === RUIN_RUBBLE ? -1 : slot;
}

/** Goods (indices) the plot in a slot may be sown with here: what its kind grows and the mission allows. */
export function cropsFor(ctx: SimContext, slot: number): number[] {
  const { plot } = kindOf(ctx.content, ctx.state.buildings, slot);
  const allowed = ctx.content.missions.find((mission) => mission.id === ctx.state.missionId)?.allowedCrops ?? null;
  return (plot?.crops ?? []).map((crop) => crop.good).filter((good) => allowed === null || allowed.includes(good));
}

/** The choice counts from the next sowing: a field that lies empty takes it at once, any other when its harvest is in. */
export function setPlotCrop(ctx: SimContext, cmd: SetPlotCropCommand): Failure | null {
  const { buildings: b, works, stock } = ctx.state;
  if (works.on === 0) return fail("reject.town.noRules", cmd.x, cmd.y);
  const slot = standing(ctx, cmd.x, cmd.y);
  if (slot < 0 || kindOf(ctx.content, b, slot).plot === null) return fail("reject.crop.noPlot", cmd.x, cmd.y);
  const good = ctx.content.goods.findIndex((entry) => entry.id === cmd.good);
  if (!cropsFor(ctx, slot).includes(good)) return fail("reject.crop.notHere", cmd.x, cmd.y);
  if (b.state[slot] === PLOT_IDLE && b.walkersOut[slot] === 0 && wideRowSum(stock, slot) === 0) {
    b.cropPlusOne[slot] = good + 1;
    setRow(works, slot, COL_NEXT_CROP, 0);
  } else setRow(works, slot, COL_NEXT_CROP, b.cropPlusOne[slot] === good + 1 ? 0 : good + 1);
  return null;
}

/** The running cycle begins anew; what lies in the workshop stays there. */
export function setRecipe(ctx: SimContext, cmd: SetRecipeCommand): Failure | null {
  const b = ctx.state.buildings;
  if (ctx.state.works.on === 0) return fail("reject.town.noRules", cmd.x, cmd.y);
  const slot = standing(ctx, cmd.x, cmd.y);
  const recipes = slot < 0 ? 0 : (kindOf(ctx.content, b, slot).producer?.recipes.length ?? 0);
  if (cmd.recipe < 0 || cmd.recipe >= recipes) return fail("reject.recipe.none", cmd.x, cmd.y);
  if (b.state[slot] === cmd.recipe) return null;
  b.state[slot] = cmd.recipe;
  b.work[slot] = 0;
  return null;
}

export function setLodge(ctx: SimContext, cmd: SetLodgeCommand): Failure | null {
  const { works, buildings } = ctx.state;
  const slot = works.on === 0 ? -1 : standing(ctx, cmd.x, cmd.y);
  if (slot < 0 || kindOf(ctx.content, buildings, slot).role !== "lodge") return fail("reject.lodge.none", cmd.x, cmd.y);
  if (cmd.trades.length !== 0 && cmd.trades.length !== ownCrews(ctx, slot)) return fail("reject.lodge.badTrades", cmd.x, cmd.y);
  setRow(works, slot, COL_TRADES, cmd.trades.length === 0 ? 0 : 1);
  for (let c = 0; c < ownCrews(ctx, slot); c++) setRow(works, slot, COL_ORDER + c, cmd.trades.length === 0 ? 0 : TRADES.indexOf(cmd.trades[c] as (typeof TRADES)[number]) + 1);
  setRow(works, slot, COL_FIELDS_LAST, cmd.fieldsFirst ? 0 : 1);
  return null;
}

export function pauseSite(ctx: SimContext, cmd: PauseSiteCommand): Failure | null {
  const slot = ctx.state.works.on === 0 ? -1 : standing(ctx, cmd.x, cmd.y);
  if (slot < 0 || stageOf(ctx, slot) === null) return fail("reject.site.none", cmd.x, cmd.y);
  setRow(ctx.state.works, slot, COL_PAUSED, cmd.paused ? 1 : 0);
  return null;
}
