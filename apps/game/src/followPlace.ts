// Where a followed person stands on the screen (D_layers_and_routes; PRD FR-WALK-05). The view
// keeps them in its middle; in a low window the person's own panel lies over that middle, and
// they would walk behind it. Then they are kept in the middle of the larger part the panel
// leaves free: beside it or above it.

import { createProjection } from "./overview/projection";

export interface ScreenBox { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number }

/** CSS pixels kept between the person and the panel: about the height of a figure at the nearest zoom. */
const AIR = 48;

/** The place for the person, in the same pixels as the boxes: the map's middle, unless the panel covers it. */
export function placeBeside(map: ScreenBox, panel: ScreenBox | null): { readonly x: number; readonly y: number } {
  const x = (map.left + map.right) / 2;
  const y = (map.top + map.bottom) / 2;
  if (panel === null || x < panel.left - AIR || x > panel.right + AIR || y < panel.top - AIR || y > panel.bottom + AIR) return { x, y };
  const beside = Math.max(0, panel.left - map.left) * (map.bottom - map.top);
  const above = Math.max(0, panel.top - map.top) * (map.right - map.left);
  return beside >= above ? { x: (map.left + panel.left) / 2, y } : { x, y: (map.top + panel.top) / 2 };
}

/** The middle of a view that shows the tile `at` that many pixels off its own middle. `tilePixels`: screen pixels for one tile's length across the view. */
export function centreFor(at: { readonly x: number; readonly y: number }, off: { readonly x: number; readonly y: number }, heading: number, tilePixels: number): { readonly x: number; readonly y: number } {
  if (off.x === 0 && off.y === 0) return at;
  // Any map will do: only its directions and its scale are used.
  const flat = createProjection(1, 1, heading, 100, 100);
  const share = flat.scale / tilePixels;
  const from = flat.toMap(0, 0);
  const to = flat.toMap(off.x * share, off.y * share);
  return { x: at.x - (to.x - from.x), y: at.y - (to.y - from.y) };
}
