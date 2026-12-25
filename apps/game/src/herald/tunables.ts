// Shell values of the Herald (PRD 9.4; roadmap M1-37; D_hands_free_and_folding_notices).
// None of them reaches the simulation core: they decide how long a card stays open, how long
// its chip stays, and how often one may appear, never what happens in the town. How each starting value was chosen is written beside it; all are
// provisional until the developer playtest of M1-54.

import { loadMessages } from "@rc/content";

const MESSAGES = loadMessages();

export interface HeraldTunables {
  /** Seconds an info card stays open before it folds (PRD 9.4: 6). */
  readonly infoSeconds: number;
  /** Seconds a notice stays open (PRD 9.4: 12). */
  readonly noticeSeconds: number;
  /** Seconds a warning stays open. */
  readonly warningSeconds: number;
  /** Seconds a warning that cannot wait (a building burns) stays open. */
  readonly pressingSeconds: number;
  /** Seconds a card stays open after the player opened it from its chip. */
  readonly readSeconds: number;
  /** Longest a card that keeps merging repeats may stay open, in seconds; a card whose own time is longer keeps its own. */
  readonly longestCardSeconds: number;
  /** Cards open at once. */
  readonly maxCards: number;
  /** Seconds the chip of a folded info line, notice and warning stays on the screen. A state that lasts keeps its chip while it lasts. */
  readonly infoChipSeconds: number;
  readonly noticeChipSeconds: number;
  readonly warningChipSeconds: number;
  /** Chips on the screen at once. */
  readonly maxChips: number;
  /** Seconds a happening waits for a place on the screen; after that it is old news, and in the log. */
  readonly waitSeconds: number;
  /** Seconds after a lasting state ended in which a notice of it comes back as a chip and not as an open card. */
  readonly returnSeconds: number;
  /** Seconds after a card of a subject went away in which no new card of it appears, unless it weighs more. */
  readonly infoCooldownSeconds: number;
  readonly noticeCooldownSeconds: number;
  readonly warningCooldownSeconds: number;
  /** Messages the log keeps (PRD `ui.logSize`: 300). */
  readonly logSize: number;
  /** Lines of the log handed to the interface at once. */
  readonly logShown: number;
}

export const HERALD_TUNABLES: HeraldTunables = {
  // The PRD's provisional values: one short sentence is read in well under six seconds, and
  // a notice carries a second sentence of advice.
  infoSeconds: 6,
  noticeSeconds: 12,
  // A warning used to stay until it was dismissed, and three of them lay over the town for
  // as long as the player built (the owner's play, 1727 x 1085: three cards of about
  // 190 x 300 px at the left edge for a whole minute). Now it is open for the longest a
  // card of news could be, 20 s: its sentence and its advice are three to four lines, read
  // twice over in that time. Its chip stays after it.
  warningSeconds: 20,
  // A building burns: the player has to find the place and answer. Three times a warning's
  // time; a minute is also what the first fire of the play checks takes from its first
  // flame to its rubble at 1x, so the card is open for about as long as it can be answered.
  pressingSeconds: 60,
  // The player opened the card to read it and may be building beside it: a minute and a
  // half covers reading, "show me" and one building placed, and a card that was forgotten
  // still folds.
  readSeconds: 90,
  // Families arrive one a day (4 s at 1x, 1 s at 4x), so a card that merges them would
  // never fold: after 20 s it does whatever still comes.
  longestCardSeconds: 20,
  // How many cards and chips stand at once, and how long a happening waits, are data
  // (packages/content/data/messages.json), beside the subjects that share a card.
  maxCards: MESSAGES.mostCards,
  waitSeconds: MESSAGES.waitSeconds,
  returnSeconds: MESSAGES.returnSeconds,
  // A chip is one line of a few words, so it may stay much longer than its card did. News
  // ("a family came") is old after a minute. A notice is worth a few minutes: four, about
  // ten game months at 4x and two and a half at 1x. A warning about a happening (a family
  // left) is kept for ten minutes, which is longer than any one building task; after that
  // it is history, and the log has it. The chip of a state that lasts has no time at all.
  infoChipSeconds: 60,
  noticeChipSeconds: 240,
  warningChipSeconds: 600,
  // In a low and in a tall window the interface draws fewer and says how many more there are.
  maxChips: MESSAGES.mostChips,
  // A topic rests from the moment its line left the screen (dismissed, or its chip's time
  // was over). While a topic rests, its messages are collected and shown as one card with a
  // count when the rest is over. Info: half a minute, so "a family arrived" is at most two cards a
  // minute at any speed. Notice: 45 s, about one card a game month at 4x (a month is 24 s
  // there), which is how often the monthly rules can change a building's state. Warning:
  // 20 s, long enough that dismissing a card is not answered by the same card at once,
  // short enough that the next family that leaves is not kept from the player.
  infoCooldownSeconds: 30,
  noticeCooldownSeconds: 45,
  warningCooldownSeconds: 20,
  logSize: 300,
  // A panel of 40 lines is about four screens of scrolling; the rest stays in the save.
  logShown: 40,
};

