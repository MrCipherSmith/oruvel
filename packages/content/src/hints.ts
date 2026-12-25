// The hints on how the game is handled, and the words of signs under a pointer (data/hints.json;
// D_hints_and_topics). For the interface only, so it is kept apart from ContentDb.

import raw from "../data/hints.json";
import { asArray, asEnum, asInt, asObject, ContentError, rejectUnknownKeys, requireNote } from "./schema/validate";

/** The hints that come as a card. */
export const HINT_CARDS = ["turn", "layers", "layerList", "sheet", "press"] as const;
export type HintCardId = (typeof HINT_CARDS)[number];
/** All a player may have had: how the view is moved is said in the guide's own line. */
export const HINT_IDS = ["move", ...HINT_CARDS] as const;
export type HintId = (typeof HINT_IDS)[number];

const LIMITS = {
  settleMs: [0, 10_000], showSeconds: [5, 120], seenSeconds: [1, 60], gapSeconds: [0, 600], mostPerHour: [1, 60],
  holdMs: [200, 2000], tipMs: [0, 2000], tipMoreMs: [100, 5000], tipStaySeconds: [1, 30],
} as const satisfies Readonly<Record<string, readonly [number, number]>>;
const KEYS = Object.keys(LIMITS) as (keyof typeof LIMITS)[];

export type HintsDef = Readonly<Record<keyof typeof LIMITS, number>> & {
  /** Every card once; the first goes first when two moments meet. */
  readonly order: readonly HintCardId[];
};

export function compileHints(value: unknown): HintsDef {
  const path = "hints";
  const doc = asObject(value, path);
  requireNote(doc, path);
  rejectUnknownKeys(doc, path, ["_note", "order", ...KEYS]);
  const order = asArray(doc["order"], `${path}.order`, 1).map((id, i) => asEnum(id, `${path}.order[${String(i)}]`, HINT_CARDS));
  if (order.length !== HINT_CARDS.length || new Set(order).size !== order.length) throw new ContentError(`${path}.order`, "every card once");
  const numbers = Object.fromEntries(KEYS.map((key) => [key, asInt(doc[key], `${path}.${key}`, LIMITS[key][0], LIMITS[key][1])])) as Record<keyof typeof LIMITS, number>;
  if (numbers.tipMoreMs <= numbers.tipMs) throw new ContentError(`${path}.tipMoreMs`, "the name comes before its meaning");
  if (numbers.seenSeconds >= numbers.showSeconds) throw new ContentError(`${path}.seenSeconds`, "less than showSeconds");
  return { ...numbers, order };
}

/** Raw document of the shipped data; tests copy and alter it. */
export const rawHints: unknown = raw;

let shipped: HintsDef | null = null;
export function loadHints(): HintsDef {
  shipped ??= compileHints(raw);
  return shipped;
}
