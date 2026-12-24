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
//  - When that flood does not cover all of the ground, a second line names the weakest
//    flood that does, or says that none does.

import type { TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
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

export type FloodOutlook = (rect: GroundRect) => FloodLine[];

export function createFloodOutlook(view: SimView): FloodOutlook {
  const flood = view.flood;
  const reaches: (Uint8Array | undefined)[] = [];
  const reachOf = (strength: number): Uint8Array => (reaches[strength] ??= flood.reach(strength));
  const covered = (rect: GroundRect, strength: number): number => {
    const reach = reachOf(strength);
    const { width, height } = view.grid;
    let count = 0;
    for (let y = Math.max(0, rect.y); y < Math.min(height, rect.y + rect.h); y++) {
      for (let x = Math.max(0, rect.x); x < Math.min(width, rect.x + rect.w); x++) count += reach[y * width + x] ?? 0;
    }
    return count;
  };
  return (rect) => {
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
    if (share !== "whole") {
      const enough = flood.strengths.findIndex((_, index) => covered(rect, index) >= tiles);
      const from = flood.strengths[enough];
      lines.push(from === undefined ? { key: "ui.flood.plot.never", warn: true } : { key: "ui.flood.plot.from", params: { strength: { key: from.nameKey } }, warn: false });
    }
    return lines;
  };
}
