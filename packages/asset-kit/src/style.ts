// Style constants: the numbers of docs/style-guide.md in one place, shared by the kit, the
// asset build, the asset lint, the contact sheet and (later) the renderer. The style guide
// explains each value; when one changes, change it here and in the guide together.

/**
 * `ground` holds flat one-tile pieces that join edge to edge and are repeated many times:
 * path pieces and field tiles. They have their own, smaller budget. `figures` holds static
 * walker figures (one mesh per role, carried props included, facing +Z). `goods` holds one small
 * model per good: the source of its icon, and a load to show on carts and in yards.
 */
export type AssetCategory = "buildings" | "props" | "monuments" | "ground" | "figures" | "goods";

export const ASSET_CATEGORIES: readonly AssetCategory[] = ["buildings", "props", "monuments", "ground", "figures", "goods"];

export const STYLE = {
  /** One tile is one world unit; glTF units are used unscaled. */
  tile: 1,
  /** One height level of the terrain: a ramp piece climbs exactly this much. */
  heightStep: 0.25,
  /** Height of one storey (already exaggerated by about a third). */
  storey: 0.8,
  doorHeight: 0.5,
  doorWidth: 0.3,
  /** Walker height: oversized against a storey so that people read from far away. */
  walkerHeight: 0.45,
  /** No feature thinner than this (1.4 screen pixels at the default zoom step). */
  minFeature: 0.04,
  /** Default wall batter: horizontal lean inwards per unit of height, on each side. */
  batter: 0.08,
  parapetHeight: 0.1,
  parapetThickness: 0.07,
  /** Every vertex position is snapped to this grid, which also makes builds reproducible. */
  grid: 1 / 1024,
} as const;

/** The only material a building, prop or monument mesh may reference (REN-M11, AST-X5). */
export const PALETTE_LIT_MATERIAL = "palette-lit";

/** The shared materials of the baseline renderer (REN-M11). */
export const SHARED_MATERIALS = ["palette-lit", "terrain", "water", "walker", "ghost"] as const;

/**
 * Light of the game and of the contact sheet (AST-M7): one sun, one hemispheric ambient.
 * Vectors point from the surface towards the light. Colours are linear-light multipliers.
 */
export const LIGHT = {
  sunDirection: [0.25, 0.8, 0.55],
  sunColour: [1.0, 0.95, 0.86],
  sunIntensity: 0.8,
  ambientSky: [0.4, 0.44, 0.52],
  ambientGround: [0.3, 0.26, 0.22],
} as const;

/** Camera of the game and of the contact sheet: orthographic, fixed tilt, four headings. */
export const CAMERA = {
  /** Angle between the view direction and the vertical, in degrees. */
  tiltFromVertical: 55,
  /** Default heading: the eye stands at +X +Z, so a building's front (+Z) and right side show. */
  headingDegrees: 45,
  /** Zoom steps in screen pixels per world unit (logical pixels), far to near. */
  zoomSteps: [16, 24, 36, 54, 81, 120],
  defaultZoomStep: 2,
} as const;

/**
 * Rendered icons (buildings, goods, figures): the game camera's direction, fitted to the square,
 * drawn as flat paper in three tones of each palette slot. No outline, no text, clear background.
 */
export const ICON = {
  /** Side of the square in pixels: 1x and 2x. */
  sizes: [64, 128],
  /** Clear margin on every side, as a share of the side. */
  margin: 0.06,
  /** Linear-light multipliers of the three tones: lit (the slot colour itself), half-lit, shaded. */
  tones: [1, 0.74, 0.52],
  /** A surface takes tone 0 or tone 1 when the style's light on it is at least this strong. */
  toneAbove: [0.9, 0.62],
} as const;

/** Code-drawn glyphs: one grid, one stroke width, round caps and joins. */
export const GLYPH = {
  /** Side of the design grid in units. */
  grid: 24,
  /** Stroke width in grid units. */
  stroke: 2,
  /** No shape comes closer to the edge of the grid than this. */
  margin: 2,
  /** Cell side of the atlases in pixels: 1x and 2x. */
  sizes: [24, 48],
  /** Glyphs per atlas row. */
  columns: 6,
} as const;

/** Detail-atlas texel density (AST-M6). Palette-only surfaces are exempt. */
export const TEXEL_DENSITY = { texelsPerUnit: 64, tolerance: 0.25, atlasSize: 1024 } as const;

/** Triangle budget of one mesh, by category and footprint (tiles). */
export function triangleBudget(category: AssetCategory, w: number, d: number): number {
  if (category === "monuments") return 8000;
  if (category === "props") return 200;
  if (category === "ground") return 160;
  if (category === "figures") return 500;
  if (category === "goods") return 120;
  const area = w * d;
  if (area <= 1) return 300;
  if (area <= 2) return 450;
  if (area <= 4) return 700;
  if (area <= 6) return 900;
  if (area <= 9) return 1200;
  return 1500;
}

/** Height limit of one mesh in world units, by category and footprint (tiles). */
export function heightLimit(category: AssetCategory, w: number, d: number): number {
  if (category === "monuments") return 12;
  if (category === "props") return 2.5;
  if (category === "ground") return 0.5;
  // A figure's body is `walkerHeight` tall; a carried pole or a load on the head may reach twice that.
  if (category === "figures") return 2 * STYLE.walkerHeight;
  if (category === "goods") return 0.6;
  return 1.2 + 0.6 * Math.max(w, d);
}

/** File size limit of one `.glb` in bytes, derived from its triangle budget. */
export function sizeLimitBytes(category: AssetCategory, w: number, d: number): number {
  return 4096 + 120 * triangleBudget(category, w, d);
}