/** What the town is watched for; days are game days. */
export interface WatchTunables {
  /** Game days between two looks at every building. */
  readonly scanEveryDays: number;
  /** Days before the water leaves its low level at which "the flood is coming" is said. */
  readonly floodWarnDays: number;
  /**
   * Percent of the mission's low-funds line (`treasury.lowFundsBelow` in its data, read from
   * the view) at which the purse is called fine again after it was low.
   */
  readonly fundsFinePercent: number;
  /** Tiles around a building's footprint searched for a road that the water has covered. */
  readonly floodedRoadReach: number;

  // A town that pays its own way (mission 2; townCards.ts).

  /** Percent of the lived-in houses off the reckoner's cord above which the Herald says so. */
  readonly offCordPercent: number;
  /** Residents from which the missing hall is told; one that stands idle is told at once. */
  readonly noHallFromResidents: number;
  /** Residents from which too few fields are told. */
  readonly fieldsFromResidents: number;
  /** Residents from which "many without work" is news. */
  readonly idleFromResidents: number;
  /** Days a workshop stands without goods, or full, before it is told. */
  readonly craftIdleDays: number;
  /** Days before the end of an order's month at which what is still to send is told. */
  readonly orderLastDays: number;
  /** Days of a tax so high that no house rises, after which the Herald says so. */
  readonly taxHoldsDays: number;
}

export const WATCH_TUNABLES: WatchTunables = {
  // Labour is shared out once a day and houses are checked once a month, so a daily look
  // misses nothing; at 4x it is one pass over the buildings a second.
  scanEveryDays: 1,
  // Half a month (12 of 24 days): time to see the card at any speed (12 s at 4x) and to
  // finish what stands on the plain, not so early that the warning is forgotten.
  floodWarnDays: 12,
  // The line itself is mission data (100 rings in mission 1: one granary and a well). The
  // purse is called fine again at twice the line (200 there), so that a purse hovering near
  // the line does not raise the card again and again; the yearly allowance of mission 1
  // (130) alone does not reach it from an empty purse, a year's allowance on top of the
  // line does.
  fundsFinePercent: 200,
  // A house lot and a plot may stand two tiles from their road (road-rules data); one more
  // tile catches a road that bends away.
  floodedRoadReach: 3,
  // A new street stands off the cord until the reckoner's next round (19 days): a quarter of
  // the town is more than one new street in a town of any size, and is worth a card.
  offCordPercent: 25,
  // The hall costs 300 rings and shelters pay nothing: before sixty people live there, the first
  // of them in huts, the advice could not be followed and would gather nothing.
  noHallFromResidents: 60,
  // Ten families: the first two fields feed them, and the second harvest is still ahead, so the
  // word comes a year before the bread is short.
  fieldsFromResidents: 40,
  // The first families have nothing to do until something is built: under fifty people that
  // is how a town begins and no news.
  idleFromResidents: 50,
  // A carter's round takes up to a month, and a workshop between two loads stands for days:
  // that is how it goes. Half a month without goods is a fault in the chain.
  craftIdleDays: 12,
  // A month: a workshop makes twelve units in it, so there is still time to do something.
  orderLastDays: 24,
  // Two months: a steward may raise the tax for a month to fill the purse and knows what it costs, the
  // lever says it. Whoever leaves it there has forgotten it, and the town stands still.
  taxHoldsDays: 48,
};
