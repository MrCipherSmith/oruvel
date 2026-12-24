// Test doubles shared by the loop, input and tool tests: a clock that moves only when told,
// a frame scheduler that runs only when told, and a small town on open land. Not shipped.

import { loadBaseContent, type ContentDb, type MapDoc } from "@rc/content";
import { createSim, type Sim } from "@rc/sim-core";

import type { FrameScheduler, LoopClock } from "./gameLoop";

export interface FakeClock extends LoopClock {
  advance(ms: number): void;
}

export function fakeClock(startMs = 1000): FakeClock {
  let now = startMs;
  return {
    now: () => now,
    advance(ms) {
      now += ms;
    },
  };
}

export interface ManualFrames extends FrameScheduler {
  /** Runs the requested callback, if any. True when one ran. */
  run(): boolean;
  readonly waiting: number;
}

export function manualFrames(): ManualFrames {
  const requests = new Map<number, () => void>();
  let next = 1;
  return {
    request(callback) {
      requests.set(next, callback);
      return next++;
    },
    cancel(handle) {
      requests.delete(handle);
    },
    run() {
      const first = requests.entries().next();
      if (first.done === true) return false;
      requests.delete(first.value[0]);
      first.value[1]();
      return true;
    },
    get waiting() {
      return requests.size;
    },
  };
}

/** Rows of letters: "." open land, "f" floodplain, "~" river, "#" rock. */
export function mapFromRows(id: string, rows: readonly string[]): MapDoc {
  const width = rows[0]?.length ?? 0;
  const terrainIds = ["land", "floodplain", "river", "rock"];
  const letters = ".f~#";
  const terrain = new Uint8Array(width * rows.length);
  const height = new Uint8Array(width * rows.length);
  rows.forEach((row, y) => {
    [...row].forEach((letter, x) => {
      const index = Math.max(0, letters.indexOf(letter));
      terrain[y * width + x] = index;
      height[y * width + x] = index === 0 ? 6 : index === 1 ? 2 : index === 2 ? 0 : 8;
    });
  });
  return { id, width, height: rows.length, terrainIds, layers: { terrain, height } };
}

export const openLand = (width: number, height: number): MapDoc =>
  mapFromRows("open-land", Array.from({ length: height }, () => ".".repeat(width)));

export const content: ContentDb = loadBaseContent();

export function testSim(map: MapDoc = openLand(24, 16), seed = 7): Sim {
  return createSim(content, map, { id: "shell-test" }, seed);
}

/** A straight road path from (x0, y) to (x1, y) as the command wants it. */
export function rowPath(x0: number, x1: number, y: number): number[] {
  const path: number[] = [];
  for (let x = x0; x <= x1; x++) path.push(x, y);
  return path;
}
