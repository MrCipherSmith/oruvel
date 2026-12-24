// Whole-number grid helpers shared by the generator, the validator and the score sheet:
// distances, connected regions and least-cost paths. Row-major grids, index = y * width + x.
// Neighbour order is fixed (north, west, east, south), so every result is deterministic.

/** Distance of a tile that no source reaches. */
export const FAR = 0xffff;
/** `chamferDistance` counts 3 for a step along a side and 4 for a diagonal step. */
export const DISTANCE_UNIT = 3;

/**
 * Distance of every tile to the nearest source tile (mask value not 0), in thirds of a
 * tile: two sweeps with weights 3 and 4, an integer stand-in for straight-line distance.
 */
export function chamferDistance(width: number, height: number, sources: Uint8Array): Uint16Array {
  const d = new Uint16Array(width * height).fill(FAR);
  for (let i = 0; i < d.length; i++) if (sources[i] !== 0) d[i] = 0;
  const relax = (i: number, j: number, cost: number): void => {
    const candidate = (d[j] as number) + cost;
    if (candidate < (d[i] as number)) d[i] = candidate;
  };
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (x > 0) relax(i, i - 1, 3);
      if (y > 0) {
        relax(i, i - width, 3);
        if (x > 0) relax(i, i - width - 1, 4);
        if (x < width - 1) relax(i, i - width + 1, 4);
      }
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (x < width - 1) relax(i, i + 1, 3);
      if (y < height - 1) {
        relax(i, i + width, 3);
        if (x < width - 1) relax(i, i + width + 1, 4);
        if (x > 0) relax(i, i + width - 1, 4);
      }
    }
  }
  return d;
}

export interface Regions {
  /** Region number of each tile (from 1), or 0 for a tile outside the mask. */
  readonly labels: Int32Array;
  /** Tile count per region; index 0 is unused. */
  readonly sizes: number[];
  /** Number of the largest region (the lowest number on a tie), or 0 when there is none. */
  readonly largest: number;
}

/** Four-connected regions of the tiles whose mask value is not 0. */
export function labelRegions(width: number, height: number, mask: Uint8Array): Regions {
  const labels = new Int32Array(width * height);
  const sizes: number[] = [0];
  const queue = new Int32Array(width * height);
  let largest = 0;
  for (let start = 0; start < labels.length; start++) {
    if (mask[start] === 0 || labels[start] !== 0) continue;
    const label = sizes.length;
    let head = 0;
    let tail = 0;
    queue[tail++] = start;
    labels[start] = label;
    while (head < tail) {
      const i = queue[head++] as number;
      const x = i % width;
      if (i >= width) tail = visit(i - width, label, mask, labels, queue, tail);
      if (x > 0) tail = visit(i - 1, label, mask, labels, queue, tail);
      if (x < width - 1) tail = visit(i + 1, label, mask, labels, queue, tail);
      if (i < labels.length - width) tail = visit(i + width, label, mask, labels, queue, tail);
    }
    sizes.push(tail);
    if (largest === 0 || tail > (sizes[largest] as number)) largest = label;
  }
  return { labels, sizes, largest };
}

function visit(j: number, label: number, mask: Uint8Array, labels: Int32Array, queue: Int32Array, tail: number): number {
  if (mask[j] === 0 || labels[j] !== 0) return tail;
  labels[j] = label;
  queue[tail] = j;
  return tail + 1;
}

/**
 * Steps from `start` to every tile through four-connected tiles whose mask value is not 0;
 * -1 where there is no way. The start tile itself must be in the mask.
 */
export function stepsFrom(width: number, height: number, mask: Uint8Array, start: number): Int32Array {
  const steps = new Int32Array(width * height).fill(-1);
  if (start < 0 || start >= steps.length || mask[start] === 0) return steps;
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  steps[start] = 0;
  const push = (j: number, n: number): void => {
    if (mask[j] === 0 || steps[j] !== -1) return;
    steps[j] = n;
    queue[tail++] = j;
  };
  while (head < tail) {
    const i = queue[head++] as number;
    const x = i % width;
    const n = (steps[i] as number) + 1;
    if (i >= width) push(i - width, n);
    if (x > 0) push(i - 1, n);
    if (x < width - 1) push(i + 1, n);
    if (i < steps.length - width) push(i + width, n);
  }
  return steps;
}

/**
 * Cheapest four-connected path from `start` to `goal`. `cost[i]` is the price of stepping
 * onto tile i; 0 means the tile cannot be entered. Returns the tiles from start to goal, or
 * null. Ties are settled by tile index, so the path is the same on every run.
 */
export function cheapestPath(width: number, height: number, cost: Uint16Array, start: number, goal: number): number[] | null {
  const tiles = width * height;
  const best = new Float64Array(tiles).fill(Number.MAX_SAFE_INTEGER);
  const from = new Int32Array(tiles).fill(-1);
  // A binary heap of keys `distance * tiles + tile`: whole numbers far below 2^53.
  const heap: number[] = [];
  const push = (key: number): void => {
    let i = heap.length;
    heap.push(key);
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if ((heap[parent] as number) <= key) break;
      heap[i] = heap[parent] as number;
      i = parent;
    }
    heap[i] = key;
  };
  const pop = (): number => {
    const top = heap[0] as number;
    const last = heap.pop() as number;
    if (heap.length > 0) {
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= heap.length) break;
        if (child + 1 < heap.length && (heap[child + 1] as number) < (heap[child] as number)) child++;
        if ((heap[child] as number) >= last) break;
        heap[i] = heap[child] as number;
        i = child;
      }
      heap[i] = last;
    }
    return top;
  };
  best[start] = 0;
  push(start);
  while (heap.length > 0) {
    const key = pop();
    const i = key % tiles;
    const distance = (key - i) / tiles;
    if (distance > (best[i] as number)) continue;
    if (i === goal) break;
    const x = i % width;
    const relax = (j: number): void => {
      const price = cost[j] as number;
      if (price === 0) return;
      const candidate = distance + price;
      if (candidate < (best[j] as number)) {
        best[j] = candidate;
        from[j] = i;
        push(candidate * tiles + j);
      }
    };
    if (i >= width) relax(i - width);
    if (x > 0) relax(i - 1);
    if (x < width - 1) relax(i + 1);
    if (i < tiles - width) relax(i + width);
  }
  if (start !== goal && from[goal] === -1) return null;
  const path: number[] = [];
  for (let i = goal; i !== -1; i = i === start ? -1 : (from[i] as number)) path.push(i);
  return path.reverse();
}
