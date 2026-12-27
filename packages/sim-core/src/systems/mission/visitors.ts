// The caravan that visits a town by itself (PRD FR-TRAD-10; decisions D_visiting_caravan, D_naveth_caravan, D_soku_bend_caravan, D_naveth_buys_wares, D_fair_caravan_prices).
//
// THE VISIT. A mission may name `visitors`. On the first day of each of their months, from
// their first year and month on, a visit falls due. For `waitDays` days the caravan looks every
// morning whether the town can receive it: enough residents, a sound store on a road that takes
// what it trades in, nothing burning, no month of hunger or thirst counted. A CARAVAN THAT SELLS FOOD COMES
// TO A HUNGRY TOWN AS WELL: that is when its bread is wanted. HANDS IN THE STORE ARE NOT
// ASKED FOR: a town whose granaries stand without hands is the one that has grain to sell, and an
// order's wares leave such a store too. When the days are over the visit is dropped without a word.
//
// THE WAY. A drover (the walker the mission names; its animals are the renderer's business) walks in
// from the map's entry as a family does, over land and road, to the road tile of the oldest such
// store, and stands there `stayDays` days, the day of arriving counted. It leaves the way it came.
// No way in: the visit is over, and an event says so. The store is gone while it stands: on
// to the next oldest, its last day unchanged; no other: it leaves. Hunger or fire while it
// stands changes nothing. A town that is lost, or that the steward leaves, has no caravan.
//
// THE DEAL ("tradeWithVisitors") is done in the tick of the command, all of it or none, as often as
// one likes while it stands. The checks and the sums are one pure function (deal.ts), which the
// page asks too. Our goods leave the stores slot by slot as an order's do. What is on the fields
// does not count. What we buy works at once; only a good enters a store:
//   treat        jars handed out; one treats `residents` residents, and the mood rises by `mood` when all
//                were, in proportion when not. NEW JARS WHILE A TREAT LASTS neither lose what is
//                left of it nor stretch it for nothing: it ends after the mean of the days left to
//                those treated before and the full days of those treated now;
//   pack_animal  lives in the yard of a store, one in each, first where the caravan stands, that is in the oldest.
//                The store then needs `storage.packAnimalHands` hands less (systems/city/rules.ts). It
//                stays through a fire and the rebuilding (systems/risk/fire.ts) and goes with a demolition;
//   good         goes into the stores in the tick of the deal, up to their room and to what the caravan
//                still carries of its `load`. THE GIFT: of the first load that finds room for it, `gift`
//                units are handed over on arrival, without a deal and without rings, once in a town's life. They
//                are part of that load. A gift that had to be fetched in the shop would make the visit a duty.
//
// HOUSEHOLD WARE (decision D_naveth_buys_wares). A good that is not eaten is taken wherever it lies ready:
// from the stores first, then from the workshops, and from the courts last, because what lies there is on its way
// to the homes. A steward who has baskets has baskets to sell, with a goods yard or without. What is on the road or
// already in a home is not sold. Food is sold from the stores alone, as before.
//
// A CARAVAN THAT BUYS ANEW. The terms are copied into a town at its founding, so a town founded before the
// mission's caravan bought anything, or bought at other prices, would keep to that for ever. The command
// "letVisitorsBuy" gives it what the mission's data say of buying today: the goods, the prices, the purse and the days it stays, and nothing
// else. The page gives it when it opens a town. It is accepted when the two differ, and after it they do not. Rings: a
// purse that had grown stays grown, within the most of today, and a caravan that stands there at that moment gets
// what its purse is larger by, never a second one.
//
// THE PURSE is the one limit of trade: `purseFirst` rings the first time. What the town buys goes into
// it. When a caravan has paid out all it brought, but for less than its cheapest unit costs, the
// next brings `purseStep` more, up to `purseMost`. RINGS PAID OUT count, not rings left:
// else a town that sold and then bought from it would be told that it had hardly traded. A caravan that
// buys nothing brings no purse, and what it is paid is not counted again.
//
// CARAVANS BESIDE THE MISSION'S OWN (decision D_imrel_in_mission_2). A mission may name more of them (`moreVisitors`): other people with
// their own months, purse and wares, from the founding on. They stand behind the guests in the list of callers. A town
// founded before they were named is given them by the same command "letVisitorsBuy".
//
// A SECOND CALLER. A mission may name caravans of the player's later towns (`laterVisitors`). One joins
// the callers of a town through the command "admitVisitors", which the page gives when that later town
// is won; the terms are those of this mission's data, and no other save is read. Only a town that has won and
// is governed on takes one, so a mission is played to its victory as if there were none. THE FIRST
// VISIT DOES NOT WAIT FOR ITS MONTH: it falls due the morning after, because whoever comes back to a
// finished town would else wait for most of a year. The newcomer takes its months from those who had them.
// A STEWARD WHO HAD MOVED ON and opens the town again is back with it: the town is governed on, or no
// caravan, question or trouble would ever come to it.
//
// ONE CARAVAN IS HERE AT A TIME. One whose month comes while another is out waits outside (`waiting`, in the
// order they fell due), and its days of waiting for the town begin when the one before it is home. With one caller nothing of this happens.
//
// GUESTS FROM FAR LANDS (guests.ts) are callers too and come, stand and leave by the rules above. They trade nothing.
//
// Nothing here is drawn: the random streams stand where they stood.
import type { BuildingKindDef, VisitorsDef } from "@rc/content";
import type { AdmitVisitorsCommand, TradeWithVisitorsCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { idOfSlot, resolveId } from "../../entities/stores";
import { dateAtTick } from "../../kernel/calendar";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { MODE_LAND } from "../../routing/route";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { emptyCensus, takeCensus } from "../city/census";
import { despawnWalker, spawnWalker } from "../city/entities";
import { acceptsCategory, accessTileOf, dayOfTick, hasRoadAccess, kindOf, roomFor } from "../city/rules";
import { isUsedBy, larderPerUnit } from "../housing/housing";
import { BOOK_BROUGHT, BOOK_SOLD, enter } from "../goods/book";
import { WALKER_PART, WALKER_STAND, WALKER_VISIT, sendOnRoute } from "../walkers/tasks";
import { quoteDeal } from "./deal";
import type { OfferBuy, OfferSell, VisitorOffer } from "./deal";
import { guestsDue, welcomeGuests } from "./guest-calendar";
import { peopleNow } from "./guest-state";
import { ORDER_TAKEN } from "./order";
import { STEP_FIELDS, STEP_KINDS, stepCount, stepPaid } from "./steps";
import { GOAL_FIELDS, GOAL_KINDS, LEDGER_TRADE, MISSION_GOVERNING, MISSION_LOST, MISSION_MOVED_ON, MISSION_PLAYING, book, bookIncome, governOn } from "./mission";
import { QUESTION_TAKEN, questionGood, questionKind } from "./question";
import {
  BUY_FIELDS, TERM_FROM_MONTH, TERM_FROM_YEAR, TERM_PURSE_MOST, TERM_PURSE_STEP, TERM_RESIDENTS, TERM_STAY_DAYS, TERM_WAIT_DAYS, TERM_WALKER,
  VISIT_COMING, VISIT_DUE, VISIT_LEAVING, VISIT_NONE, VISIT_STANDING, WARE_FIELDS, WARE_GIFT, WARE_GOOD, WARE_GOOD_PLUS_ONE,
  WARE_KINDS, WARE_LOAD, WARE_PACK_ANIMAL, WARE_TREAT, bringsFood, callerNow, goodWareOf, moreCallers, readCaller,
} from "./visitor-state";
import type { CallerState, WareKind } from "./visitor-state";

/** Why a caravan left; each has its own line in the log. */
export type VisitorsLeftReason = "time" | "noStore" | "noWay";

const census = emptyCensus();
const GOAL_STOCK = GOAL_KINDS.indexOf("stock");
const STEP_STOCK = STEP_KINDS.indexOf("stock");

// ---------------------------------------------------------------------------- the town

/** Whose visit it is. Asked only while there is a visit, or one falls due. */
function caller(ctx: SimContext): CallerState {
  return callerNow(ctx.state.visitors) as CallerState;
}

/** True when a slot holds a sound store on a road that takes the good they bring, or, when they bring none, some good they buy. */
function receives(ctx: SimContext, slot: number): boolean {
  const { state, content } = ctx;
  const b = state.buildings;
  if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE) return false;
  const storage = kindOf(content, b, slot).storage;
  if (storage === null) return false;
  const c = caller(ctx);
  const { buys, wares } = c;
  // Bread goes into the store they stand by. Who brings it stands by a granary, whatever else they buy.
  const row = goodWareOf(c);
  if (row >= 0) return acceptsCategory(storage.accepts, content.goods[(wares[row + WARE_GOOD_PLUS_ONE] as number) - 1]?.category) && accessTileOf(ctx, slot) >= 0;
  // A guest asks for a place where people come and go for their food.
  if (buys.length + wares.length === 0) return acceptsCategory(storage.accepts, "food") && accessTileOf(ctx, slot) >= 0;
  // Who buys food, among other things, stands by a granary too: the words and the guide say so.
  let food = false;
  let any = false;
  for (let k = 0; k < buys.length; k += BUY_FIELDS) {
    const category = content.goods[buys[k] as number]?.category;
    if (category === "food") food = true;
    if (acceptsCategory(storage.accepts, category)) any = true;
  }
  return any && (!food || acceptsCategory(storage.accepts, "food")) && accessTileOf(ctx, slot) >= 0;
}

