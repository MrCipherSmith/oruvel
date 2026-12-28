// What a town keeps of its works (decision D_works): the crop a field takes next, the hands the fields have to spare, what a
// silt yard has gathered, the crews of a lodge, the stages of a monument, and the one scripted flood of its mission. This file holds
// everything that keeps it: how it starts, how it is saved, read back and hashed (docs/state-field-checklist.md). It is one
// section of the state and of the save document (`systems.works`).
//
// THE TABLE has a row for every building slot and a column for each number a building may need, by name (ROW_NUMBERS). A free slot
// and a building that does not need a number read zero, and so does a town without these rules.
//
// NAMES. Both the numbers of the town and the columns of the table are saved with a list of their names. A name a save does
// not have reads as 0, so 0 must always be the value of a town that never heard of the number; a name this build does not have
// is refused unless nothing is in it. So a later rule can bring a number of its own without a new save version.
//
// THE HASH of a town without the rules holds nothing of this section, so that such a town keeps every hash it had.
import type { ContentDb } from "@rc/content";
import type { BuildingStore } from "../../entities/buildings";
import { createWide, hashWide, packWide } from "../../entities/tables";
import type { SavedCells, WideTable } from "../../entities/tables";
import { SimLoadError } from "../../kernel/errors";
import { hashInt } from "../../kernel/hash";

/**
 * `on`: 1 in a town with these rules. `firstStageDay`: the day on which the first stage of any monument was done, plus one.
 * `lastStageDay`: the same of the latest stage.
 * The scripted flood (low-year.ts): `lowPhase`, `lowYear` the year (from 1) of that flood, `lowWorst` the worst month end since its peak,
 * homes without food in a thousand.
 * The pair of thin years (thin-pair.ts): `pairPhase`, `pairYear` the year (from 1) of its first flood, `pairWorst` as `lowWorst`, `thinRun` thin floods
 * without a better one between them, as of the last Reading.
 * Reserves (reserve.ts): `reservesOpen` the day they were opened, plus one, 0 while they are closed; `toldHeld` the year (from 1) in which the Herald
 * asked about them. `fieldsFirst`: 1 while silt goes to the fields before the workshops (spread.ts). `toldHands`, `toldFields`: the year (from 1) in which the Herald last spoke of idle field hands, and of unsown fields.
 */
export const WORKS_NUMBERS = ["on", "firstStageDay", "lastStageDay", "lowPhase", "lowYear", "lowWorst", "toldHands", "toldFields", "reservesOpen", "fieldsFirst", "toldHeld", "pairPhase", "pairYear", "pairWorst", "thinRun"] as const;
export type WorksNumber = (typeof WORKS_NUMBERS)[number];

/** Crews of a lodge, its own first and the seasonal ones behind them; the content allows no more. */
export const MOST_CREWS = 8;

/**
 * Plot: `nextCrop` the good it will be sown with after this harvest, plus one, 0 for the same again; `grew` the good that ripened on it
 * this year, plus one; `hands` the field hands it let go at the end of its cartage, free until it is sown again.
 * Silt yard: `gathered` units taken from the ground this year; `spent` 1 when nothing is left of them.
 * Lodge: `trades` 1 while the steward names the trades, 0 while the crews follow the site; `fieldsLast` 1 while it may keep field hands
 * at sowing time; `extra` its seasonal crews; `order0..` the trade the steward named, `trade0..` the trade the crew has,
 * `learn0..` days of learning left, `shift0..` days worked and rested of the running shift.
 * Plot: `silt` what the steward said of silt for this field, 0 as the town, 1 yes, 2 no; `doses` units spread on it this year.
 * Store: `reserve` units of food it keeps back from the stalls.
 * Workshop: `leaves` units it leaves to the stalls, plus one; 0 as its kind says (leave.ts).
 * Monument: `stage` stages done; `labour` shifts given to the running one; `paused`.
 */
