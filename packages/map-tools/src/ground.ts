// How much ground takes a building: the measure behind the lesson of mission 1's first
// played sessions (decisions.md D_food_and_fields), where most of the green edge a player
// looked at was too stepped for a house lot. It counts the positions a building's footprint
// can take on dry land, and how many of them are level. The validator does not judge it: it
// is a number to choose a map by and to compare maps with.
//
// Positions are counted as the build rules see them on an empty map: `land` under every tile
// of the footprint, no reach over the map's edge, footprints not turned. Distances count a diagonal step as one,
// as the rules for groundwater, wells and building sites do.
import { terrainIndex } from "./model";
import type { MapData } from "./model";

/** The numbers of the rules the measure needs; the caller takes them from the content, so that nothing here repeats a tunable. */
export interface GroundRules {
  /** How far groundwater reaches from river, floodplain and marsh. */
  readonly groundwaterDistance: number;
  readonly groundwaterTerrain: readonly string[];
  /** How far a well serves from its own edge. */
  readonly wellReach: number;
}

export interface FootprintAsk {
  readonly id: string;
  readonly w: number;
  readonly h: number;
  /** A resource or a terrain that must lie under the footprint or within `distance` tiles of it. */
  readonly site?: { readonly resources: readonly string[]; readonly terrain: readonly string[]; readonly distance: number };
}

export interface FootprintGround {
  readonly id: string;
  /** Positions on dry land that keep the site rule. */
  readonly positions: number;
  readonly level: number;
  /** The same among positions that begin over groundwater, where a well can be dug beside the house. */
  readonly overGroundwater: number;
  readonly levelOverGroundwater: number;
  /** The same among positions that some well could serve. */
  readonly servable: number;
  readonly levelServable: number;
}

export interface GroundReport {
  /** Dry land tiles over groundwater: where a well may be dug. */
  readonly wellTiles: number;
  readonly footprints: readonly FootprintGround[];
}

/** 1 for every tile within `distance` of a tile of the mask, diagonals as one. */
function spread(width: number, height: number, mask: Uint8Array, distance: number): Uint8Array {
  let from = mask;
  for (const [step, count, at] of [[1, width, "row"], [width, height, "column"]] as const) {
    const out = new Uint8Array(from.length);
    for (let i = 0; i < from.length; i++) {
      if (from[i] === 0) continue;
      const pos = at === "row" ? i % width : Math.floor(i / width);
      for (let d = Math.max(-distance, -pos); d <= Math.min(distance, count - 1 - pos); d++) out[i + d * step] = 1;
    }
    from = out;
  }
  return from;
}

export function measureGround(map: MapData, rules: GroundRules, asks: readonly FootprintAsk[]): GroundReport {
  const { width, height } = map;
  const tiles = width * height;
  const { terrain, height: heights, resource } = map.layers;
  const land = new Uint8Array(tiles);
  const wet = new Uint8Array(tiles);
  const landIndex = terrainIndex(map, "land");
  const wetIndices = rules.groundwaterTerrain.map((id) => map.terrainIds.indexOf(id));
  for (let i = 0; i < tiles; i++) {
    if (terrain[i] === landIndex) land[i] = 1;
    if (wetIndices.includes(terrain[i] as number)) wet[i] = 1;
  }
  const groundwater = spread(width, height, wet, rules.groundwaterDistance);
  const wells = new Uint8Array(tiles);
  let wellTiles = 0;
  for (let i = 0; i < tiles; i++) {
    if (land[i] === 1 && groundwater[i] === 1) {
      wells[i] = 1;
      wellTiles++;
    }
  }
  const served = spread(width, height, wells, rules.wellReach);

  const footprints = asks.map((ask): FootprintGround => {
    const { site } = ask;
    let near: Uint8Array | null = null;
    if (site !== undefined) {
      const wanted = new Uint8Array(tiles);
      const resources = site.resources.map((id) => map.resourceIds.indexOf(id) + 1).filter((value) => value > 0);
      const kinds = site.terrain.map((id) => map.terrainIds.indexOf(id));
      for (let i = 0; i < tiles; i++) if (resources.includes(resource[i] as number) || kinds.includes(terrain[i] as number)) wanted[i] = 1;
      near = spread(width, height, wanted, site.distance);
    }
    const count = { id: ask.id, positions: 0, level: 0, overGroundwater: 0, levelOverGroundwater: 0, servable: 0, levelServable: 0 };
    const tryAt = (x: number, y: number, w: number, h: number): void => {
      const first = heights[y * width + x] as number;
      let level = true;
      let over = false;
      let reached = false;
      let sited = near === null;
      for (let ty = y; ty < y + h; ty++) {
        for (let tx = x; tx < x + w; tx++) {
          const i = ty * width + tx;
          if (land[i] === 0) return;
          if (heights[i] !== first) level = false;
          if (groundwater[i] === 1) over = true;
          if (served[i] === 1) reached = true;
          if (near !== null && near[i] === 1) sited = true;
        }
      }
      if (!sited) return;
      const add = level ? 1 : 0;
      count.positions++;
      count.level += add;
      if (over) { count.overGroundwater++; count.levelOverGroundwater += add; }
      if (reached) { count.servable++; count.levelServable += add; }
    };
    for (let y = 0; y + ask.h <= height; y++) for (let x = 0; x + ask.w <= width; x++) tryAt(x, y, ask.w, ask.h);
    return count;
  });
  return { wellTiles, footprints };
}
