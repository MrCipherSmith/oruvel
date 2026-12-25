import { describe, expect, it } from "vitest";

import { CartQueue, type CartPlace } from "./cartQueue.js";

const WIDTH = 100;
const PACE = 10;

/** A cart that leaves in a tick, goes along tiles at the pace of the rules, unloads and is gone. */
interface Trip { readonly id: number; readonly from: number; readonly tiles: readonly number[] }

const east = (x: number, y: number, tiles: number): number[] => Array.from({ length: tiles + 1 }, (_, i) => y * WIDTH + x + i);
const south = (x: number, y: number, tiles: number): number[] => Array.from({ length: tiles + 1 }, (_, i) => (y + i) * WIDTH + x);

/** Plays trips frame by frame and calls `look` with the places shown. */
function play(trips: readonly Trip[], until: number, perFrame: number, look: (time: number, at: ReadonlyMap<number, { readonly x: number; readonly y: number; readonly place: CartPlace }>) => void): void {
  const queue = new CartQueue(WIDTH, PACE);
  for (let time = 0; time <= until; time += perFrame) {
    queue.begin(time === 0);
    const out = trips.filter((trip) => time >= trip.from && time < trip.from + (trip.tiles.length - 1) * PACE);
    for (const { id, from, tiles } of out) {
      const i = Math.floor((time - from) / PACE);
      queue.note(id, tiles[i] ?? 0, tiles[i + 1] ?? 0, (time - from) / PACE - i, 12, time);
    }
    queue.settle(time, time === 0 ? 0 : perFrame);
    const at = new Map<number, { x: number; y: number; place: CartPlace }>();
    for (const { id } of out) {
      const place = queue.placeOf(id);
      if (place === null) continue;
      const x = (place.from % WIDTH) + ((place.to % WIDTH) - (place.from % WIDTH)) * place.share;
      const y = Math.floor(place.from / WIDTH) + (Math.floor(place.to / WIDTH) - Math.floor(place.from / WIDTH)) * place.share;
      at.set(id, { x, y, place: { ...place } });
    }
    look(time, at);
  }
}

describe("carts on one road", () => {
  it("go one after the other when four of them set out in one tick, at every speed of the game", () => {
    for (const perFrame of [0.17, 0.5, 2, 4]) {
      const trips = [1, 2, 3, 4].map((id) => ({ id, from: 1, tiles: [...east(5, 5, 12), ...south(17, 6, 9)] }));
      let most = 0;
      let before = new Map<number, { x: number; y: number }>();
      play(trips, 200, perFrame, (time, at) => {
        const places = [...at.values()];
        most = Math.max(most, places.length);
        for (const one of places) for (const other of places) {
          if (one !== other) expect(Math.hypot(one.x - other.x, one.y - other.y), `at ${String(time)}`).toBeGreaterThan(0.75);
        }
        // Nobody jumps.
        for (const [id, { x, y }] of at) {
          const last = before.get(id);
          if (last !== undefined) expect(Math.hypot(x - last.x, y - last.y)).toBeLessThan((perFrame / PACE) * 1.05 + 1e-6);
        }
        before = new Map(at);
      });
      expect(most).toBe(4);
    }
  });

  it("leave a cart alone that has the road to itself, and pass one that comes towards it", () => {
    play([{ id: 1, from: 0, tiles: east(5, 5, 20) }, { id: 2, from: 0, tiles: [...east(5, 5, 20)].reverse() }], 190, 0.5, (time, at) => {
      expect(at.get(1)?.x).toBeCloseTo(5 + time / PACE, 5);
      expect(at.get(2)?.x).toBeCloseTo(25 - time / PACE, 5);
    });
  });

  it("let one another go first where two streets meet, and none waits for ever", () => {
    const trips = [{ id: 7, from: 1, tiles: [...east(5, 20, 5), ...east(11, 20, 15)] }, { id: 3, from: 1, tiles: [...south(10, 15, 5), ...east(11, 20, 15)] }];
    let last = 0;
    play(trips, 208, 0.5, (_time, at) => {
      if (at.size < 2) return;
      expect(Math.hypot((at.get(7)?.x ?? 0) - (at.get(3)?.x ?? 0), (at.get(7)?.y ?? 0) - (at.get(3)?.y ?? 0))).toBeGreaterThan(0.4);
      last = Math.max(last, at.get(7)?.x ?? 0);
    });
    expect(last).toBeGreaterThan(22);
  });

  it("are where the rules have them after a load", () => {
    const queue = new CartQueue(WIDTH, PACE);
    queue.begin(true);
    for (const id of [1, 2]) queue.note(id, 505, 506, 0.4, 12, 1000);
    queue.settle(1000, 0);
    expect(queue.placeOf(1)?.share).toBeCloseTo(0.4, 5);
    expect(queue.placeOf(2)?.share).toBeCloseTo(0.4, 5);
  });
});