/** The oldest store that can receive them (among stores of one day the lower slot), or -1. */
function oldestStore(ctx: SimContext): number {
  const b = ctx.state.buildings;
  let store = -1;
  for (let i = 0; i < b.highWater; i++) {
    if (receives(ctx, i) && (store < 0 || (b.builtDay[i] as number) < (b.builtDay[store] as number))) store = i;
  }
  return store;
}

/** True when the town is fit to be visited today; which store receives them is asked apart. */
function townIsWell(ctx: SimContext): boolean {
  const { state } = ctx;
  if (state.thirstMonths > 0 || (state.famineMonths > 0 && !bringsFood(ctx.content, caller(ctx)))) return false;
  const b = state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && b.burnDays[i] !== 0) return false;
  return takeCensus(ctx, census).residents >= (caller(ctx).terms[TERM_RESIDENTS] as number);
}

// --------------------------------------------------------------------------- the visit

function over(ctx: SimContext): void {
  const v = ctx.state.visitors;
  v.stage = VISIT_NONE;
  v.sinceDay = 0;
  v.walkerPlusOne = 0;
  v.storePlusOne = 0;
  v.lastDay = 0;
  v.purse = 0;
  v.paid = 0;
  v.loadLeft = 0;
  ctx.state.guests.answered = 0;
}

