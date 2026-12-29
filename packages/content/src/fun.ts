// What is only there to amuse the player (data/fun.json, D_hippo_pen). For the picture only, so it is kept
// apart from ContentDb like the table of street life: `dataVersion` does not depend on it.

import raw from "../data/fun.json";
import { ContentError, asArray, asInt, asObject, rejectUnknownKeys, requireNote } from "./schema/validate";

export interface HippoPenDef {
  /** Tiles to a side. */
  readonly side: number;
  /** One for each animal, as a share of a full-grown one. */
  readonly sizes: readonly number[];
  /** Seconds. */
  readonly dance: number;
  readonly late: number;
  readonly rest: number;
  /** So many clicks during one unbroken dance make them sit down. */
  readonly tiredClicks: number;
}

export interface FunDef {
  readonly hippoPen: HippoPenDef;
}

/** The tool's id of the pen, and the start of its text keys. */
export const HIPPO_PEN = "hippo_pen";

export function compileFun(value: unknown): FunDef {
  const doc = asObject(value, "fun");
  requireNote(doc, "fun");
  rejectUnknownKeys(doc, "fun", ["_note", "hippoPen"]);
  const path = "fun.hippoPen";
  const pen = asObject(doc["hippoPen"], path);
  rejectUnknownKeys(pen, path, ["side", "sizes", "danceTenths", "lateTenths", "tiredClicks", "restTenths"]);
  const number = (key: string, low: number, high: number): number => asInt(pen[key], `${path}.${key}`, low, high);
  const sizes = asArray(pen["sizes"], `${path}.sizes`, 1).map((size, i) => asInt(size, `${path}.sizes[${String(i)}]`, 30, 120) / 100);
  // The places in the pen are laid out for three.
  if (sizes.length > 3) throw new ContentError(`${path}.sizes`, "the pen has places for three animals");
  return {
    hippoPen: {
      side: number("side", 3, 4), sizes, dance: number("danceTenths", 20, 200) / 10, late: number("lateTenths", 0, 10) / 10,
      rest: number("restTenths", 10, 200) / 10, tiredClicks: number("tiredClicks", 2, 50),
    },
  };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawFun: unknown = raw;

export function loadFun(): FunDef {
  return compileFun(raw);
}
