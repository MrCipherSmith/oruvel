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
 * `gatherOff`: 1 while the steward has switched the gathering off. `feasted`: 1 when a feast of the Keeper has
 * reached its place since the last day of answer (no rule sets it yet). `answers`: what was answered
 * with yes on the last day, ANSWER_TENDED and the others added up.
 */
export const KEEPER_NUMBERS = ["bond", "served", "all", "servedLast", "allLast", "shrineDay", "asked", "amount", "gatherOff", "feasted", "answers"] as const;
type KeeperNumber = (typeof KEEPER_NUMBERS)[number];

export type KeeperRow = Record<KeeperNumber, number> & {
  /** Index into `content.keepers.keepers`. */
  keeper: number;
};

export const ANSWER_TENDED = 1;
export const ANSWER_OFFERED = 2;
export const ANSWER_FEASTED = 4;
const ALL_ANSWERS = ANSWER_TENDED + ANSWER_OFFERED + ANSWER_FEASTED;

const emptyRow = (keeper: number): KeeperRow =>
  ({ keeper, bond: 0, served: 0, all: 0, servedLast: 0, allLast: 0, shrineDay: 0, asked: 0, amount: 0, gatherOff: 0, feasted: 0, answers: 0 });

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
    rows.push(row);
  }
  return rows;
}

/** See the header: a town without Keepers adds nothing. */
export function hashKeepers(h: number, rows: readonly KeeperRow[]): number {
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as KeeperRow;
    h = hashInt(h, row.keeper);
    for (let k = 0; k < KEEPER_NUMBERS.length; k++) h = hashInt(h, row[KEEPER_NUMBERS[k] as KeeperNumber]);
  }
  return h;
}
