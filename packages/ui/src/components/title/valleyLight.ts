// The light and the views of the living valley, shared by its two ways of being drawn: with
// WebGL (`valleyScene.ts`) and without it (`paintedValley.ts`).

import { linear, lit, mix, type Colours } from "./paletteColours";
import type { PictureShape } from "./pictureSetting";
import { lookAt, multiply, normalise, orthographic, type Mat4, type Vec3 } from "./sceneMaths";
import type { ValleyHour } from "./valleyPlan";

/** Towards the sun as it is seen: just over the table lands, above the river's far bend. */
export const SUN: Vec3 = normalise([0.07, 0.046, -1]);
/** Where its light comes from on the things: further to the left and higher, so that walls and fronds that face the river catch it. */
export const LAMP: Vec3 = normalise([-0.62, 0.36, -0.7]);

export interface Shot {
  readonly eye: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

/**
 * Where the viewer stands for each shape of the window. The words keep to the left of a wide
 * window and to the top and the foot of a tall one; sun, river, boat and town share the rest.
 */
const SHOTS: Readonly<Record<PictureShape, Shot>> = {
  full: { eye: [-0.6, 5.0, 15.5], target: [0.9, 2.9, -10], fov: 0.62 },
  tall: { eye: [0.0, 4.5, 17], target: [2.2, 3.1, -10], fov: 0.86 },
  low: { eye: [-0.4, 4.6, 15.5], target: [0.4, 2.7, -10], fov: 0.46 },
};

export const shotFor = (shape: PictureShape): Shot => SHOTS[shape];

type Light = readonly [number, number, number];

export interface ValleyColours {
  readonly air: Readonly<Record<"uZenith" | "uUpper" | "uBlush" | "uGlow" | "uSunColour", Light>>;
  readonly ambient: Light;
  readonly bounce: Light;
  readonly land: Readonly<Record<"uSilt" | "uGrass" | "uGrassDark" | "uDune" | "uRock", Light>>;
  readonly opening: Light;
  readonly ember: Light;
  readonly deep: Light;
}

const times = (light: Light, by: number): Light => [light[0] * by, light[1] * by, light[2] * by];

export function valleyColours(colour: Colours, hour: ValleyHour = "morning"): ValleyColours {
  const morning = morningColours(colour);
  return hour === "morning" ? morning : { ...morning, ...eveningLight(colour), deep: times(morning.deep, 0.7) };
}

/** After sunset: the last red over the table lands, the rest is the blue of the coming night. */
function eveningLight(colour: Colours): Pick<ValleyColours, "air" | "ambient" | "bounce"> {
  return {
    air: {
      uZenith: linear(lit(mix(colour("accent-indigo"), colour("opening-dark"), 0.5), 0.62)),
      uUpper: linear(lit(mix(colour("accent-indigo"), colour("granite-pink"), 0.42), 0.72)),
      uBlush: linear(lit(mix(colour("blossom-pink"), colour("accent-indigo"), 0.46), 0.6)),
      uGlow: linear(lit(mix(colour("ember-glow"), colour("blossom-pink"), 0.5), 0.72)),
      uSunColour: times(linear(mix(colour("ember-glow"), colour("blossom-pink"), 0.3)), 0.2),
    },
    ambient: times(linear(mix(colour("accent-indigo"), colour("granite-pink"), 0.4)), 0.62),
    bounce: times(linear(mix(colour("mud-brick-dark"), colour("accent-indigo"), 0.5)), 0.36),
  };
}

function morningColours(colour: Colours): ValleyColours {
  return {
    air: {
      uZenith: linear(lit(mix(colour("accent-indigo"), colour("river-clear"), 0.42), 0.62)),
      uUpper: linear(mix(mix(colour("river-clear"), colour("accent-indigo"), 0.25), colour("blossom-pink"), 0.5)),
      uBlush: linear(mix(mix(colour("blossom-pink"), colour("accent-indigo"), 0.12), colour("accent-saffron"), 0.2)),
      uGlow: linear(mix(mix(colour("accent-saffron"), colour("blossom-pink"), 0.3), colour("lime-wash"), 0.4)),
      uSunColour: linear(mix(colour("accent-saffron"), colour("lime-wash"), 0.58)),
    },
    ambient: times(linear(mix(colour("accent-indigo"), colour("granite-pink"), 0.55)), 1.25),
    bounce: times(linear(lit(colour("mud-brick-dark"), 0.9)), 0.95),
    land: {
      uSilt: linear(lit(colour("soil-wet"), 0.9)),
      uGrass: linear(colour("floodplain-green")),
      uGrassDark: linear(lit(colour("marsh-olive"), 0.78)),
      uDune: linear(colour("dune-ochre")),
      uRock: linear(mix(colour("mud-brick-mid"), colour("granite-pink"), 0.35)),
    },
    opening: linear(colour("opening-dark")),
    ember: times(linear(mix(colour("ember-glow"), colour("accent-saffron"), 0.55)), 1.9),
    deep: linear(mix(colour("river-silt"), colour("river-mid"), 0.6)),
  };
}

/** From the world into the picture of the shadows. */
export function shadowMatrix(): Mat4 {
  const centre: Vec3 = [4, 0, -8];
  const view = lookAt([centre[0] + LAMP[0] * 60, centre[1] + LAMP[1] * 60, centre[2] + LAMP[2] * 60], centre);
  return multiply(orthographic(30, 17, 10, 110), view.matrix);
}
