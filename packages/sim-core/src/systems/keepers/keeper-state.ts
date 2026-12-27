// What a town keeps of its Keepers (PRD 7.7; decision D_keepers; docs/planning/keepers.md, 6), with everything
// that keeps it: how it starts, how it is saved, read back and hashed (docs/state-field-checklist.md). It is one
// section of the state and of the save document (`systems.keepers`): one row for every Keeper who has arrived.
//
// THE NUMBERS OF A ROW are saved with a list of their names. A name a save does not have reads as 0, so 0 must always be the
// value of a town that never heard of the number; a name this build does not have is refused unless it is 0.
// So a later rule of the Keepers can bring a number of its own without a new save version. That is why some of them are
// kept the other way round ("gathering switched off") or one higher ("the day plus one").
//
// THE HASH of a town without Keepers holds nothing of this section, so that such a town keeps every hash it had.
import { MOST_CORDS } from "@rc/content";
import type { ContentDb, MissionDef } from "@rc/content";
import { SimLoadError } from "../../kernel/errors";
import { hashInt } from "../../kernel/hash";

/**
 * `bond`: cords tied, 0 (silent) to MOST_CORDS. `served` and `all`: residents a shrine-keeper has reached, and all
 * residents, added up over the months of the Keeper that have ended this year. `servedLast` and
 * `allLast`: the same of the Keeper's last whole time; both 0 before there was one.
 * `shrineDay`: the day the town's first shrine of the Keeper was built, plus one; 0 before a month turned with one.
 * `asked`: days of answer held in this town. `amount`: units of the offering, 0 until the notice fixes them.
 * `gatherOff`: 1 while the steward has switched the gathering off. `feasted`: 1 when a feast of the Keeper was held
 * since the last day of answer. `answers`: what was answered with yes on the last day, ANSWER_TENDED and the others added up.
 *
 * Of the feast (feast.ts): `feastStage`: one of the FEAST_ codes. `feastDay`: the day on which that stage ends, plus one; 0 for a stage
 * that ends with the way. `feastWalker`: id of the procession plus one. `feastPlace`: the tile it goes to or stands on, plus one.
 * `heldDay` and `heldBefore`: the days of the Keeper's last feast and of the one before, plus one.
 * `feastRings` and `feastRingsLast`: rings paid for its feasts this calendar year and in the one before.
 */
export const KEEPER_NUMBERS = ["bond", "served", "all", "servedLast", "allLast", "shrineDay", "asked", "amount", "gatherOff", "feasted", "answers",
  "feastStage", "feastDay", "feastWalker", "feastPlace", "heldDay", "heldBefore", "feastRings", "feastRingsLast"] as const;
/** The numbers up to this one are hashed in every town with Keepers; the later ones only when they are not 0, so that a town that never held a feast keeps its hash. */
const HASHED_ALWAYS = KEEPER_NUMBERS.indexOf("answers") + 1;
type KeeperNumber = (typeof KEEPER_NUMBERS)[number];

export type KeeperRow = Record<KeeperNumber, number> & {
  /** Index into `content.keepers.keepers`. */
  keeper: number;
};

/** The stages of a feast. */
export const FEAST_NONE = 0;
export const FEAST_PREPARING = 1;
export const FEAST_WALKING = 2;
export const FEAST_STANDING = 3;
export const FEAST_HOMEWARD = 4;

export const ANSWER_TENDED = 1;
export const ANSWER_OFFERED = 2;
export const ANSWER_FEASTED = 4;
const ALL_ANSWERS = ANSWER_TENDED + ANSWER_OFFERED + ANSWER_FEASTED;

const emptyRow = (keeper: number): KeeperRow =>
  ({
    keeper, bond: 0, served: 0, all: 0, servedLast: 0, allLast: 0, shrineDay: 0, asked: 0, amount: 0, gatherOff: 0, feasted: 0, answers: 0,
    feastStage: 0, feastDay: 0, feastWalker: 0, feastPlace: 0, heldDay: 0, heldBefore: 0, feastRings: 0, feastRingsLast: 0,
  });

export interface SavedKeepers {
  /** What the numbers of every row stand for, in their order. */
  names: string[];
  rows: { id: string; numbers: Int32Array }[];
}

