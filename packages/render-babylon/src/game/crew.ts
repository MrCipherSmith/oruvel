// The crew of a plot at its harvest (pure): which columns each of its people cuts, where they stand
// at a time, and how they go from place to place on the plot. How they come from their houses and go
// home is the street's business (`streetLife.ts`); how far the grain is cut is `harvest.ts`.
//
// Every plot with hands has its own crew, wherever it lies: as many people as the plot has hands.
// They come in when the crop is ripe, stay for its month and leave when it is cut. Each has some
// columns of the plot. In them they stand on cut ground at the edge of the standing grain and go
// forward with it from day to day; when theirs are done they stand the sheaves up. On a plot with
// more columns than hands somebody goes to and fro between a few.
//
// All of it follows from the plot, its hands and the date.

import { cutHalves, grainAt, plotColumns, plotDepth, plotPoint } from "./harvest.js";

export interface CrewPlot {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
  /** The side they come from (`plotFront`). */
  readonly front: number;
  /** Per column how far behind the front edge one can stand: less than its depth where there is water. */
  readonly dry: readonly number[];
}

/** Which part of a crew somebody is. */
export interface CrewPost {
  /** The columns they cut, beside each other. */
  readonly columns: readonly number[];
  /** Aside of a column's middle, in tiles. */
  readonly aside: number;
}

/** Two on one column stand this far from its middle; so does one alone, clear of the sheaves in it. */
const ASIDE = 0.24;
/** Days somebody stays with a column before they go to the next of theirs. */
const DAYS_A_COLUMN = 3;
/** The way along the front of the plot: behind its edge, on ground that is cut from the first day. */
export const HEADLAND = 0.2;
/** Nobody stands farther from the last sheaves than this many tiles, going back over the stubble. */
const SHEAVES_BACK = 3;

/** How many people a plot has room for: two on a column. */
export const crewRoom = (plot: CrewPlot): number => 2 * plotColumns(plot.front, plot.w, plot.h);

/** The posts of a crew of so many people, 1 up to `crewRoom`. */
export function crewPosts(plot: CrewPlot, people: number): CrewPost[] {
  const columns = plotColumns(plot.front, plot.w, plot.h);
  if (people <= columns) {
    // Every column belongs to somebody.
    return Array.from({ length: people }, (_, i) => {
      const from = Math.floor((i * columns) / people);
      const until = Math.floor(((i + 1) * columns) / people);
      return { columns: Array.from({ length: until - from }, (_, c) => from + c), aside: (plot.x + plot.y + i) % 2 === 0 ? -ASIDE : ASIDE };
    });
  }
  const pairs = people - columns;
  return Array.from({ length: people }, (_, i) => (i < 2 * pairs ? { columns: [i >> 1], aside: i % 2 === 0 ? -ASIDE : ASIDE } : { columns: [i - pairs], aside: i % 2 === 0 ? -ASIDE : ASIDE }));
}

export interface CrewStand {
  readonly column: number;
  /** How far behind the front edge of the plot. */
  readonly behind: number;
  /** Whether there is grain before them; else they stand sheaves up. */
  readonly reaps: boolean;
}

/** Where one of a crew stands on a day of the ripe month, or of the days after it. */
export function standOn(plot: CrewPlot, post: CrewPost, day: number, days: number, standBefore: number): CrewStand {
  const depth = plotDepth(plot.front, plot.w, plot.h);
  const { columns } = post;
  const halves = (column: number, on: number): number => cutHalves(plot.x, plot.y, column, depth, on, days);
  const inColumn = (column: number, behind: number, reaps: boolean): CrewStand => ({ column, behind: Math.max(HEADLAND, Math.min(plot.dry[column] ?? depth, behind)), reaps });
  // To and fro over their columns: always to the one beside.
  const turn = Math.floor(Math.max(0, day) / DAYS_A_COLUMN) % Math.max(1, 2 * columns.length - 2);
  const at = turn < columns.length ? turn : 2 * columns.length - 2 - turn;
  let best = -1;
  for (let i = 0; i < columns.length; i++) {
    if (halves(columns[i] ?? 0, day) >= 2 * depth) continue;
    if (best < 0 || Math.abs(i - at) < Math.abs(best - at)) best = i;
  }
  if (best >= 0) {
    const column = columns[best] ?? 0;
    return inColumn(column, grainAt(halves(column, day)) - standBefore, true);
  }
  // All cut: back over the stubble from sheaf to sheaf, a tile a day.
  const column = columns[at] ?? 0;
  let done = 0;
  while (done < day && halves(column, day - done - 1) >= 2 * depth) done++;
  return inColumn(column, depth - standBefore - Math.min(done, SHEAVES_BACK, depth - 1), false);
}

/** A way of a few straight legs over a plot. */
export type Legs = readonly (readonly [number, number])[];

/** From one place on a plot to another: back out of the grain's edge, along behind it, and up to it again, so that nobody walks through what stands. */
export function legsBetween(plot: CrewPlot, aside: number, from: CrewStand, to: CrewStand): Legs {
  const low = Math.min(from.behind, to.behind);
  return [pointOf(plot, aside, from.column, from.behind), pointOf(plot, aside, from.column, low), pointOf(plot, aside, to.column, low), pointOf(plot, aside, to.column, to.behind)];
}

export function pointOf(plot: CrewPlot, aside: number, column: number, behind: number): readonly [number, number] {
  return plotPoint(plot.x, plot.y, plot.w, plot.h, plot.front, column + aside, behind);
}

export function legsLength(legs: Legs): number {
  let length = 0;
  for (let i = 1; i < legs.length; i++) length += Math.hypot((legs[i]?.[0] ?? 0) - (legs[i - 1]?.[0] ?? 0), (legs[i]?.[1] ?? 0) - (legs[i - 1]?.[1] ?? 0));
  return length;
}

/** The point so far along some legs, and the way they lead there. */
export function alongLegs(legs: Legs, at: number, out: { x: number; y: number; faceX: number; faceY: number }): void {
  let left = Math.max(0, at);
  for (let i = 1; i < legs.length; i++) {
    const [ax, ay] = legs[i - 1] ?? [0, 0];
    const [bx, by] = legs[i] ?? [0, 0];
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 1e-6) continue;
    const share = Math.min(1, left / length);
    out.x = ax + (bx - ax) * share;
    out.y = ay + (by - ay) * share;
    out.faceX = (bx - ax) / length;
    out.faceY = (by - ay) / length;
    if (left <= length) return;
    left -= length;
  }
}
