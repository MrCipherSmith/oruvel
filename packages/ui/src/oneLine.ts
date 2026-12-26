// The one place for news in a tall window (D_upright_one_line). A phone held upright has no room
// for a card beside the words of the voice: at most one plate of news stands over the map, and
// everything else is counted on the bell and read in the log. Pure functions: who has the
// place, and the few words of its line.

import type { HeraldLine } from "./guidance";

export type NewsPlace =
  | { readonly kind: "none" }
  /** The words of the voice. */
  | { readonly kind: "voice" }
  /** The card as one compact line. */
  | { readonly kind: "line"; readonly line: HeraldLine }
  /** The whole card, because the player pressed the line. */
  | { readonly kind: "card"; readonly line: HeraldLine };

export interface NewsNow {
  readonly card: HeraldLine | null;
  /** The player opened the card in full. */
  readonly opened: boolean;
  /** The voice has words on its strip. */
  readonly speaking: boolean;
  /** The player is building or reading: a tool is in hand, a tray or a panel is open. Only a danger is shown. */
  readonly busy: boolean;
}

const NOTHING: NewsPlace = { kind: "none" };

/**
 * News that is no warning and yet has the line when nothing else wants it: somebody stands in the town for a few weeks and
 * waits for the player, or a new caravan will come from now on, which is told once in a town's life and nowhere else.
 */
const WAITING: ReadonlySet<string> = new Set(["caravan.here", "caravan.road", "caravan.buys", "guests.here"]);

/** A card that has the line of a tall window; the bell alone tells the others there. */
export const worthALine = (card: HeraldLine): boolean => card.severity === "warning" || WAITING.has(card.topic);

/**
 * Who has the place, in this order: a danger; the card the player opened; the voice; a warning or a guest who waits.
 * Other news never has it.
 */
export function newsPlace({ card, opened, speaking, busy }: NewsNow): NewsPlace {
  if (card !== null && (card.pressing === true || (opened && !busy))) return { kind: opened ? "card" : "line", line: card };
  if (busy) return NOTHING;
  if (speaking) return { kind: "voice" };
  return card !== null && worthALine(card) ? { kind: "line", line: card } : NOTHING;
}

/**
 * Words of their own for the line of a trouble that lasts (D_round_3_first_player): two rows of a phone
 * do not hold "There is food for 13% of the residents…" to the end, and the end is what counts. By the text key of the card's
 * sentence; the words may use the sentence's own parameters and {count}.
 */
export const SHORT_KEYS: Readonly<Record<string, string>> = {
  "herald.town.famine": "herald.short.famine",
  "herald.town.famine.leaving": "herald.short.famine.leaving",
  "herald.town.thirst": "herald.short.thirst",
  "herald.town.thirst.leaving": "herald.short.thirst.leaving",
  "herald.houseDry": "herald.short.houseDry",
  "herald.houseFalling": "herald.short.houseFalling",
  "herald.flood.dryPlot": "herald.short.dryPlot",
  "herald.harvestStuck": "herald.short.harvestStuck",
  "report.cart.apart": "herald.short.harvestStuck",
  "report.cart.far": "herald.short.harvestStuck",
  "report.cart.flooded": "herald.short.harvestStuck",
  "herald.stallCut.apart": "herald.short.stallCut",
  "herald.stallCut.far": "herald.short.stallCut",
  "herald.stallCut.flooded": "herald.short.stallCut",
  "herald.stallCut.storeNoRoad": "herald.short.stallCut",
  "herald.stallCut.storeNoWorkers": "herald.short.stallCut",
};
