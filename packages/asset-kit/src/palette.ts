// The palette: the single colour source of the game (AST-M4).
//
// Every colour a mesh, the terrain, the water or the interface may use is one named slot in
// this file. Recipes reference slot names, never raw colours. The slot order is stable: a slot
// index is baked into built meshes (as a vertex colour and as a palette-texture coordinate),
// so new slots are appended and existing ones are never reordered or removed without a rebuild.
//
// How the starting values were chosen: from the words of PRD section 5.5 ("a painted clay
// model of a town on a table ... lit by one warm sun"). Base materials are warm and low in
// saturation so the brown town reads as one mass; nature colours are a step more saturated;
// the six accents are the most saturated colours in the set and are spaced around the hue
// circle so that a service category is told by hue alone. No image, game or existing palette
// was used as a reference. Values are provisional until the style guide v1 freeze (M1-02).

export type PaletteGroup = "base" | "nature" | "accent" | "utility" | "people";

export interface PaletteSlot {
  readonly name: string;
  /** sRGB colour, `#RRGGBB`. */
  readonly hex: string;
  readonly group: PaletteGroup;
  /** What the slot is for. */
  readonly use: string;
}

export const PALETTE_VERSION = 0;

export const PALETTE = [
  // Base: building materials.
  { name: "mud_brick_light", hex: "#DDBB8E", group: "base", use: "sunlit mud brick, bare mud roofs" },
  { name: "mud_brick_mid", hex: "#C49A6C", group: "base", use: "ordinary mud-brick walls" },
  { name: "mud_brick_dark", hex: "#9C7450", group: "base", use: "plinths, wall feet, old brick" },
  { name: "lime_wash", hex: "#F5EEDD", group: "base", use: "plastered walls of better houses and services" },
  { name: "lime_wash_shade", hex: "#E0D5BD", group: "base", use: "plastered roofs, parapets, worn plaster" },
  { name: "chalkstone_pale", hex: "#E6E3D6", group: "base", use: "pale chalkstone blocks, monuments" },
  { name: "chalkstone_shade", hex: "#C4C0B0", group: "base", use: "chalkstone in shade, quarry faces, rubble" },
  { name: "granite_pink", hex: "#BBA09C", group: "base", use: "grey-pink granite" },
  { name: "granite_dark", hex: "#8F7A78", group: "base", use: "granite bases and joints" },
  { name: "wood_warm", hex: "#AD7743", group: "base", use: "poles, beams, frames, doors" },
  { name: "wood_dark", hex: "#724C2B", group: "base", use: "old timber, scaffolds, hulls" },
  { name: "reed_dry", hex: "#D2BA6E", group: "base", use: "reed mats, thatch, baskets" },
  { name: "reed_dark", hex: "#A58F4C", group: "base", use: "reed bundles in shade, bindings" },
  { name: "linen_undyed", hex: "#EAE1C8", group: "base", use: "plain cloth, sacks, sails" },
  { name: "packed_earth", hex: "#BFA47C", group: "base", use: "yards, lot floors, dirt paths" },
  { name: "terracotta", hex: "#B9643E", group: "base", use: "fired pots, jars, painted house bands" },
  { name: "copper_metal", hex: "#C37D48", group: "base", use: "copper rings, tools, fittings" },
  { name: "gold_leaf", hex: "#E4B63F", group: "base", use: "worship trim (with accent_white)" },
  // Nature.
  { name: "river_clear", hex: "#55A8C8", group: "nature", use: "river at low water, wells, pools" },
  { name: "river_mid", hex: "#6497A0", group: "nature", use: "river as the flood rises" },
  { name: "river_silt", hex: "#8D8162", group: "nature", use: "flood water full of silt" },
  { name: "floodplain_green", hex: "#82A853", group: "nature", use: "floodplain grass, young crops" },
  { name: "crop_gold", hex: "#E2BF52", group: "nature", use: "ripe grain, stubble, sheaves" },
  { name: "dune_ochre", hex: "#E0BE7A", group: "nature", use: "dry upland ground" },
  { name: "rock_umber", hex: "#8E6E50", group: "nature", use: "rock outcrops, cliffs" },
  { name: "marsh_olive", hex: "#7E8549", group: "nature", use: "marsh, thicket" },
  { name: "palm_green", hex: "#518C47", group: "nature", use: "palm fronds, garden plants" },
  { name: "palm_green_dark", hex: "#3C6E3C", group: "nature", use: "fronds in shade, dense leaves" },
  { name: "reed_green", hex: "#9DB25C", group: "nature", use: "living reeds, flax, lentils" },
  { name: "soil_wet", hex: "#5D4838", group: "nature", use: "soil just left by the flood" },
  { name: "soil_dry", hex: "#AB8E68", group: "nature", use: "dried field soil, road dust" },
  { name: "blossom_pink", hex: "#D98A8A", group: "nature", use: "garden flowers" },
  // Accents: used sparingly and by meaning; the same colours mark lenses and icons in the interface.
  { name: "accent_turquoise", hex: "#30B7AA", group: "accent", use: "water services" },
  { name: "accent_saffron", hex: "#F2A530", group: "accent", use: "food" },
  { name: "accent_madder", hex: "#C4483E", group: "accent", use: "health and safety" },
  { name: "accent_indigo", hex: "#414F9E", group: "accent", use: "learning and leisure" },
  { name: "accent_white", hex: "#FCF9F1", group: "accent", use: "worship (with gold_leaf)" },
  { name: "accent_copper_green", hex: "#509D84", group: "accent", use: "trade and administration" },
  // Utility.
  { name: "opening_dark", hex: "#40342C", group: "utility", use: "door and window recesses, chimney mouths, jar mouths" },
  { name: "ember_glow", hex: "#F27C2C", group: "utility", use: "kiln and hearth fire" },
  // People: redder and darker than any wall or path, so that a person lifts off them.
  { name: "skin_tan", hex: "#B56C41", group: "people", use: "skin, the lighter of two tones" },
  { name: "skin_deep", hex: "#8C4C2E", group: "people", use: "skin, the deeper of two tones" },
  { name: "hair_dark", hex: "#2A1F1C", group: "people", use: "hair and eyes" },
  // Cloth of guests from far lands: colder than anything the valley wears or builds with, so that they lift off a crowd in linen.
  { name: "night_teal", hex: "#2A5A66", group: "people", use: "quilted coats of the Ilmeshta, the cloth on their animal" },
  { name: "felt_grey", hex: "#666E73", group: "people", use: "felt capes of the Berrolum" },
] as const satisfies readonly PaletteSlot[];

