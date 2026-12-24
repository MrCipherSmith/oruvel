// The mood of the music (D_music_moods): a pure rule from a few facts of the town, read once
// a game day, to "start", "routine" or "trouble". All its numbers are the `rule` section of
// packages/content/data/music.json, whose note gives the reason of each.
//
// Trouble needs a cause that has stood for its own number of days (a fire one day, an empty
// larder six, a debt a month), and ends when no cause has stood for `clearDays`. What a town
// lives through in every ordinary year is no cause: an empty granary while stalls and
// larders are full, the dry months, a beginning without food.
//
// The rule keeps only what it saw since the page was opened. Nothing of it goes into a save:
// a loaded town is judged anew, and shows the same mood within a few days.

import type { MusicMood, MusicRuleDef } from "@rc/content";

/** The town on one day, as far as the music cares. */
export interface MoodFacts {
  /** Game days since the start of the calendar: it only has to go up by one a day. */
  readonly day: number;
  /** Days since the city was founded. */
  readonly age: number;
  readonly residents: number;
  /** Food within reach of the residents, in tenths of the months it lasts them. */
  readonly foodTenths: number;
  readonly burning: number;
  readonly plots: number;
  /** Plots that this year's flood did not reach at all. */
  readonly dryPlots: number;
  /** Whether this is the month in which the year's flood is judged. */
  readonly floodMonth: boolean;
  readonly inDebt: boolean;
  /** The town itself says that it empties, or that all of it lacks food or water (D_town_lost). */
  readonly failing: boolean;
}

export const MOOD_CAUSES = ["fire", "food", "leaving", "flood", "debt", "failing"] as const;
export type MoodCause = (typeof MOOD_CAUSES)[number];

export interface MoodAnswer {
  readonly mood: MusicMood;
  /** The causes that make it trouble now; empty while trouble only fades. */
  readonly causes: readonly MoodCause[];
}

/** Returns the rule with its memory: call it with each day's facts in order. Days may be left out. */
export function createMoodRule(rule: MusicRuleDef): (facts: MoodFacts) => MoodAnswer {
  let started = false;
  let trouble = false;
  let clearSince: number | null = null;
  /** The day each cause was first seen of the days it has stood without a break. */
  const since = new Map<MoodCause, number>();
  let past: { readonly day: number; readonly residents: number }[] = [];
  const hold: Readonly<Record<MoodCause, number>> = {
    fire: rule.fireHoldDays, food: rule.foodHoldDays, leaving: rule.leavingHoldDays, flood: rule.floodHoldDays, debt: rule.debtHoldDays,
    failing: 0, // the town has counted months by itself
  };
  return (facts) => {
    const { day } = facts;
    if (facts.age >= rule.startDays || facts.residents >= rule.startResidents) started = true;
    past = [...past.filter((seen) => seen.day > day - rule.leavingWindowDays && seen.day < day), { day, residents: facts.residents }];
    const most = past.reduce((top, seen) => Math.max(top, seen.residents), 0);
    const gone = most - facts.residents;
    const stands: Readonly<Record<MoodCause, boolean>> = {
      fire: facts.burning > 0,
      // At first there is no food by design. Once hunger is trouble, it takes more than one load to end it.
      food: started && facts.residents > 0 && facts.foodTenths < (trouble && since.has("food") ? rule.foodLeaveTenths : rule.foodEnterTenths),
      leaving: gone >= rule.leavingMinResidents && gone * 100 >= most * rule.leavingPercent,
      flood: facts.floodMonth && facts.plots >= rule.floodMinPlots && facts.dryPlots * 100 >= facts.plots * rule.floodDryPlotsPercent,
      debt: facts.inDebt,
      failing: facts.failing,
    };
    const causes: MoodCause[] = [];
    for (const cause of MOOD_CAUSES) {
      if (!stands[cause]) {
        since.delete(cause);
        continue;
      }
      const first = since.get(cause) ?? day;
      since.set(cause, first);
      if (day - first >= hold[cause]) causes.push(cause);
    }
    if (causes.length > 0) trouble = true;
    if (since.size > 0) clearSince = null;
    else if (trouble) {
      clearSince ??= day;
      if (day - clearSince >= rule.clearDays) trouble = false;
    }
    return { mood: trouble ? "trouble" : started ? "routine" : "start", causes };
  };
}
