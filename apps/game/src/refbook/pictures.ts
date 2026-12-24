// The Almanac's pictures: the icons the asset build renders of the game's own models
// (`assets/built/icons/`, published under `kit/icons/`). The index says which icon stands for
// a building, a piece of ground, a good or a figure; nothing is drawn for the book alone.
//
// An id may name a variant:
//   "house_lot#2"   the house kind at its second housing step (`house_lot_tier2`)
//   "rubble:2x2"    the rubble of a footprint (`rubble_2x2`)
// A thing the kit has no icon for gives null, and the entry shows the book's own sign.

import type { PictureOf } from "./book";

interface IconIndex {
  readonly sizes: readonly number[];
  readonly file: string;
  readonly categories: Readonly<Record<string, Readonly<Record<string, { readonly icon: string; readonly all: readonly string[] }>>>>;
}

function isIndex(value: unknown): value is IconIndex {
  if (typeof value !== "object" || value === null) return false;
  const index = value as Partial<IconIndex>;
  return typeof index.file === "string" && Array.isArray(index.sizes) && typeof index.categories === "object" && index.categories !== null;
}

/** The size the book shows: the larger of the kit's two, at half its pixels on the page. */
const WANTED_SIZE = 128;

export function picturesFrom(index: unknown, base: string): PictureOf {
  if (!isIndex(index) || !index.sizes.includes(WANTED_SIZE)) return () => null;
  const address = (category: string, icon: string): string =>
    base + index.file.replace("{category}", category).replace("{size}", String(WANTED_SIZE)).replace("{name}", icon);
  return (category, id) => {
    const kinds = index.categories[category];
    if (kinds === undefined) return null;
    const rubble = /^rubble:(\d+x\d+)$/.exec(id);
    if (rubble !== null) {
      const entry = Object.hasOwn(kinds, `rubble_${rubble[1] ?? ""}`) ? kinds[`rubble_${rubble[1] ?? ""}`] : undefined;
      return entry === undefined ? null : address(category, entry.icon);
    }
    const [kind, step] = id.split("#");
    const entry = kind !== undefined && Object.hasOwn(kinds, kind) ? kinds[kind] : undefined;
    if (entry === undefined || kind === undefined) return null;
    if (step === undefined) return address(category, entry.icon);
    const variant = `${kind}_tier${step}`;
    return address(category, entry.all.includes(variant) ? variant : entry.icon);
  };
}

/** Reads the kit's icon index. A kit without one (no asset build) leaves the book without pictures. */
export async function loadPictures(base: string): Promise<PictureOf> {
  try {
    const response = await fetch(`${base}index.json`);
    return response.ok ? picturesFrom(await response.json(), base) : () => null;
  } catch {
    return () => null;
  }
}