export const ROW_NUMBERS = [
  "nextCrop", "grew", "hands", "gathered", "trades", "fieldsLast", "extra", "stage", "labour", "paused", "spent",
  "order0", "order1", "order2", "order3", "order4", "order5", "order6", "order7",
  "trade0", "trade1", "trade2", "trade3", "trade4", "trade5", "trade6", "trade7",
  "learn0", "learn1", "learn2", "learn3", "learn4", "learn5", "learn6", "learn7",
  "shift0", "shift1", "shift2", "shift3", "shift4", "shift5", "shift6", "shift7",
  "silt", "doses", "reserve", "leaves",
] as const;
export type RowNumber = (typeof ROW_NUMBERS)[number];

export const COL_NEXT_CROP = 0;
export const COL_GREW = 1;
export const COL_HANDS = 2;
export const COL_GATHERED = 3;
export const COL_TRADES = 4;
export const COL_FIELDS_LAST = 5;
export const COL_EXTRA = 6;
export const COL_STAGE = 7;
export const COL_LABOUR = 8;
export const COL_PAUSED = 9;
export const COL_SPENT = 10;
/** The most a workshop may be told to leave to the stalls. */
export const MOST_LEFT = 1000;
/** The first of MOST_CREWS columns each: add the crew's number. */
export const COL_ORDER = 11;
export const COL_TRADE = COL_ORDER + MOST_CREWS;
export const COL_LEARN = COL_TRADE + MOST_CREWS;
export const COL_SHIFT = COL_LEARN + MOST_CREWS;
export const COL_SILT = COL_SHIFT + MOST_CREWS;
export const COL_DOSES = COL_SILT + 1;
export const COL_RESERVE = COL_SILT + 2;
export const COL_LEAVES = COL_SILT + 3;
/** Columns that hold a good's index plus one. */
const GOOD_COLUMNS = [COL_NEXT_CROP, COL_GREW] as const;

export interface WorksState extends Record<WorksNumber, number> {
  rows: WideTable<Uint16Array>;
}

export interface SavedWorks {
  /** What the numbers and the columns of `rows` stand for, in their order. */
  names: string[];
  numbers: Int32Array;
  columns: string[];
  rows: SavedCells<Uint16Array>;
}

export function noWorks(): WorksState {
  return { on: 0, firstStageDay: 0, lastStageDay: 0, lowPhase: 0, lowYear: 0, lowWorst: 0, toldHands: 0, toldFields: 0, reservesOpen: 0, fieldsFirst: 0, toldHeld: 0, pairPhase: 0, pairYear: 0, pairWorst: 0, thinRun: 0, rows: createWide(Uint16Array, ROW_NUMBERS.length, 0) };
}

/** A new town: it has these rules when its content does. */
export function readWorks(content: ContentDb, rows: number): WorksState {
  const works = noWorks();
  if (content.works === null || content.works === undefined) return works;
  works.on = 1;
  works.rows = createWide(Uint16Array, ROW_NUMBERS.length, rows);
  return works;
}

/** One number of a building; 0 in a town without these rules. */
export function rowOf(works: WorksState, slot: number, column: number): number {
  return works.on === 0 ? 0 : (works.rows.data[slot * works.rows.width + column] as number);
}

export function setRow(works: WorksState, slot: number, column: number, value: number): void {
  if (works.on === 1) works.rows.data[slot * works.rows.width + column] = value < 0 ? 0 : value > 0xffff ? 0xffff : value;
}

export function encodeWorks(works: WorksState, slots: number): SavedWorks {
  return { names: [...WORKS_NUMBERS], numbers: Int32Array.from(WORKS_NUMBERS, (name) => works[name]), columns: [...ROW_NUMBERS], rows: packWide(works.rows, slots) };
}

type ReadCells = (section: unknown, width: number, what: string) => { readonly slots: Int32Array; readonly columns: Uint8Array; readonly values: Uint16Array };

