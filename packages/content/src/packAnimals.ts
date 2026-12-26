// The pack donkeys of the game view (data/pack-animals.json). For the picture only, so it is kept
// apart from ContentDb like the table of figures: `dataVersion` does not depend on it.
//
// Colours are names of palette slots; this package does not know the palette, so the renderer's
// tests check them.

import raw from "../data/pack-animals.json";
import { ContentError, asArray, asEnum, asId, asInt, asObject, rejectUnknownKeys, requireNote } from "./schema/validate";

/** Where a donkey stands in the frame of a building's model, in tiles from the middle of the footprint. */
export interface PackYard {
  readonly right: number;
  readonly front: number;
  readonly lift: number;
  /** Quarter turns of its nose from the building's front, clockwise from above. */
  readonly look: number;
}

export const PACK_LOADS = ["jars", "sacks", "pots"] as const;
export type PackLoad = (typeof PACK_LOADS)[number];
/** What else goes behind a walker, each a body of its own (render-babylon, `figure/guestBeasts.ts`): the woolly animal with lamps, a goat with skins of water, a cart of saplings. */
export const PACK_BODIES = ["woolly", "goat", "seedCart"] as const;
export type PackBody = (typeof PACK_BODIES)[number];

/** What goes behind a kind of walker, where it is no donkey. */
export interface PackAnimalKind {
  readonly body: PackBody;
  /** One for each that follows, starting over when there are more: its size as a share of the body's own. */
  readonly sizes: readonly number[];
  /** So many at the end of the file carry nothing. */
  readonly free: number;
  /** As `first` and `next` of the donkeys. */
  readonly first: number;
  readonly next: number;
  /** Palette slots, as those of the donkeys. */
  readonly coats: readonly string[];
  readonly blankets: readonly string[];
}

export interface PackAnimalsDef {
  /** By walker kind: how many donkeys it leads. */
  readonly followers: Readonly<Record<string, number>>;
  /** By walker kind, for those who lead donkeys: what they carry. */
  readonly loads: Readonly<Record<string, PackLoad>>;
  /** By walker kind: whoever has something else behind them than donkeys. */
  readonly animals: Readonly<Record<string, PackAnimalKind>>;
  /** Heights of an adult. */
  readonly first: number;
  readonly next: number;
  readonly turnSpread: number;
  /** Tiles. */
  readonly lane: number;
  readonly appear: number;
  /** Half the width of the strip townspeople keep clear about guests who stand. */
  readonly room: number;
  readonly yardHeight: number;
  /** Palette slots. */
  readonly coats: readonly string[];
  readonly blankets: readonly string[];
  readonly yardCoat: string;
  /** By building id. */
  readonly yards: Readonly<Record<string, PackYard>>;
}

const PATH = "pack-animals";

export function compilePackAnimals(value: unknown): PackAnimalsDef {
  const doc = asObject(value, PATH);
  requireNote(doc, PATH);
  rejectUnknownKeys(doc, PATH, ["_note", "followers", "loads", "animals", "first", "next", "laneTiles", "turnSpread", "appearTiles", "roomTiles", "coats", "blankets", "yardCoat", "yardHeightTiles", "yards"]);
  const share = (key: string, low: number, high: number): number => asInt(doc[key], `${PATH}.${key}`, low, high) / 100;
  const slotsOf = (list: unknown, path: string): readonly string[] => asArray(list, path, 1).map((entry, i) => asId(entry, `${path}[${String(i)}]`));
  const slots = (key: string): readonly string[] => slotsOf(doc[key], `${PATH}.${key}`);
  const table = <T>(key: string, read: (entry: unknown, path: string) => T): Readonly<Record<string, T>> => {
    const entries = asObject(doc[key], `${PATH}.${key}`);
    return Object.fromEntries(Object.keys(entries).map((id) => [asId(id, `${PATH}.${key}`), read(entries[id], `${PATH}.${key}.${id}`)]));
  };
  const followers = table("followers", (entry, path) => asInt(entry, path, 1, 6));
  const loads = table("loads", (entry, path) => asEnum(entry, path, PACK_LOADS));
  const animals = table("animals", (entry, path): PackAnimalKind => {
    const kind = asObject(entry, path);
    rejectUnknownKeys(kind, path, ["body", "sizes", "free", "first", "next", "coats", "blankets"]);
    return {
      body: asEnum(kind["body"], `${path}.body`, PACK_BODIES),
      sizes: asArray(kind["sizes"], `${path}.sizes`, 1).map((size, i) => asInt(size, `${path}.sizes[${String(i)}]`, 40, 160) / 100),
      free: kind["free"] === undefined ? 0 : asInt(kind["free"], `${path}.free`, 0, 6),
      first: asInt(kind["first"], `${path}.first`, 40, 400) / 100, next: asInt(kind["next"], `${path}.next`, 40, 400) / 100,
      coats: slotsOf(kind["coats"], `${path}.coats`), blankets: slotsOf(kind["blankets"], `${path}.blankets`),
    };
  });
  for (const id of Object.keys(animals)) if (followers[id] === undefined) throw new ContentError(`${PATH}.animals.${id}`, "a kind that leads nothing has no animals of its own");
  if (Object.keys(followers).sort().join() !== [...Object.keys(loads), ...Object.keys(animals)].sort().join()) throw new ContentError(`${PATH}.loads`, "every kind that leads donkeys, and no other, says what they carry");
  return {
    followers, loads, animals,
    first: share("first", 60, 400),
    next: share("next", 60, 400),
    turnSpread: share("turnSpread", 10, 200),
    lane: share("laneTiles", 0, 45),
    appear: share("appearTiles", 1, 200),
    room: share("roomTiles", 10, 150),
    yardHeight: share("yardHeightTiles", 20, 200),
    coats: slots("coats"),
    blankets: slots("blankets"),
    yardCoat: asId(doc["yardCoat"], `${PATH}.yardCoat`),
    yards: table("yards", (entry, path) => {
      const yard = asObject(entry, path);
      rejectUnknownKeys(yard, path, ["right", "front", "lift", "look"]);
      const at = (key: string, low: number): number => asInt(yard[key], `${path}.${key}`, low, 400) / 100;
      return { right: at("right", -400), front: at("front", -400), lift: at("lift", 0), look: asInt(yard["look"], `${path}.look`, 0, 3) };
    }),
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawPackAnimals: unknown = raw;

export function loadPackAnimals(): PackAnimalsDef {
  return compilePackAnimals(raw);
}
