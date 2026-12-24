// Desirability (derived layer `desirability`): the sum of the stamps of all buildings.
//
// A building kind may carry a stamp `{ amount, reach }`. The stamp gives `amount` on the
// footprint and a share that falls off evenly with distance around it: a tile whose
// distance to the footprint is d (counted in tiles, diagonals as one; 1 <= d <= reach)
// gets amount * (reach + 1 - d) / (reach + 1), rounded toward zero. Negative amounts make
// a place less wanted. The layer is kept up to date by adding a stamp when a building is
// placed and taking it away when the building goes; rebuilding from scratch adds the
// stamps of all buildings in slot order. Sums wrap like the 16-bit layer they live in.
//
// JOIN NOTE (M1-12). BuildingKindDef has no stamp field yet, so `stampOf` reads the
// optional field `desirability` structurally. Kinds without it stamp nothing, which is
// every kind of today's data; the numbers arrive with the housing content.
import type { BuildingKindDef, ContentDb } from "@rc/content";
import type { BuildingStore } from "../../entities/buildings";
import type { Grid } from "../../grid/grid";
import { SimInvariantError } from "../../kernel/errors";

/** What the layer expects on a building kind as `desirability`. Integers. */
export interface DesirabilityStamp {
  /** Value on the footprint, -1000..1000. */
  readonly amount: number;
  /** How many tiles around the footprint the stamp reaches, 0..32. */
  readonly reach: number;
}

function stampOf(kind: BuildingKindDef): DesirabilityStamp | null {
  const stamp = (kind as BuildingKindDef & { readonly desirability?: DesirabilityStamp | null }).desirability;
  if (stamp === undefined || stamp === null) return null;
  const { amount, reach } = stamp;
  if ((amount | 0) !== amount || amount < -1000 || amount > 1000 || (reach | 0) !== reach || reach < 0 || reach > 32) {
    throw new SimInvariantError(`building kind "${kind.id}" has a bad desirability stamp`);
  }
  return amount === 0 ? null : stamp;
}

/** Adds (sign 1) or removes (sign -1) the stamp of one building standing at (x, y) with a footprint of w x h. */
export function stampDesirability(grid: Grid, layer: Int16Array, kind: BuildingKindDef, x: number, y: number, w: number, h: number, sign: number): void {
  const stamp = stampOf(kind);
  if (stamp === null) return;
  const { amount, reach } = stamp;
  const x0 = x - reach < 0 ? 0 : x - reach;
  const y0 = y - reach < 0 ? 0 : y - reach;
  const x1 = x + w - 1 + reach >= grid.width ? grid.width - 1 : x + w - 1 + reach;
  const y1 = y + h - 1 + reach >= grid.height ? grid.height - 1 : y + h - 1 + reach;
  for (let ty = y0; ty <= y1; ty++) {
    const dy = ty < y ? y - ty : ty >= y + h ? ty - (y + h - 1) : 0;
    for (let tx = x0; tx <= x1; tx++) {
      const dx = tx < x ? x - tx : tx >= x + w ? tx - (x + w - 1) : 0;
      const d = dx > dy ? dx : dy;
      const value = Math.trunc((amount * (reach + 1 - d)) / (reach + 1));
      const t = ty * grid.width + tx;
      layer[t] = (layer[t] as number) + sign * value;
    }
  }
}

/** Rebuilds the whole layer from scratch into `out`. */
export function buildDesirability(grid: Grid, buildings: BuildingStore, content: ContentDb, out: Int16Array): void {
  out.fill(0);
  for (let i = 0; i < buildings.highWater; i++) {
    if (buildings.alive[i] !== 1) continue;
    const kind = content.buildings[buildings.kind[i] as number];
    if (kind === undefined) throw new SimInvariantError(`building ${String(i)} has no kind`);
    stampDesirability(grid, out, kind, buildings.x[i] as number, buildings.y[i] as number, buildings.w[i] as number, buildings.h[i] as number, 1);
  }
}
