// The ground as those on the roads meet it (FR-ROAD-05, D_footbridge): the height field, with a bridge's tiles at the height of its planks instead
// of the river bed. Roads, the people on them and the ramps read this one, so a road beside a bridge climbs to it like to any higher road tile;
// the ground itself, the water and the pointer keep the field of the terrain.

import type { ContentDb } from "@rc/content";

import type { GroundField, LayerLike } from "./groundMath.js";

/** The planks lie so many height steps above the bed beside the bank, all along a bridge, however deep the river is in the middle. High enough for a trading boat at low water. */
export const DECK_LEVELS = 3;
/** The planks of assets/recipes/buildings/road_footbridge.json lie so many height steps above the foot of its piles. */
export const PILE_LEVELS = 4;

export interface Decks {
  readonly field: GroundField;
  /** Brings all bridges in line with the road layer. */
  refresh(road: LayerLike): void;
  /** The same ground as it would be with a road on some more tiles, for the preview: over water that can only be a bridge. */
  planned(terrain: LayerLike, tiles: readonly { readonly x: number; readonly y: number }[]): GroundField;
}

export function createDecks(ground: GroundField, content: ContentDb): Decks {
  const { width, height } = ground;
  const isBridge = content.roads.map((road) => road.bridge !== null);
  const water = new Set(content.roads.flatMap((road) => road.bridge?.over ?? []));
  const steps = Uint8Array.from(ground.steps);
  const field: GroundField = { ...ground, steps };
  /** The tiles that hold a bridge now, so that they can be given back. */
  let decked: number[] = [];

  /** Lays the planks over these tiles: tiles joined edge to edge are one bridge, and lie on the level of its highest bed. */
  const lay = (tiles: readonly number[], into: Uint8Array): void => {
    const open = new Set(tiles);
    for (const first of tiles) {
      if (!open.delete(first)) continue;
      const bridge = [first];
      let bed = 0;
      for (const tile of bridge) {
        bed = Math.max(bed, ground.steps[tile] ?? 0);
        const x = tile % width;
        for (const [next, there] of [[tile - 1, x > 0], [tile + 1, x + 1 < width], [tile - width, true], [tile + width, true]] as const) {
          if (there && open.delete(next)) bridge.push(next);
        }
      }
      for (const tile of bridge) into[tile] = bed + DECK_LEVELS;
    }
  };

  return {
    field,
    refresh(road) {
      if (water.size === 0) return;
      for (const tile of decked) steps[tile] = ground.steps[tile] ?? 0;
      decked = [];
      for (let t = 0; t < width * height; t++) if (isBridge[(road[t] ?? 0) - 1] === true) decked.push(t);
      lay(decked, steps);
    },
    planned(terrain, tiles) {
      const over = tiles.filter(({ x, y }) => x >= 0 && y >= 0 && x < width && y < height && water.has(terrain[y * width + x] ?? -1));
      if (over.length === 0) return field;
      const then = Uint8Array.from(steps);
      lay([...new Set([...decked, ...over.map(({ x, y }) => y * width + x)])], then);
      return { ...ground, steps: then };
    },
  };
}
