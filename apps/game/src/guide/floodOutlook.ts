// Whether the flood reaches a rectangle of ground, in words: for the plot tool's ghost
// before a plot is placed and for the plot's panel after (PRD FR-FLOD-02: strength scales
// the peak level, so a weak flood reaches fewer floodplain tiles; FR-FARM-07).
//
// Why it exists (browser round 1, evening builder D-1): a plot may be marked out on any
// floodplain tile, but the higher bands go under water only in the stronger years. A plot
// laid on green ground that a Fair flood does not reach gave nothing for a year, and the
// only sign was a bar "Flood reach 0%" that read as "no flood yet". The rule stays as the
// PRD wants it; what was missing is the sentence.
//
// Pure reading: the core's own `flood.reach(strength)` for each strength, asked once each
// (the ground does not change in a mission), and the core's year and forecast.
//  - From the Reading of the Marker until the year turns, the sentence is about the coming
//    flood as forecast, and says that a forecast can be one step off.
//  - At every other time it is about this year's flood, whose strength the core holds.
//  - When the ground is not covered in every year, a second line names the weakest flood
//    that covers all of it and in about how many years of ten such a flood comes here, or
//    says that none does.
//
// How often (browser round 2, first-time player D-1). "This year's flood does not reach
// this ground" was true and was not enough: nine plots were marked out on the highest band
// of the plain, which in mission 1 goes under water in about 3 years of 10, and they gave
// 27 units, then 18, then nothing. What the player has to know before paying is the long
// run, and the core holds it: the weights of the yearly draw (`flood.weights()`). Ground
// that the weakest flood of this city covers is SURE ground: silt every year.
//  - `chance(rect)`: the weakest flood that covers all of a rectangle, the years of ten in
//    which one comes, and whether the ground is sure.
//  - `sureRects()`: the sure ground as tile rectangles (runs of a row), for the guide.
//  - `reachSure()`, `reachNow()`: the same and this year's flood tile by tile, for the marks
//    the plot tool lays on the ground (`tools/placeMarks.ts`).
//  - `ghostLines(rect, ground)`: what the plot tool says under its price: how often the
//    flood comes to this ground (a warning unless it is sure) and what the plot would give
//    this year with a full crew, from the core's own `plotGround`.

import type { TextKey } from "@rc/content";
import type { PlotGroundAnswer, SimView } from "@rc/sim-core";
import type { TextParams } from "@rc/ui";

export interface FloodLine {
  readonly key: TextKey;
  readonly params?: TextParams;
  /** True for a line that tells of a shortfall: the flood does not cover all of the ground. */
  readonly warn: boolean;
}

export interface GroundRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** How often the flood covers a piece of ground. */
export interface FloodChance {
  /** Index of the weakest strength that covers all of the ground, or -1 when none does. */
  readonly from: number;
  /** In about how many years of ten such a flood comes in this city: 0 when never, 10 only when in every year. */
  readonly years: number;
  /** True when every flood this city can get covers all of the ground. */
  readonly sure: boolean;
}

export interface FloodOutlook {
  (rect: GroundRect): FloodLine[];
  chance(rect: GroundRect): FloodChance;
  /** The ground every flood of this city covers, as runs of tiles row by row; empty without a flood. */
  sureRects(): GroundRect[];
  /** One entry per tile: 1 where every flood of this city reaches; null without a flood. A shared array: do not write to it. */
  reachSure(): Uint8Array | null;
  /** The same for this year's flood, or the coming one once it is forecast (as the sentences have it). */
  reachNow(): Uint8Array | null;
  /** The plot tool's lines under the price. `ground` is the core's `plotGround` for the rectangle, or null. */
  ghostLines(rect: GroundRect, ground: PlotGroundAnswer | null): FloodLine[];
}

