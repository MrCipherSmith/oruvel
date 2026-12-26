// The last walks of a service building, drawn on the roads they took (D_layers_and_routes;
// PRD FR-WALK-04). The shell gives each walk as the tiles walked, newest first; this file draws
// a line for each, all of them beside one another where they share a road, the newest the
// broadest and, by the colour it is given, the lightest. A dark rim keeps them clear of a pale
// road. Two meshes in all, thin instances of one square, written only when the walks or the
// roads change and switched off while there are none.

import type { Scene } from "@babylonjs/core/scene.js";
import type { OverviewDef } from "@rc/content";

import type { ThinInstancer } from "../spike/thinInstancer.js";
import { tileTop, type GroundField } from "./groundMath.js";
import { commit, hexRgb, squares } from "./layerSheet.js";
import { slotColor, type Rgb } from "./look.js";
import { surfaceHeight } from "./roadShape.js";

export interface WalkLine {
  /** The tiles in the order they were walked, out and home. */
  readonly tiles: readonly number[];
  /** "#rrggbb". */
  readonly colour: string;
}

/** A straight piece of a line, in tile coordinates (a tile spans [x, x + 1]). */
export interface WalkPiece { readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number }

/** Tiles of dark on each side of a line. */
const RIM = 0.03;
/** The coloured line lies this far above its dark one. */
const RIM_LIFT = 0.012;
/** Where the ground changes its height between two tiles, the line bends at these shares of the way: a step is climbed near the edge. */
const BENDS = [0, 0.38, 0.5, 0.62, 1];

const neighbours = (a: number, b: number, width: number): boolean => Math.abs((a % width) - (b % width)) + Math.abs(Math.floor(a / width) - Math.floor(b / width)) === 1;

/**
 * The pieces of one walk: one for every pair of neighbouring tiles, once, however often it was
 * walked. Tiles that do not touch are never joined: in a town saved before every walker had a
 * trace of its own, the ways of two sellers can stand in one list (decision D_breaker_mission_2). The whole line is moved by `shift` along both axes, so that on every road, whichever
 * way it runs, it lies `shift` beside the middle.
 */
export function walkPieces(tiles: readonly number[], width: number, shift: number): WalkPiece[] {
  const seen = new Set<string>();
  const pieces: WalkPiece[] = [];
  const middle = (tile: number): readonly [number, number] => [(tile % width) + 0.5 + shift, Math.floor(tile / width) + 0.5 + shift];
  for (let i = 1; i < tiles.length; i++) {
    const from = tiles[i - 1] ?? -1;
    const to = tiles[i] ?? -1;
    if (from < 0 || to < 0 || !neighbours(from, to, width)) continue;
    const key = `${String(Math.min(from, to))}-${String(Math.max(from, to))}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const [x0, y0] = middle(Math.min(from, to));
    const [x1, y1] = middle(Math.max(from, to));
    pieces.push({ x0, y0, x1, y1 });
  }
  return pieces;
}

export class WalkLines {
  /** Walks drawn now. */
  walks = 0;
  private shown: readonly WalkLine[] = [];
  private readonly rim: ThinInstancer;
  private readonly line: ThinInstancer;

  constructor(
    scene: Scene, private readonly field: GroundField, private readonly tuning: OverviewDef,
    private readonly layers: () => { readonly road: ArrayLike<number>; readonly occupant: ArrayLike<number> },
  ) {
    this.rim = squares(scene, "walk-rim", 1);
    this.line = squares(scene, "walk-line", 1);
  }

  show(walks: readonly WalkLine[]): void {
    if (walks.length === 0 && this.shown.length === 0) return;
    this.shown = walks;
    this.write();
  }

  private write(): void {
    const { field, tuning, shown } = this;
    this.rim.count = 0;
    this.line.count = 0;
    const { road, occupant } = this.layers();
    const dark = slotColor("opening_dark");
    const height = (x: number, y: number): number => surfaceHeight(road, occupant, field, x, y) + tuning.traceLift / 100;
    // The oldest first and lowest: where two cross, the newer one lies over the other.
    for (let i = shown.length - 1; i >= 0; i--) {
      const walk = shown[i];
      if (walk === undefined) continue;
      const colour = hexRgb(walk.colour);
      const wide = (tuning.traceWidths[Math.min(i, tuning.traceWidths.length - 1)] ?? 10) / 100;
      const over = (shown.length - 1 - i) * RIM_LIFT * 2;
      for (const piece of walkPieces(walk.tiles, field.width, ((i - (shown.length - 1) / 2) * tuning.traceApart) / 100)) {
        const at = (share: number): readonly [number, number] => [piece.x0 + (piece.x1 - piece.x0) * share, piece.y0 + (piece.y1 - piece.y0) * share];
        const level = tileTop(field, Math.floor(piece.x0), Math.floor(piece.y0)) === tileTop(field, Math.floor(piece.x1), Math.floor(piece.y1));
        const bends = level ? [0, 1] : BENDS;
        for (let k = 1; k < bends.length; k++) {
          const a = at(bends[k - 1] ?? 0);
          const b = at(bends[k] ?? 1);
          const ha = height(a[0], a[1]) + over;
          const hb = height(b[0], b[1]) + over;
          strip(this.rim, field.height, a, ha, b, hb, wide + 2 * RIM, dark);
          strip(this.line, field.height, a, ha + RIM_LIFT, b, hb + RIM_LIFT, wide, colour);
        }
      }
    }
    this.walks = shown.length;
    commit(this.rim);
    commit(this.line);
  }
}

/** One square laid from one point to another, longer by half its breadth at both ends so that corners close. */
function strip(instancer: ThinInstancer, mapHeight: number, a: readonly [number, number], ha: number, b: readonly [number, number], hb: number, wide: number, [r, g, bl]: Rgb): void {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = Math.hypot(dx, dy);
  if (length === 0) return;
  const stretch = (length + (ha === hb ? wide : 0)) / length;
  const at = instancer.count;
  instancer.ensureCapacity(at + 1);
  // Rows of the matrix: the way, up, across. The map's y runs south, the scene's z north.
  instancer.matrices.set([
    dx * stretch, (hb - ha) * stretch, -dy * stretch, 0,
    0, 1, 0, 0,
    (dy / length) * wide, 0, (dx / length) * wide, 0,
    (a[0] + b[0]) / 2, (ha + hb) / 2, mapHeight - (a[1] + b[1]) / 2, 1,
  ], at * 16);
  instancer.extras[0]?.set([r, g, bl, 1], at * 4);
  instancer.count = at + 1;
}
