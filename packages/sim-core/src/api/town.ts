// The part of the view that a town with town rules adds (mission 2): its purse, its hands, what
// it makes, its crown, its order and its wave of families. The panels are built against the
// names in this file (docs/planning/m2-build-plan.md, "View fields to agree on").
//
// `treasury` and `labour` were filled by the rules of line 1, the answers for producers and
// goods by those of line 2, those for strands, the order and the wave by line 3. In a town without
// town rules they say "nothing" (null or an empty list). A name stays; what is new comes at the end.
import type { RecipeDef } from "@rc/content";
import { RUIN_RUBBLE } from "../entities/buildings";
import { idOfSlot } from "../entities/stores";
import { dateAtTick } from "../kernel/calendar";
import type { SimContext } from "../kernel/state";
import { emptyCensus, takeCensus, wagesUnpaid } from "../systems/city/census";
import type { Census } from "../systems/city/census";
import type { GoodPolicy } from "./commands";
import type { InputBlockAnswer, OutputBlockAnswer } from "./view";
import {
  POLICY_EMPTY, POLICY_LIMIT, POLICY_REFUSE, acceptsCategory, dayOfTick, hasRoadAccess, isSwitchedOff, kindOf, policyOf, staffOf, workersAskedBy, workersNeededBy,
} from "../systems/city/rules";
import { BOOK_BROUGHT, BOOK_BURNT, BOOK_CLEARED, BOOK_MADE, BOOK_SOLD, BOOK_USED, booked, unitsInTown } from "../systems/goods/book";
import { missingNeed } from "../systems/goods/supply";
import { depositOf, leftFor, lowMark, yearlyTake } from "../systems/hills/ground";
import { hasTool } from "../systems/hills/upkeep";
import { craftsMade } from "../systems/hills/crafts";
import type { CraftAnswer } from "../systems/hills/crafts";
import { cycleWork, missingInput, producerIdle, recipeOf, unitsHeld } from "../systems/goods/production";
import type { ProducerIdle } from "../systems/goods/production";
import { stampAt, stampOf } from "../systems/desirability/desirability";
import { knotStand } from "../systems/mission/knots";
import type { KnotHold } from "../systems/mission/knots";
import { MISSION_LOST, MISSION_MOVED_ON, knotsTiedOn, unitsInStores } from "../systems/mission/mission";
import { ORDER_NONE, ORDER_TAKEN, halfOfOrder, orderAfter, orderPrice, orderRings, ringsOf, sendingNow } from "../systems/mission/order";
import { newcomersStayAway } from "../systems/mission/trouble";
import { homesLack, isCarried, wantedByGoals } from "../systems/mission/visitors";
import { WAVE_ANNOUNCED } from "../systems/mission/wave";
import { cordTicksLeft, hallState, houseTaxParts, monthSum, paysItsWay } from "../systems/economy/month";
import type { HallState } from "../systems/economy/month";
import { riseDelay } from "../systems/housing/housing";
import { familiesCeiling, fullStoreFamilies, placesForFamilies } from "../systems/housing/migration";
import { ANNAL_TAX, ANNAL_WAGES, ANNAL_WAGES_UNPAID, annalRows, lastMonth } from "../systems/mission/annals";

/** Tax and wages of one month in whole rings. `wagesDue` is `wagesPaid + wagesUnpaid`. */
export interface MonthMoneyAnswer {
  readonly tax: number;
  readonly wagesDue: number;
  readonly wagesPaid: number;
  readonly wagesUnpaid: number;
}

/** What the houses of one tier that are on the reckoner's cord bring, before rounding. */
export interface TierTaxAnswer {
  /** Index into ContentDb.housing.tiers. */
  readonly tier: number;
  readonly houses: number;
  readonly residents: number;
  /** Thousandths of a ring a month at the present tax step. */
  readonly taxThousandths: number;
}