export type SlotName = (typeof PALETTE)[number]["name"];

const INDEX_BY_NAME: ReadonlyMap<string, number> = new Map(PALETTE.map((slot, i) => [slot.name, i]));

export function isSlotName(name: string): name is SlotName {
  return INDEX_BY_NAME.has(name);
}

/** Index of a named slot. Throws on an unknown name. */
export function slotIndex(name: string): number {
  const i = INDEX_BY_NAME.get(name);
  if (i === undefined) throw new Error(`Unknown palette slot "${name}"`);
  return i;
}

export function slotAt(index: number): PaletteSlot {
  const slot = PALETTE[index];
  if (slot === undefined) throw new Error(`Palette slot index ${index} is out of range`);
  return slot;
}

/** sRGB bytes of a slot. */
export function slotSrgb(index: number): readonly [number, number, number] {
  const hex = slotAt(index).hex;
  return [
    Number.parseInt(hex.slice(1, 3), 16),
    Number.parseInt(hex.slice(3, 5), 16),
    Number.parseInt(hex.slice(5, 7), 16),
  ];
}

/** sRGB byte (0..255) to linear light (0..1), rounded to 16 bits so the value is stable. */
export function srgbByteToLinear(byte: number): number {
  const c = byte / 255;
  const lin = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return Math.round(lin * 65535) / 65535;
}

export function linearToSrgbByte(lin: number): number {
  const c = Math.min(1, Math.max(0, lin));
  const s = c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(s * 255);
}

/** Linear-light colour of a slot: the value written to the glTF `COLOR_0` attribute. */
export function slotLinear(index: number): readonly [number, number, number] {
  const [r, g, b] = slotSrgb(index);
  return [srgbByteToLinear(r), srgbByteToLinear(g), srgbByteToLinear(b)];
}

// Palette texture layout: one square block of texels per slot, 8 blocks per row, in slot order
// from the top-left. 48 slots (the palette's upper limit) fit in 6 rows of a 32x32 texture.
export const PALETTE_TEXTURE = { size: 32, block: 4, columns: 8 } as const;

/** Texture coordinate (glTF convention: origin top-left) of the centre of a slot's block. */
export function paletteUv(index: number): readonly [number, number] {
  slotAt(index);
  const { size, block, columns } = PALETTE_TEXTURE;
  const col = index % columns;
  const row = Math.floor(index / columns);
  return [(col * block + block / 2) / size, (row * block + block / 2) / size];
}

/** RGBA8 pixels of the palette texture (unused blocks are opaque black). */
export function paletteTexturePixels(): Uint8Array {
  const { size, block, columns } = PALETTE_TEXTURE;
  const px = new Uint8Array(size * size * 4);
  for (let i = 3; i < px.length; i += 4) px[i] = 255;
  for (let s = 0; s < PALETTE.length; s++) {
    const [r, g, b] = slotSrgb(s);
    const x0 = (s % columns) * block;
    const y0 = Math.floor(s / columns) * block;
    for (let y = y0; y < y0 + block; y++) {
      for (let x = x0; x < x0 + block; x++) {
        const o = (y * size + x) * 4;
        px[o] = r;
        px[o + 1] = g;
        px[o + 2] = b;
      }
    }
  }
  return px;
}
