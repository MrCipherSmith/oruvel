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
// A town without residents has these parts at 0.
//
// A TOWN THAT PAYS ITS OWN WAY (content with town rules, mission 2) adds four parts and one line:
//   tax     moodPerTaxStepBelow for each step under the default, moodPerTaxStepAbove for each over it;
//   wage    moodPerWageStep for each step away from the default, up or down;
//   unpaid  unpaidWagesMood in place of the wage part, whatever step is chosen, while the last
//           month's wages were not paid in full (systems/economy/month.ts);
//   healer  healedBonus x residents in a house in a healer's care / residents;
//   cut     what the ends of the scale take off or add: the mood stays within 0 and 100.
// Tax and wage count for an empty town too, because those who might come have heard of them.
// The wage parts are 0 where the Council pays the wages. Hands of the field between harvest and
// sowing count as at work in the part for work (SEASONAL HANDS). Mission 1 has none of this.
// The parts are returned beside the total and always sum to it.
//
// A TREAT bought from a visiting caravan adds `treat` in any town while it lasts, in proportion to the
// residents who had some (systems/mission/visitors.ts).
//
// A FEAST of a Keeper adds the points of data/keepers.json for as many days as they say; one after the other never adds up (systems/keepers/feast.ts).
//
// THE SILENCE of a Keeper takes `silentMood` off in a town with people, once, however many are silent (systems/keepers/boons.ts).
//
// SEASONAL HANDS (PRD FR-LABR-06, decision D_campaign_arc). A plot needs its field hands from
// sowing until the harvest is carted. In between they wait for the water, and a town of
// farmers would read as a town of idlers for half the year. So the hands that the idle plots
// with a road will ask for at sowing are counted by themselves, up to the number of people
// without work: neither at work nor unemployed. They are not paid. Those a works lodge leads (systems/works/seasonal.ts) are at work.
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SimContext } from "../../kernel/state";
import { ANNAL_WAGES_UNPAID, lastMonth } from "../mission/annals";
import { silenceMood } from "../keepers/boons";
import { feastMood } from "../keepers/feasts-past";
import { GIFT_MOOD, giftNow } from "../mission/guest-state";
import { treatMoodOf } from "../mission/visitor-state";
import { handsOfAges, workIn } from "../families/ages";
import { familyRules } from "../families/family-state";
import { COL_EXTRA, rowOf } from "../works/works-state";
import { PLOT_IDLE, PLOT_SOWN, hasRoadAccess, houseWater, isSwitchedOff, kindOf, staffOf, workersNeeded, workersNeededBy } from "./rules";

export interface Census {
  /** People living in houses. */
  residents: number;
  /** Places in all houses at their present tier. */
  capacity: number;
  /** Free places in lots that have road access, not counting families on their way. */
  vacancy: number;
  /** Residents who work: `handsByTier`, and in a town that raises its own also by their ages (systems/families/ages.ts). */
  workforce: number;
  /** The sum over houses of residents x the tier's share (FR-LABR-01). */
  handsByTier: number;
  /** Workers all buildings with road access need. */
  jobs: number;
  /** Workers at work. */
  employed: number;
  /** Residents of houses whose larder holds some food. */
  fedResidents: number;
  /** Residents of houses that no water source reaches (water level 0). */
  dryResidents: number;
  /** Field hands between harvest and sowing (SEASONAL HANDS); 0 in a town without town rules. */
  seasonal: number;
  /** Residents of houses in a healer's care; 0 in a town without town rules. */
  healedResidents: number;
  /** Residents of sick houses: none of them works (systems/risk/health.ts). */
  sickResidents: number;
}