/** The visit has ended, or never came to be one. */
function tellLeft(ctx: SimContext, reason: VisitorsLeftReason): void {
  const v = ctx.state.visitors;
  const c = caller(ctx);
  if (peopleNow(ctx.state.guests, v) === null) ctx.events.push({ kind: "visitorsLeft", reason, paid: v.paid, next: c.purseNext });
  else ctx.events.push({ kind: "guestsLeft", walkerKind: c.terms[TERM_WALKER] as number, reason, choice: ctx.state.guests.answered - 1 });
}

function walkTo(ctx: SimContext, walker: number, store: number): void {
  const v = ctx.state.visitors;
  v.stage = VISIT_COMING;
  v.storePlusOne = idOfSlot(ctx.state.buildings, store) + 1;
  ctx.state.walkers.state[walker] = WALKER_VISIT;
  sendOnRoute(ctx, walker, accessTileOf(ctx, store), MODE_LAND);
}

/** They turn for home. What they bring next follows from what they paid out. */
function leave(ctx: SimContext, walker: number, reason: VisitorsLeftReason): void {
  const { state } = ctx;
  const v = state.visitors;
  const c = caller(ctx);
  // A caravan that buys nothing brings no purse, and none grows.
  let cheapest = c.buys.length === 0 ? 0 : (c.buys[1] as number);
  for (let k = 0; k < c.buys.length; k += BUY_FIELDS) if ((c.buys[k + 1] as number) < cheapest) cheapest = c.buys[k + 1] as number;
  if (c.purseNext - v.paid < cheapest) {
    const more = c.purseNext + (c.terms[TERM_PURSE_STEP] as number);
    const most = c.terms[TERM_PURSE_MOST] as number;
    c.purseNext = more < most ? more : c.purseNext > most ? c.purseNext : most;
  }
  tellLeft(ctx, reason);
  v.stage = VISIT_LEAVING;
  state.walkers.state[walker] = WALKER_PART;
  sendOnRoute(ctx, walker, state.entryPlusOne - 1, MODE_LAND);
}

/** What they carry for the stores this time. The gift of the first load goes in at once, whole or not at all: a town without room for it gets it on a later visit. Returns its units. */
function unload(ctx: SimContext): number {
  const v = ctx.state.visitors;
  const c = caller(ctx);
  const row = goodWareOf(c);
  if (row < 0) return 0;
  v.loadLeft = c.wares[row + WARE_LOAD] as number;
  const good = (c.wares[row + WARE_GOOD_PLUS_ONE] as number) - 1;
  const gift = c.wares[row + WARE_GIFT] as number;
  if (c.giftGiven !== 0 || gift === 0 || roomInStores(ctx, good) < gift) return 0;
  putIntoStores(ctx, good, gift);
  v.loadLeft -= gift;
  c.giftGiven = 1;
  return gift;
}

/** They stand by a store: the first time they have arrived; then every day. */
function standing(ctx: SimContext, walker: number, today: number): void {
  const { state } = ctx;
  const v = state.visitors;
  const here = state.walkers.fromTile[walker] as number;
  const store = resolveId(state.buildings, v.storePlusOne - 1);
  const well = store >= 0 && receives(ctx, store);
  if (v.lastDay > 0 && today > v.lastDay) {
    leave(ctx, walker, "time");
    return;
  }
  // The store is gone or has lost its road, or the road under their feet has: where else?
  const next = well ? store : oldestStore(ctx);
  if (next < 0) {
    leave(ctx, walker, "noStore");
    return;
  }
  const { road, flood } = state.grid.layers;
  if (next !== store || ((road[here] === 0 || flood[here] !== 0) && accessTileOf(ctx, next) !== here)) {
    walkTo(ctx, walker, next);
    return;
  }
  v.stage = VISIT_STANDING;
  if (v.lastDay > 0) return;
  const c = caller(ctx);
  v.lastDay = today + (c.terms[TERM_STAY_DAYS] as number) - 1;
  v.purse = c.purseNext;
  v.paid = 0;
  const people = peopleNow(state.guests, v);
  if (people !== null) {
    welcomeGuests(ctx, people);
    ctx.events.push({ kind: "guestsArrived", id: v.walkerPlusOne - 1, store: v.storePlusOne - 1, walkerKind: c.terms[TERM_WALKER] as number, lastDay: v.lastDay, visits: people.visits });
    return;
  }
  const gift = unload(ctx);
  ctx.events.push({ kind: "visitorsArrived", id: v.walkerPlusOne - 1, store: v.storePlusOne - 1, purse: v.purse, lastDay: v.lastDay, gift });
}

