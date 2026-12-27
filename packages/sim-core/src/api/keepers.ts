// What the view says of the Keepers (systems/keepers): everything their page, the shrine's panel and the lines about boons need.
// Nothing here is a rule. What the day will do as it stands is reckoned by the functions that do it on the day.
import type { BoonKind } from "@rc/content";
import type { RejectReason } from "./commands";
import type { SimContext } from "../kernel/state";
import { RUIN_RUBBLE } from "../entities/buildings";
import { dayOfTick, hasRoadAccess, kindOf } from "../systems/city/rules";
import { spareInStores } from "../systems/goods/cartage";
import { ANSWER_FEASTED, ANSWER_OFFERED, ANSWER_TENDED } from "../systems/keepers/keeper-state";
import type { KeeperRow } from "../systems/keepers/keeper-state";
import { checkHoldFeast, feastPrice, feastWay, lastDayFor } from "../systems/keepers/feast";
import type { FeastWay } from "../systems/keepers/feast";
import { feastMoodNow } from "../systems/keepers/feasts-past";
import { promisedUnits } from "../systems/mission/requests";
import { amountNow, gathered, nextDay, shrineRoom, underWay } from "../systems/keepers/offering";
import { cordsAfter } from "../systems/keepers/reckoning";
import { isEnough, keeperOf, tendedNow } from "../systems/keepers/tended";
import { unitsInStores } from "../systems/mission/mission";

/** Residents a Keeper's walkers have reached, all residents, and whether that is enough for "Tended". */
export interface TendedAnswer {
  readonly served: number;
  readonly all: number;
  readonly enough: boolean;
}

/** The three questions, each answered with yes (true) or no. */
export interface YesAnswer {
  readonly tended: boolean;
  readonly offered: boolean;
  readonly feasted: boolean;
}

/** The next day of answer, and what it would do if it came now with the town as it stands. */
export interface DayAnswer extends YesAnswer {
  /** The day, counted from tick 0, on whose first tick the Keeper asks, and the days until then. */
  readonly day: number;
  readonly daysLeft: number;
  /** True while this Keeper has never asked in this town. */
  readonly first: boolean;
  /** Cords after it. */
  readonly after: number;
}

/**
 * Why nothing (more) of an offering is on its way, one plain cause each, the first that holds:
 *   whole    the shrines hold all of it;             off       the steward has switched the gathering off;
 *   noShrine none stands;
 *   coming   a carter is on the way;                 noRoad    no shrine has a road;
 *   boxFull  the shrines are full, one more is needed; noGoods  the stores hold none of it;
 *   others   workshops, stalls and courts come first; carter   it is there; the next carter, or a road to the shrine, is missing.
 */
export const OFFERING_WAITS = ["whole", "off", "noShrine", "coming", "noRoad", "boxFull", "noGoods", "others", "carter"] as const;
export type OfferingWait = (typeof OFFERING_WAITS)[number];

export interface OfferingAnswer {
  /** Index into `content.goods`. */
  readonly good: number;
  /** Units asked for; `fixed` once the notice was given, before that the number still follows the residents. */
  readonly amount: number;
  readonly fixed: boolean;
  /** Units in the shrines, on the way to them, and in the town's stores. */
  readonly held: number;
  readonly underWay: number;
  readonly stored: number;
  /** False while the steward has switched the gathering off ("setOffering"). */
  readonly on: boolean;
  readonly wait: OfferingWait;
}

/** What a Keeper's feast is doing: none, being prepared, on the way to its place, standing there, going home. */
export const FEAST_STAGES = ["none", "preparing", "walking", "standing", "homeward"] as const;
export type FeastStage = (typeof FEAST_STAGES)[number];

