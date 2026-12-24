// Which tiles a gesture covers.
import { describe, expect, it } from "vitest";

import type { Tile } from "../input/viewPort";
import { lPath, lotGrid, pathPairs, rectOf, roadPath } from "./geometry";

const at = (x: number, y: number): Tile => ({ x, y });
const show = (tiles: readonly Tile[]): string => tiles.map((tile) => `${tile.x},${tile.y}`).join(" ");
const none = (): boolean => false;

/** Every tile touches the one before it by an edge, and none is listed twice. */
function expectWalkable(tiles: readonly Tile[]): void {
  for (let i = 1; i < tiles.length; i++) {
    const a = tiles[i - 1] as Tile;
    const b = tiles[i] as Tile;
    expect(Math.abs(a.x - b.x) + Math.abs(a.y - b.y), `step ${i}`).toBe(1);
  }
  expect(new Set(tiles.map((tile) => `${tile.x},${tile.y}`)).size).toBe(tiles.length);
}

describe("road path", () => {
  it("is the one tile for a click and a straight run along one axis", () => {
    expect(show(roadPath(at(3, 3), at(3, 3), false, none))).toBe("3,3");
    expect(show(roadPath(at(1, 2), at(4, 2), false, none))).toBe("1,2 2,2 3,2 4,2");
    expect(show(roadPath(at(4, 5), at(4, 3), true, none))).toBe("4,5 4,4 4,3");
  });

  it("bends once, in every direction, and covers both ends", () => {
    for (const to of [at(9, 7), at(1, 7), at(9, 2), at(1, 2), at(6, 9), at(4, 0)]) {
      for (const flip of [false, true]) {
        const path = roadPath(at(5, 5), to, flip, none);
        expectWalkable(path);
        expect(path[0]).toEqual(at(5, 5));
        expect(path[path.length - 1]).toEqual(to);
        expect(path).toHaveLength(Math.abs(to.x - 5) + Math.abs(to.y - 5) + 1);
      }
    }
  });

  it("on open ground runs along the longer side of the drag first, and the flip key takes the other bend", () => {
    expect(show(roadPath(at(0, 0), at(3, 1), false, none))).toBe("0,0 1,0 2,0 3,0 3,1");
    expect(show(roadPath(at(0, 0), at(3, 1), true, none))).toBe("0,0 0,1 1,1 2,1 3,1");
    expect(show(roadPath(at(0, 0), at(1, 3), false, none))).toBe("0,0 0,1 0,2 0,3 1,3");
    expect(show(roadPath(at(0, 0), at(1, 3), true, none))).toBe("0,0 1,0 1,1 1,2 1,3");
  });

  it("takes the bend that needs fewer new road tiles: the shorter L (FR-ROAD-01)", () => {
    // A road already runs down the column x = 0.
    const laid = (tile: Tile): boolean => tile.x === 0;
    expect(show(roadPath(at(0, 0), at(3, 1), false, laid))).toBe("0,0 0,1 1,1 2,1 3,1");
    expect(show(roadPath(at(0, 0), at(3, 1), true, laid))).toBe("0,0 1,0 2,0 3,0 3,1");
  });

  it("gives the command its x,y pairs", () => {
    expect(pathPairs(lPath(at(0, 0), at(1, 1), true))).toEqual([0, 0, 1, 0, 1, 1]);
  });
});

describe("rectangles", () => {
  it("covers both corners whatever the drag direction", () => {
    expect(rectOf(at(2, 3), at(5, 4))).toEqual({ x: 2, y: 3, w: 4, h: 2 });
    expect(rectOf(at(5, 4), at(2, 3))).toEqual({ x: 2, y: 3, w: 4, h: 2 });
    expect(rectOf(at(7, 7), at(7, 7))).toEqual({ x: 7, y: 7, w: 1, h: 1 });
  });
});

describe("lot grid (FR-HOUS-01)", () => {
  it("gives one lot for a click or a drag shorter than a lot", () => {
    expect(show(lotGrid(at(4, 4), at(4, 4), 2, 2))).toBe("4,4");
    expect(show(lotGrid(at(4, 4), at(5, 4), 2, 2))).toBe("4,4");
  });

  it("fills the rectangle with whole lots from the tile where the drag began", () => {
    expect(show(lotGrid(at(1, 1), at(6, 4), 2, 2))).toBe("1,1 3,1 5,1 1,3 3,3 5,3");
    // A rest of one tile holds no lot.
    expect(show(lotGrid(at(1, 1), at(5, 3), 2, 2))).toBe("1,1 3,1");
  });

  it("grows towards the pointer when dragged left or up, still touching the start tile", () => {
    expect(show(lotGrid(at(6, 6), at(3, 5), 2, 2))).toBe("5,5 3,5");
    expect(show(lotGrid(at(6, 6), at(6, 1), 2, 2))).toBe("6,5 6,3 6,1");
  });
});
