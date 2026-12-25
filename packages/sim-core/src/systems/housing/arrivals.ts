// Who is expected and what holds more families back: a read-only answer for the interface
// (D_families_and_waiting). Nothing here is a rule and nothing here writes state. The rules are
// migration.ts's: the first day of a month sets how many families set out, by the mood and by
// the free places, and none while the town goes without food or water; then one a day goes to
// the best lot there is, which in a town that has stood is never a lot without water.
//
// Free places are counted here by lot, as `bestLot` gives them out: a lot takes one family at a
// time, and a lot no water source reaches takes none once the town has stood. The city's
// `vacancy` counts those places too, so it alone would promise families who never come.
//
// ONE CAUSE AT A TIME, the one that decides first: what stops everybody (no food, no water, a
// low mood, no free place), then the smaller of the two numbers the rule compares (free places,
// mood), then the limit itself.
import { RUIN_RUBBLE } from "../../entities/buildings";
import { dateAtTick } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, moodOf, takeCensus } from "../city/census";
import { REPORT_NONE, accessTileOf, houseWater, kindOf } from "../city/rules";
import { MISSION_LOST } from "../mission/mission";
import { townHasFood, townHasWater } from "../mission/trouble";
import { familiesCeiling, familiesForMonth, familiesForMood, foundersWait, fullStoreFamilies, placesForFamilies } from "./migration";

export const ARRIVAL_HOLDS = [
  /** The town is lost: nobody comes any more. */
  "lost",
  /** Nobody comes: too few residents have food, or too few have water. */
  "food",
  "water",
  /** Nobody comes: the mood is below the lowest at which families set out. */
  "lowMood",
  /** Nobody comes: no lot by a road has a free place. */
  "noLots",
  /** Some or all of the free places are on lots without water, where nobody settles any more, and the others are too few. */
  "dryLots",
  /** Fewer free places than families the mood would bring. */
  "fewLots",
  /** The mood brings fewer than the most there can be in a month. */
  "mood",
  /** The most there can be in a month come. */
  "limit",
] as const;
export type ArrivalHold = (typeof ARRIVAL_HOLDS)[number];

export interface ArrivalsAnswer {
  /** Families walking to their lot now. */
  readonly onTheWay: number;
  /** Families still to set out this month. */
  readonly due: number;
  /** Those families came with the founding and wait for a lot (migration.ts, THE FOUNDERS). */
  readonly founders: boolean;
  /** Families that would set out in a month that began now, and find a lot. */
  readonly ifMonthBegan: number;
  /** The most that can come in one month at the best mood, in this town and this year. */
  readonly most: number;
  /** What keeps that number from being higher. */
  readonly hold: ArrivalHold;
}

const census = emptyCensus();

export function arrivalsOf(ctx: SimContext): ArrivalsAnswer {
  const { state, content } = ctx;
  const { housing } = content;
  const b = state.buildings;
  takeCensus(ctx, census);
  const mood = moodOf(ctx, census).total;
  const fit = placesForFamilies(ctx);
  /** Whether there is room on lots passed over for want of water. */
  let dryRoom = false;
  if (state.townStood === 1) {
    for (let i = 0; i < b.highWater && !dryRoom; i++) {
      if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).role !== "house" || b.report[i] !== REPORT_NONE) continue;
      const room = (housing.tiers[b.tier[i] as number]?.capacity ?? 0) - (b.residents[i] as number) - (b.arriving[i] as number);
      dryRoom = room > 0 && accessTileOf(ctx, i) >= 0 && houseWater(ctx, i) === 0;
    }
  }
  const byRule = familiesForMonth(ctx, census, mood);
  const byMood = familiesForMood(ctx, mood);
  // A year of full stores brings more on top of what the mood does (mission 2).
  const extra = fullStoreFamilies(ctx, dateAtTick(content.calendar, state.tick).yearIndex + 1);
  const most = familiesCeiling(ctx) + extra;
  let onTheWay = 0;
  const w = state.walkers;
  for (let i = 0; i < w.highWater; i++) if (w.alive[i] === 1 && w.kind[i] === housing.migrationArriveWalker) onTheWay += 1;

  const hold = (): ArrivalHold => {
    if (state.missionStatus === MISSION_LOST) return "lost";
    if (state.townStood === 1) {
      if (!townHasFood(ctx, census)) return "food";
      if (!townHasWater(ctx, census)) return "water";
    }
    if (byMood === 0) return "lowMood";
    // The rule's own count of places is by people, not by lots, so it can be the smaller one.
    const places = byRule < fit ? byRule : fit;
    if (places < byMood + extra) return dryRoom ? "dryLots" : fit === 0 ? "noLots" : "fewLots";
    return byMood + extra < most ? "mood" : "limit";
  };
  return { onTheWay, due: state.migrantsDue, founders: foundersWait(ctx), ifMonthBegan: byRule < fit ? byRule : fit, most, hold: hold() };
}
