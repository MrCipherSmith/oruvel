// Open water (PRD FR-TRAD-02): a boat comes over the edge of the map, so a building that receives boats
// must stand beside water that reaches that edge. Which terrain is water for it, and how near it must be, is
// the site rule of its own kind. Terrain never changes in a town, so this is worked out once.
import type { BuildingKindDef, ContentDb } from "@rc/content";
import type { Grid } from "../../grid/grid";

/** True for a kind that receives boats. */
export const takesBoats = (kind: BuildingKindDef): boolean => kind.storage !== null && kind.storage.trades === "river";

/** 1 for every water tile a boat can reach from the edge of the map, side by side; null when no kind of the content receives boats. */
export function openWaterOf(grid: Grid, content: ContentDb): Uint8Array | null {
  const water = new Uint8Array(content.terrain.length);
  let any = false;
  for (const kind of content.buildings) {
    if (!takesBoats(kind) || kind.site === null) continue;
    any = true;
    for (const terrain of kind.site.terrain) water[terrain] = 1;
  }
  if (!any) return null;
  const { width, height } = grid;
  const { terrain } = grid.layers;
  const open = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let end = 0;
  const reach = (tile: number): void => {
    if (open[tile] === 1 || water[terrain[tile] as number] !== 1) return;
    open[tile] = 1;
    queue[end++] = tile;
  };
  for (let x = 0; x < width; x++) {
    reach(x);
    reach((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    reach(y * width);
    reach(y * width + width - 1);
  }
  for (let next = 0; next < end; next++) {
    const tile = queue[next] as number;
    const x = tile % width;
    if (x > 0) reach(tile - 1);
    if (x < width - 1) reach(tile + 1);
    if (tile >= width) reach(tile - width);
    if (tile < (height - 1) * width) reach(tile + width);
  }
  return open;
}

/** Whether open water lies within the site distance of a footprint, diagonals as one step (as `siteFits` counts). */
export function besideOpenWater(grid: Grid, open: Uint8Array | null, kind: BuildingKindDef, x: number, y: number, w: number, h: number): boolean {
  if (open === null || kind.site === null) return false;
  const d = kind.site.distance;
  for (let ty = y - d < 0 ? 0 : y - d; ty < y + h + d && ty < grid.height; ty++) {
    for (let tx = x - d < 0 ? 0 : x - d; tx < x + w + d && tx < grid.width; tx++) if (open[ty * grid.width + tx] === 1) return true;
  }
  return false;
}
