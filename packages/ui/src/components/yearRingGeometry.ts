// Geometry of the Year Ring (PRD 9.2), as plain functions over calendar data so that the
// arcs can be tested against the season lengths. The dial is drawn in a 100-unit square
// centred on (0, 0); the year starts at the top and runs clockwise.

import type { CalendarDef, TextKey } from "@rc/content";

/** Radii and sizes of the dial, in drawing units. */
export const RING = {
  /** Centre line and width of the rim that carries the season arcs. */
  rim: 44,
  rimWidth: 8,
  /** Gap between two season arcs, in degrees. */
  gapDegrees: 4,
  /** The forecast band grows inward from here by `bandStep` per strength step. */
  bandOuter: 38,
  bandStep: 1.5,
  /** The level shape lies between these radii: low water and full scale. */
  levelLow: 13,
  levelFull: 30,
  /** Length of today's hand. */
  hand: 46,
} as const;

export interface SeasonArc {
  readonly id: string;
  readonly nameKey: TextKey;
  /** Start and end as fractions of the year, 0 to 1. */
  readonly start: number;
  readonly end: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

/** Season spans as fractions of the year: a season's share is its share of the months. */
export function seasonArcs(calendar: CalendarDef): SeasonArc[] {
  const months = calendar.months.length;
  if (months === 0) return [];
  return calendar.seasons.map((season) => ({
    id: season.id,
    nameKey: season.nameKey,
    start: season.firstMonth / months,
    end: (season.firstMonth + season.monthCount) / months,
  }));
}

/** Fractions of the year at which a month starts inside a season (season starts have a gap). */
export function monthTicks(calendar: CalendarDef): number[] {
  const months = calendar.months.length;
  const seasonStarts = calendar.seasons.map((season) => season.firstMonth);
  return calendar.months.map((_, index) => index).filter((index) => !seasonStarts.includes(index)).map((index) => index / months);
}

/** The point at `fraction` of the year on the circle of `radius`. */
export function point(fraction: number, radius: number): Point {
  const angle = fraction * 2 * Math.PI - Math.PI / 2;
  return { x: radius * Math.cos(angle), y: radius * Math.sin(angle) };
}

const n = (value: number): string => String(Math.round(value * 100) / 100);
const xy = (p: Point): string => `${n(p.x)} ${n(p.y)}`;

/** An open clockwise arc; `gapDegrees` is taken off in equal halves at both ends. */
export function arcPath(start: number, end: number, radius: number, gapDegrees = 0): string {
  const half = gapDegrees / 720;
  const from = start + half;
  const to = end - half;
  return `M ${xy(point(from, radius))} A ${n(radius)} ${n(radius)} 0 ${to - from > 0.5 ? 1 : 0} 1 ${xy(point(to, radius))}`;
}

/** A closed ring segment between two radii. */
export function bandPath(start: number, end: number, outer: number, inner: number, gapDegrees = 0): string {
  const half = gapDegrees / 720;
  const from = start + half;
  const to = end - half;
  const large = to - from > 0.5 ? 1 : 0;
  return [
    `M ${xy(point(from, outer))}`,
    `A ${n(outer)} ${n(outer)} 0 ${large} 1 ${xy(point(to, outer))}`,
    `L ${xy(point(to, inner))}`,
    `A ${n(inner)} ${n(inner)} 0 ${large} 0 ${xy(point(from, inner))}`,
    "Z",
  ].join(" ");
}

/** Radius of the level shape for one level value. */
export function levelRadius(level: number, levelMax: number): number {
  const share = levelMax > 0 ? Math.min(1, Math.max(0, level / levelMax)) : 0;
  return RING.levelLow + share * (RING.levelFull - RING.levelLow);
}

/** The filled level shape: sample `i` of `count` sits at `i / count` of the year. */
export function levelPath(levels: readonly number[], levelMax: number): string {
  if (levels.length === 0) return "";
  const points = levels.map((level, index) => xy(point(index / levels.length, levelRadius(level, levelMax))));
  return `M ${points.join(" L ")} Z`;
}
