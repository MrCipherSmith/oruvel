// The kit of parts: a registry of pure geometry functions, and the one way to call them.

import { finalize, type Geometry, type Soup } from "../geometry.js";
import { isSlotName, slotIndex, type SlotName } from "../palette.js";
import { makeRng } from "../rng.js";
import { hull } from "./boat.js";
import type { PartDef } from "./common.js";
import { cutBank, reedStack, reedStook, sweep, trough, wovenBasket, yoke } from "./crafts.js";
import { basket, figure, handCart, rod, sack, sheaf } from "./figure.js";
import { pathRamp, pathTile, ridgeRows, rock, rubble } from "./ground.js";
import { awning, frame, ridgeRoof, storageJar, toppledJar } from "./light.js";
import { batteredWall, block, blockStack, column, dome, doorway, flatRoof, ramp, ringWall, silo, stair, steppedBlock } from "./masonry.js";
import { palm, reedClump } from "./plants.js";
import { balance, cordRack, ladder, pavedTile, pennant } from "./town.js";

export type { ParamSpec, PartDef } from "./common.js";

const ALL: readonly PartDef[] = [
  block, batteredWall, flatRoof, doorway, awning, stair, storageJar, dome, column, palm, reedClump,
  steppedBlock, ramp, blockStack, ringWall, frame,
  pathTile, pathRamp, ridgeRows, rock, rubble, silo, ridgeRoof,
  figure, rod, basket, sack, sheaf, handCart,
  trough, sweep, yoke, reedStook, reedStack, wovenBasket, cutBank, toppledJar,
  ladder, cordRack, balance, pennant, pavedTile,
  hull,
];

export const PARTS: ReadonlyMap<string, PartDef> = new Map(ALL.map((def) => [def.name, def]));

export const PART_NAMES: readonly string[] = ALL.map((def) => def.name);

export function getPart(name: string): PartDef {
  const def = PARTS.get(name);
  if (def === undefined) throw new Error(`Unknown part "${name}". Known parts: ${PART_NAMES.join(", ")}`);
  return def;
}

/** Fills in defaults and checks names, ranges and whole-number params. Throws with the reason. */
export function resolveParams(def: PartDef, given: Readonly<Record<string, number>> = {}): Record<string, number> {
  for (const key of Object.keys(given)) {
    if (!Object.hasOwn(def.params, key)) {
      throw new Error(`Part "${def.name}" has no param "${key}". Params: ${Object.keys(def.params).join(", ")}`);
    }
  }
  const out: Record<string, number> = {};
  for (const [key, spec] of Object.entries(def.params)) {
    const value = given[key] ?? spec.def;
    if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Part "${def.name}" param "${key}" is not a number`);
    if (value < spec.min || value > spec.max) {
      throw new Error(`Part "${def.name}" param "${key}" = ${value} is outside ${spec.min}..${spec.max}`);
    }
    if (spec.int === true && !Number.isInteger(value)) throw new Error(`Part "${def.name}" param "${key}" must be a whole number`);
    out[key] = value;
  }
  return out;
}

/** Maps the part's colour roles to palette slot indices, with the recipe's choices applied. */
export function resolveSlots(
  def: PartDef,
  given: Readonly<Record<string, string>> = {},
  swap: Readonly<Record<string, string>> = {},
): Record<string, number> {
  for (const key of Object.keys(given)) {
    if (!Object.hasOwn(def.slots, key)) {
      throw new Error(`Part "${def.name}" has no colour role "${key}". Roles: ${Object.keys(def.slots).join(", ")}`);
    }
  }
  const out: Record<string, number> = {};
  for (const [role, fallback] of Object.entries(def.slots)) {
    const chosen: string = given[role] ?? fallback;
    if (!isSlotName(chosen)) throw new Error(`Part "${def.name}" role "${role}": "${chosen}" is not a palette slot`);
    const swapped: string = swap[chosen] ?? chosen;
    out[role] = slotIndex(swapped);
  }
  return out;
}

export interface PartCall {
  readonly params?: Readonly<Record<string, number>>;
  readonly slots?: Readonly<Record<string, SlotName>>;
  readonly seed?: number;
}

/** Builds one part as a triangle soup in its local frame. */
export function buildPart(name: string, call: PartCall = {}, swap: Readonly<Record<string, string>> = {}): Soup {
  const def = getPart(name);
  return def.build(resolveParams(def, call.params), resolveSlots(def, call.slots, swap), makeRng(call.seed ?? 1));
}

/** Builds one part as a finished mesh. */
export function partGeometry(name: string, call: PartCall = {}): Geometry {
  return finalize(buildPart(name, call));
}
