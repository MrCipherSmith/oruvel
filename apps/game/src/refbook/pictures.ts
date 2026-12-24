// The Almanac's pictures, both kinds made by the asset build from the game's own models:
//   - the icons of buildings, ground and goods (`assets/built/icons/`, published under `kit/icons/`),
//     whose index says which icon stands for a kind;
//   - the portraits of people (`assets/built/portraits/`, under `kit/portraits/`), drawn from the
//     people of the map: category "people", by the portrait's name (a walker kind has its own).
//
// The id of an icon may name a variant:
//   "house_lot#2"       the house kind at its second housing step (`house_lot_tier2`)
//   "flood_plot@ripe"   any other variant by its name (`flood_plot_ripe`)
//   "rubble:2x2"        the rubble of a footprint (`rubble_2x2`)
// A variant the kit does not have gives the picture of its kind. A thing the kit has no picture
// for gives null, and the entry shows its sign.

import type { PictureOf } from "./book";

interface IconIndex {
  readonly sizes: readonly number[];
  readonly file: string;
  readonly categories: Readonly<Record<string, Readonly<Record<string, { readonly icon: string; readonly all: readonly string[] }>>>>;
}

interface PortraitIndex {
  readonly file: string;
  readonly names: readonly string[];
}

function isIconIndex(value: unknown): value is IconIndex {
  if (typeof value !== "object" || value === null) return false;
  const index = value as Partial<IconIndex>;
  return typeof index.file === "string" && Array.isArray(index.sizes) && typeof index.categories === "object" && index.categories !== null;
}

function isPortraitIndex(value: unknown): value is PortraitIndex {
  if (typeof value !== "object" || value === null) return false;
  const index = value as Partial<PortraitIndex>;
  return typeof index.file === "string" && Array.isArray(index.names);
}

/** The size of icon the book shows: the larger of the kit's two, at half its pixels on the page. */
const WANTED_SIZE = 128;

/** The pictures by the kit's two indexes, each null when the kit has none; `base` is the address of the kit. */
export function picturesFrom(icons: unknown, portraits: unknown, base: string): PictureOf {
  const people = isPortraitIndex(portraits) ? portraits : null;
  const kit = isIconIndex(icons) && icons.sizes.includes(WANTED_SIZE) ? icons : null;
  return (category, id) => {
    if (category === "people") return people !== null && people.names.includes(id) ? `${base}portraits/${people.file.replace("{name}", id)}` : null;
    const kinds = kit?.categories[category];
    if (kit === null || kinds === undefined) return null;
    const [kind = "", variant] = id.startsWith("rubble:") ? [id.replace(":", "_")] : id.replace("#", "@tier").split("@");
    const entry = Object.hasOwn(kinds, kind) ? kinds[kind] : undefined;
    if (entry === undefined) return null;
    const wanted = `${kind}_${variant ?? ""}`;
    return `${base}icons/${kit.file.replace("{category}", category).replace("{size}", String(WANTED_SIZE)).replace("{name}", variant !== undefined && entry.all.includes(wanted) ? wanted : entry.icon)}`;
  };
}

async function indexAt(address: string): Promise<unknown> {
  try {
    const response = await fetch(address);
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

/** Reads the kit's indexes. A kit without them (no asset build) leaves the book without pictures. */
export async function loadPictures(base: string): Promise<PictureOf> {
  const [icons, portraits] = await Promise.all([indexAt(`${base}icons/index.json`), indexAt(`${base}portraits/index.json`)]);
  return picturesFrom(icons, portraits, base);
}