/** The purse of a town that pays its own way. */
export interface TreasuryAnswer {
  /** Index into `economy.taxStepsPercent`, and that percentage. */
  readonly taxStep: number;
  readonly taxPercent: number;
  /** Index into `labour.wageSteps`, and that sum: rings a month for every `labour.wageWorkers` hands. */
  readonly wageStep: number;
  readonly wageRings: number;
  /** False where the Council pays the wages, and in a sandbox city. */
  readonly paysWages: boolean;
  /** The tax hall: without a working one no tax comes in. */
  readonly hall: HallState;
  /** The month that was settled last; null before the first month's end. */
  readonly lastMonth: MonthMoneyAnswer | null;
  /** What it would be if the month ended now. */
  readonly ifMonthEnded: MonthMoneyAnswer;
  /** True while the last month's wages were not paid in full: the mood then has `moodUnpaid`. */
  readonly wagesUnpaid: boolean;
  /** Lived-in houses the reckoner has passed lately enough to pay, and those he has not, with their residents. */
  readonly cord: { readonly housesOn: number; readonly housesOff: number; readonly residentsOn: number; readonly residentsOff: number };
  /** Lowest tier first; only tiers with a house on the cord. */
  readonly byTier: readonly TierTaxAnswer[];
  /** Monthly checks a house needs to rise at the present tax step; -1 = no house rises. */
  readonly riseDelay: number;
  /** Families a month at the most by the mood; more a month this year and next year because of a full store (0 = none). */
  readonly familiesCeiling: number;
  readonly fullStoreFamilies: number;
  readonly fullStoreFamiliesNextYear: number;
}

/** One labour sector, in the steward's order. */
export interface SectorAnswer {
  /** Index into ContentDb.labour.sectors. */
  readonly sector: number;
  readonly on: boolean;
  /** Hands its switched-on buildings with road access need, and have. */
  readonly jobs: number;
  readonly employed: number;
  /** Hands its buildings that are switched off (themselves or with the sector) would need. */
  readonly jobsOff: number;
  /** Buildings with road access that need hands or are switched off. */
  readonly buildings: number;
}

/** Who works where, and what the steward has decided about it. */
export interface LabourAnswer {
  /** Whether the order and the switches can be changed in this town. */
  readonly open: boolean;
  /** First served first. */
  readonly sectors: readonly SectorAnswer[];
  readonly workforce: number;
  readonly employed: number;
  /** Field hands between harvest and sowing: neither at work nor unemployed. */
  readonly seasonal: number;
  readonly unemployed: number;
  readonly unemployedPercent: number;
  /** Jobs nobody fills. */
  readonly openJobs: number;
  readonly shortagePercent: number;
  /** Above `labour.unemploymentWarnPercent` / `labour.shortageWarnPercent`. */
  readonly manyUnemployed: boolean;
  readonly manyOpenJobs: boolean;
}


export type { ProducerIdle };

/** A good a producer holds. */
export interface ProducerStock {
  /** Index into ContentDb.goods. */
  readonly good: number;
  readonly units: number;
  readonly room: number;
}

/** The ground a site works in, where it runs out (systems/hills/ground.ts). */
export interface GroundAnswer {
  /** Units left in its reach, and what it takes in a year with every hand. */
  readonly left: number;
  readonly yearly: number;
  /** True while less is left than `deposits.lowYears` years take. */
  readonly low: boolean;
  /** True where it comes back by itself, as in a thicket. */
  readonly growsBack: boolean;
}

/** What a building uses up beside the inputs of a recipe: the tools of a quarry, the cords of the School (systems/hills/needs.ts). */
export interface SupplyAnswer extends ProducerStock {
  /** False while it works without: slowly, or with the plainer service. */
  readonly enough: boolean;
  /** While none lies there: why no yard and no maker brings it; null when a load can come. */
  readonly block: InputBlockAnswer | null;
}

