// Requests and the Kept Word (PRD FR-MISS-07, FR-MISS-08; decision D_valley_share_and_requests): the Council passes on what a
// neighbour asks for, and what the steward takes on is a promise.
//
// THE RULE. From the mission's `fromYear` on, on the first day of a year, one request is put: so many units of a good
// within so many months, counted from that day. The steward takes it on or declines, which costs nothing; no answer within
// `answerDays` is a "no". Taking it on late does not move the last day.
//
// SENDING. "sendRequest" takes units out of the stores at once, as many as there are or fewer, as often as one likes. In
// parts on purpose: a poor town gives as it buys, and a word half kept can be seen. Nothing goes by itself, not even on the
// last day: the units are the town's bread as well, and giving them is the decision. The last unit closes the request.
//
// KEPT AND BROKEN. Met: one more kept promise, and the rings (ledger line "ledger.requests"). Its last day over with units missing: one
// more broken promise and nothing else; what was sent is not given back. The two counts never go down, and no other
// rule touches them. While more were broken than kept the Council holds back its rescue gift
// (`rescueWithheld`, read by "council.purse" in mission.ts). NOT BUILT: the occasional gift for a word well kept, which has no numbers yet.
//
// WHICH ONE. Among the requests the town is large enough for, those asked the fewest times; among them one is drawn from the
// "mission" stream. What lies in the stores plays no part: a full granary is the reward of a careful
// steward and no reason to pass them by.
//
// THE TURN. One request of a mission may be its turn (`turnYear`). It is foretold on the first day of `noticeMonth`, for the
// year that follows, to a town large enough for it, and only what was foretold is put. Then it goes ahead of all others, once. With `turnRouteDays` it comes sooner to a town that trades: in the first
// year on whose first day some route (systems/trade/routes.ts) has been open for so many days.
//
// WHEN NONE IS PUT. Never while a building burns, while famine or thirst is counted or hardly anyone lives in the town, and
// never beside another one. "valley.requests" looks again every day for `askDays` days; then the year has none, and a turn
// waits for the next. Requests go on after the victory for a steward who stays, and one open at the victory runs on. A town
// that is lost or left has no open request any more: it closes without a word and counts for nothing.
import type { AnswerRequestCommand, SendRequestCommand } from "../../api/commands";
import { dateAtTick, daysPerYear } from "../../kernel/calendar";
import { INT32_MAX } from "../../kernel/fixed";
import { nextInt, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { dayOfTick } from "../city/rules";
import { LEDGER_REQUESTS, MISSION_GOVERNING, MISSION_LOST, MISSION_MOVED_ON, MISSION_PLAYING, bookIncome, residentsOf, takeFromStores, unitsInStores } from "./mission";
import { burning } from "./question";
import { oldestRouteDays } from "../trade/routes";
import { REQUEST_ASKED, REQUEST_NONE, REQUEST_TAKEN } from "./valley-state";
import type { RequestRow, ValleyState } from "./valley-state";

const STREAM = rngStreamIndex("mission");

/** The request that is open, or null. */
export function openRequest(state: SimState): RequestRow | null {
  return state.valley.stage === REQUEST_NONE ? null : (state.valley.rows[state.valley.rowPlusOne - 1] ?? null);
}

/** Units of a good that were promised and not sent yet. */
export function promisedUnits(state: SimState, good: number): number {
  const row = openRequest(state);
  return row === null || state.valley.stage !== REQUEST_TAKEN || row.good !== good ? 0 : row.units - state.valley.sent;
}

function close(v: ValleyState): void {
  v.stage = REQUEST_NONE;
  v.rowPlusOne = 0;
  v.sent = 0;
  v.sinceDay = 0;
  v.answerBy = 0;
  v.lastDay = 0;
}

const named = (row: RequestRow): { from: string; good: number; units: number; turn: boolean } => ({ from: row.from, good: row.good, units: row.units, turn: row.turnYear > 0 });

function answer(ctx: SimContext, row: RequestRow, taken: boolean, late: boolean): void {
  const v = ctx.state.valley;
  ctx.events.push({ kind: "requestAnswered", ...named(row), taken, late });
  if (taken) {
    v.stage = REQUEST_TAKEN;
    return;
  }
  v.declined += 1;
  close(v);
}

/** Closes what has run its time. */
function judge(ctx: SimContext, today: number): void {
  const v = ctx.state.valley;
  const row = openRequest(ctx.state);
  if (row === null) return;
  if (v.stage === REQUEST_ASKED) {
    if (today > v.answerBy) answer(ctx, row, false, true);
    return;
  }
  if (today <= v.lastDay) return;
  v.broken += 1;
  ctx.events.push({ kind: "requestBroken", ...named(row), sent: v.sent, broken: v.broken });
  close(v);
}

/** The row to put in this year, or -1: the turn that was foretold, else a draw among those asked least. */
function choose(state: SimState, year: number): number {
  const { rows, toldPlusOne, toldYear } = state.valley;
  if (toldPlusOne > 0) {
    const turn = rows[toldPlusOne - 1] as RequestRow;
    if (turn.asked === 0 && year > toldYear) return toldPlusOne - 1;
  }
  const residents = residentsOf(state);
  const open: number[] = [];
  let fewest = INT32_MAX;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i] as RequestRow;
    if (row.turnYear > 0 || residents < row.residents || row.asked > fewest) continue;
    if (row.asked < fewest) open.length = 0;
    fewest = row.asked;
    open.push(i);
  }
  if (open.length === 0) return -1;
  return open[open.length === 1 ? 0 : nextInt(state.rng, STREAM, open.length)] as number;
}