export function createFloodOutlook(view: SimView): FloodOutlook {
  const flood = view.flood;
  const reaches: (Uint8Array | undefined)[] = [];
  const reachOf = (strength: number): Uint8Array => (reaches[strength] ??= flood.reach(strength));
  // The weights are set when the city is founded: asked once.
  let weights: number[] | null = null;
  const weightOf = (strength: number): number => (weights ??= flood.weights())[strength] ?? 0;
  /** The weakest strength this city can get, or -1. */
  const weakest = (): number => flood.strengths.findIndex((_, index) => weightOf(index) > 0);
  const chance = (rect: GroundRect): FloodChance => {
    const tiles = rect.w * rect.h;
    const from = !flood.active || tiles <= 0 ? -1 : flood.strengths.findIndex((_, index) => covered(rect, index) >= tiles);
    if (from < 0) return { from: -1, years: 0, sure: false };
    let all = 0;
    let enough = 0;
    flood.strengths.forEach((_, index) => {
      all += weightOf(index);
      if (index >= from) enough += weightOf(index);
    });
    if (all <= 0 || enough <= 0) return { from, years: 0, sure: false };
    if (enough >= all) return { from, years: 10, sure: true };
    // "About": the nearest whole number of years, and never 0 or 10 for a flood that sometimes comes and sometimes does not.
    return { from, years: Math.min(9, Math.max(1, Math.round((enough * 10) / all))), sure: false };
  };
  /** The second line: which flood covers the ground and how often it comes; nothing for sure ground. */
  const often = (found: FloodChance): FloodLine | null => {
    if (found.sure) return null;
    const name = flood.strengths[found.from];
    return name === undefined || found.years === 0
      ? { key: "ui.flood.plot.never", warn: true }
      : { key: "ui.flood.plot.from", params: { strength: { key: name.nameKey }, years: found.years }, warn: false };
  };
  const covered = (rect: GroundRect, strength: number): number => {
    const reach = reachOf(strength);
    const { width, height } = view.grid;
    let count = 0;
    for (let y = Math.max(0, rect.y); y < Math.min(height, rect.y + rect.h); y++) {
      for (let x = Math.max(0, rect.x); x < Math.min(width, rect.x + rect.w); x++) count += reach[y * width + x] ?? 0;
    }
    return count;
  };
  const outlook = (rect: GroundRect): FloodLine[] => {
    const tiles = rect.w * rect.h;
    if (!flood.active || tiles <= 0) return [];
    const coming = flood.forecastIsForNextYear && flood.forecast >= 0;
    const strength = coming ? flood.forecast : flood.strength;
    const name = flood.strengths[strength];
    if (name === undefined) return [];
    const wet = covered(rect, strength);
    const share = wet >= tiles ? "whole" : wet > 0 ? "part" : "none";
    const lines: FloodLine[] = [{
      key: `ui.flood.plot.${coming ? "forecast" : "year"}.${share}`,
      params: { strength: { key: name.nameKey }, percent: Math.floor((wet * 100) / tiles) },
      warn: share !== "whole",
    }];
    const second = often(chance(rect));
    if (second !== null) lines.push(second);
    return lines;
  };
  return Object.assign(outlook, {
    chance,
    sureRects(): GroundRect[] {
      const least = weakest();
      if (!flood.active || least < 0) return [];
      const reach = reachOf(least);
      const { width, height } = view.grid;
      const rects: GroundRect[] = [];
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (reach[y * width + x] !== 1) continue;
          const x0 = x;
          while (x + 1 < width && reach[y * width + x + 1] === 1) x += 1;
          rects.push({ x: x0, y, w: x - x0 + 1, h: 1 });
        }
      }
      return rects;
    },
    reachSure(): Uint8Array | null {
      const least = weakest();
      return !flood.active || least < 0 ? null : reachOf(least);
    },
    reachNow(): Uint8Array | null {
      if (!flood.active) return null;
      const strength = flood.forecastIsForNextYear && flood.forecast >= 0 ? flood.forecast : flood.strength;
      return flood.strengths[strength] === undefined ? null : reachOf(strength);
    },
    ghostLines(rect: GroundRect, ground: PlotGroundAnswer | null): FloodLine[] {
      if (!flood.active || rect.w * rect.h <= 0) return [];
      const found = chance(rect);
      const name = flood.strengths[found.from];
      const lines: FloodLine[] = [found.sure
        ? { key: "ui.flood.plot.sure", warn: false }
        : name === undefined || found.years === 0
          ? { key: "ui.flood.plot.never", warn: true }
          : { key: "ui.flood.plot.rare", params: { strength: { key: name.nameKey }, years: found.years }, warn: true }];
      if (ground !== null) {
        lines.push(ground.thisYear > 0 || ground.fullSeason === 0
          ? { key: "ui.flood.plot.yield", params: { amount: ground.thisYear }, warn: false }
          : { key: "ui.flood.plot.yield.next", params: { amount: ground.fullSeason }, warn: false });
      }
      return lines;
    },
  });
}
