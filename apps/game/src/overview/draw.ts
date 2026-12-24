// The overview on its canvas (D_desktop_controls): the picture of one pixel per tile, turned and
// enlarged by the browser in one call, and the marks that a pixel is too small for. The frame
// of the view is not drawn here: it is an element over the canvas (`packages/ui`, Overview.tsx).

import { slotAt, slotIndex, type SlotName } from "@rc/asset-kit";

import type { OverviewProjection, Point } from "./projection";

const hexOf = (name: SlotName): string => slotAt(slotIndex(name)).hex;

/** Half the width of the mark of a fire, in CSS pixels: found at a glance, and four houses wide. */
const FIRE_HALF_PX = 5;
/** Half the side of the mark of the valley's entry. */
const ENTRY_HALF_PX = 2.5;

export interface OverviewPicture {
  /** RGBA, a pixel per tile. */
  readonly tiles: ImageData;
  readonly fires: readonly Point[];
  /** Where people walk in, or null. */
  readonly entry: Point | null;
}

/** Gives the function that draws; it keeps the small canvas the tiles are put on. */
export function createOverviewPainter(document: Pick<Document, "createElement">): (canvas: HTMLCanvasElement, picture: OverviewPicture, projection: OverviewProjection, pixelRatio: number) => void {
  let small: HTMLCanvasElement | null = null;
  return (canvas, picture, projection, pixelRatio) => {
    const target = canvas.getContext("2d");
    small ??= document.createElement("canvas") as HTMLCanvasElement;
    if (small.width !== picture.tiles.width || small.height !== picture.tiles.height) {
      small.width = picture.tiles.width;
      small.height = picture.tiles.height;
    }
    const from = small.getContext("2d");
    if (target === null || from === null) return;
    from.putImageData(picture.tiles, 0, 0);
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.clearRect(0, 0, canvas.width, canvas.height);
    // Tiles keep their edges: a house of one tile must not melt into the land.
    target.imageSmoothingEnabled = false;
    target.setTransform(...projection.transform);
    target.drawImage(small, 0, 0);
    target.setTransform(1, 0, 0, 1, 0, 0);
    if (picture.entry !== null) {
      const at = projection.toCanvas(picture.entry.x, picture.entry.y);
      const half = ENTRY_HALF_PX * pixelRatio;
      target.fillStyle = hexOf("opening_dark");
      target.fillRect(at.x - half - pixelRatio, at.y - half - pixelRatio, (half + pixelRatio) * 2, (half + pixelRatio) * 2);
      target.fillStyle = hexOf("gold_leaf");
      target.fillRect(at.x - half, at.y - half, half * 2, half * 2);
    }
    // A fire: a flame's triangle, light inside dark, standing on its house.
    for (const fire of picture.fires) {
      const at = projection.toCanvas(fire.x, fire.y);
      const half = FIRE_HALF_PX * pixelRatio;
      const triangle = (grow: number): void => {
        target.beginPath();
        target.moveTo(at.x, at.y - half * 2 - grow * 1.6);
        target.lineTo(at.x + half + grow, at.y + grow);
        target.lineTo(at.x - half - grow, at.y + grow);
        target.closePath();
        target.fill();
      };
      target.fillStyle = hexOf("opening_dark");
      triangle(1.5 * pixelRatio);
      target.fillStyle = hexOf("ember_glow");
      triangle(0);
    }
  };
}
