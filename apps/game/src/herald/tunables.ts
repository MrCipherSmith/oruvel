// Shell values of the Herald (PRD 9.4; roadmap M1-37). None of them reaches the simulation
// core: they decide how long a card is shown and how often one may appear, never what
// happens in the town. How each starting value was chosen is written beside it; all are
// provisional until the developer playtest of M1-54.

export interface HeraldTunables {
  /** Seconds an info card stays (PRD 9.4: 6). */
  readonly infoSeconds: number;
  /** Seconds a notice stays (PRD 9.4: 12). A warning stays until it is dismissed. */
  readonly noticeSeconds: number;
  /** Longest a card that keeps merging repeats may stay, in seconds; a warning has no limit. */
  readonly longestCardSeconds: number;
  /** Cards shown at once (PRD 9.1: up to three). */
  readonly maxCards: number;
  /** Seconds after a card of a topic went away in which no new card of that topic appears. */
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
  // Families arrive one a day (4 s at 1x, 1 s at 4x), so a card that merges them would
  // never leave: after 20 s it goes whatever still comes, and the cooldown below starts.
  longestCardSeconds: 20,
  maxCards: 3,
  // While a topic rests, its messages are collected and shown as one card with a count when
  // the rest is over. Info: half a minute, so "a family arrived" is at most two cards a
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
};
