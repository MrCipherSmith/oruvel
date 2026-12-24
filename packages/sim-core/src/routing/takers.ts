// "Nearest building that accepts X": one breadth-first search over the usable road tiles
// from all takers at once gives, for every road tile, the distance to the nearest taker
// and which taker that is. The field is kept per key (for example a good) and reused
// until the roads change or the caller says the set of takers changed.
//
// Ties go to the taker with the lowest id: every tile takes the smallest id among the
// neighbours that reach it first, so the answer does not depend on the order of the list.
import type { Grid } from "../grid/grid";
import { neighbour } from "./roadgraph";

export interface TakerField {
  key: number;
  roadVersion: number;
  takersVersion: number;
  /** Per tile: steps to the nearest taker's road tile, or -1. */
  distance: Int32Array;
  /** Per tile: id of that taker, or -1. */
  taker: Int32Array;
}

export interface TakerSearch {
  fields: TakerField[];
  queue: Int32Array;
  stats: { builds: number };
}

export function createTakerSearch(tiles: number): TakerSearch {
  return { fields: [], queue: new Int32Array(tiles), stats: { builds: 0 } };
}

/**
 * The field for `key`, rebuilt if the roads or the takers changed since it was made.
 * `takerTiles[i]` is the road tile at which taker `takerIds[i]` is entered; entries whose
 * tile is not a usable road tile are left out. `takersVersion` is any number the caller
 * changes whenever the list would differ.
 */
export function takerField(
  search: TakerSearch, grid: Grid, roadVersion: number, key: number, takersVersion: number,
  takerTiles: Int32Array, takerIds: Int32Array, count: number,
): TakerField {
  const tiles = grid.width * grid.height;
  let field: TakerField | undefined;
  for (let i = 0; i < search.fields.length; i++) {
    const candidate = search.fields[i] as TakerField;
    if (candidate.key === key) field = candidate;
  }
  if (field === undefined) {
    field = { key, roadVersion: -1, takersVersion: -1, distance: new Int32Array(tiles), taker: new Int32Array(tiles) };
    search.fields.push(field);
  }
  if (field.roadVersion === roadVersion && field.takersVersion === takersVersion) return field;

  const { road, flood } = grid.layers;
  const { distance, taker } = field;
  const queue = search.queue;
  distance.fill(-1);
  taker.fill(-1);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < count; i++) {
    const t = takerTiles[i] as number;
    const id = takerIds[i] as number;
    if (t < 0 || t >= tiles || road[t] === 0 || flood[t] !== 0) continue;
    if (distance[t] === 0) {
      if (id < (taker[t] as number)) taker[t] = id;
      continue;
    }
    distance[t] = 0;
    taker[t] = id;
    queue[tail++] = t;
  }
  while (head < tail) {
    const t = queue[head++] as number;
    const next = (distance[t] as number) + 1;
    const id = taker[t] as number;
    for (let d = 0; d < 4; d++) {
      const n = neighbour(grid.width, grid.height, t, d);
      if (n < 0 || road[n] === 0 || flood[n] !== 0) continue;
      if (distance[n] === -1) {
        distance[n] = next;
        taker[n] = id;
        queue[tail++] = n;
      } else if (distance[n] === next && id < (taker[n] as number)) {
        // Reached at the same distance from a taker with a lower id. The tile is still
        // waiting in the queue (all tiles one step nearer come out first), so what it
        // passes on is already the final id.
        taker[n] = id;
      }
    }
  }
  field.roadVersion = roadVersion;
  field.takersVersion = takersVersion;
  search.stats.builds += 1;
  return field;
}
