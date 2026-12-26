// What a town keeps of its ground and its crafts (decision D_hill_rules), with everything that keeps it: how it starts, how it is
// saved, read back and hashed (docs/state-field-checklist.md). It is one section of the state and of the save document
// (`systems.hills`).
//
// THE GROUND. Only tiles that are no longer full are listed, as pairs of tile and units left, in tile order. So an untouched map
// needs nothing, and a map whose resources never run out (missions 1 and 2) never gets a row. A tile stands in the list
// with 0 left when it is empty: the layer `resource` itself never changes, because a thicket grows back.
//
// THE CRAFTS. For every good the month in which a cycle of it ended last, counted from tick 0, plus one; 0 for never. The table is
// empty in a mission without a knot that asks (`crafts_made`).
//
// THE HASH of a town that has neither holds nothing of this section, so that such a town keeps every hash it had.
import type { ContentDb } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";
import { hashArray, hashInt } from "../../kernel/hash";
import type { Grid } from "../../grid/grid";

export interface HillsState {
  /** Pairs (tile, units left), ascending by tile. Exactly as long as its content. */
  ground: Int32Array;
  /** Per good: the month a cycle of it ended last, plus one. Empty where nothing asks. */
  made: Int32Array;
}

/** As in the state; the goods of `made` are those of `idTables.goods`. */
export type SavedHills = HillsState;

/** True when a knot of this mission asks what was made. */
export function countsCrafts(content: ContentDb, knotsOn: Uint8Array): boolean {
  const knots = content.strands?.knots ?? [];
  for (let k = 0; k < knots.length; k++) if (knotsOn[k] === 1 && knots[k]?.condition.kind === "crafts_made") return true;
  return false;
}

export function startHills(content: ContentDb, knotsOn: Uint8Array): HillsState {
  return { ground: new Int32Array(0), made: new Int32Array(countsCrafts(content, knotsOn) ? content.goods.length : 0) };
}

export function encodeHills(hills: HillsState): SavedHills {
  return { ground: hills.ground.slice(), made: hills.made.slice() };
}

/** `goodOf` turns a good's place in the save into its place in the content. `month` is the month the town is in. */
export function decodeHills(
  given: unknown, content: ContentDb, knotsOn: Uint8Array, grid: Grid, resourceIds: readonly string[], savedGoods: number, month: number, goodOf: (index: number) => number,
): HillsState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.hills${what}`); };
  const { ground, made } = (given ?? {}) as { readonly ground?: unknown; readonly made?: unknown };
  if (!(ground instanceof Int32Array) || ground.length % 2 !== 0) return bad(".ground");
  if (!(made instanceof Int32Array) || (made.length !== 0 && made.length !== savedGoods)) return bad(".made");
  let before = -1;
  for (let i = 0; i < ground.length; i += 2) {
    const tile = ground[i] as number;
    if (tile <= before || tile >= grid.width * grid.height) return bad(".ground");
    before = tile;
    const id = resourceIds[(grid.layers.resource[tile] as number) - 1];
    const kind = content.deposits?.kinds.find((deposit) => deposit.resource === id);
    const left = ground[i + 1] as number;
    // More than a full tile holds: the data was changed to less since. It is full, and leaves the list with the next month.
    if (kind === undefined || left < 0) throw new SimLoadError("load.inconsistent", `tile ${String(tile)} has nothing that runs out`);
  }
  const hills = startHills(content, knotsOn);
  if (hills.made.length > 0) {
    for (let g = 0; g < made.length; g++) {
      const last = made[g] as number;
      if (last < 0 || last > month + 1) return bad(".made");
      if (last > 0) hills.made[goodOf(g)] = last;
    }
  }
  hills.ground = ground.slice();
  return hills;
}

/** See the header: a town that has neither adds nothing. */
export function hashHills(h: number, hills: HillsState): number {
  if (hills.ground.length > 0) h = hashArray(hashInt(h, hills.ground.length), hills.ground, hills.ground.length);
  if (hills.made.length > 0) h = hashArray(h, hills.made, hills.made.length);
  return h;
}
