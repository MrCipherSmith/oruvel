// The overview's geometry (D_desktop_controls): the whole valley drawn flat in the projection of
// the view, so small that all of it fits. North is where the view has it: when the view turns,
// the overview turns with it, up on the one is up on the other, and the frame of the view is an
// upright rectangle.
//
// The camera's convention (`packages/render-babylon/src/game/camera.ts`): a heading is the
// compass angle of the eye as seen from the target, from east towards north; a tile's y grows
// to the south. A step into the depth of the picture is shorter on the screen by the cosine of
// the camera's tilt. Heights are left out: the highest terrace moves a tile by less than two
// pixels of the overview.

import { CAMERA_TILT_DEG } from "@rc/render-babylon";

const DEG = Math.PI / 180;
/** The heading of quarter turn 0, as the view counts them. */
const FIRST_HEADING_DEG = 45;
const DEPTH = Math.cos(CAMERA_TILT_DEG * DEG);

export interface Point { readonly x: number; readonly y: number }
export interface BoxFrame { readonly left: number; readonly top: number; readonly width: number; readonly height: number }

export interface OverviewProjection {
  /** Pixels of the canvas for one tile's length across the picture. */
  readonly scale: number;
  /** The canvas transform that carries a picture of one pixel per tile onto the canvas: `setTransform(a, b, c, d, e, f)`. */
  readonly transform: readonly [number, number, number, number, number, number];
  /** Map coordinates (a tile's middle is at whole numbers, as the view's pose has it) to pixels of the canvas, and back. */
  toCanvas(x: number, y: number): Point;
  toMap(px: number, py: number): Point;
  /** Where the frame of a view lies, in shares of the canvas. `tilePixels`: screen pixels for one tile's length across the view. */
  frame(centre: Point, viewWidth: number, viewHeight: number, tilePixels: number): BoxFrame;
}

export function createProjection(mapWidth: number, mapHeight: number, heading: number, boxWidth: number, boxHeight: number, margin = 0): OverviewProjection {
  const alpha = (FIRST_HEADING_DEG + 90 * heading) * DEG;
  // Steps on the picture for one tile east and one tile south.
  const eastRight = -Math.sin(alpha);
  const southRight = -Math.cos(alpha);
  const eastDown = Math.cos(alpha) * DEPTH;
  const southDown = -Math.sin(alpha) * DEPTH;
  // From any of the four headings the valley is as wide as both its sides over the root of two.
  const across = (mapWidth + mapHeight) * Math.SQRT1_2;
  const free = 1 - 2 * margin;
  const scale = Math.min((boxWidth * free) / across, (boxHeight * free) / (across * DEPTH));
  const a = eastRight * scale;
  const b = eastDown * scale;
  const c = southRight * scale;
  const d = southDown * scale;
  // The middle of the valley in the middle of the canvas.
  const e = boxWidth / 2 - (a * mapWidth) / 2 - (c * mapHeight) / 2;
  const f = boxHeight / 2 - (b * mapWidth) / 2 - (d * mapHeight) / 2;
  const det = a * d - b * c;
  const toCanvas = (x: number, y: number): Point => ({ x: a * (x + 0.5) + c * (y + 0.5) + e, y: b * (x + 0.5) + d * (y + 0.5) + f });
  return {
    scale,
    transform: [a, b, c, d, e, f],
    toCanvas,
    toMap(px, py) {
      const u = px - e;
      const v = py - f;
      return { x: (d * u - c * v) / det - 0.5, y: (a * v - b * u) / det - 0.5 };
    },
    frame(centre, viewWidth, viewHeight, tilePixels) {
      const middle = toCanvas(centre.x, centre.y);
      const width = ((viewWidth / tilePixels) * scale) / boxWidth;
      const height = ((viewHeight / tilePixels) * scale) / boxHeight;
      return { left: middle.x / boxWidth - width / 2, top: middle.y / boxHeight - height / 2, width, height };
    },
  };
}
