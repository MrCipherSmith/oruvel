// The site of a monument (PRD FR-MONU-01, 02, 05, 08; decision D_works): what its running stage needs, what lies there, and how
// far the labour may go. What is delivered lies in the site's own row of the stock, like the inputs of a workshop, and leaves
// it when the stage is done. The crews are in crews.ts, the carts in systems/goods/cartage.ts.
//
// PROGRESS of a stage is the lower of material and labour. Labour never runs ahead of the material: of a stage of 120 shifts
// and 30 bricks, 15 bricks are work for 60 shifts.
import type { ContentDb, StageDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext, SimState } from "../../kernel/state";
import { kindOf } from "../city/rules";
import { COL_LABOUR, COL_STAGE, rowOf } from "./works-state";

/** The running stage of the site in a slot; null for a complete monument and for any other building. */
export function stageOf(ctx: SimContext, slot: number): StageDef | null {
  const { monument } = kindOf(ctx.content, ctx.state.buildings, slot);
  return monument?.stages[rowOf(ctx.state.works, slot, COL_STAGE)] ?? null;
}

/** True when the building in a slot is a monument with all its stages done. */
export function siteComplete(state: SimState, content: ContentDb, slot: number): boolean {
  const { monument } = kindOf(content, state.buildings, slot);
  return monument !== null && monument !== undefined && state.buildings.ruin[slot] !== RUIN_RUBBLE && rowOf(state.works, slot, COL_STAGE) >= monument.stages.length;
}

/** True when a monument of a kind stands complete. */
export function standsComplete(ctx: SimContext, kind: number): boolean {
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && b.kind[i] === kind && siteComplete(ctx.state, ctx.content, i)) return true;
  return false;
}

/** True when any monument of the town stands complete. */
export function anyComplete(ctx: SimContext): boolean {
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && siteComplete(ctx.state, ctx.content, i)) return true;
  return false;
}

/** Points in a hundred the finished monuments of the town add to the Reading. */
export function readingBonus(ctx: SimContext): number {
  if (ctx.state.works.on === 0) return 0;
  const b = ctx.state.buildings;
  let points = 0;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && siteComplete(ctx.state, ctx.content, i)) points += kindOf(ctx.content, b, i).monument?.readingBonus ?? 0;
  return points;
}

/** Units of a good the running stage still lacks on the ground. */
export function siteRoom(ctx: SimContext, slot: number, good: number): number {
  const materials = stageOf(ctx, slot)?.materials ?? [];
  const { stock } = ctx.state;
  for (let i = 0; i < materials.length; i++) {
    const material = materials[i] as StageDef["materials"][number];
    if (material.good !== good) continue;
    const room = material.units - (stock.data[slot * stock.width + good] as number);
    return room > 0 ? room : 0;
  }
  return 0;
}

/** Units of all materials of a stage, and how many of them lie at the site (never more than the stage needs). */
export function materialsAt(ctx: SimContext, slot: number, stage: StageDef): { readonly held: number; readonly needed: number } {
  let needed = 0;
  let missing = 0;
  for (let i = 0; i < stage.materials.length; i++) {
    const material = stage.materials[i] as StageDef["materials"][number];
    needed += material.units;
    missing += siteRoom(ctx, slot, material.good);
  }
  return { held: needed - missing, needed };
}

/** Units of labour the material at the site allows (see PROGRESS). */
export function labourAllowed(ctx: SimContext, slot: number, stage: StageDef): number {
  const { held, needed } = materialsAt(ctx, slot, stage);
  return ((stage.labour * held) / needed) | 0;
}

/** How far the running stage is, in percent: the lower of material and labour. */
export function stagePercent(ctx: SimContext, slot: number, stage: StageDef): number {
  const { held, needed } = materialsAt(ctx, slot, stage);
  const byMaterial = ((held * 100) / needed) | 0;
  const byLabour = ((rowOf(ctx.state.works, slot, COL_LABOUR) * 100) / stage.labour) | 0;
  return byMaterial < byLabour ? byMaterial : byLabour;
}