/** A building that makes goods (line 2). */
export interface ProducerAnswer {
  /** Index into the kind's `producer.recipes`. */
  readonly recipe: number;
  /** Share of the running cycle that is done. */
  readonly progressPercent: number;
  readonly inputs: readonly ProducerStock[];
  readonly output: ProducerStock;
  /** Null where the ground never runs out. */
  readonly ground: GroundAnswer | null;
  /** Null while it works. */
  readonly idle: ProducerIdle | null;
  /** The good it lacks, as an index into ContentDb.goods; -1 unless it stands still for "noInput". */
  readonly waitsFor: number;
  /**
   * What stands between it and the other end of its road, and the building at fault: for
   * "noInput" why no yard and no maker brings the good (null = a load can come), else why
   * what it made has no taker (from the moment it would send a carter; null = it has one).
   */
  readonly block: InputBlockAnswer | OutputBlockAnswer | null;
}

/** What a store does with one good (PRD FR-STOR-02). */
export interface GoodPolicyAnswer {
  readonly policy: GoodPolicy;
  /** For "limit" the most units it keeps; else 0. */
  readonly limit: number;
}

/** One good in the town's book (line 2). */
export interface GoodFlowAnswer {
  /** Index into ContentDb.goods. */
  readonly good: number;
  /** Units made and used up in the last closed month. */
  readonly made: number;
  readonly used: number;
  /** Units in stores now. */
  readonly stored: number;
  /** Units outside the stores and the larders now: in workshops, stalls, courts and plots, and on the road. */
  readonly elsewhere: number;
  /** Units lost in the last closed month: in fires, and with buildings that were cleared. */
  readonly burnt: number;
  readonly cleared: number;
  /** The running month so far. */
  readonly madeNow: number;
  readonly usedNow: number;
  /** Units sent out for Naveth's order or sold to a caravan: in the last closed month, and in the running one. */
  readonly sold: number;
  readonly soldNow: number;
  /** Units a caravan sold or gave to the stores: in the last closed month, and in the running one. */
  readonly brought: number;
  readonly broughtNow: number;
}

/** One knot of a strand (line 3). */
export interface KnotAnswer {
  /** Index into `ContentDb.strands.knots`. */
  readonly knot: number;
  readonly tied: boolean;
  /** Whether its condition holds now. */
  readonly holds: boolean;
  /** Months in a row towards being tied (while loose) or towards coming loose (while tied). */
  readonly monthsTowardsTied: number;
  readonly monthsTowardsLoose: number;
  /**
   * The live value against its bound: percent, months or years. The knot asks for at least the
   * bound, "labour_in_balance" for at most it (`atMost`).
   */
  readonly value: number;
  readonly bound: number;
  readonly atMost: boolean;
  /** What stands in the way now, one plain cause; null while the condition holds. */
  readonly hold: KnotHold | null;
  /** Id of a house that lacks what is asked for, to go and see; -1 where none can be shown. */
  readonly house: number;
  /** Tied, but coming loose; and the monthly checks left until it is (0 while it is not frayed). */
  readonly frayed: boolean;
  readonly monthsLeft: number;
  /** For a knot that asks for crafts, those that count now; else empty. */
  readonly crafts: readonly CraftAnswer[];
}

/** One strand of the crown (line 3). */
export interface StrandAnswer {
  /** Index into `ContentDb.strands.strands`. */
  readonly strand: number;
  readonly tied: number;
  readonly knots: readonly KnotAnswer[];
}

/** The open order for household ware (line 3). */
export interface WareOrderAnswer {
  /** Units asked for, and sent so far. */
  readonly asked: number;
  readonly sent: number;
  /** The last day on which it can be sent, counted from tick 0. */
  readonly lastDay: number;
  /** False while the card waits for its answer; then the units taken on: all or half of those asked for. */
  readonly answered: boolean;
  readonly taken: number;
  /** Days left, today counted. */
  readonly daysLeft: number;
  /** Units in the stores that could go out now, good by good, and what one hundred of each bring in rings. */
  readonly goods: readonly WareOrderGood[];
  /** Rings it has brought so far. */
  readonly rings: number;
  /** What Naveth asks for next if it ended now. */
  readonly next: number;
  /** Units the answer "half" takes on; and what sending everything that is ready would send and bring now. */
  readonly half: number;
  readonly ready: { readonly units: number; readonly rings: number };
  /**
   * What could go now without taking it from the homes or from a deed the Council still pays for
   * (D_mission_2_way_out): the sum of the goods' `spare`, and what it would bring.
   */
  readonly spare: { readonly units: number; readonly rings: number };
}

