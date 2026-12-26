// Folded Herald cards on screen (D_hands_free_and_folding_notices): what a chip says, and how
// many cards and chips each kind of window draws. Pure functions and their values; the
// Herald's own rules (how long a card stays open, when a chip leaves) are the shell's
// (`apps/game/src/herald`).

import { loadMessages } from "@rc/content";

import type { HeraldLine, HeraldSample, HeraldSeverity } from "./guidance";
import type { WindowClass } from "./windowClass";

/** The windows with a column of cards and chips. */
export type ColumnWindow = Exclude<WindowClass, "tall">;

export interface HeraldViewTunables {
  /** The most characters of a card's sentence a chip shows. */
  readonly chipChars: number;
  /** A sentence is cut at the end of its first clause when that clause is at least this long. */
  readonly chipClauseMinChars: number;
  /** Open cards and chips drawn at once, by the window's class. A tall window has neither: one place for news (oneLine.ts). */
  readonly shown: Readonly<Record<ColumnWindow, { readonly open: number; readonly chips: number }>>;
}

const MESSAGES = loadMessages();

export const HERALD_VIEW: HeraldViewTunables = {
  // A chip is one line at the edge and must not be read as a card: about four words. 28
  // characters hold the opening clause of most of the Herald's sentences in both languages
  // ("Buildings without a road", "В казне пусто"), and are about 12rem of the interface's
  // text, the width of the status cluster's narrowest pill.
  chipChars: 28,
  // A clause shorter than this says too little alone ("Fire:", "Жаль,"): then the words are
  // cut at the character limit instead.
  chipClauseMinChars: 10,
  shown: {
    // Every card and chip the Herald keeps (data/messages.json): the column at the left edge has room.
    full: { open: MESSAGES.mostCards, chips: MESSAGES.mostChips },
    // The map's row is about as high as one card: one card, and one line of chips under it.
    // Two chips and the "more" chip fill the card's width (24rem) without wrapping.
    low: { open: 1, chips: 2 },
  },
};

/**
 * Words of their own for the chips of standing troubles (D_round_3_first_player). The front of
 * the sentence is the wrong half for them: "There is food for 13% of the residents…" loses that
 * people will leave, "4 buildings stand…" loses why. By the text key of the card's sentence; the
 * words may use the sentence's own parameters and {count}.
 */
export const CHIP_KEYS: Readonly<Record<string, string>> = {
  "herald.town.famine": "herald.chip.famine",
  "herald.town.famine.leaving": "herald.chip.famine.leaving",
  "herald.town.thirst": "herald.chip.thirst",
  "herald.town.thirst.leaving": "herald.chip.thirst.leaving",
  "herald.houseDry": "herald.chip.houseDry",
  "herald.houseFalling": "herald.chip.houseFalling",
  "herald.flood.dryPlot": "herald.chip.dryPlot",
  "herald.noWorkers": "herald.chip.noWorkers",
  "herald.harvestStuck": "herald.chip.harvestStuck",
  "report.cart.apart": "herald.chip.harvestStuck",
  "report.cart.far": "herald.chip.harvestStuck",
  "report.cart.flooded": "herald.chip.harvestStuck",
  "herald.stallCut.apart": "herald.chip.stallCut",
  "herald.stallCut.far": "herald.chip.stallCut",
  "herald.stallCut.flooded": "herald.chip.stallCut",
  "herald.stallCut.storeNoRoad": "herald.chip.stallCut",
  "herald.stallCut.storeNoWorkers": "herald.chip.stallCut",
};

/** Where a sentence may be cut for a chip: after a clause, at one of these. */
const CLAUSE_ENDS = [". ", ": ", "; ", ", ", " — ", " – ", " ("] as const;

/**
 * The few words of a chip: the whole sentence when it is short, else its first clause, else
 * as many whole words as fit; what was cut ends in an ellipsis. The full sentence is the
 * chip's label and hover text, and one press opens the card.
 */