export interface FeastAnswer {
  /** What one costs the town as it stands. */
  readonly rings: number;
  readonly food: number;
  /** Units of food in the stores, of which it is paid. */
  readonly stored: number;
  /** Why "holdFeast" would be refused now, or null. */
  readonly refused: RejectReason | null;
  /** True when a feast was held since the Keeper's last day of answer: it counts for the next one. */
  readonly held: boolean;
  readonly stage: FeastStage;
  /** "preparing": the day on whose first tick it sets out. "standing": the day on whose first tick it goes home. Else -1. */
  readonly day: number;
  /** Id of the procession's walker while it is out, or -1. */
  readonly walker: number;
  /** The last day on which one can be ordered so that it counts for the next day of answer, by the way as it is now; -1 when the Keeper asks nothing or no way leads to its place. May lie in the past. */
  readonly lastDay: number;
  /** Days the mood of the town's last feast still lasts, whoever it was for. */
  readonly moodDays: number;
  /** What it adds to the mood; 0 when it is over. */
  readonly mood: number;
  /** Whether the feast that is under way is a great one. */
  readonly isGreat: boolean;
  /** The great feast; null in a mission without one. */
  readonly great: GreatFeastAnswer | null;
}

export interface GreatFeastAnswer {
  readonly rings: number;
  readonly food: number;
  /** What has to be there beside the food: units, what the stores hold, and what of that is promised to a neighbour and not sent yet. */
  readonly goods: readonly { readonly good: number; readonly units: number; readonly stored: number; readonly promised: number }[];
  /** True when paying for it would take from what is promised to a neighbour. */
  readonly breaksWord: boolean;
  readonly prepDays: number;
  readonly mood: number;
  readonly moodDays: number;
  readonly refused: RejectReason | null;
  /** As `FeastAnswer.lastDay`. */
  readonly lastDay: number;
}

/** A boon of the data, and whether the town has cords enough for it now. */
export interface BoonAnswer {
  readonly what: BoonKind;
  /** "output": index into `content.goods`. -1 for the others. */
  readonly good: number;
  readonly amount: number;
  readonly cords: number;
  readonly active: boolean;
}

export interface KeeperAnswer {
  /** Index into `content.keepers.keepers`. */
  readonly keeper: number;
  /** Cords tied, 0 to MOST_CORDS; at 0 the Keeper is silent. */
  readonly bond: number;
  /** Shrines of this Keeper that stand, and those of them with at least one hand. */
  readonly shrines: number;
  readonly manned: number;
  /** The town at this moment. */
  readonly now: TendedAnswer;
  /** The months of the Keeper that have ended this year, added up; null before the first. */
  readonly soFar: TendedAnswer | null;
  /** The Keeper's last whole time; null before there was one. */
  readonly last: TendedAnswer | null;
  readonly offering: OfferingAnswer;
  readonly feast: FeastAnswer;
  /** Null while the Keeper asks nothing, because the town never had a shrine of it. */
  readonly next: DayAnswer | null;
  /** Days of answer held so far, and what was answered on the last of them; null before the first. */
  readonly asked: number;
  readonly answered: YesAnswer | null;
  readonly boons: readonly BoonAnswer[];
}

interface Shrines { readonly standing: number; readonly manned: number; readonly withRoad: number; readonly room: number }

function shrinesOf(ctx: SimContext, row: KeeperRow): Shrines {
  const b = ctx.state.buildings;
  const { service, offering } = keeperOf(ctx, row);
  let [standing, manned, withRoad, room] = [0, 0, 0, 0];
  for (let slot = 0; slot < b.highWater; slot++) {
    if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE || kindOf(ctx.content, b, slot).service !== service) continue;
    standing++;
    if ((b.staff[slot] as number) > 0) manned++;
    if (hasRoadAccess(ctx, slot)) withRoad++;
    room += shrineRoom(ctx, slot, offering);
  }
  return { standing, manned, withRoad, room };
}

function offeringAnswer(ctx: SimContext, row: KeeperRow, shrines: Shrines): OfferingAnswer {
  const { offering: good } = keeperOf(ctx, row);
  const [amount, held, coming, stored] = [amountNow(ctx, row), gathered(ctx, row), underWay(ctx, row), unitsInStores(ctx, good)];
  const wait = (): OfferingWait => {
    if (held >= amount) return "whole";
    if (row.gatherOff === 1) return "off";
    if (shrines.standing === 0) return "noShrine";
    if (coming > 0) return "coming";
    if (shrines.withRoad === 0) return "noRoad";
    if (shrines.room === 0) return "boxFull";
    if (stored === 0) return "noGoods";
    return spareInStores(ctx, good) <= 0 ? "others" : "carter";
  };
  return { good, amount, fixed: row.amount > 0, held, underWay: coming, stored, on: row.gatherOff === 0, wait: wait() };
}

