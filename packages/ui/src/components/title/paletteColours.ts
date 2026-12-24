// Palette colours for the code that draws the title's picture, and the numbers it is grown from. The one source is the theme
// (`theme.css`, whose slots are those of the style guide): a painter asks for a slot by name
// and mixes slots; no raw colour is written in the painters.

export type Rgb = readonly [number, number, number];

export type SlotName =
  | "opening-dark" | "soil-wet" | "lime-wash" | "river-clear" | "floodplain-green" | "blossom-pink" | "mud-brick-mid" | "mud-brick-dark" | "granite-pink"
  | "linen-undyed" | "wood-dark" | "river-mid" | "dune-ochre" | "marsh-olive" | "accent-saffron" | "river-silt" | "accent-indigo" | "ember-glow";

export type Colours = (name: SlotName) => Rgb;

/** Reads the slots from the page. A slot the page does not know (a test without styles) is mid grey. */
export function themeColours(element: Element): Colours {
  const style = getComputedStyle(element);
  const known = new Map<SlotName, Rgb>();
  return (name) => {
    const found = known.get(name);
    if (found !== undefined) return found;
    const hex = /^#([0-9a-f]{6})$/i.exec(style.getPropertyValue(`--rc-slot-${name}`).trim())?.[1];
    const value = hex === undefined ? 0x808080 : Number.parseInt(hex, 16);
    const rgb: Rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    known.set(name, rgb);
    return rgb;
  };
}

/** `share` of `b` in `a`. */
export function mix(a: Rgb, b: Rgb, share: number): Rgb {
  return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
}

/** The colour with its light turned down (under 1) or up. */
export function lit(colour: Rgb, light: number): Rgb {
  return [Math.min(255, colour[0] * light), Math.min(255, colour[1] * light), Math.min(255, colour[2] * light)];
}

export function css(colour: Rgb, alpha = 1): string {
  return `rgb(${colour[0].toFixed(0)} ${colour[1].toFixed(0)} ${colour[2].toFixed(0)} / ${alpha.toFixed(3)})`;
}

/** Linear light, 0 to 1, for the shaders. */
export function linear(colour: Rgb): [number, number, number] {
  const channel = (value: number): number => {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return [channel(colour[0]), channel(colour[1]), channel(colour[2])];
}

/** A small seeded generator: a picture is the same at every start. */
export function seeded(seed: number): () => number {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

function lattice(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0 to 1. */
export function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const top = lattice(ix, iy) + (lattice(ix + 1, iy) - lattice(ix, iy)) * sx;
  const low = lattice(ix, iy + 1) + (lattice(ix + 1, iy + 1) - lattice(ix, iy + 1)) * sx;
  return top + (low - top) * sy;
}

/** Noise in four octaves, 0 to 1. */
export function layered(x: number, y: number): number {
  return noise(x, y) * 0.53 + noise(x * 2.03 + 17, y * 2.03 + 5) * 0.27 + noise(x * 4.1 + 3, y * 4.1 + 29) * 0.13 + noise(x * 8.3 + 41, y * 8.3 + 11) * 0.07;
}

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

export function smooth(from: number, to: number, value: number): number {
  const t = clamp((value - from) / (to - from), 0, 1);
  return t * t * (3 - 2 * t);
}
