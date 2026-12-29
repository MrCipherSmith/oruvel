// Where the hippo pen stands (D_hippo_pen). The simulation knows nothing of it: no command, no rule, no cost. The
// page keeps its place, in the part of a save that no rule reads and no hash counts, and the pen gives way as soon as
// something real is built on its ground.

import { HIPPO_PEN, type ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import type { Tile } from "../input/viewPort";
import type { ReasonCode, TileRect } from "./ports";
import type { FunPort } from "./simPorts";

export interface HippoPenPlace extends FunPort {
  readonly at: Tile | null;
  covers(x: number, y: number): boolean;
  /** Something changed in the town: takes the pen away when its ground is no longer free. */
  check(): void;
}

export interface HippoPenDeps {
  readonly view: SimView;
  readonly content: ContentDb;
  /** Tiles to a side. */
  readonly side: number;
  /** What a save said (`at`), or anything else. */
  readonly kept: unknown;
  draw(at: Tile | null): void;
  /** The player placed it or took it away, or it gave way: the save is to know. */
  changed(): void;
}

export function createHippoPenPlace({ view, content, side, kept, draw, changed }: HippoPenDeps): HippoPenPlace {
  const { width, height, layers } = view.grid;
  const land = content.terrain.findIndex((kind) => kind.id === "land");
  /** Dry, level, free ground: the words are the core's own for the same obstacles, but the ground has its own. */
  const reasonAt = (x: number, y: number): ReasonCode | null => {
    if (!Number.isInteger(x) || !Number.isInteger(y) || x < 0 || y < 0 || x + side > width || y + side > height) return "reject.place.outOfBounds";
    const level = layers.height[y * width + x];
    let uneven = false;
    for (let ty = y; ty < y + side; ty++) {
      for (let tx = x; tx < x + side; tx++) {
        const tile = ty * width + tx;
        if (layers.terrain[tile] !== land) return `fun.${HIPPO_PEN}.ground`;
        if ((layers.occupant[tile] ?? -1) >= 0 || tile === view.entryTile) return "reject.building.occupied";
        if ((layers.road[tile] ?? 0) !== 0) return "reject.building.road";
        uneven ||= layers.height[tile] !== level;
      }
    }
    return uneven ? "reject.building.uneven" : null;
  };
  let at: Tile | null = null;
  const stand = (next: Tile | null): void => {
    at = next;
    draw(next);
  };
  if (typeof kept === "object" && kept !== null) {
    const { x, y } = kept as Record<string, unknown>;
    if (typeof x === "number" && typeof y === "number" && reasonAt(x, y) === null) stand({ x, y });
  }
  const touches = (rect: TileRect): boolean => at !== null && rect.x < at.x + side && rect.x + rect.w > at.x && rect.y < at.y + side && rect.y + rect.h > at.y;
  return {
    id: HIPPO_PEN,
    nameKey: `fun.${HIPPO_PEN}.name`,
    facts: { w: side, h: side, check: reasonAt },
    get at() {
      return at;
    },
    touches,
    covers: (x, y) => touches({ x, y, w: 1, h: 1 }),
    put(next) {
      stand(next);
      changed();
    },
    check() {
      if (at === null || reasonAt(at.x, at.y) === null) return;
      stand(null);
      changed();
    },
  };
}
