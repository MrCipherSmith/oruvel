// A pack donkey in one still pose as plain coloured geometry (pure), as `figureStill` gives a person:
// for a tool that draws in Node. The animal of the map, not a second drawing.

import { loadPackAnimals } from "@rc/content";

import type { SourceGeometry } from "../instanceSet.js";
import { colorOf } from "./figures.js";
import { figures, posed } from "./stills.js";

export interface DonkeyStill {
  readonly pose: "walk" | "stand";
  /** Where in the loop of the pose, 0 up to 1. Default 0. */
  readonly phase?: number;
  /** With baskets and blanket. Default true. */
  readonly loaded?: boolean;
  /** Which of the coats of the file, from 0. Default 0. */
  readonly coat?: number;
}

/** Lengths are heights of an adult; the hooves stand at the origin, the head looks to +z, y is up. */
export function donkeyStill(still: DonkeyStill): SourceGeometry {
  const { table, donkey } = figures();
  const { coats, blankets } = loadPackAnimals();
  const clip = still.pose === "walk" ? donkey.walk : donkey.stand;
  const phase = still.phase ?? 0;
  const row = clip.firstRow + (Math.floor((phase - Math.floor(phase)) * clip.frames) % clip.frames);
  const n = still.coat ?? 0;
  const colors = { cloth: colorOf(coats[n % coats.length] ?? ""), accent: colorOf(blankets[n % blankets.length] ?? "") };
  return posed(table, (still.loaded === false ? donkey.bare : donkey.loaded.jars).full, row, colors, [1, 1, 1]);
}
