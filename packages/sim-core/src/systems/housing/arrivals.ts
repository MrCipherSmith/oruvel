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
import type { HousingTierDef } from "@rc/content";
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, moodOf, takeCensus } from "../city/census";
import { accessTileOf, kindOf } from "../city/rules";
import { MISSION_LOST } from "../mission/mission";
import { townHasFood, townHasWater } from "../mission/trouble";
import { houseWaterLevel } from "./housing";
import { familiesForMonth, familiesForMood } from "./migration";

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
  /** Families that would set out in a month that began now, and find a lot. */
  readonly ifMonthBegan: number;
  /** What keeps that number from being higher. */
  readonly hold: ArrivalHold;
}

const census = emptyCensus();

export function arrivalsOf(ctx: SimContext): ArrivalsAnswer {
  const { state, content } = ctx;
  const { housing } = content;
  const size = housing.migrationFamilySize;
  const b = state.buildings;
  takeCensus(ctx, census);
  const mood = moodOf(content, census).total;
  /** Families the lots take that a family would settle on now, and whether there is room on lots passed over for want of water. */
  let fit = 0;
  let dryRoom = false;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).role !== "house") continue;
    const tier = housing.tiers[b.tier[i] as number] as HousingTierDef | undefined;
    const room = (tier?.capacity ?? 0) - (b.residents[i] as number) - (b.arriving[i] as number);
    if (room <= 0 || accessTileOf(ctx, i) < 0) continue;
    if (state.townStood === 1 && houseWaterLevel(ctx, i) === 0) dryRoom = true;
    else fit += ((room + size - 1) / size) | 0;
  }
  const byRule = familiesForMonth(ctx, census, mood);
  const byMood = familiesForMood(ctx, mood);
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
    if (places < byMood) return dryRoom ? "dryLots" : fit === 0 ? "noLots" : "fewLots";
    return byMood < housing.migrationMaxFamiliesPerMonth ? "mood" : "limit";
  };
  return { onTheWay, due: state.migrantsDue, ifMonthBegan: byRule < fit ? byRule : fit, hold: hold() };
}
