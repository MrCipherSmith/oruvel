// The one place for news in a tall window (D_upright_one_line). A phone held upright has no room
// for a stack of cards, chips and subtitles: at most one plate of news stands over the map, and
// everything else is counted on the bell and read in the log. Pure functions: who has the
// place, and what is news to the player.

import type { HeraldLine } from "./guidance";
import { linesOf } from "./heraldChips";

export type NewsPlace =
  | { readonly kind: "none" }
  /** The words of the voice. */
  | { readonly kind: "voice" }
  /** One compact line; `more`: open warnings behind it, those on its own card included. */
  | { readonly kind: "line"; readonly line: HeraldLine; readonly more: number }
  /** The whole card, because the player pressed the line. */
  | { readonly kind: "card"; readonly line: HeraldLine };

export interface NewsNow {
  /** The Herald's open cards, oldest first; the one opened last is last. */
  readonly cards: readonly HeraldLine[];
  /** The voice has words on its strip. */
  readonly speaking: boolean;
  /** The player is building or reading: a tool is in hand, a tray or a panel is open. Only what cannot wait is shown. */
  readonly busy: boolean;
}

const NOTHING: NewsPlace = { kind: "none" };

/**
 * News that is no warning and yet has the line when nothing else wants it: somebody stands in the town for a few weeks and
 * waits for the player, or a new caravan will come from now on, which is told once in a town's life and nowhere else.
 */
const WAITING: ReadonlySet<string> = new Set(["caravan.here", "caravan.road", "caravan.buys", "guests.here"]);

/**
 * Who has the place, in this order: a danger, or the card the player opened (of two, the one
 * that came or was opened last, so a press brings its card forward also past a fire); the
 * voice; the newest warning; a guest who waits (`WAITING`). Other news never has it. A line leaves the place when
 * its card's time is over, as in every other window, and is on the bell from then on.
 */
export function newsPlace({ cards, speaking, busy }: NewsNow): NewsPlace {
  const newest = [...cards].reverse();
  const first = newest.find((line) => line.pressing === true || (line.asked === true && !busy));
  if (first?.asked === true) return { kind: "card", line: first };
  if (first === undefined && busy) return NOTHING;
  if (first === undefined && speaking) return { kind: "voice" };
  const warnings = newest.filter((line) => (busy ? line.pressing === true : line.severity === "warning"));
  const line = first ?? warnings[0] ?? (busy ? undefined : newest.find((guest) => WAITING.has(guest.topic)));
  return line === undefined ? NOTHING : { kind: "line", line, more: warnings.flatMap(linesOf).filter((other) => other.severity === "warning" && other !== line).length };
}

/** News the player has taken note of: every message up to a stamp, and single lines at the stamp they had then. */
export interface NotedNews {
  readonly upTo: number;
  readonly lines: ReadonlyMap<number, number>;
}

/** Whether a line of the log is news: it came or grew since it was taken note of, or the shell says the warning was not read. What the player only wants logged is none, unless it warns. */
export const isNew = (line: HeraldLine, noted: NotedNews): boolean =>
  (line.quiet !== true || line.severity === "warning") &&
  noted.lines.get(line.id) !== (line.news ?? 0) && ((line.news ?? 0) > noted.upTo || line.unread === true);

export const newestNews = (log: readonly HeraldLine[]): number => log.reduce((most, line) => Math.max(most, line.news ?? 0), 0);