/** One of the goods that fill an order. */
export interface WareOrderGood {
  /** Index into ContentDb.goods. */
  readonly good: number;
  /** Units in the stores that could go out now. */
  readonly stored: number;
  readonly ringsPerHundred: number;
  /** Units the homes that use it lack until their larders are full; 0 where no court brings it to them, and while the purse is in debt: rings come first then. */
  readonly homes: number;
  /** Units a deed the Council still pays for, or a goal still to be reached, asks to have in store. */
  readonly deed: number;
  /** Units of it that could go now and leave both alone, no more than is owed with the goods before it. */
  readonly spare: number;
}

/** Families who will come together (line 3). */
export interface FamilyWaveAnswer {
  readonly families: number;
  /** The day they come, counted from tick 0. */
  readonly day: number;
  /** Days until then, and the families who would find a free place if they came now. */
  readonly daysLeft: number;
  readonly places: number;
}

/** What a building or a road tile does to the ground around it (systems/desirability/). */
export interface StampAnswer {
  /** Value on its own tiles, how far around it reaches, and what it adds on each tile of the ring at that distance (0 = its own). */
  readonly amount: number;
  readonly reach: number;
  readonly byDistance: readonly number[];
}

/** Why a house does not rise now, the first that holds in this order. */
export type RiseHold =
  /** Nobody lives in it. */
  | "empty"
  /** A need of its own tier fails: it may fall. */
  | "falling"
  /** It is of the highest tier. */
  | "highest"
  /** A need of the next tier is not met (`nextNeeds` says which). */
  | "needs"
  /** Everything is there, but at this tax no house rises. */
  | "tax"
  /** Everything is there; it waits for its monthly checks. */
  | "months";

const census = emptyCensus();

export function treasuryAnswer(ctx: SimContext): TreasuryAnswer | null {
  const { state, content } = ctx;
  if (content.town === null) return null;
  const b = state.buildings;
  const cord = { housesOn: 0, housesOff: 0, residentsOn: 0, residentsOff: 0 };
  const tiers = content.housing.tiers.map((_, tier) => ({ tier, houses: 0, residents: 0, taxThousandths: 0 }));
  for (let i = 0; i < b.highWater; i++) {
    const residents = b.residents[i] as number;
    if (b.alive[i] !== 1 || residents === 0 || kindOf(content, b, i).role !== "house") continue;
    if (cordTicksLeft(ctx, i) === 0) {
      cord.housesOff += 1;
      cord.residentsOff += residents;
      continue;
    }
    cord.housesOn += 1;
    cord.residentsOn += residents;
    const row = tiers[b.tier[i] as number];
    if (row === undefined) continue;
    row.houses += 1;
    row.residents += residents;
    row.taxThousandths += houseTaxParts(ctx, i);
  }
  const paid = lastMonth(state, ANNAL_WAGES, 0);
  const unpaid = lastMonth(state, ANNAL_WAGES_UNPAID, 0);
  const year = dateAtTick(content.calendar, state.tick).yearIndex + 1;
  return {
    taxStep: state.taxStep, taxPercent: content.economy.taxStepsPercent[state.taxStep] as number,
    wageStep: state.wageStep, wageRings: content.labour.wageSteps[state.wageStep] as number,
    paysWages: paysItsWay(ctx) && state.councilPaysWages === 0,
    hall: hallState(ctx),
    lastMonth: annalRows(state) === 0 ? null : { tax: lastMonth(state, ANNAL_TAX, 0), wagesDue: paid + unpaid, wagesPaid: paid, wagesUnpaid: unpaid },
    ifMonthEnded: monthSum(ctx, takeCensus(ctx, census)),
    wagesUnpaid: wagesUnpaid(ctx),
    cord, byTier: tiers.filter((row) => row.houses > 0),
    riseDelay: riseDelay(ctx),
    familiesCeiling: familiesCeiling(ctx),
    fullStoreFamilies: fullStoreFamilies(ctx, year), fullStoreFamiliesNextYear: fullStoreFamilies(ctx, year + 1),
  };
}

