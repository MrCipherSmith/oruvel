// Rubble (PRD 7.11): what a building leaves behind that burnt down (systems/risk/fire.ts) or came
// down from wear (systems/risk/wear.ts).
//
// A building that falls is removed like a cleared one: its people leave as a family on foot, its
// walkers lose their home. In its place stands rubble: a new building row of the same kind and
// footprint with `ruin` = RUIN_RUBBLE, which has no road access for any rule, so it houses,
// employs, stores and serves nothing. "rebuild" turns it back into a working building
// (`checkRebuild` in fire.ts) and clearing it pays nothing.
//
// WHAT TELLS THE TWO APART. Rubble left by a collapse keeps its wear at `risk.eventAt`; rubble
// left by a fire has none. Rebuilding sets it back to 0. So no column says it a second time.
//
// THE GOODS. Fire burns them. A collapse does not: what lay in the building lies under the rubble and
// is there again when it is rebuilt. Only clearing the rubble gives it up. While it lies there no
// rule counts it as stored.
//
// THE PACK ANIMAL of a store (decision D_visiting_caravan) is hurt by neither: it stays with the place and
// works again when the store is rebuilt. Clearing the rubble gives it up, as demolition does. A SAPLING beside the
// building (systems/mission/trees.ts) is spared in the same way.
import { RUIN_RUBBLE } from "../../entities/buildings";
import { idOfSlot } from "../../entities/stores";
import { SimInvariantError } from "../../kernel/errors";
import type { SimContext } from "../../kernel/state";
import { demolishBuilding, forgetGoneBuildings, stampOccupant } from "../build/build";
import { newBuilding } from "../city/entities";
import { kindOf } from "../city/rules";
import { stampDesirability, stampsNow } from "../desirability/desirability";
import { BOOK_BURNT } from "../goods/book";
import { fellTree, plantTree } from "../mission/trees";
import { sendAway } from "../housing/housing";

/** What brought a building down. */
export type RubbleCause = "fire" | "wear";

/** The goods a building held, while its row is replaced by the rubble's. */
let kept = new Uint16Array(0);

/**
 * The building in a slot falls: rubble of its kind takes its footprint. `leftAs` is the counter of
 * the annals its people are written under. Returns the slot of the rubble; the events
 * "buildingRemoved" and "buildingAdded" are told, the one that says why is the caller's.
 */
export function turnToRubble(ctx: SimContext, slot: number, cause: RubbleCause, leftAs: number): number {
  const state = ctx.state;
  const b = state.buildings;
  const stock = state.stock;
  const kindIndex = b.kind[slot] as number;
  const kind = kindOf(ctx.content, b, slot);
  const x = b.x[slot] as number;
  const y = b.y[slot] as number;
  const w = b.w[slot] as number;
  const h = b.h[slot] as number;
  const builtDay = b.builtDay[slot] as number;
  const turnPlusOne = b.turnPlusOne[slot] as number;
  const packAnimal = b.packAnimal[slot] as number;
  const tree = fellTree(state, idOfSlot(b, slot));
  // The people walk away while the door still stands.
  sendAway(ctx, slot, b.residents[slot] as number, leftAs);
  const keeps = cause === "wear" && kind.role !== "house";
  if (keeps) {
    if (kept.length !== stock.width) kept = new Uint16Array(stock.width);
    const row = slot * stock.width;
    for (let g = 0; g < stock.width; g++) {
      kept[g] = stock.data[row + g] as number;
      stock.data[row + g] = 0;
    }
  }
  demolishBuilding(ctx, slot, BOOK_BURNT);
  forgetGoneBuildings(state);
  const rubble = newBuilding(state, kindIndex, x, y, w, h, builtDay);
  if (rubble < 0) throw new SimInvariantError("no slot for rubble after a building was removed");
  b.ruin[rubble] = RUIN_RUBBLE;
  // Rebuilt, it looks where it looked.
  b.turnPlusOne[rubble] = turnPlusOne;
  // The animal ran, whatever brought the walls down, and waits for them to stand again.
  b.packAnimal[rubble] = packAnimal;
  if (cause === "wear") b.wear[rubble] = ctx.content.risk.eventAt;
  if (keeps) for (let g = 0; g < stock.width; g++) stock.data[rubble * stock.width + g] = kept[g] as number;
  const id = idOfSlot(b, rubble);
  stampOccupant(state.grid, x, y, w, h, id);
  if (stampsNow(kind, state.works, rubble)) stampDesirability(state.grid, state.grid.layers.desirability, kind, x, y, w, h, 1);
  if (tree !== null) plantTree(state, { ...tree, building: id });
  ctx.events.push({ kind: "buildingAdded", id, building: kindIndex, x, y });
  return rubble;
}