/** `cells` reads the saved form of a wide table and refuses a slot nobody uses; `goodOf` finds a good of the save in this content. */
export function decodeWorks(given: unknown, content: ContentDb, buildings: BuildingStore, cells: ReadCells, goodOf: (index: number) => number): WorksState {
  const bad = (what: string): never => { throw new SimLoadError("load.badShape", `systems.works${what}`); };
  const section = (given ?? {}) as { readonly [key: string]: unknown };
  const { names, numbers, columns } = section;
  if (!Array.isArray(names) || !(numbers instanceof Int32Array) || numbers.length !== names.length) return bad("");
  if (!Array.isArray(columns) || columns.length === 0) return bad(".columns");
  const works = noWorks();
  for (let i = 0; i < names.length; i++) {
    const value = numbers[i] as number;
    const name = names[i] as WorksNumber;
    if (value < 0) return bad(`.${String(name)}`);
    if (WORKS_NUMBERS.includes(name)) works[name] = value;
    else if (value !== 0) throw new SimLoadError("load.unknownContentId", `number "${String(name)}" of the works`);
  }
  const rows = cells(section["rows"], columns.length, "systems.works.rows");
  if (works.on === 0) {
    if (WORKS_NUMBERS.some((name) => works[name] !== 0) || rows.slots.length > 0) throw new SimLoadError("load.inconsistent", "a town without works counts them");
    return works;
  }
  if (works.on !== 1) return bad(".on");
  if ((content.works ?? null) === null) throw new SimLoadError("load.unknownContentId", "works (this content has none)");
  works.rows = createWide(Uint16Array, ROW_NUMBERS.length, buildings.capacity);
  for (let i = 0; i < rows.slots.length; i++) {
    const name = columns[rows.columns[i] as number] as RowNumber;
    const column = ROW_NUMBERS.indexOf(name);
    if (column < 0) throw new SimLoadError("load.unknownContentId", `number "${String(name)}" of a building`);
    const value = rows.values[i] as number;
    works.rows.data[(rows.slots[i] as number) * ROW_NUMBERS.length + column] = (GOOD_COLUMNS as readonly number[]).includes(column) ? goodOf(value - 1) + 1 : value;
  }
  for (const problem of worksProblems(works, content, buildings)) throw new SimLoadError("load.inconsistent", problem);
  return works;
}

/** See the header: a town without these rules adds nothing. */
export function hashWorks(h: number, works: WorksState, slots: number): number {
  if (works.on === 0) return h;
  for (let i = 0; i < WORKS_NUMBERS.length; i++) h = hashInt(h, works[WORKS_NUMBERS[i] as WorksNumber]);
  return hashWide(h, works.rows, slots);
}

/** What must always hold: no monument has more stages done than it has, and no lodge more crews than the content allows. For the loader and the debug check. */
export function worksProblems(works: WorksState, content: ContentDb, b: BuildingStore): string[] {
  const problems: string[] = [];
  if (works.on === 0) return problems;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1) {
      for (let c = 0; c < ROW_NUMBERS.length; c++) if (rowOf(works, i, c) !== 0) problems.push(`works: free slot ${String(i)} has a ${String(ROW_NUMBERS[c])}`);
      continue;
    }
    const kind = content.buildings[b.kind[i] as number];
    if (rowOf(works, i, COL_STAGE) > (kind?.monument?.stages.length ?? 0)) problems.push(`works: slot ${String(i)} has more stages done than its kind has`);
    if (rowOf(works, i, COL_EXTRA) > (kind?.role === "lodge" ? (content.works?.seasonalCrews ?? 0) : 0)) problems.push(`works: slot ${String(i)} has more seasonal crews than it may`);
    if (rowOf(works, i, COL_RESERVE) > (kind?.storage?.reserve === undefined ? 0 : kind.storage.capacity)) problems.push(`works: slot ${String(i)} keeps back more than it may`);
    if (rowOf(works, i, COL_LEAVES) > (kind?.producer?.leaves === undefined ? 0 : MOST_LEFT + 1)) problems.push(`works: slot ${String(i)} leaves more than it may`);
    if (rowOf(works, i, COL_SILT) > (kind?.plot?.spread === undefined ? 0 : 2)) problems.push(`works: slot ${String(i)} is told of silt it cannot take`);
  }
  return problems;
}