/** On the first day of a month in which a visit falls due: whose, as an index into the callers; else -1. No month belongs to two. */
function whoFallsDue(ctx: SimContext): number {
  const { callers } = ctx.state.visitors;
  const date = dateAtTick(ctx.content.calendar, ctx.state.tick);
  if (date.dayIndex !== 0) return -1;
  const year = date.yearIndex + 1;
  for (let n = 0; n < callers.length; n++) {
    const { terms, months } = callers[n] as CallerState;
    const firstYear = terms[TERM_FROM_YEAR] as number;
    if (year < firstYear || (year === firstYear && date.monthIndex < (terms[TERM_FROM_MONTH] as number))) continue;
    for (let i = 0; i < months.length; i++) if (months[i] === date.monthIndex) return n;
  }
  return guestsDue(ctx);
}

/** "visitors.day": see the header. The only place where the stage of a visit changes. */
function visitorsDay(ctx: SimContext): void {
  const { state, content } = ctx;
  const v = state.visitors;
  if (v.treatUntil !== 0 && state.tick >= v.treatUntil) {
    v.treated = 0;
    v.treatMood = 0;
    v.treatUntil = 0;
  }
  if (v.callers.length === 0) return;
  const walker = v.walkerPlusOne === 0 ? -1 : resolveId(state.walkers, v.walkerPlusOne - 1);
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) {
    if (walker >= 0) despawnWalker(ctx, walker);
    over(ctx);
    v.waiting = [];
    return;
  }
  const today = dayOfTick(content, state.tick);
  const due = whoFallsDue(ctx);
  const next = v.waiting[0] ?? due;
  if (v.stage === VISIT_NONE && next >= 0) {
    v.stage = VISIT_DUE;
    v.sinceDay = today;
    v.turn = next;
    v.waiting = v.waiting.slice(1);
  }
  // Another is here, or before them: they wait outside.
  if (due >= 0 && v.stage !== VISIT_NONE && due !== v.turn && !v.waiting.includes(due)) v.waiting.push(due);
  if (v.stage === VISIT_DUE) {
    if (today - v.sinceDay >= (caller(ctx).terms[TERM_WAIT_DAYS] as number)) {
      over(ctx);
      return;
    }
    const entry = state.entryPlusOne - 1;
    if (entry < 0 || !townIsWell(ctx)) return;
    const store = oldestStore(ctx);
    if (store < 0) return;
    const drover = spawnWalker(ctx, caller(ctx).terms[TERM_WALKER] as number, -1, entry, 0);
    if (drover < 0) return;
    v.walkerPlusOne = idOfSlot(state.walkers, drover) + 1;
    walkTo(ctx, drover, store);
    return;
  }
  if (v.stage === VISIT_NONE) return;
  if (walker < 0) {
    // Off the map: home, or no way led to the store.
    if (v.stage === VISIT_COMING) tellLeft(ctx, v.lastDay > 0 ? "noStore" : "noWay");
    over(ctx);
    return;
  }
  if (v.stage !== VISIT_LEAVING && state.walkers.state[walker] === WALKER_STAND) standing(ctx, walker, today);
}

// ------------------------------------------------------------------------ a second caller

/** What this mission says of the caravan from a later one, or null: it names none, or its caravan calls here already. */
function newcomer(ctx: SimContext, from: string): VisitorsDef | null {
  const { state, content } = ctx;
  const mission = content.missions.find((entry) => entry.id === state.missionId);
  const terms = mission?.laterVisitors.find((entry) => entry.from === from) ?? null;
  if (terms === null || state.visitors.callers.some((c) => c.terms[TERM_WALKER] === terms.walker)) return null;
  return terms;
}

/** Null when the caravan of that mission's town could be admitted now. Shared with the view. */
export function checkAdmit(ctx: SimContext, from: string): Failure | null {
  const { missionStatus } = ctx.state;
  if (missionStatus !== MISSION_GOVERNING && missionStatus !== MISSION_MOVED_ON) return fail("reject.mission.notWon", -1, -1);
  return newcomer(ctx, from) === null ? fail("reject.visitors.admitted", -1, -1) : null;
}

/** "admitVisitors": see "A second caller" in the header. */
export function admitVisitors(ctx: SimContext, cmd: AdmitVisitorsCommand): Failure | null {
  const refused = checkAdmit(ctx, cmd.from);
  if (refused !== null) return refused;
  const { state, content } = ctx;
  const v = state.visitors;
  const terms = newcomer(ctx, cmd.from) as VisitorsDef;
  const newOne = readCaller(content, terms, dateAtTick(content.calendar, state.tick).yearIndex);
  for (let n = 0; n < v.callers.length; n++) {
    const old = v.callers[n] as CallerState;
    old.months = old.months.filter((month) => !newOne.months.includes(month));
  }
  v.callers.push(newOne);
  v.waiting.push(v.callers.length - 1);
  if (state.missionStatus === MISSION_MOVED_ON) governOn(state);
  ctx.events.push({ kind: "visitorsAdmitted", from: cmd.from, walkerKind: terms.walker, month: newOne.months[0] as number });
  return null;
}

// ------------------------------------------------------------- a caravan that buys anew

