// Shell values of the Herald (PRD 9.4; D_messages_into_the_bell).
// None of them reaches the simulation core: they decide how long a card stands and how often one
// may come, never what happens in the town. The times the owner may want to change (how long a card stands,
// how long a warning waits for its place, when a state that returns is news) are data: packages/content/data/messages.json.
// How each of the others was chosen is written beside it; all are provisional.

import { loadMessages } from "@rc/content";

import { HALL_FROM_PEOPLE } from "../guide/townSteps";

const MESSAGES = loadMessages();

export interface HeraldTunables {
  /** Seconds a card stands before it goes into the Bell. */
  readonly cardSeconds: number;
  /** The same for what the town can be lost by within months (it burns, it starves). */
  readonly pressingSeconds: number;
  /** Seconds a card stands after the player took it up: opened it in full on a phone, or followed it to its place. */
  readonly readSeconds: number;
  /** Longest a card may stand whose words keep changing; a card whose own time is longer keeps its own. */
  readonly longestCardSeconds: number;
  /** Seconds the card of a matter that is over still stands, and says so. */
  readonly overSeconds: number;
  /** Seconds between two cards. */
  readonly gapSeconds: number;
  /** Milliseconds a line waits for others that come with it, before the heaviest of them is shown. */
  readonly settleMs: number;
  /** Seconds a warning waits while the place is taken; after that it is in the Bell alone. */
  readonly waitSeconds: number;
  /** Seconds after a lasting state ended in which it opens its old line again, and a notice of it is no card. */
  readonly returnSeconds: number;
  /** Seconds after a card in which its subject has no new one: for news, and for notices. A warning rests as long, by its own topic. */
  readonly infoRestSeconds: number;
  readonly restSeconds: number;
  /** The same for what is pressing. */
  readonly pressingRestSeconds: number;
  /** Seconds after the voice began a line in which news of the same happening is no card. */
  readonly spokenSeconds: number;
  /** Messages the log keeps (PRD `ui.logSize`: 300). */
  readonly logSize: number;
  /** Lines of the log handed to the interface at once; open matters come on top of them. */
  readonly logShown: number;
}

export const HERALD_TUNABLES: HeraldTunables = {
  cardSeconds: MESSAGES.cardSeconds,
  pressingSeconds: MESSAGES.pressingSeconds,
  // On an upright phone the whole card is up to six lines: read twice over in that time. Whoever reads
  // longer holds it with a finger or the pointer.
  readSeconds: 20,
  // Twice the time of a card: the words may change once while it is read.
  longestCardSeconds: 10,
  // Long enough to read "it is over", short enough not to stand for a thing that is no more.
  overSeconds: 2,
  // The card moves away in a third of a second: two cards never overlap, and the place is seen to be empty once.
  gapSeconds: 0.6,
  // A look at the town tells all its messages in one frame, and the voice answers in the next.
  settleMs: 150,
  waitSeconds: MESSAGES.waitSeconds,
  returnSeconds: MESSAGES.returnSeconds,
  // Real seconds, so that four times speed brings no more cards than the plain one: a card in four minutes
  // for the notices of a subject, and in one and a half for news ("the first family is here").
  infoRestSeconds: 90,
  restSeconds: 240,
  // The next house that burns is told again, but not one card behind another.
  pressingRestSeconds: 20,
  // The words of the voice stand on the screen for 4 to 14 s.
  spokenSeconds: 10,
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
  /** Months the purse still lasts, from which on a town that loses rings month by month is told so. */
  readonly deficitMonths: number;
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
  // As the guide counts (townSteps.ts): hall and reckoner cost 370 rings and bring a town of sixty 12 a month,
  // which their own crews eat; told at sixty, the advice put towns into debt for years.
  noHallFromResidents: HALL_FROM_PEOPLE,
  // A year. A card that comes later than that names a purse nobody can fill in time (hall and reckoner
  // pay back in two years), one that comes earlier would stand from the first day of every town.
  deficitMonths: 10,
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
