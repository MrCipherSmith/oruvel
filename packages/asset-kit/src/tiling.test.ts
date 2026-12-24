import { describe, expect, it } from "vitest";
import { bounds } from "./geometry.js";
import { partGeometry } from "./parts/index.js";
import { STYLE } from "./style.js";
import { PATH_PIECE_ARMS, PATH_PIECES, pathPlacement } from "./tiling.js";

describe("pathPlacement", () => {
  it("finds a piece for every one of the sixteen neighbour sets", () => {
    const counts = new Map<string, number>();
    for (let mask = 0; mask < 16; mask++) {
      const want = [(mask & 1) !== 0, (mask & 2) !== 0, (mask & 4) !== 0, (mask & 8) !== 0] as const;
      const { piece, rotY } = pathPlacement(...want);
      counts.set(piece, (counts.get(piece) ?? 0) + 1);
      // Turning the piece's arms by the answer gives back the neighbours asked for.
      const turns = rotY / 90;
      const turned = [false, false, false, false];
      PATH_PIECE_ARMS[piece].forEach((arm, i) => {
        turned[(i + turns) % 4] = arm;
      });
      expect(turned, `mask ${mask}`).toEqual([...want]);
    }
    expect(Object.fromEntries(counts)).toEqual({ single: 1, end: 4, straight: 2, corner: 4, tee: 4, cross: 1 });
  });

  it("turns +Z towards +X, like a recipe placement", () => {
    expect(pathPlacement(true, false, false, false)).toEqual({ piece: "end", rotY: 0 });
    expect(pathPlacement(false, true, false, false)).toEqual({ piece: "end", rotY: 90 });
    expect(pathPlacement(false, true, false, true)).toEqual({ piece: "straight", rotY: 90 });
    expect(pathPlacement(false, true, true, false)).toEqual({ piece: "corner", rotY: 90 });
    expect(pathPlacement(true, true, true, false)).toEqual({ piece: "tee", rotY: 90 });
  });

  it("matches what the path_tile part draws: an arm reaches its tile edge, a closed side does not", () => {
    for (const piece of PATH_PIECES) {
      const [pz, px, nz, nx] = PATH_PIECE_ARMS[piece].map((arm) => (arm ? 1 : 0)) as [number, number, number, number];
      const b = bounds(partGeometry("path_tile", { params: { pz, px, nz, nx } }).positions);
      expect([b.max[2] === 0.5, b.max[0] === 0.5, b.min[2] === -0.5, b.min[0] === -0.5], piece).toEqual([...PATH_PIECE_ARMS[piece]]);
    }
  });
});

describe("path_ramp", () => {
  it("ends on both tile edges with the cross-section of path_tile, one terrain level apart", () => {
    const edge = (name: string, params: Record<string, number>, z: number, lift: number): string[] => {
      const { positions } = partGeometry(name, { params });
      const points = new Set<string>();
      for (let i = 0; i < positions.length; i += 3) {
        const y = (positions[i + 1] ?? 0) - lift;
        // Upper surface only: a side face reaches down to the ground.
        if (positions[i + 2] === z && y > 1e-6) points.add(`${(positions[i] ?? 0).toFixed(3)} ${y.toFixed(3)}`);
      }
      return [...points].sort();
    };
    const flat = edge("path_tile", {}, 0.5, 0);
    expect(flat).toHaveLength(4);
    expect(edge("path_ramp", {}, 0.5, STYLE.heightStep)).toEqual(flat);
    expect(edge("path_ramp", {}, -0.5, 0)).toEqual(flat);
    expect(edge("path_ramp", { run: 0.5, treads: 2, tread: 0.08 }, 0.5, STYLE.heightStep)).toEqual(flat);
  });
});
