// The one line from home that Naveth's caravan brings on each visit (D_naveth_caravan): which it is.
//
// The town Naveth was, in its victory's note (campaign.ts), changes this line and nothing else. The note
// is copied into the town's own interface section when the town is founded, or at the first opening that
// finds one, so a town tells the same story wherever its save is opened. What was told is
// kept there too: none comes twice before all that can be told were. The order goes by the town's seed.
// A line with a fact is told only when the fact is known.

import type { TextKey } from "@rc/content";
import type { TextParam, TextParams } from "@rc/ui";

import { townNoteFrom, type TownNote } from "../campaign";

export interface HomeMemory {
  readonly note: TownNote | null;
  /** The lines told since the last time all had been, by their numbers. */
  readonly told: readonly number[];
  /** Baskets went to Naveth with an order. */
  readonly baskets: boolean;
}

/** What is known when a line is chosen. */
export interface HomeFacts {
  readonly note: TownNote | null;
  readonly baskets: boolean;
}

interface HomeLine {
  readonly id: number;
  readonly key: TextKey;
  /** What goes into the line; null: it cannot be told. */
  readonly params: (facts: HomeFacts) => TextParams | null;
}

const NOTHING_NEEDED = (): TextParams => ({});
/** In the order of the list in docs/planning/caravans-of-own-towns.md, section 6. The numbers are kept in saves. */
const LINES: readonly HomeLine[] = [
  { id: 1, key: "herald.caravan.home.regards", params: NOTHING_NEEDED },
  { id: 2, key: "herald.caravan.home.mosquitoes", params: NOTHING_NEEDED },
  { id: 3, key: "herald.caravan.home.granary", params: NOTHING_NEEDED },
  { id: 4, key: "herald.caravan.home.barley", params: NOTHING_NEEDED },
  { id: 5, key: "herald.caravan.home.baskets", params: ({ baskets }) => (baskets ? {} : null) },
  { id: 6, key: "herald.caravan.home.residents", params: ({ note }) => (note?.residents == null ? null : { count: note.residents }) },
  { id: 7, key: "herald.caravan.home.year", params: ({ note }) => (note === null ? null : { year: String(note.year) }) },
];

/** An even spread of small numbers over 32 bits: which line comes is no rule of the town and needs no stream of the simulation. */
function mixed(seed: number, turn: number): number {
  let h = Math.imul(seed ^ Math.imul(turn + 1, 0x9e3779b1), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export interface HomeLines {
  /** The line of this visit. It counts as told. */
  next(): TextParam;
  /** An order was sent with baskets in it. */
  sentBaskets(): void;
  memory(): HomeMemory;
}

/** `saved`: what `memory()` gave, or anything else. `note`: the note as the store has it now; one that the town holds already stands. */
export function createHomeLines(seed: number, saved: unknown, note: TownNote | null): HomeLines {
  const raw = (typeof saved === "object" && saved !== null ? saved : {}) as Record<string, unknown>;
  const kept = townNoteFrom(raw["note"]) ?? note;
  // In the order they were told: the last of them is not told twice running.
  let told = Array.isArray(raw["told"]) ? [...new Set(raw["told"] as unknown[])].filter((id): id is number => LINES.some((line) => line.id === id)) : [];
  let baskets = raw["baskets"] === true;
  return {
    next() {
      const known = LINES.flatMap(({ id, key, params }) => {
        const filled = params({ note: kept, baskets });
        return filled === null ? [] : [{ id, key, params: filled }];
      });
      let left = known.filter((line) => !told.includes(line.id));
      if (left.length === 0) {
        // All were told: anew, and not with the one just heard.
        const last = told.at(-1);
        told = [];
        left = known.filter((line) => line.id !== last);
      }
      const line = left[mixed(seed, told.length) % left.length] as (typeof known)[number];
      told = [...told, line.id];
      return { key: line.key, params: line.params };
    },
    sentBaskets() {
      baskets = true;
    },
    memory: () => ({ note: kept, told, baskets }),
  };
}
