// A binary min-heap of integers for the path searches. An entry is (f, h, item); the
// smallest f comes out first, ties go to the smaller h (the entry nearer the goal), then
// to the smaller item. The order therefore never depends on insertion history (SIM-M6).

export interface MinHeap {
  size: number;
  f: Int32Array;
  h: Int32Array;
  item: Int32Array;
}

export function createHeap(capacity: number): MinHeap {
  const n = capacity < 16 ? 16 : capacity;
  return { size: 0, f: new Int32Array(n), h: new Int32Array(n), item: new Int32Array(n) };
}

function grow(heap: MinHeap): void {
  const n = heap.f.length * 2;
  const f = new Int32Array(n);
  const h = new Int32Array(n);
  const item = new Int32Array(n);
  f.set(heap.f);
  h.set(heap.h);
  item.set(heap.item);
  heap.f = f;
  heap.h = h;
  heap.item = item;
}

/** True when entry i sorts before entry j. */
function before(heap: MinHeap, i: number, j: number): boolean {
  const fi = heap.f[i] as number;
  const fj = heap.f[j] as number;
  if (fi !== fj) return fi < fj;
  const hi = heap.h[i] as number;
  const hj = heap.h[j] as number;
  if (hi !== hj) return hi < hj;
  return (heap.item[i] as number) < (heap.item[j] as number);
}

function swap(heap: MinHeap, i: number, j: number): void {
  const f = heap.f[i] as number;
  const h = heap.h[i] as number;
  const item = heap.item[i] as number;
  heap.f[i] = heap.f[j] as number;
  heap.h[i] = heap.h[j] as number;
  heap.item[i] = heap.item[j] as number;
  heap.f[j] = f;
  heap.h[j] = h;
  heap.item[j] = item;
}

export function heapPush(heap: MinHeap, f: number, h: number, item: number): void {
  if (heap.size === heap.f.length) grow(heap);
  let i = heap.size++;
  heap.f[i] = f;
  heap.h[i] = h;
  heap.item[i] = item;
  while (i > 0) {
    const parent = (i - 1) >> 1;
    if (!before(heap, i, parent)) break;
    swap(heap, i, parent);
    i = parent;
  }
}

/** Removes the first entry and returns its item. The heap must not be empty. */
export function heapPop(heap: MinHeap): number {
  const top = heap.item[0] as number;
  const last = --heap.size;
  if (last > 0) {
    heap.f[0] = heap.f[last] as number;
    heap.h[0] = heap.h[last] as number;
    heap.item[0] = heap.item[last] as number;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      if (left >= last) break;
      const right = left + 1;
      let child = left;
      if (right < last && before(heap, right, left)) child = right;
      if (!before(heap, child, i)) break;
      swap(heap, i, child);
      i = child;
    }
  }
  return top;
}