/** What the mission says today of its own caravan, when that buys and the one of this town does so on other terms, or not at all; else null. */
function buyingTerms(ctx: SimContext): VisitorsDef | null {
  const { state, content } = ctx;
  const terms = content.missions.find((entry) => entry.id === state.missionId)?.visitors ?? null;
  const own = state.visitors.callers[0];
  if (terms === null || own === undefined || terms.buys.length === 0 || own.terms[TERM_WALKER] !== terms.walker) return null;
  if (own.terms[TERM_STAY_DAYS] !== terms.stayDays || own.terms[TERM_PURSE_STEP] !== terms.purseStep || own.terms[TERM_PURSE_MOST] !== terms.purseMost || own.buys.length !== terms.buys.length * BUY_FIELDS) return terms;
  const same = terms.buys.every(({ good, price }, i) => own.buys[i * BUY_FIELDS] === good && own.buys[i * BUY_FIELDS + 1] === price);
  return same ? null : terms;
}

/** The caravans the mission names beside its own that do not call on this town yet. */
function missingCallers(ctx: SimContext): CallerState[] {
  const { state, content } = ctx;
  const mission = content.missions.find((entry) => entry.id === state.missionId);
  if (mission === undefined || state.visitors.callers.length === 0) return [];
  return moreCallers(content, mission).filter((one) => !state.visitors.callers.some((c) => c.terms[TERM_WALKER] === one.terms[TERM_WALKER]));
}

/** Null when "letVisitorsBuy" would be accepted now. Shared with the view. */
export function checkLetBuy(ctx: SimContext): Failure | null {
  const { missionStatus } = ctx.state;
  if (missionStatus === MISSION_LOST || missionStatus === MISSION_MOVED_ON) return fail("reject.visitors.buying", -1, -1);
  return buyingTerms(ctx) === null && missingCallers(ctx).length === 0 ? fail("reject.visitors.buying", -1, -1) : null;
}

/** "letVisitorsBuy": see "A caravan that buys anew" in the header. */
export function letVisitorsBuy(ctx: SimContext): Failure | null {
  const refused = checkLetBuy(ctx);
  if (refused !== null) return refused;
  const v = ctx.state.visitors;
  for (const one of missingCallers(ctx)) {
    v.callers.push(one);
    ctx.events.push({ kind: "visitorsJoined", walkerKind: one.terms[TERM_WALKER] as number, months: Array.from(one.months), purse: one.purseNext });
  }
  const terms = buyingTerms(ctx);
  if (terms === null) return null;
  const own = v.callers[0] as CallerState;
  const given = readCaller(ctx.content, terms, 0);
  const again = own.buys.length > 0;
  const purseOnly = own.buys.length === given.buys.length && own.buys.every((value, i) => value === given.buys[i]);
  const before = own.purseNext;
  own.buys = given.buys;
  // For the visits to come: the last day of one that stands here is named already.
  own.terms[TERM_STAY_DAYS] = given.terms[TERM_STAY_DAYS] as number;
  own.terms[TERM_PURSE_STEP] = given.terms[TERM_PURSE_STEP] as number;
  own.terms[TERM_PURSE_MOST] = given.terms[TERM_PURSE_MOST] as number;
  const most = given.terms[TERM_PURSE_MOST] as number;
  own.purseNext = before <= given.purseNext ? given.purseNext : before < most ? before : most;
  // They have arrived already: what they would have brought more is with them.
  if (v.turn === 0 && v.lastDay > 0 && v.stage !== VISIT_LEAVING && own.purseNext > before) v.purse += own.purseNext - before;
  ctx.events.push({ kind: "visitorsBuy", standing: v.turn === 0 && v.stage === VISIT_STANDING, store: v.storePlusOne - 1, purse: own.purseNext, again, purseOnly });
  return null;
}

export const visitorsDaySystem: SystemDef<SimContext> = { id: "visitors.day", cadence: "daily", staggered: false, run: visitorsDay };

// --------------------------------------------------------------------------- the offer

/** Months until the harvest that comes next is in: a whole year while one is being cut, because nobody knows yet what it gives. */
export function monthsToHarvest(ctx: SimContext): number {
  const { calendar, buildings } = ctx.content;
  const months = calendar.months.length;
  const now = dateAtTick(calendar, ctx.state.tick).monthIndex;
  let least = months;
  for (let k = 0; k < buildings.length; k++) {
    const plot = buildings[k]?.plot ?? null;
    if (plot === null) continue;
    const away = (plot.harvestMonth - now + months) % months;
    if (away > 0 && away < least) least = away;
  }
  return least;
}

/** True when a sound building of the town is of a kind for which that holds. */
function keepsOne(ctx: SimContext, holds: (kind: BuildingKindDef) => boolean): boolean {
  const b = ctx.state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && b.ruin[i] !== RUIN_RUBBLE && holds(kindOf(ctx.content, b, i))) return true;
  return false;
}

const hasStoreFor = (ctx: SimContext, good: number): boolean => keepsOne(ctx, (kind) => acceptsCategory(kind.storage?.accepts ?? [], ctx.content.goods[good]?.category));

/** True when the town has a court or a stall that brings a good to the homes. */
export const isCarried = (ctx: SimContext, good: number): boolean => keepsOne(ctx, (kind) => acceptsCategory(kind.vendor?.sells ?? [], ctx.content.goods[good]?.category));

