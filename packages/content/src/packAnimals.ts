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

export const PACK_LOADS = ["jars", "sacks", "pots", "lamps", "skins"] as const;
export type PackLoad = (typeof PACK_LOADS)[number];

/** The animals of a kind of walker, where they are no donkeys: the donkey's body in other measures, coats and blankets. */
export interface PackAnimalKind {
  /** Shares of a donkey: its size, and its breadth beside that. */
  readonly size: number;
  readonly breadth: number;
  /** Palette slots, as those of the donkeys. */
  readonly coats: readonly string[];
  readonly blankets: readonly string[];
}

export interface PackAnimalsDef {
  /** By walker kind: how many donkeys it leads. */
  readonly followers: Readonly<Record<string, number>>;
  /** By walker kind, for each of the followers: what the donkeys carry. */
  readonly loads: Readonly<Record<string, PackLoad>>;
  /** By walker kind: animals of their own; the others lead donkeys. */
  readonly animals: Readonly<Record<string, PackAnimalKind>>;
  /** Heights of an adult. */
  readonly first: number;
  readonly next: number;
  readonly turnSpread: number;
  /** Tiles. */
  readonly lane: number;
  readonly appear: number;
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
  rejectUnknownKeys(doc, PATH, ["_note", "followers", "loads", "animals", "first", "next", "laneTiles", "turnSpread", "appearTiles", "coats", "blankets", "yardCoat", "yardHeightTiles", "yards"]);
  const share = (key: string, low: number, high: number): number => asInt(doc[key], `${PATH}.${key}`, low, high) / 100;
  const slotsOf = (list: unknown, path: string): readonly string[] => asArray(list, path, 1).map((entry, i) => asId(entry, `${path}[${String(i)}]`));
  const slots = (key: string): readonly string[] => slotsOf(doc[key], `${PATH}.${key}`);
  const table = <T>(key: string, read: (entry: unknown, path: string) => T): Readonly<Record<string, T>> => {
    const entries = asObject(doc[key], `${PATH}.${key}`);
    return Object.fromEntries(Object.keys(entries).map((id) => [asId(id, `${PATH}.${key}`), read(entries[id], `${PATH}.${key}.${id}`)]));
  };
  const followers = table("followers", (entry, path) => asInt(entry, path, 1, 6));
  const loads = table("loads", (entry, path) => asEnum(entry, path, PACK_LOADS));
  if (Object.keys(followers).sort().join() !== Object.keys(loads).sort().join()) throw new ContentError(`${PATH}.loads`, "every kind with donkeys, and no other, says what they carry");
  const animals = table("animals", (entry, path) => {
    const kind = asObject(entry, path);
    rejectUnknownKeys(kind, path, ["size", "breadth", "coats", "blankets"]);
    return {
      size: asInt(kind["size"], `${path}.size`, 40, 160) / 100, breadth: asInt(kind["breadth"], `${path}.breadth`, 50, 200) / 100,
      coats: slotsOf(kind["coats"], `${path}.coats`), blankets: slotsOf(kind["blankets"], `${path}.blankets`),
    };
  });
  for (const id of Object.keys(animals)) if (followers[id] === undefined) throw new ContentError(`${PATH}.animals.${id}`, "a kind that leads no animal has none of its own");
  return {
    followers, loads, animals,
    first: share("first", 60, 400),
    next: share("next", 60, 400),
    turnSpread: share("turnSpread", 10, 200),
    lane: share("laneTiles", 0, 45),
    appear: share("appearTiles", 1, 200),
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
