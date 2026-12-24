// The city's people in numbers, and its mood (PRD FR-LABR-01, FR-HOUS-10). Everything here
// is a pure function of the stored state, counted afresh whenever it is asked for: there is
// no cached total that a change could forget (SIM-M14).
//
// MOOD. The mood is the base value plus one part for work, one for food and one for water.
// Each part runs in a straight line between its two ends by the share of the people it is
// about:
//   work  = idlePenalty   + (employedBonus - idlePenalty)   x employed / workforce
//   food  = hungryPenalty + (fedBonus      - hungryPenalty) x residents in a house that holds food / residents
//   water = dryPenalty x residents in a house that no water source reaches / residents
// Food and water are counted house by house: a resident is fed when the larder of the house
// holds some food, and dry when the house gets water level 0. Water can only take away: a
// town in which every house has water reads exactly as it did before this part existed.
// A town without residents has all parts at 0. Tax, wages, services and feasts join with
// their content. The parts are returned beside the total and always sum to it.
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { ContentDb } from "@rc/content";
import type { SimContext } from "../../kernel/state";
import { hasRoadAccess, kindOf, maxWaterRadius, staffOf, waterLevelAt, workersNeededBy } from "./rules";

export interface Census {
  /** People living in houses. */
  residents: number;
  /** Places in all houses at their present tier. */
  capacity: number;
  /** Free places in lots that have road access, not counting families on their way. */
  vacancy: number;
  /** Residents who work: the sum over houses of residents x the tier's share (FR-LABR-01). */
  workforce: number;
  /** Workers all buildings with road access need. */
  jobs: number;
  /** Workers at work. */
  employed: number;
  /** Residents of houses whose larder holds some food. */
  fedResidents: number;
  /** Residents of houses that no water source reaches (water level 0). */
  dryResidents: number;
}

export function emptyCensus(): Census {
  return { residents: 0, capacity: 0, vacancy: 0, workforce: 0, jobs: 0, employed: 0, fedResidents: 0, dryResidents: 0 };
}

/** True when a house's larder holds any food. */
export function larderHasFood(ctx: SimContext, slot: number): boolean {
  const goods = ctx.content.goods;
  const stock = ctx.state.stock;
  const row = slot * stock.width;
  for (let g = 0; g < goods.length; g++) {
    if (goods[g]?.category === "food" && (stock.data[row + g] as number) > 0) return true;
  }
  return false;
}

/** Counts the city into `out`. */
export function takeCensus(ctx: SimContext, out: Census): Census {
  const state = ctx.state;
  const b = state.buildings;
  const tiers = ctx.content.housing.tiers;
  let residents = 0;
  let capacity = 0;
  let vacancy = 0;
  let workShare = 0;
  let jobs = 0;
  let employed = 0;
  let fed = 0;
  let dry = 0;
  const waterRadius = maxWaterRadius(ctx.content);
  for (let i = 0; i < b.highWater; i++) {
    // Rubble houses nobody and employs nobody.
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const kind = kindOf(ctx.content, b, i);
    if (kind.role === "house") {
      const tier = tiers[b.tier[i] as number];
      if (tier === undefined) continue;
      const here = b.residents[i] as number;
      residents += here;
      capacity += tier.capacity;
      workShare += here * tier.workforcePercent;
      if (here > 0 && larderHasFood(ctx, i)) fed += here;
      if (here > 0 && waterLevelAt(state, ctx.content, b.x[i] as number, b.y[i] as number, b.w[i] as number, b.h[i] as number, waterRadius) === 0) dry += here;
      const room = tier.capacity - here - (b.arriving[i] as number);
      if (room > 0 && hasRoadAccess(ctx, i)) vacancy += room;
      continue;
    }
    const needed = workersNeededBy(ctx, i);
    if (needed === 0 || !hasRoadAccess(ctx, i)) continue;
    jobs += needed;
    employed += staffOf(ctx, i);
  }
  const workforce = (workShare / 100) | 0;
  out.residents = residents;
  out.capacity = capacity;
  out.vacancy = vacancy;
  out.workforce = workforce;
  out.jobs = jobs;
  // A sandbox city staffs every building whatever its people; the count never exceeds them here.
  out.employed = employed > workforce ? workforce : employed;
  out.fedResidents = fed;
  out.dryResidents = dry;
  return out;
}

export interface Mood {
  total: number;
  base: number;
  work: number;
  food: number;
  water: number;
}

/** The mood of a counted city. `total` is exactly `base + work + food + water`. */
export function moodOf(content: ContentDb, census: Census): Mood {
  const def = content.mood;
  let work = 0;
  let food = 0;
  let water = 0;
  if (census.residents > 0) {
    if (census.workforce > 0) {
      work = def.idlePenalty + (((def.employedBonus - def.idlePenalty) * census.employed) / census.workforce | 0);
    }
    food = def.hungryPenalty + (((def.fedBonus - def.hungryPenalty) * census.fedResidents) / census.residents | 0);
    water = ((def.dryPenalty * census.dryResidents) / census.residents) | 0;
  }
  return { total: def.base + work + food + water, base: def.base, work, food, water };
}