/** The Keepers who have arrived, by the mission's block `keepers`. A town without a mission has none. */
export function readKeepers(content: ContentDb, mission: MissionDef): KeeperRow[] {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly keepers?: readonly number[] };
  if (spec.keepers === undefined || typeof spec.startFunds !== "number") return [];
  const def = content.keepers;
  return spec.keepers.map((keeper) => {
    if (def?.keepers[keeper] === undefined) throw new SimLoadError("load.badShape", "mission keepers");
    return { ...emptyRow(keeper), bond: def.bondStart };
  });
}

export function encodeKeepers(content: ContentDb, rows: readonly KeeperRow[]): SavedKeepers {
  return {
    names: [...KEEPER_NUMBERS],
    rows: rows.map((row) => ({ id: content.keepers?.keepers[row.keeper]?.id ?? "", numbers: Int32Array.from(KEEPER_NUMBERS, (name) => row[name]) })),
  };
}

export function decodeKeepers(given: unknown, content: ContentDb): KeeperRow[] {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.keepers${what}`); };
  const { names, rows: saved } = (given ?? {}) as { readonly names?: unknown; readonly rows?: unknown };
  if (!Array.isArray(names) || !Array.isArray(saved)) return bad("");
  const table = content.keepers?.keepers ?? [];
  const rows: KeeperRow[] = [];
  for (const entry of saved as unknown[]) {
    const { id, numbers } = (entry ?? {}) as { readonly id?: unknown; readonly numbers?: unknown };
    const keeper = table.findIndex((k) => k.id === id);
    if (keeper < 0) throw new SimLoadError("load.unknownContentId", `Keeper "${String(id)}"`);
    if (rows.some((row) => row.keeper === keeper)) throw new SimLoadError("load.inconsistent", "a Keeper stands twice in the save");
    if (!(numbers instanceof Int32Array) || numbers.length !== names.length) return bad(".numbers");
    const row = emptyRow(keeper);
    for (let i = 0; i < names.length; i++) {
      const value = numbers[i] as number;
      const name = names[i] as KeeperNumber;
      if (value < 0) return bad(`.${String(name)}`);
      if (KEEPER_NUMBERS.includes(name)) row[name] = value;
      else if (value !== 0) throw new SimLoadError("load.unknownContentId", `number "${String(name)}" of a Keeper`);
    }
    const flags = row.gatherOff <= 1 && row.feasted <= 1 && row.answers <= ALL_ANSWERS && (row.answers === 0 || row.asked > 0);
    if (!flags || row.bond > MOST_CORDS || row.served > row.all || row.servedLast > row.allLast) throw new SimLoadError("load.inconsistent", "the numbers of a Keeper do not fit one another");
    const under = row.feastStage === FEAST_WALKING || row.feastStage === FEAST_STANDING || row.feastStage === FEAST_HOMEWARD;
    const timed = row.feastStage === FEAST_PREPARING || row.feastStage === FEAST_STANDING;
    if (row.feastStage > FEAST_HOMEWARD || (row.feastWalker > 0) !== under || (row.feastDay > 0) !== timed || row.heldBefore > row.heldDay) throw new SimLoadError("load.inconsistent", "the feast of a Keeper does not fit itself");
    rows.push(row);
  }
  if (rows.filter(({ feastStage }) => feastStage !== FEAST_NONE).length > 1) throw new SimLoadError("load.inconsistent", "two feasts at once");
  return rows;
}

/** First tick of a calendar year: what this year's feasts cost becomes last year's. */
export function turnFeastYear(rows: readonly KeeperRow[]): void {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as KeeperRow;
    row.feastRingsLast = row.feastRings;
    row.feastRings = 0;
  }
}

/** See the header: a town without Keepers adds nothing. */
export function hashKeepers(h: number, rows: readonly KeeperRow[]): number {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as KeeperRow;
    h = hashInt(h, row.keeper);
    for (let k = 0; k < KEEPER_NUMBERS.length; k++) {
      const value = row[KEEPER_NUMBERS[k] as KeeperNumber];
      if (k < HASHED_ALWAYS) h = hashInt(h, value);
      else if (value !== 0) h = hashInt(hashInt(h, k), value);
    }
  }
  return h;
}
