// The edge of the window moves the map (D_desktop_controls): which way, and from when. Pure:
// the router says where the pointer is and whether the edge may act at all (a mouse over the
// map, no open window, the player's setting); this file knows the band along the edges and the
// short rest before the map starts, so that a pointer on its way out of the window moves
// nothing. Once the map moves, going along the edge or round a corner needs no new rest.

import type { InputTunables } from "./tunables";

/** The edges of the map on the screen, in CSS pixels. */
export interface EdgeBox {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface EdgeScroll {
  /** Which way the map moves now: each part -1, 0 or 1. A null box: the edge may not act, and a rest that had begun is forgotten. */
  read(box: EdgeBox | null, x: number, y: number, nowMs: number): { readonly right: number; readonly up: number };
  reset(): void;
}

const STILL = { right: 0, up: 0 } as const;

export function createEdgeScroll(tunables: Pick<InputTunables, "edgeBandPx" | "edgeDwellMs">): EdgeScroll {
  /** When the pointer came into the band, or null while it is not in it. */
  let since: number | null = null;
  return {
    read(box, x, y, nowMs) {
      const band = tunables.edgeBandPx;
      const inside = box !== null && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
      const right = !inside ? 0 : x < box.left + band ? -1 : x >= box.right - band ? 1 : 0;
      const up = !inside ? 0 : y < box.top + band ? 1 : y >= box.bottom - band ? -1 : 0;
      if (right === 0 && up === 0) {
        since = null;
        return STILL;
      }
      since ??= nowMs;
      return nowMs - since >= tunables.edgeDwellMs ? { right, up } : STILL;
    },
    reset() {
      since = null;
    },
  };
}