function greatAnswer(ctx: SimContext, row: KeeperRow, way: FeastWay | null, nextDayOfAnswer: number): GreatFeastAnswer | null {
  const { state, content } = ctx;
  const def = content.keepers?.feast.great ?? null;
  if (def === null) return null;
  const goods = def.goods.map(({ good, units }) => ({ good, units, stored: unitsInStores(ctx, good), promised: promisedUnits(state, good) }));
  const food = content.goods.reduce((all, good, g) => all + (good.category === "food" ? promisedUnits(state, g) : 0), 0);
  return {
    ...def, goods, refused: checkHoldFeast(ctx, keeperOf(ctx, row).id, true)?.reason ?? null,
    breaksWord: goods.some((one) => one.promised > 0 && one.stored - one.units < one.promised) || (food > 0 && unitsInStores(ctx, -1) - def.food < food),
    lastDay: way === null ? -1 : lastDayFor(ctx, way, nextDayOfAnswer, true),
  };
}

function feastAnswer(ctx: SimContext, row: KeeperRow, nextDayOfAnswer: number): FeastAnswer {
  const way = nextDayOfAnswer < 0 ? null : feastWay(ctx, row);
  const { rings, food } = feastPrice(ctx);
  const { mood, days } = feastMoodNow(ctx);
  return {
    rings, food, stored: unitsInStores(ctx, -1), refused: checkHoldFeast(ctx, keeperOf(ctx, row).id)?.reason ?? null, held: row.feasted === 1, stage: FEAST_STAGES[row.feastStage] as FeastStage,
    day: row.feastDay - 1, walker: row.feastWalker - 1, lastDay: way === null ? -1 : lastDayFor(ctx, way, nextDayOfAnswer), moodDays: days, mood,
    isGreat: row.feastGreat === 1, great: greatAnswer(ctx, row, way, nextDayOfAnswer),
  };
}

export function keeperAnswers(ctx: SimContext): KeeperAnswer[] {
  const { state, content } = ctx;
  const answer = (served: number, all: number): TendedAnswer => ({ served, all, enough: isEnough(ctx, served, all) });
  return state.keepers.map((row): KeeperAnswer => {
    const shrines = shrinesOf(ctx, row);
    const now = tendedNow(ctx, row);
    const offering = offeringAnswer(ctx, row, shrines);
    const day = nextDay(ctx, row, state.tick);
    // As it stands: the months that are over and the town of today; outside the Keeper's months the town of today alone.
    const [tended, offered, feasted] = [isEnough(ctx, row.served + now.served, row.all + now.all), offering.held >= offering.amount, row.feasted === 1];
    return {
      keeper: row.keeper, bond: row.bond, shrines: shrines.standing, manned: shrines.manned, now: answer(now.served, now.all),
      soFar: row.all === 0 ? null : answer(row.served, row.all), last: row.allLast === 0 ? null : answer(row.servedLast, row.allLast),
      offering, feast: feastAnswer(ctx, row, day),
      next: day < 0 ? null : {
        day, daysLeft: day - dayOfTick(content, state.tick), first: row.asked === 0, tended, offered, feasted,
        after: cordsAfter(row.bond, (tended ? 1 : 0) + (offered ? 1 : 0) + (feasted ? 1 : 0)),
      },
      asked: row.asked,
      answered: row.asked === 0 ? null : { tended: (row.answers & ANSWER_TENDED) !== 0, offered: (row.answers & ANSWER_OFFERED) !== 0, feasted: (row.answers & ANSWER_FEASTED) !== 0 },
      boons: keeperOf(ctx, row).boons.map((boon) => ({ ...boon, active: row.bond >= boon.cords })),
    };
  });
}
