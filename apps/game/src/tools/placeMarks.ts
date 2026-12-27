// Where the tool in hand may stand, tile by tile: the marks the view lays on the ground
// while a building, house lots or a plot is in hand (decision D_food_and_fields).
//
// Why it exists. The ghost tells one place at a time, and only under a pointer. With a
// finger there is no pointer to sweep the map with: every try is a tap, and the refusal
// names the ground that is forbidden, not the ground that is allowed (the owner's session on
// a phone: the well was refused on the green land beside the water, "nowhere is allowed").
// Browser round 2 found the same from the other side: a granary found no level spot in 28
// tries, house lots were paid for where no well can ever reach.
//
// What is asked, and of whom. Which tiles take the kind is the core's own placement check,
// asked through `view.placeable(kind)`: this file holds no copy of a ground rule. On top of
// that answer comes a grade, how well the thing would work there, from the core's own
// queries too:
//  - a water source: it finds water wherever it is accepted (the core refuses it elsewhere).
//    While some house has no water, the places whose reach (`view.reachAt`) covers such a
//    house are GOOD and the others FAIR.
//  - a house: GOOD where a water source that stands serves the tile (`buildings.reach`),
//    FAIR where one could be dug that would (a tile within `reachAt` of a place the core
//    accepts a water source on), POOR where none can.
//  - a plot: GOOD on ground every flood of this city covers, FAIR on ground this year's
//    flood (or, after the Reading of the Marker, the coming one) covers though not every
//    flood does, POOR on ground it does not (`guide/floodOutlook.ts`).
//  - any other building: GOOD.
// A tile the ground rule accepts but no road is near enough to gets the same grade with
// ROAD_FIRST added: the view draws it fainter.
//
// Cost: one pass of the placement check over the map and one pass of grading, a few
// milliseconds on the mission map. Asked when the tool is taken and when the town changed,
// never per frame (`simPorts.ts`).

import type { ContentDb } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import type { FloodOutlook } from "../guide/floodOutlook";
import { bridgeOf, crossingMarks } from "./bridges";

/** The grades. The numbers are the view's (`MARK_*` in the renderer's `groundMath.ts`). */
export const PLACE_NONE = 0;
export const PLACE_GOOD = 1;
export const PLACE_FAIR = 2;
export const PLACE_POOR = 3;
/** Added to a grade: the ground takes the kind, but a road must come near first. */
export const PLACE_ROAD_FIRST = 4;

/** The core's answers in `view.placeable`. */
const ACCEPTED = 1;
const NEEDS_ROAD = 2;

export interface PlaceMarks {
  /** One grade per tile. */
  readonly marks: Uint8Array;
  /** Tiles the kind may stand on now, and tiles that only want a road. */
  readonly accepted: number;
  readonly needRoad: number;
}

/** The marks for a building kind or a bridge in hand, or null for an unknown kind. `turn`: the heading chosen for it, whose footprint may lie the other way. */
export function placeMarks(view: SimView, content: ContentDb, kindId: string, flood: FloodOutlook, turn?: number): PlaceMarks | null {
  const kind = content.buildings.find((found) => found.id === kindId);
  if (kind === undefined) {
    // A bridge: where the river is narrow enough.
    const bridge = bridgeOf(content, kindId);
    if (bridge === null) return null;
    const marks = crossingMarks(view, bridge, kindId);
    return { marks, accepted: marks.reduce((count, mark) => count + mark, 0), needRoad: 0 };
  }
  const { width, height } = view.grid;
  const cells = view.placeable(kindId, turn);
  const marks = new Uint8Array(width * height);
  const buildings = view.buildings;
  const fill = (into: Uint8Array, rect: { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null): void => {
    if (rect === null) return;
    for (let y = Math.max(0, rect.y); y < Math.min(height, rect.y + rect.h); y++) {
      for (let x = Math.max(0, rect.x); x < Math.min(width, rect.x + rect.w); x++) into[y * width + x] = 1;
    }
  };

  let grade: (tile: number, x: number, y: number) => number = () => PLACE_GOOD;
  if (kind.water != null) {
    // Houses that have no water now, as footprints.
    const dry: { x: number; y: number; w: number; h: number }[] = [];
    for (let slot = 0; slot < buildings.slots; slot++) {
      if (buildings.alive[slot] !== 1 || content.buildings[buildings.kind[slot] ?? -1]?.role !== "house") continue;
      if ((view.house(slot)?.waterLevel ?? 0) > 0) continue;
      dry.push({ x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1 });
    }
    if (dry.length > 0) {
      grade = (_tile, x, y) => {
        // The footprint's corner is asked: a water source of more than one tile is graded by the place the tile names.
        const reach = view.reachAt(kindId, x, y, turn);
        if (reach === null) return PLACE_FAIR;
        for (const house of dry) {
          if (house.x < reach.x + reach.w && house.x + house.w > reach.x && house.y < reach.y + reach.h && house.y + house.h > reach.y) return PLACE_GOOD;
        }
        return PLACE_FAIR;
      };
    }
  } else if (kind.role === "house") {
    const served = new Uint8Array(width * height);
    const possible = new Uint8Array(width * height);
    let source: string | null = null;
    for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1) fill(served, buildings.reach(slot));
    for (const found of content.buildings) if (found.water != null && source === null) source = found.id;
    if (source !== null) {
      const spots = view.placeable(source);
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) if (spots[y * width + x] === ACCEPTED) fill(possible, view.reachAt(source, x, y));
      }
    }
    grade = (tile) => (served[tile] === 1 ? PLACE_GOOD : possible[tile] === 1 || source === null ? PLACE_FAIR : PLACE_POOR);
  } else if (kind.plot !== null) {
    const sure = flood.reachSure();
    const now = flood.reachNow();
    if (sure !== null && now !== null) grade = (tile) => (sure[tile] === 1 ? PLACE_GOOD : now[tile] === 1 ? PLACE_FAIR : PLACE_POOR);
  }

  let accepted = 0;
  let needRoad = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tile = y * width + x;
      const cell = cells[tile] ?? 0;
      if (cell !== ACCEPTED && cell !== NEEDS_ROAD) continue;
      if (cell === ACCEPTED) accepted += 1;
      else needRoad += 1;
      marks[tile] = grade(tile, x, y) + (cell === NEEDS_ROAD ? PLACE_ROAD_FIRST : 0);
    }
  }
  return { marks, accepted, needRoad };
}
