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
import type { ComingKeeperDef, ContentDb, MissionDef } from "@rc/content";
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
 * `feastGreat`: 1 while the feast that is under way is a great one. `greatDay`: the day of its last great feast, plus one.
 */
export const KEEPER_NUMBERS = ["bond", "served", "all", "servedLast", "allLast", "shrineDay", "asked", "amount", "gatherOff", "feasted", "answers",
  "feastStage", "feastDay", "feastWalker", "feastPlace", "heldDay", "heldBefore", "feastRings", "feastRingsLast", "feastGreat", "greatDay"] as const;
/** The numbers up to this one are hashed in every town with Keepers; the later ones only when they are not 0, so that a town that never held a feast keeps its hash. */
const HASHED_ALWAYS = KEEPER_NUMBERS.indexOf("answers") + 1;
type KeeperNumber = (typeof KEEPER_NUMBERS)[number];

export type KeeperRow = Record<KeeperNumber, number> & {
  /** Index into `content.keepers.keepers`. */
  keeper: number;
};

/** One who comes later: on the first tick of `day`, counted from tick 0. The mission's list is copied when the town is founded; a row goes when its Keeper has come. */
export interface ComingKeeper { keeper: number; day: number }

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
    feastStage: 0, feastDay: 0, feastWalker: 0, feastPlace: 0, heldDay: 0, heldBefore: 0, feastRings: 0, feastRingsLast: 0, feastGreat: 0, greatDay: 0,
  });

/** Those who will come, by the mission's block `keepers`. A town without a mission has none. */
export function readComing(content: ContentDb, mission: MissionDef): ComingKeeper[] {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly keepersComing?: readonly ComingKeeperDef[] };
  if (spec.keepersComing === undefined || typeof spec.startFunds !== "number") return [];
  const { months, daysPerMonth } = content.calendar;
  return spec.keepersComing.map(({ keeper, year, month }) => {
    if (content.keepers?.keepers[keeper] === undefined) throw new SimLoadError("load.badShape", "mission keepers");
    return { keeper, day: ((year - 1) * months.length + month) * daysPerMonth };
  });
}

/** True for the kind of building that is a Keeper's shrine. */
export const isShrineOf = (content: ContentDb, kind: number, keeper: number): boolean =>
  content.buildings[kind]?.service != null && content.buildings[kind]?.service === content.keepers?.keepers[keeper]?.service;

/** The flags of the kinds a mission allows, without the shrines of those who have not come yet. */
export function withoutShrinesOf(content: ContentDb, mission: MissionDef, flags: Uint8Array): Uint8Array {
  const coming = (mission as MissionDef & { readonly keepersComing?: readonly ComingKeeperDef[] }).keepersComing ?? [];
  for (let k = 0; k < flags.length; k++) if (coming.some(({ keeper }) => isShrineOf(content, k, keeper))) flags[k] = 0;
  return flags;
}

/** `coming`: absent in a save from before anybody could come later, which reads as nobody. */
export interface SavedKeepers {
  coming?: { id: string; day: number }[];
  /** What the numbers of every row stand for, in their order. */
  names: string[];
  rows: { id: string; numbers: Int32Array }[];
}

/** A Keeper who has just arrived. */
export const newRow = (keeper: number, bond: number): KeeperRow => ({ ...emptyRow(keeper), bond });

/** The Keepers who have arrived, by the mission's block `keepers`. A town without a mission has none. */
export function readKeepers(content: ContentDb, mission: MissionDef): KeeperRow[] {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly keepers?: readonly number[] };
  if (spec.keepers === undefined || typeof spec.startFunds !== "number") return [];
  const def = content.keepers;
  return spec.keepers.map((keeper) => {
    if (def?.keepers[keeper] === undefined) throw new SimLoadError("load.badShape", "mission keepers");
    return newRow(keeper, def.bondStart);
  });
}

export function encodeKeepers(content: ContentDb, rows: readonly KeeperRow[], coming: readonly ComingKeeper[]): SavedKeepers {
  return {
    ...(coming.length === 0 ? {} : { coming: coming.map(({ keeper, day }) => ({ id: content.keepers?.keepers[keeper]?.id ?? "", day })) }),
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
    if (row.feastGreat > 1 || (row.feastGreat === 1 && row.feastStage === FEAST_NONE) || row.greatDay > row.heldDay) throw new SimLoadError("load.inconsistent", "the great feast of a Keeper does not fit itself");
    if (row.feastStage > FEAST_HOMEWARD || (row.feastWalker > 0) !== under || (row.feastDay > 0) !== timed || row.heldBefore > row.heldDay) throw new SimLoadError("load.inconsistent", "the feast of a Keeper does not fit itself");
    rows.push(row);
  }
  if (rows.filter(({ feastStage }) => feastStage !== FEAST_NONE).length > 1) throw new SimLoadError("load.inconsistent", "two feasts at once");
  return rows;
}

/** `rows`: those who have arrived. */
export function decodeComing(given: unknown, content: ContentDb, rows: readonly KeeperRow[]): ComingKeeper[] {
  const saved = ((given ?? {}) as { readonly coming?: unknown }).coming ?? [];
  if (!Array.isArray(saved)) throw new SimLoadError("load.badShape", "systems.keepers.coming");
  const coming: ComingKeeper[] = [];
  for (const entry of saved as unknown[]) {
    const { id, day } = (entry ?? {}) as { readonly id?: unknown; readonly day?: unknown };
    const keeper = (content.keepers?.keepers ?? []).findIndex((k) => k.id === id);
    if (keeper < 0) throw new SimLoadError("load.unknownContentId", `Keeper "${String(id)}"`);
    if (typeof day !== "number" || (day | 0) !== day || day < 0) throw new SimLoadError("load.badShape", "systems.keepers.coming");
    if (rows.some((row) => row.keeper === keeper) || coming.some((row) => row.keeper === keeper)) throw new SimLoadError("load.inconsistent", "a Keeper stands twice in the save");
    coming.push({ keeper, day });
  }
  return coming;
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
export function hashKeepers(h: number, rows: readonly KeeperRow[], coming: readonly ComingKeeper[]): number {
  for (let i = 0; i < coming.length; i++) h = hashInt(hashInt(h, (coming[i] as ComingKeeper).keeper), (coming[i] as ComingKeeper).day);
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