/** Units of a good that a goal still to be reached, or a request taken on, wants in store. */
export function wantedByGoals(ctx: SimContext, good: number): number {
  const { state, content } = ctx;
  if (state.missionStatus !== MISSION_PLAYING) return 0;
  const food = content.goods[good]?.category === "food";
  let most = 0;
  for (let k = 0; k < state.goals.length; k += GOAL_FIELDS) {
    if (state.goals[k] !== GOAL_STOCK) continue;
    const subject = state.goals[k + 1] as number;
    if ((subject === good + 1 || (subject === 0 && food)) && (state.goals[k + 2] as number) > most) most = state.goals[k + 2] as number;
  }
  if (food) return most;
  // A deed the Council still pays for ("20 baskets in store"): the rings of it are more than the ware brings here.
  // A town without a store for it cannot do the deed, and is not told to wait for it.
  if (!hasStoreFor(ctx, good)) return most;
  const steps = state.councilSteps;
  for (let i = 0; i < stepCount(state); i++) {
    const k = i * STEP_FIELDS;
    if (steps[k] === STEP_STOCK && steps[k + 1] === good + 1 && !stepPaid(state, i) && (steps[k + 2] as number) > most) most = steps[k + 2] as number;
  }
  return most;
}

/** Where household ware lies ready to be sold, in the order in which it is taken: stores, workshops, courts. */
const PLACES = 3;
/** The place a slot is, or -1: a home, a building that keeps nothing, or rubble. */
function placeOf(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE) return -1;
  const { storage, producer, vendor } = kindOf(ctx.content, b, slot);
  return storage !== null ? 0 : producer !== null ? 1 : vendor !== null ? 2 : -1;
}

/** How many of those places a good is sold from: food leaves the stores alone. */
const placesFor = (ctx: SimContext, good: number): number => (ctx.content.goods[good]?.category === "food" ? 1 : PLACES);

/** Units of a good a caravan can have now, by place. */
function unitsForSale(ctx: SimContext, good: number): [number, number, number] {
  const { stock, buildings } = ctx.state;
  const places = placesFor(ctx, good);
  const at: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < buildings.highWater; i++) {
    const place = placeOf(ctx, i);
    if (place >= 0 && place < places) at[place] = (at[place] as number) + (stock.data[i * stock.width + good] as number);
  }
  return at;
}

/** Units the homes that use a good, or need it to become the next better house, lack until their larders are full. */
export function homesLack(ctx: SimContext, good: number): number {
  const { state, content } = ctx;
  const { buildings: b, stock } = state;
  const each = larderPerUnit(content, good);
  let missing = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || kindOf(content, b, i).role !== "house" || !isUsedBy(ctx, i, good)) continue;
    const lack = (b.residents[i] as number) * content.housing.larderMaxMonths - (stock.data[i * stock.width + good] as number);
    if (lack > 0) missing += lack;
  }
  return ((missing + each - 1) / each) | 0;
}

function wantedByQuestion(ctx: SimContext, good: number): number {
  const { state, content } = ctx;
  if (state.questionStage !== QUESTION_TAKEN || questionKind(state) !== "stock") return 0;
  const asked = questionGood(state);
  return asked === good || (asked < 0 && content.goods[good]?.category === "food") ? state.questionTarget : 0;
}

/** True for a sound store whose yard has room for a pack animal and none in it. */
function yardIsFree(ctx: SimContext, slot: number): boolean {
  const b = ctx.state.buildings;
  if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE || b.packAnimal[slot] !== 0) return false;
  return (kindOf(ctx.content, b, slot).storage?.packAnimalHands ?? 0) > 0;
}

/** True for a sound store on a road, which can take goods in. */
function takesIn(ctx: SimContext, slot: number): boolean {
  const b = ctx.state.buildings;
  return b.alive[slot] === 1 && b.ruin[slot] !== RUIN_RUBBLE && kindOf(ctx.content, b, slot).storage !== null && hasRoadAccess(ctx, slot);
}

/** Units of a good all stores together would take now, by their room and the steward's rules for them. */
function roomInStores(ctx: SimContext, good: number): number {
  let room = 0;
  for (let i = 0; i < ctx.state.buildings.highWater; i++) if (takesIn(ctx, i)) room += roomFor(ctx, i, good);
  return room;
}

/**
 * Units of food the town lacks until the next harvest is in: what its residents eat until then, less all
 * the food there is, in stores and stalls, cut on the plots, on the road and in the larders. `leaving`: units of it that are about to go.
 */
export function foodLacked(ctx: SimContext, residents: number, leaving = 0): number {
  const { state, content } = ctx;
  const { buildings: b, stock, walkers } = state;
  const each = content.housing.foodResidentsPerUnitMonth;
  const isFood = (good: number): boolean => content.goods[good]?.category === "food";
  let missing = residents * (monthsToHarvest(ctx) + 1) + leaving * each;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    // A larder is counted in residents fed for a month (kernel/state.ts, `stock`).
    const worth = kindOf(content, b, i).role === "house" ? 1 : each;
    for (let good = 0; good < stock.width; good++) if (isFood(good)) missing -= (stock.data[i * stock.width + good] as number) * worth;
  }
  for (let w = 0; w < walkers.highWater; w++) if (walkers.alive[w] === 1 && isFood((walkers.goodPlusOne[w] as number) - 1)) missing -= (walkers.amount[w] as number) * each;
  return missing > 0 ? ((missing + each - 1) / each) | 0 : 0;
}