/** Unemployed and open jobs of a counted city, and their shares in percent, rounded down. */
export function handsOf(counted: Census): { unemployed: number; unemployedPercent: number; openJobs: number; shortagePercent: number } {
  const unemployed = counted.workforce - counted.employed - counted.seasonal;
  const openJobs = counted.jobs > counted.employed ? counted.jobs - counted.employed : 0;
  return {
    unemployed, unemployedPercent: counted.workforce === 0 ? 0 : ((unemployed * 100) / counted.workforce) | 0,
    openJobs, shortagePercent: counted.jobs === 0 ? 0 : ((openJobs * 100) / counted.jobs) | 0,
  };
}

export function labourAnswer(ctx: SimContext): LabourAnswer {
  const { state, content } = ctx;
  const b = state.buildings;
  const rows = content.labour.sectors.map((_, sector) => ({ sector, on: state.sectorsOff[sector] === 0, jobs: 0, employed: 0, jobsOff: 0, buildings: 0 }));
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const row = rows[kindOf(content, b, i).sector];
    if (row === undefined || !hasRoadAccess(ctx, i)) continue;
    if (isSwitchedOff(ctx, i)) {
      row.jobsOff += workersAskedBy(ctx, i);
      row.buildings += 1;
      continue;
    }
    const needed = workersNeededBy(ctx, i);
    if (needed === 0) continue;
    row.jobs += needed;
    row.employed += staffOf(ctx, i);
    row.buildings += 1;
  }
  const counted = takeCensus(ctx, census);
  const hands = handsOf(counted);
  return {
    open: content.town !== null,
    sectors: Array.from(state.sectorOrder, (sector) => rows[sector] as SectorAnswer),
    workforce: counted.workforce, employed: counted.employed, seasonal: counted.seasonal, ...hands,
    manyUnemployed: hands.unemployed * 100 > content.labour.unemploymentWarnPercent * counted.workforce,
    manyOpenJobs: hands.openJobs * 100 > content.labour.shortageWarnPercent * counted.jobs,
  };
}

// ------------------------------------------------ line 2 fills these (systems/goods/)

function groundAnswer(ctx: SimContext, slot: number, recipe: RecipeDef): GroundAnswer | null {
  const kind = kindOf(ctx.content, ctx.state.buildings, slot);
  const deposit = depositOf(ctx, kind);
  if (deposit === null) return null;
  const left = leftFor(ctx, slot, kind);
  return { left, yearly: yearlyTake(ctx, recipe), low: left < lowMark(ctx, recipe), growsBack: deposit.regrowMonths > 0 };
}

/** What the quarry or the post in a slot uses up; null for a building that needs nothing like that, and for rubble. */
export function supplyAnswer(ctx: SimContext, slot: number, blockOf: (slot: number) => InputBlockAnswer | null): SupplyAnswer | null {
  const b = ctx.state.buildings;
  const kind = kindOf(ctx.content, b, slot);
  const upkeep = kind.producer?.upkeep ?? null;
  const need = upkeep ?? kind.consumes;
  if (need === null || b.ruin[slot] === RUIN_RUBBLE) return null;
  const units = unitsHeld(ctx, slot, need.good);
  const enough = upkeep !== null ? hasTool(ctx, slot, upkeep, staffOf(ctx, slot)) : units >= (kind.consumes?.units ?? 0);
  return { good: need.good, units, room: need.room, enough, block: missingNeed(ctx, slot) === need.good ? blockOf(slot) : null };
}