export function emptyCensus(): Census {
  return { residents: 0, capacity: 0, vacancy: 0, workforce: 0, handsByTier: 0, jobs: 0, employed: 0, fedResidents: 0, dryResidents: 0, seasonal: 0, healedResidents: 0, sickResidents: 0 };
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
  let workOfAges = 0;
  let jobs = 0;
  let employed = 0;
  let fed = 0;
  let dry = 0;
  let fieldHands = 0;
  let ledHands = 0;
  let healed = 0;
  let sick = 0;
  const town = ctx.content.town;
  const timers = state.serviceUntil;
  const { families } = state;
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
      // The sick stay at home, and somebody stays with them.
      if (b.sickDays[i] === 0) {
        workShare += here * tier.workforcePercent;
        if (families.on === 1) workOfAges += workIn(families, familyRules(ctx.content), i);
      } else sick += here;
      if (here > 0 && larderHasFood(ctx, i)) fed += here;
      if (here > 0 && houseWater(ctx, i) === 0) dry += here;
      if (town !== null && here > 0 && (timers.data[i * timers.width + town.healService] as number) > state.tick) healed += here;
      const room = tier.capacity - here - (b.arriving[i] as number);
      if (room > 0 && hasRoadAccess(ctx, i)) vacancy += room;
      continue;
    }
    const needed = workersNeededBy(ctx, i);
    if (town !== null && !town.seasonalHandsAreIdle && kind.plot !== null && b.state[i] === PLOT_IDLE && !isSwitchedOff(ctx, i) && hasRoadAccess(ctx, i)) {
      // Those who still bring in a crop that was left behind are at work already.
      const waiting = workersNeeded(kind, b.w[i] as number, b.h[i] as number, PLOT_SOWN) - needed;
      if (waiting > 0) fieldHands += waiting;
    }
    if (kind.role === "lodge") ledHands += rowOf(state.works, i, COL_EXTRA) * (ctx.content.works?.crewSize ?? 0);
    if (needed === 0 || !hasRoadAccess(ctx, i)) continue;
    jobs += needed;
    employed += staffOf(ctx, i);
  }
  const handsByTier = (workShare / 100) | 0;
  const workforce = families.on === 1 ? handsOfAges(familyRules(ctx.content), handsByTier, workOfAges, residents - sick) : handsByTier;
  out.residents = residents;
  out.capacity = capacity;
  out.vacancy = vacancy;
  out.workforce = workforce;
  out.handsByTier = handsByTier;
  out.jobs = jobs;
  // A sandbox city staffs every building whatever its people; the count never exceeds them here.
  out.employed = employed > workforce ? workforce : employed;
  out.fedResidents = fed;
  out.dryResidents = dry;
  fieldHands = fieldHands > ledHands ? fieldHands - ledHands : 0;
  const free = workforce - out.employed;
  out.seasonal = fieldHands < free ? fieldHands : free;
  out.healedResidents = healed;
  out.sickResidents = sick;
  return out;
}

export interface Mood {
  total: number;
  base: number;
  work: number;
  food: number;
  water: number;
  tax: number;
  wage: number;
  unpaid: number;
  healer: number;
  treat: number;
  /** What guests from a far land showed or told (systems/mission/guests.ts). */
  guests: number;
  /** A feast of a Keeper, while it is remembered. */
  feast: number;
  /** A Keeper is silent: 0 or less. */
  silence: number;
  cut: number;
}

/** True while the last month's wages were not paid in full. */
export function wagesUnpaid(ctx: SimContext): boolean {
  return lastMonth(ctx.state, ANNAL_WAGES_UNPAID, 0) > 0;
}

/** The mood of a counted city, 0..100. `total` is exactly the sum of the other fields. */
export function moodOf(ctx: SimContext, census: Census): Mood {
  const { content, state } = ctx;
  const def = content.mood;
  let work = 0;
  let food = 0;
  let water = 0;
  let healer = 0;
  if (census.residents > 0) {
    if (census.workforce > 0) {
      work = def.idlePenalty + (((def.employedBonus - def.idlePenalty) * (census.employed + census.seasonal)) / census.workforce | 0);
    }
    food = def.hungryPenalty + (((def.fedBonus - def.hungryPenalty) * census.fedResidents) / census.residents | 0);
    water = ((def.dryPenalty * census.dryResidents) / census.residents) | 0;
    healer = ((def.healedBonus * census.healedResidents) / census.residents) | 0;
  }
  let tax = 0;
  let wage = 0;
  let unpaid = 0;
  if (content.town !== null) {
    const { economy, labour } = content;
    const steps = state.taxStep - economy.defaultTaxStep;
    tax = steps > 0 ? steps * economy.moodPerTaxStepAbove : (0 - steps) * economy.moodPerTaxStepBelow;
    if (state.councilPaysWages === 0) {
      if (wagesUnpaid(ctx)) unpaid = content.town.unpaidWagesMood;
      else wage = (state.wageStep - labour.defaultWageStep) * labour.moodPerWageStep;
    }
  }
  const treat = treatMoodOf(state.visitors, state.tick, census.residents);
  const guests = census.residents > 0 ? giftNow(state.guests, GIFT_MOOD, state.tick) : 0;
  const feast = census.residents > 0 ? feastMood(ctx) : 0;
  const silence = census.residents > 0 ? silenceMood(ctx) : 0;
  const sum = def.base + work + food + water + tax + wage + unpaid + healer + treat + guests + feast + silence;
  const total = sum < 0 ? 0 : sum > 100 ? 100 : sum;
  return { total, base: def.base, work, food, water, tax, wage, unpaid, healer, treat, guests, feast, silence, cut: total - sum };
}