function freeYards(ctx: SimContext): number {
  let yards = 0;
  for (let i = 0; i < ctx.state.buildings.highWater; i++) if (yardIsFree(ctx, i)) yards++;
  return yards;
}

/** Hands the first kind of store that has a yard needs without an animal, and how many one saves. */
function handsOfYard(ctx: SimContext): { without: number; saved: number } {
  const kinds = ctx.content.buildings;
  for (let k = 0; k < kinds.length; k++) {
    const kind = kinds[k];
    if (kind !== undefined && kind.storage !== null && kind.storage.packAnimalHands > 0) return { without: kind.workers, saved: kind.storage.packAnimalHands };
  }
  return { without: 0, saved: 0 };
}

/** What the caravan offers the town as it stands now. */
export function offerOf(ctx: SimContext): VisitorOffer {
  const { state, content } = ctx;
  const v = state.visitors;
  const residents = takeCensus(ctx, census).residents;
  const each = content.housing.foodResidentsPerUnitMonth;
  const { buys: wanted, wares } = caller(ctx);
  const sells: OfferSell[] = [];
  for (let k = 0; k < wanted.length; k += BUY_FIELDS) {
    const good = wanted[k] as number;
    const food = content.goods[good]?.category === "food";
    const eats = food ? residents * (monthsToHarvest(ctx) + 1) : 0;
    const at = unitsForSale(ctx, good);
    const carried = !food && isCarried(ctx, good);
    sells.push({
      good, price: wanted[k + 1] as number, food, inStore: at[0] + at[1] + at[2], at, carried, forOrder: state.orderGoods[good] === 1 && hasStoreFor(ctx, good),
      eaten: ((eats + each - 1) / each) | 0, beyond: food ? ((residents * (content.town?.saleReserveMonths ?? 0) + each - 1) / each) | 0 : 0, homes: carried ? homesLack(ctx, good) : 0, goal: wantedByGoals(ctx, good), question: wantedByQuestion(ctx, good),
    });
  }
  const buys: OfferBuy[] = [];
  const hands = handsOfYard(ctx);
  for (let k = 0; k < wares.length; k += WARE_FIELDS) {
    const kind = wares[k] as number;
    const treats = wares[k + 2] as number;
    const without = residents - (v.treated < residents ? v.treated : residents);
    const good = (wares[k + WARE_GOOD_PLUS_ONE] as number) - 1;
    const room = kind === WARE_GOOD ? roomInStores(ctx, good) : 0;
    buys.push({
      ware: WARE_KINDS[kind] as WareKind, price: wares[k + 1] as number,
      room: kind === WARE_TREAT ? ((without + treats - 1) / treats) | 0 : kind === WARE_GOOD ? (room < v.loadLeft ? room : v.loadLeft) : freeYards(ctx),
      residents: treats, mood: wares[k + 3] as number, days: wares[k + 4] as number,
      handsWithout: kind === WARE_PACK_ANIMAL ? hands.without : 0, handsWith: kind === WARE_PACK_ANIMAL ? hands.without - hands.saved : 0,
      good, load: kind === WARE_GOOD ? v.loadLeft : 0, need: kind === WARE_GOOD ? foodLacked(ctx, residents) : 0,
    });
  }
  return { theirs: v.purse, ours: state.funds, owed: state.orderStage === ORDER_TAKEN ? state.orderTaken - state.orderSent : 0, sells, buys };
}

// -------------------------------------------------------------------------- the command

const PROBLEMS = {
  nothing: "reject.visitors.nothing", otherWay: "reject.visitors.otherWay", store: "reject.visitors.stores", load: "reject.visitors.load", room: "reject.visitors.room", theirPurse: "reject.visitors.theirPurse", ourPurse: "reject.visitors.ourPurse",
} as const;

/** The units of a command by row of the offer, or null when it names what is not traded. */
function rowsOf(ctx: SimContext, offer: VisitorOffer, cmd: TradeWithVisitorsCommand): { sell: number[]; buy: number[] } | null {
  const sell = offer.sells.map(() => 0);
  const buy = offer.buys.map(() => 0);
  for (let i = 0; i < cmd.sell.length; i++) {
    const line = cmd.sell[i];
    const row = offer.sells.findIndex((entry) => ctx.content.goods[entry.good]?.id === line?.good);
    if (row < 0 || line === undefined) return null;
    sell[row] = (sell[row] as number) + line.units;
  }
  for (let i = 0; i < cmd.buy.length; i++) {
    const line = cmd.buy[i];
    const row = offer.buys.findIndex((entry) => entry.ware === line?.ware);
    if (row < 0 || line === undefined) return null;
    buy[row] = (buy[row] as number) + line.units;
  }
  return { sell, buy };
}

/** Null when the deal could be closed now. Shared with the view. */
export function checkTrade(ctx: SimContext, cmd: TradeWithVisitorsCommand): Failure | null {
  if (ctx.state.visitors.stage !== VISIT_STANDING || peopleNow(ctx.state.guests, ctx.state.visitors) !== null) return fail("reject.visitors.none", -1, -1);
  const offer = offerOf(ctx);
  const rows = rowsOf(ctx, offer, cmd);
  if (rows === null) return fail("reject.visitors.notTraded", -1, -1);
  const { problem } = quoteDeal(offer, rows.sell, rows.buy);
  return problem === null ? null : fail(PROBLEMS[problem], -1, -1);
}

