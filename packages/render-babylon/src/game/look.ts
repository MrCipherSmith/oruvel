// Colours and light of the game view, all taken from the palette and the light of the style
// guide (`@rc/asset-kit`: PALETTE, LIGHT), which are the game's single colour source (AST-M4).
// Values are sRGB 0..1 and are written to the screen without a colour-space step, as the kit
// reader delivers vertex colours.

import { LIGHT, slotAt, slotIndex, slotSrgb, type SlotName } from "@rc/asset-kit";

export type Rgb = readonly [number, number, number];

export function slotColor(name: SlotName): Rgb {
  const [r, g, b] = slotSrgb(slotIndex(name));
  return [r / 255, g / 255, b / 255];
}

export function slotHex(name: SlotName): string {
  return slotAt(slotIndex(name)).hex.toLowerCase();
}

export function mixColor(a: Rgb, b: Rgb, share: number): Rgb {
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
}

export interface GameLook {
  /** Unit vector from a surface towards the sun, in the view's frame (x east, y up, z north). */
  readonly sunToward: Rgb;
  readonly sunColor: Rgb;
  readonly skyColor: Rgb;
  readonly groundColor: Rgb;
  readonly clear: Rgb;
  /** Ground colour per terrain id; `fallbackTerrain` for an id that is not listed. */
  readonly terrain: Readonly<Record<string, Rgb>>;
  readonly fallbackTerrain: Rgb;
  readonly silt: Rgb;
  readonly wetGround: Rgb;
  readonly highlightOk: Rgb;
  readonly highlightBlocked: Rgb;
  /** Allowed with a warning: the footprint of a building that will stand without its road. */
  readonly highlightWarned: Rgb;
  /** The dark band at the foot of a terrace while something that needs level ground is in hand. */
  readonly levelLine: Rgb;
  /** The wash on the ground a water source serves. */
  readonly reach: Rgb;
  readonly waterShallow: Rgb;
  readonly waterDeep: Rgb;
  /** The river as the flood rises, and the silt it carries at the peak. */
  readonly waterFlood: Rgb;
  readonly waterSilt: Rgb;
  readonly waterFoam: Rgb;
  readonly ghostOk: Rgb;
  readonly ghostBlocked: Rgb;
  readonly ghostWarned: Rgb;
  /** What a clearing would remove: its tint and outline, and the light line inside the outline. */
  readonly demolish: Rgb;
  readonly demolishEdge: Rgb;
  readonly fallbackBox: Rgb;
  /** Two "#rrggbb" colours of the stand-in for decor without a model. */
  readonly propStandIn: readonly [string, string];
}

const sunScale = LIGHT.sunIntensity;

export const GAME_LOOK: GameLook = {
  // The style guide gives the sun in the kit's frame (+z is the front); the view's north is -z.
  sunToward: [LIGHT.sunDirection[0], LIGHT.sunDirection[1], -LIGHT.sunDirection[2]],
  sunColor: [LIGHT.sunColour[0] * sunScale, LIGHT.sunColour[1] * sunScale, LIGHT.sunColour[2] * sunScale],
  skyColor: LIGHT.ambientSky,
  groundColor: LIGHT.ambientGround,
  clear: mixColor(slotColor("soil_wet"), [0.1, 0.09, 0.08], 0.55),
  terrain: {
    land: mixColor(slotColor("dune_ochre"), slotColor("lime_wash_shade"), 0.3),
    floodplain: slotColor("floodplain_green"),
    river: mixColor(slotColor("soil_dry"), slotColor("river_mid"), 0.45),
    rock: slotColor("rock_umber"),
    dune: mixColor(slotColor("dune_ochre"), slotColor("crop_gold"), 0.3),
    marsh: slotColor("marsh_olive"),
  },
  fallbackTerrain: slotColor("blossom_pink"),
  // Fertile ground: the dark of fresh silt with the green of what grows on it.
  silt: mixColor(slotColor("soil_wet"), slotColor("palm_green_dark"), 0.55),
  wetGround: slotColor("soil_wet"),
  highlightOk: slotColor("accent_white"),
  highlightBlocked: slotColor("accent_madder"),
  highlightWarned: slotColor("accent_saffron"),
  levelLine: slotColor("opening_dark"),
  reach: slotColor("accent_turquoise"),
  waterShallow: slotColor("river_clear"),
  waterDeep: mixColor(slotColor("river_clear"), slotColor("accent_indigo"), 0.45),
  waterFlood: slotColor("river_mid"),
  waterSilt: slotColor("river_silt"),
  waterFoam: slotColor("accent_white"),
  ghostOk: mixColor(slotColor("accent_white"), slotColor("accent_turquoise"), 0.3),
  ghostBlocked: slotColor("accent_madder"),
  ghostWarned: mixColor(slotColor("accent_white"), slotColor("accent_saffron"), 0.7),
  demolish: slotColor("accent_madder"),
  demolishEdge: slotColor("accent_white"),
  fallbackBox: slotColor("blossom_pink"),
  propStandIn: [slotHex("palm_green_dark"), slotHex("marsh_olive")],
};