/** The producer in a slot, or null when the building there makes nothing or is rubble. */
export function producerAnswer(ctx: SimContext, slot: number, blockOf: (slot: number, idle: ProducerIdle | null) => ProducerAnswer["block"]): ProducerAnswer | null {
  const b = ctx.state.buildings;
  const kind = kindOf(ctx.content, b, slot);
  const producer = kind.producer;
  if (producer === null || b.ruin[slot] === RUIN_RUBBLE) return null;
  const recipe = recipeOf(ctx, slot, producer);
  const idle = producerIdle(ctx, slot, producer);
  return {
    recipe: producer.recipes[b.state[slot] as number] === undefined ? 0 : (b.state[slot] as number),
    progressPercent: (((b.work[slot] as number) * 100) / cycleWork(kind, recipe)) | 0,
    inputs: recipe.inputs.map((input) => ({ good: input.good, units: unitsHeld(ctx, slot, input.good), room: producer.inputRoom })),
    output: { good: recipe.output.good, units: unitsHeld(ctx, slot, recipe.output.good), room: producer.outputRoom },
    ground: groundAnswer(ctx, slot, recipe),
    idle,
    waitsFor: idle === "noInput" ? missingInput(ctx, slot, recipe) : -1,
    block: blockOf(slot, idle),
  };
}

/** What a store or a court does with a good; null when the building in the slot does not keep it. */
export function goodPolicyAnswer(ctx: SimContext, slot: number, good: number): GoodPolicyAnswer | null {
  const { storage, vendor } = kindOf(ctx.content, ctx.state.buildings, slot);
  const kept = storage !== null ? storage.accepts : vendor !== null ? vendor.sells : null;
  if (ctx.content.town === null || kept === null || !acceptsCategory(kept, ctx.content.goods[good]?.category)) return null;
  const policy = policyOf(ctx.state, slot, good);
  if (policy >= POLICY_LIMIT) return { policy: "limit", limit: policy - POLICY_LIMIT };
  return { policy: policy === POLICY_REFUSE ? "refuse" : policy === POLICY_EMPTY ? "empty" : "take", limit: 0 };
}

/** Every good the town makes, uses or stores; no rows in a town without town rules. */
export function goodsBookAnswer(ctx: SimContext): GoodFlowAnswer[] {
  const out: GoodFlowAnswer[] = [];
  if (ctx.content.town === null) return out;
  for (let good = 0; good < ctx.content.goods.length; good++) {
    const stored = unitsInStores(ctx, good);
    const row: GoodFlowAnswer = {
      good, made: booked(ctx, BOOK_MADE, good), used: booked(ctx, BOOK_USED, good), stored,
      elsewhere: unitsInTown(ctx, good) - stored, burnt: booked(ctx, BOOK_BURNT, good), cleared: booked(ctx, BOOK_CLEARED, good),
      madeNow: booked(ctx, BOOK_MADE, good, true), usedNow: booked(ctx, BOOK_USED, good, true),
      sold: booked(ctx, BOOK_SOLD, good), soldNow: booked(ctx, BOOK_SOLD, good, true),
      brought: booked(ctx, BOOK_BROUGHT, good), broughtNow: booked(ctx, BOOK_BROUGHT, good, true),
    };
    if (row.made + row.used + row.stored + row.elsewhere + row.burnt + row.cleared + row.madeNow + row.usedNow + row.sold + row.soldNow + row.brought + row.broughtNow > 0) out.push(row);
  }
  return out;
}

// ------------------------------------------------ line 3 fills these (systems/mission/)

function craftsOf(ctx: SimContext, knot: number): CraftAnswer[] {
  const condition = ctx.content.strands?.knots[knot]?.condition;
  return condition?.kind === "crafts_made" ? craftsMade(ctx, condition.months) : [];
}