export function chipWords(text: string, tunables: HeraldViewTunables = HERALD_VIEW): string {
  const whole = text.trim().replace(/[.!]$/u, "");
  if (whole.length <= tunables.chipChars) return whole;
  let clause = -1;
  for (const end of CLAUSE_ENDS) {
    const at = whole.indexOf(end, tunables.chipClauseMinChars);
    if (at >= 0 && at <= tunables.chipChars && (clause < 0 || at < clause)) clause = at;
  }
  if (clause >= 0) return `${whole.slice(0, clause)}…`;
  const fits = whole.slice(0, tunables.chipChars + 1);
  const space = fits.lastIndexOf(" ");
  let cut = space >= tunables.chipClauseMinChars ? fits.slice(0, space) : whole.slice(0, tunables.chipChars);
  // Words do not end on a little word that belongs to the next one ("settled in…", "поселилась в…").
  const small = /^(.{4,}\S) \S{1,2}$/u.exec(cut);
  if (small?.[1] !== undefined && small[1].length >= tunables.chipClauseMinChars) cut = small[1];
  return `${cut.replace(/[,;:—–(]$/u, "").trimEnd()}…`;
}

export interface HeraldLayout {
  /** The cards drawn open, the most pressing at the top; of one weight the one whose line is the oldest. */
  readonly open: readonly HeraldLine[];
  /** The chips drawn, the one folded last at the end. */
  readonly chips: readonly HeraldLine[];
  /** Folded lines that are not drawn: the "more" chip says how many, and opens the log. */
  readonly more: number;
}

const SEVERITY_WEIGHT: Readonly<Record<HeraldSeverity, number>> = { info: 0, notice: 1, warning: 2 };
const weight = (line: HeraldLine): number => (line.pressing === true ? 3 : SEVERITY_WEIGHT[line.severity]);

/** The lines of a card or a chip: its own, and those behind it (one card for a subject, D_hints_and_topics). */
export const linesOf = (line: HeraldLine): readonly HeraldLine[] => [line, ...(line.others ?? [])];

/** The most that `fewer` can take away in a window of this class: after it the newest card is left, and a count. */
export const mostFewer = (window: ColumnWindow, tunables: HeraldViewTunables = HERALD_VIEW): number => tunables.shown[window].open - 1 + tunables.shown[window].chips;

/**
 * What a window of this class draws. Where the window has room for fewer open cards than the
 * Herald keeps open, the cards that hold their place stay open first (a building burns; the
 * player opened it), then the heaviest, of one weight the newest, and the others are drawn as chips. Of two that hold, the
 * one opened last wins, so a press on a chip brings its card forward, also past a fire.
 *
 * `fewer`: how many things less than that are drawn, where the column is lower than usual (the
 * overview of the valley stands in it). Open cards fold first, down to one; then
 * the chips go behind the count, the lightest first. That one stays: a press on a chip opens a card, always.
 */
export function heraldLayout(sample: HeraldSample, window: ColumnWindow, tunables: HeraldViewTunables = HERALD_VIEW, fewer = 0): HeraldLayout {
  const most = tunables.shown[window];
  const open = Math.min(most.open, sample.cards.length);
  const fromCards = Math.min(fewer, Math.max(0, open - 1));
  const room = { open: open - fromCards, chips: Math.max(0, most.chips - (fewer - fromCards)) };
  const newest = [...sample.cards].reverse().sort((a, b) => weight(b) - weight(a));
  const stays = new Set([...[...sample.cards].reverse().filter((line) => line.holds === true), ...newest.filter((line) => line.holds !== true)].slice(0, room.open).map((line) => line.id));
  const folded = [...sample.cards.filter((line) => !stays.has(line.id)), ...(sample.chips ?? [])];
  const hidden = Math.max(0, folded.length - room.chips);
  // Where not all have room, a warning keeps its chip before a notice does; of one weight, the one folded last.
  const drawn = new Set(folded.map((line, at) => ({ line, at })).sort((x, y) => weight(y.line) - weight(x.line) || y.at - x.at).slice(0, room.chips).map(({ at }) => at));
  return { open: sample.cards.filter((line) => stays.has(line.id)).sort((a, b) => weight(b) - weight(a) || a.id - b.id), chips: folded.filter((_, at) => drawn.has(at)), more: hidden };
}