/** Takes units of a good out of the stores, slot by slot, and books them as sold or as `line` says. What lies under rubble is not stored: the census did not offer it either. */
export function takeFromStores(ctx: SimContext, good: number, units: number, line = BOOK_SOLD): void {
  const { state, content } = ctx;
  const { buildings: b, stock } = state;
  let left = units;
  for (let i = 0; i < b.highWater && left > 0; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(content, b, i).storage === null) continue;
    const cell = i * stock.width + good;
    const held = stock.data[cell] as number;
    const taken = held < left ? held : left;
    stock.data[cell] = held - taken;
    left -= taken;
  }
  enter(ctx, line, good, units);
}

/** Takes units of a good out of where it lies for sale, place by place and slot by slot. What lies under rubble was not offered either. */
function takeForSale(ctx: SimContext, good: number, units: number): void {
  const { buildings: b, stock } = ctx.state;
  let left = units;
  for (let place = 0; place < placesFor(ctx, good); place++) {
    for (let i = 0; i < b.highWater && left > 0; i++) {
      if (placeOf(ctx, i) !== place) continue;
      const cell = i * stock.width + good;
      const held = stock.data[cell] as number;
      const taken = held < left ? held : left;
      stock.data[cell] = held - taken;
      left -= taken;
    }
  }
  enter(ctx, BOOK_SOLD, good, units);
}

/** Puts units of a good into the stores that have room for them: the one the caravan stands by first, then slot by slot. The room was asked for before. */
function putIntoStores(ctx: SimContext, good: number, units: number): void {
  const { state } = ctx;
  const { buildings: b, stock } = state;
  let left = units;
  const put = (slot: number): void => {
    const room = takesIn(ctx, slot) ? roomFor(ctx, slot, good) : 0;
    const amount = room < left ? room : left;
    if (amount <= 0) return;
    const cell = slot * stock.width + good;
    stock.data[cell] = (stock.data[cell] as number) + amount;
    left -= amount;
    ctx.events.push({ kind: "goodsStored", id: idOfSlot(b, slot), good, amount });
  };
  const here = resolveId(b, state.visitors.storePlusOne - 1);
  if (here >= 0) put(here);
  for (let i = 0; i < b.highWater && left > 0; i++) put(i);
  enter(ctx, BOOK_BROUGHT, good, units - left);
}

/** Jars are handed out; see the header for what a treat that still lasts comes to. */
function treat(ctx: SimContext, jars: number, row: OfferBuy): void {
  const { state, content } = ctx;
  const v = state.visitors;
  const residents = takeCensus(ctx, census).residents;
  const before = v.treated < residents ? v.treated : residents;
  const more = jars * row.residents;
  const now = more < residents - before ? more : residents - before;
  const full = row.days * content.calendar.ticksPerDay;
  const rest = v.treatUntil > state.tick ? v.treatUntil - state.tick : 0;
  v.treated = before + now;
  v.treatMood = row.mood;
  v.treatUntil = state.tick + (v.treated > 0 ? ((before * rest + now * full) / v.treated) | 0 : 0);
}

/** Animals find their yards: the oldest store without one first. */
function stable(ctx: SimContext, animals: number): void {
  const b = ctx.state.buildings;
  for (let n = 0; n < animals; n++) {
    let yard = -1;
    for (let i = 0; i < b.highWater; i++) {
      if (yardIsFree(ctx, i) && (yard < 0 || (b.builtDay[i] as number) < (b.builtDay[yard] as number))) yard = i;
    }
    if (yard >= 0) b.packAnimal[yard] = 1;
  }
}

export function tradeWithVisitors(ctx: SimContext, cmd: TradeWithVisitorsCommand): Failure | null {
  const refused = checkTrade(ctx, cmd);
  if (refused !== null) return refused;
  const { state } = ctx;
  const v = state.visitors;
  const offer = offerOf(ctx);
  const { sell, buy } = rowsOf(ctx, offer, cmd) as { sell: number[]; buy: number[] };
  const deal = quoteDeal(offer, sell, buy);
  let units = 0;
  for (let i = 0; i < offer.sells.length; i++) {
    takeForSale(ctx, (offer.sells[i] as OfferSell).good, sell[i] as number);
    units += sell[i] as number;
  }
  bookIncome(state, LEDGER_TRADE, deal.sold);
  book(state, LEDGER_TRADE, -deal.bought);
  v.purse = deal.theirsAfter;
  v.paid += deal.sold;
  let jars = 0;
  let animals = 0;
  let stored = 0;
  for (let i = 0; i < offer.buys.length; i++) {
    const row = offer.buys[i] as OfferBuy;
    const units = buy[i] as number;
    if (units === 0) continue;
    switch (row.ware) {
      case "treat":
        jars += units;
        treat(ctx, units, row);
        break;
      case "pack_animal":
        animals += units;
        break;
      case "good":
        stored += units;
        v.loadLeft -= units;
        putIntoStores(ctx, row.good, units);
    }
  }
  stable(ctx, animals);
  ctx.events.push({ kind: "visitorsTraded", units, sold: deal.sold, bought: deal.bought, jars, animals, stored, purse: v.purse, funds: state.funds });
  return null;
}
