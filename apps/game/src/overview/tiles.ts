// The overview's picture of the valley, one pixel per tile: ground, water, roads, buildings,
// and over them the layer that is shown (D_desktop_controls). Pure: numbers in, bytes out; the
// canvas only turns and enlarges the result (`draw.ts`). The colours are the palette's, those
// the town has on the ground, so that the overview is read without a legend.

import { slotSrgb, slotIndex, type SlotName } from "@rc/asset-kit";
import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";

import type { LayerPicture } from "./layers";

type Colour = readonly [number, number, number];
const colour = (name: SlotName): Colour => slotSrgb(slotIndex(name));
const mix = (a: Colour, b: Colour, share: number): Colour => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];

const GROUND: Readonly<Record<string, Colour>> = {
  land: mix(colour("dune_ochre"), colour("lime_wash_shade"), 0.3),
  floodplain: colour("floodplain_green"),
  river: colour("river_clear"),
  rock: colour("rock_umber"),
  dune: colour("dune_ochre"),
  marsh: colour("marsh_olive"),
};
const UNKNOWN = colour("soil_dry");
const FLOODED = colour("river_mid");
const ROAD = colour("wood_dark");
const HOUSE = colour("terracotta");
const PLOT = colour("palm_green_dark");
const OTHER = colour("accent_white");
const RUBBLE = colour("opening_dark");
const PALE = colour("lime_wash_shade");

const hexColour = (hex: string): Colour => [Number.parseInt(hex.slice(1, 3), 16), Number.parseInt(hex.slice(3, 5), 16), Number.parseInt(hex.slice(5, 7), 16)];

/** What a layer, or the way of a good, puts over the valley. */
export type ShownPicture = Pick<LayerPicture, "steps" | "plates"> & { readonly tiles: ArrayLike<number> };

/**
 * Writes the picture into `out`, RGBA, a pixel per tile, row by row. While a layer is shown the
 * ground fades by `greyPercent` towards pale plaster; buildings the layer says nothing of fade too.
 */
export function paintTiles(view: SimView, content: ContentDb, layer: ShownPicture | null, greyPercent: number, out: Uint8ClampedArray): void {
  const { width, height, layers } = view.grid;
  const { buildings } = view;
  const terrain = content.terrain.map((kind) => GROUND[kind.id] ?? UNKNOWN);
  const river = content.terrain.findIndex((kind) => kind.id === "river");
  const grey = greyPercent / 100;
  const washes = layer === null ? [] : layer.steps.map((step) => hexColour(step.colour));
  const plates = new Map<number, Colour>();
  if (layer !== null) for (const plate of layer.plates) plates.set(plate.building, hexColour(plate.colour));
  const put = (tile: number, [r, g, b]: Colour): void => {
    out[tile * 4] = r;
    out[tile * 4 + 1] = g;
    out[tile * 4 + 2] = b;
    out[tile * 4 + 3] = 255;
  };
  for (let tile = 0; tile < width * height; tile++) {
    const occupant = layers.occupant[tile] ?? -1;
    const wash = washes[(layer?.tiles[tile] ?? 0) - 1];
    const kindOfGround = layers.terrain[tile] ?? 0;
    const water = kindOfGround === river || (layers.flood[tile] ?? 0) > 0;
    const isRoad = (layers.road[tile] ?? 0) > 0;
    let now: Colour = isRoad ? ROAD : water && kindOfGround !== river ? FLOODED : (terrain[kindOfGround] ?? UNKNOWN);
    // The river keeps its colour under a layer: it is what a player finds the place by.
    if (layer !== null && !(water && kindOfGround === river)) now = mix(now, PALE, isRoad ? grey / 2 : grey);
    if (wash !== undefined && !isRoad) now = mix(now, wash, 0.8);
    if (occupant >= 0) {
      const slot = buildings.slotOf(occupant);
      const kind = content.buildings[buildings.kind[slot] ?? -1];
      const plate = plates.get(occupant);
      if (plate !== undefined) now = plate;
      else {
        const plain = buildings.ruin[slot] === RUIN_RUBBLE ? RUBBLE : kind?.role === "house" ? HOUSE : kind !== undefined && kind.plot !== null ? PLOT : OTHER;
        if (layer === null) now = plain;
        else if (kind?.plot === null) now = mix(plain, PALE, grey);
      }
    }
    put(tile, now);
  }
}

/** The middles of the buildings that burn now, in map coordinates: a pixel would not be found, so they are drawn as marks. */
export function firesOf(view: SimView): { x: number; y: number }[] {
  const { buildings } = view;
  const fires: { x: number; y: number }[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || (buildings.burnDays[slot] ?? 0) <= 0) continue;
    fires.push({ x: (buildings.x[slot] ?? 0) + ((buildings.w[slot] ?? 1) - 1) / 2, y: (buildings.y[slot] ?? 0) + ((buildings.h[slot] ?? 1) - 1) / 2 });
  }
  return fires;
}