function ask(ctx: SimContext, today: number, year: number, dayOfYear: number): void {
  const { state, content } = ctx;
  const v = state.valley;
  if (v.stage !== REQUEST_NONE || year < v.fromYear || v.yearAsked === year || dayOfYear >= v.askDays) return;
  if (state.famineMonths > 0 || state.thirstMonths > 0 || state.fewMonths > 0 || burning(state)) return;
  const index = choose(state, year);
  if (index < 0) return;
  const row = v.rows[index] as RequestRow;
  row.asked += 1;
  v.yearAsked = year;
  v.stage = REQUEST_ASKED;
  v.rowPlusOne = index + 1;
  v.sinceDay = today;
  v.answerBy = today + v.answerDays - 1;
  v.lastDay = today + row.months * content.calendar.daysPerMonth - 1;
  ctx.events.push({ kind: "requestAsked", ...named(row), amount: row.rings, answerBy: v.answerBy, lastDay: v.lastDay });
}

/** A season ahead: the turn of the year that follows. */
function foretell(ctx: SimContext, year: number, newYear: number): void {
  const state = ctx.state;
  const v = state.valley;
  if (v.toldPlusOne > 0) return;
  for (let i = 0; i < v.rows.length; i++) {
    const row = v.rows[i] as RequestRow;
    if (row.turnYear === 0 || residentsOf(state) < row.residents) continue;
    if (year + 1 < row.turnYear && (row.turnRouteDays === 0 || oldestRouteDays(state, newYear) < row.turnRouteDays)) continue;
    v.toldPlusOne = i + 1;
    v.toldYear = year;
    ctx.events.push({ kind: "requestForetold", ...named(row) });
    return;
  }
}

/** "valley.requests": see the header. */
function requestsDay(ctx: SimContext): void {
  const { state, content } = ctx;
  if (state.valley.rows.length === 0) return;
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) {
    close(state.valley);
    return;
  }
  const today = dayOfTick(content, state.tick);
  judge(ctx, today);
  if (state.missionStatus !== MISSION_PLAYING && state.missionStatus !== MISSION_GOVERNING) return;
  const { yearIndex, dayOfYear } = dateAtTick(content.calendar, state.tick);
  ask(ctx, today, yearIndex + 1, dayOfYear);
  if (dayOfYear === state.valley.noticeMonth * content.calendar.daysPerMonth) foretell(ctx, yearIndex + 1, today - dayOfYear + daysPerYear(content.calendar));
}

export const valleyRequestsSystem: SystemDef<SimContext> = { id: "valley.requests", cadence: "daily", staggered: false, run: requestsDay };

// ------------------------------------------------------------------------------ commands

/** Null when an answer can be given now. Shared with the view. */
export function checkAnswerRequest(state: SimState): Failure | null {
  return state.valley.stage === REQUEST_ASKED ? null : fail("reject.request.none", -1, -1);
}

export function answerRequest(ctx: SimContext, cmd: AnswerRequestCommand): Failure | null {
  const refused = checkAnswerRequest(ctx.state);
  if (refused !== null) return refused;
  answer(ctx, openRequest(ctx.state) as RequestRow, cmd.take, false);
  return null;
}

/** Null when something could be sent now. Shared with the view. */
export function checkSendRequest(ctx: SimContext): Failure | null {
  const row = openRequest(ctx.state);
  if (row === null || ctx.state.valley.stage !== REQUEST_TAKEN) return fail("reject.request.none", -1, -1);
  return unitsInStores(ctx, row.good) > 0 ? null : fail("reject.request.nothingInStore", -1, -1);
}

export function sendRequest(ctx: SimContext, cmd: SendRequestCommand): Failure | null {
  const refused = checkSendRequest(ctx);
  if (refused !== null) return refused;
  const state = ctx.state;
  const v = state.valley;
  const row = openRequest(state) as RequestRow;
  const missing = row.units - v.sent;
  const gone = takeFromStores(ctx, row.good, cmd.units < 1 || cmd.units > missing ? missing : cmd.units);
  v.sent += gone;
  ctx.events.push({ kind: "requestSent", ...named(row), gone, sent: v.sent });
  if (v.sent < row.units) return null;
  bookIncome(state, LEDGER_REQUESTS, row.rings);
  v.kept += 1;
  ctx.events.push({ kind: "requestKept", ...named(row), amount: row.rings, kept: v.kept, funds: state.funds });
  close(v);
  return null;
}