/** The strands of the crown with the knots this mission has, in the order of the data; empty in a mission without knots. */
export function strandAnswers(ctx: SimContext): StrandAnswer[] {
  const { state, content } = ctx;
  const rules = content.strands;
  if (rules === null || state.knotsOn.indexOf(1) < 0) return [];
  return rules.strands.map((_, strand) => {
    const knots: KnotAnswer[] = [];
    for (let knot = 0; knot < rules.knots.length; knot++) {
      if (rules.knots[knot]?.strand !== strand || state.knotsOn[knot] !== 1) continue;
      const tied = state.knotsTied[knot] === 1;
      const months = state.knotMonths[knot] as number;
      const { holds, value, bound, hold, house } = knotStand(ctx, knot);
      knots.push({
        knot, tied, holds, monthsTowardsTied: tied ? 0 : months, monthsTowardsLoose: tied ? months : 0,
        value, bound, atMost: rules.knots[knot]?.condition.kind === "labour_in_balance", hold,
        house: house < 0 ? -1 : idOfSlot(state.buildings, house),
        frayed: tied && months > 0, monthsLeft: tied && months > 0 ? rules.looseMonths - months : 0,
        crafts: craftsOf(ctx, knot),
      });
    }
    return { strand, tied: knotsTiedOn(ctx, strand), knots };
  });
}

/** The open order, or null. */
export function wareOrderAnswer(ctx: SimContext): WareOrderAnswer | null {
  const { state, content } = ctx;
  if (state.orderStage === ORDER_NONE || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return null;
  const goods: WareOrderGood[] = [];
  let owed = state.orderStage === ORDER_TAKEN ? state.orderTaken - state.orderSent : 0;
  let units = 0;
  let value = state.orderValue;
  for (let good = 0; good < content.goods.length; good++) {
    if (state.orderGoods[good] !== 1) continue;
    const stored = unitsInStores(ctx, good);
    const homes = state.funds >= 0 && isCarried(ctx, good) ? homesLack(ctx, good) : 0;
    const deed = wantedByGoals(ctx, good);
    const left = stored - homes - deed;
    const spare = left <= 0 ? 0 : left < owed ? left : owed;
    owed -= spare;
    units += spare;
    value += spare * orderPrice(ctx, good);
    goods.push({ good, stored, ringsPerHundred: orderPrice(ctx, good), homes, deed, spare });
  }
  return {
    asked: state.orderAsked, sent: state.orderSent, lastDay: state.orderLastDay,
    answered: state.orderStage === ORDER_TAKEN, taken: state.orderTaken,
    daysLeft: state.orderLastDay - dayOfTick(content, state.tick) + 1,
    goods, rings: orderRings(state), next: orderAfter(state),
    half: halfOfOrder(state.orderAsked), ready: sendingNow(ctx),
    spare: { units, rings: ringsOf(value) - orderRings(state) },
  };
}

/** The families who are announced, or null. */
export function familyWaveAnswer(ctx: SimContext): FamilyWaveAnswer | null {
  const { state, content } = ctx;
  if (state.waveStage !== WAVE_ANNOUNCED || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return null;
  return {
    families: state.waveFamilies, day: state.waveDay, daysLeft: state.waveDay - dayOfTick(content, state.tick),
    places: newcomersStayAway(ctx, takeCensus(ctx, census)) ? 0 : placesForFamilies(ctx),
  };
}

/** The stamp of a building kind or a road kind (by id), or null when it leaves the ground as it is. */
export function stampAnswer(ctx: SimContext, id: string): StampAnswer | null {
  const kind = ctx.content.buildings.find((entry) => entry.id === id);
  const stamp = kind !== undefined ? stampOf(kind) : (ctx.content.roads.find((road) => road.id === id)?.desirability ?? null);
  if (stamp === null) return null;
  const byDistance: number[] = [];
  for (let d = 0; d <= stamp.reach; d++) byDistance.push(stampAt(stamp, d));
  return { amount: stamp.amount, reach: stamp.reach, byDistance };
}
