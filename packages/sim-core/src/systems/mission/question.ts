// The Council's question: one request a year, taken on or declined (decision D_council_question).
//
// THE RULE. A mission may list questions (`councilQuestions` in its file). From the year
// `fromYear` on, on the first day of a year, the Council asks the town for one of them. The
// steward answers with "answerQuestion": takes it on, or declines, which costs nothing. No
// answer by the last day of answering is a "no". A question taken on brings its rings
// (ledger line "ledger.questions") when it is met, and nothing else happens when it is missed.
//
// WHEN IT IS PUT. Never while a building burns, while a famine or a thirst is counted or
// while hardly anyone lives in the town: such a town has other worries. "council.question"
// looks again every day for `askDays` days; when none could be put by then, the year has none.
// At most one is open at a time. Questions go on after the victory for a steward who stays
// to govern (each names when it may be put); one that is open at the victory runs on.
// A town that is lost, or that the steward leaves, has no open question any more: it closes
// without a word and counts as neither met nor missed.
//
// WHICH ONE. Of the questions that fit the town as it is on that day, the ones asked the
// fewest times; among those one is drawn from the "mission" stream. A question fits when the
// town is large enough for it, does not meet it already and can still meet it: see `fits`.
//
// THE CONDITIONS are predicates over the state from one small fixed vocabulary
// (QUESTION_KINDS; no scripts, SIM-X4). All but "growth" are judged at one moment, the end of
// their last day, so that the date matters and not a lucky hour before it:
//   stock     units of a good in the stores at the end of the last day, at least the target,
//             AND at least `fedPercent` of the residents with food at home: grain saved out of
//             the people's bowls does not count, so that nobody is paid for a hungry town;
//   fed       residents with food at home at the end of the last day, at least `percent` of all;
//   watered   every resident with water at the house at the end of the last day;
//   growth    residents, at least the target; met on the first day on which it holds;
//   calm      no fire starts from the answer to the end of the last day. A fire ends it at once.
// The targets of "stock" and "growth" are worked out from the residents on the day of
// asking and then stand; the other three follow the town as it grows.
import type { ContentDb, MissionDef } from "@rc/content";
import type { AnswerQuestionCommand } from "../../api/commands";
import { RUIN_RUBBLE } from "../../entities/buildings";
import { dateAtTick, daysPerYear } from "../../kernel/calendar";
import { SimLoadError } from "../../kernel/errors";
import { INT32_MAX } from "../../kernel/fixed";
import { nextInt, rngStreamIndex } from "../../kernel/rng";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import type { Failure } from "../build/build";
import { fail } from "../build/build";
import { emptyCensus, takeCensus } from "../city/census";
import type { Census } from "../city/census";
import { dayOfTick, hasRoadAccess, kindOf } from "../city/rules";
import { LEDGER_QUESTIONS, MISSION_GOVERNING, MISSION_LOST, MISSION_MOVED_ON, MISSION_PLAYING, bookIncome, unitsInStores } from "./mission";

/** When a question may be put, in the order the codes are stored. */
export const QUESTION_TIMES = ["always", "playing", "governing"] as const;
const WHILE_PLAYING = 1;
const WHILE_GOVERNING = 2;

/** What a question may ask for, in the order their codes are stored. New ones are added at the end. */
export const QUESTION_KINDS = ["stock", "fed", "watered", "growth", "calm"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];
const STOCK = 0;
const FED = 1;
const WATERED = 2;
const GROWTH = 3;
const CALM = 4;

/** Numbers stored per question, in this order. A field that a kind does not use is 0. */
export const QUESTION_FIELDS = 13;
const KIND = 0;
/** "stock": the good's index plus one, 0 for every food together. */
export const QUESTION_SUBJECT = 1;
/** Index of the month whose last day is the question's last day. */
const MONTH = 2;
const RINGS = 3;
/** Fewest residents a town must have to be asked. */
const RESIDENTS = 4;
/** When it may be put: while the mission is played, after the victory, or both (QUESTION_TIMES). */
const WHEN = 5;
/** "stock", "growth": the target is residents x percent / 100 + plus, rounded up to `step`, at most `most`. "fed": the share asked for. */
const PERCENT = 6;
const PLUS = 7;
const STEP = 8;
const MOST = 9;
/** "stock": the least share of residents with food at home. */
const FED_PERCENT = 10;
/**
 * Bounds of what still is a question. "stock": least tiles of plots the town must have. "fed":
 * the food the town holds, in percent of what its present residents eat until the last day,
 * from LOW (else it is out of reach) to HIGH (else nothing has to be done). "watered": least
 * residents without water. "calm": HIGH is how many days back the last fire may lie.
 */
const LOW = 11;
const HIGH = 12;

/** Guards the table of a save. */
export const MAX_QUESTIONS = 30;

export const QUESTION_NONE = 0;
/** Put to the steward, who has not answered yet. */
export const QUESTION_ASKED = 1;
/** Taken on. */
export const QUESTION_TAKEN = 2;

const STREAM = rngStreamIndex("mission");
const census = emptyCensus();

export function questionCount(state: SimState): number {
  return (state.councilQuestions.length / QUESTION_FIELDS) | 0;
}

function field(state: SimState, row: number, name: number): number {
  return state.councilQuestions[row * QUESTION_FIELDS + name] as number;
}

// ------------------------------------------------------------------------- start values

function isWhole(value: unknown, low: number): value is number {
  return typeof value === "number" && (value | 0) === value && value >= low;
}

export interface QuestionStart { rows: Int32Array; fromYear: number; askDays: number; answerDays: number }

/** The questions of a mission as the state keeps them, checked. None when it names none or is not held to a purse. */
export function readCouncilQuestions(content: ContentDb, mission: MissionDef): QuestionStart {
  const spec = mission as MissionDef & { readonly startFunds?: unknown; readonly councilQuestions?: unknown };
  const none: QuestionStart = { rows: new Int32Array(0), fromYear: 0, askDays: 0, answerDays: 0 };
  const given = spec.councilQuestions as { readonly fromYear?: unknown; readonly askDays?: unknown; readonly answerDays?: unknown; readonly rows?: unknown } | null | undefined;
  if (given === undefined || given === null) return none;
  const bad = (detail: string): never => { throw new SimLoadError("load.badShape", `mission councilQuestions${detail}`); };
  const { fromYear, askDays, answerDays, rows: list } = given;
  if (!isWhole(fromYear, 1) || !isWhole(askDays, 1) || !isWhole(answerDays, 1) || !Array.isArray(list) || list.length > MAX_QUESTIONS) return bad("");
  const rows = new Int32Array(list.length * QUESTION_FIELDS);
  for (let i = 0; i < list.length; i++) {
    const q = (list as unknown[])[i] as Record<string, unknown> | null;
    if (typeof q !== "object" || q === null) return bad(`[${String(i)}]`);
    const kind = (QUESTION_KINDS as readonly unknown[]).indexOf(q["kind"]);
    const good = q["good"] ?? -1;
    if (kind < 0 || !isWhole(good, -1) || good >= content.goods.length) return bad(`[${String(i)}]`);
    const names = ["month", "rings", "residents", "percent", "plus", "step", "most", "fedPercent", "low", "high"];
    const at = [MONTH, RINGS, RESIDENTS, PERCENT, PLUS, STEP, MOST, FED_PERCENT, LOW, HIGH];
    rows[i * QUESTION_FIELDS + KIND] = kind;
    rows[i * QUESTION_FIELDS + QUESTION_SUBJECT] = kind === STOCK ? good + 1 : 0;
    const when = (QUESTION_TIMES as readonly unknown[]).indexOf(q["when"] ?? "always");
    if (when < 0) return bad(`[${String(i)}].when`);
    rows[i * QUESTION_FIELDS + WHEN] = when;
    for (let k = 0; k < names.length; k++) {
      const value = q[names[k] as string] ?? 0;
      if (!isWhole(value, 0)) return bad(`[${String(i)}].${names[k] as string}`);
      rows[i * QUESTION_FIELDS + (at[k] as number)] = value;
    }
  }
  if (!questionRowsFit(content, rows)) return bad("");
  return isWhole(spec.startFunds, -INT32_MAX - 1) ? { rows, fromYear, askDays, answerDays } : none;
}

/** True when every row names a kind, a month and a good this content has, and numbers the rules can use. */
export function questionRowsFit(content: ContentDb, rows: Int32Array): boolean {
  if (rows.length % QUESTION_FIELDS !== 0 || rows.length > MAX_QUESTIONS * QUESTION_FIELDS) return false;
  for (let at = 0; at < rows.length; at += QUESTION_FIELDS) {
    for (let k = 0; k < QUESTION_FIELDS; k++) if ((rows[at + k] as number) < 0 || (rows[at + k] as number) > 1000000) return false;
    const kind = rows[at + KIND] as number;
    if (kind >= QUESTION_KINDS.length || (rows[at + MONTH] as number) >= content.calendar.months.length) return false;
    if ((rows[at + QUESTION_SUBJECT] as number) > (kind === STOCK ? content.goods.length : 0)) return false;
    if ((rows[at + RINGS] as number) < 1 || (rows[at + RESIDENTS] as number) < 1 || (rows[at + WHEN] as number) >= QUESTION_TIMES.length) return false;
    if ((kind === STOCK || kind === GROWTH) && ((rows[at + STEP] as number) < 1 || (rows[at + MOST] as number) < 1)) return false;
    if ((rows[at + FED_PERCENT] as number) > 100 || (kind === FED && ((rows[at + PERCENT] as number) < 1 || (rows[at + PERCENT] as number) > 100))) return false;
  }
  return true;
}

// ---------------------------------------------------------------------------- the town

/** True while any building burns. */
export function burning(state: SimState): boolean {
  const b = state.buildings;
  for (let i = 0; i < b.highWater; i++) if (b.alive[i] === 1 && b.burnDays[i] !== 0) return true;
  return false;
}

/** Resident-months of food in the whole town: stores, stalls and plots, and the larders. */
function foodMonths(ctx: SimContext): number {
  const { state, content } = ctx;
  const b = state.buildings;
  const stock = state.stock;
  let sum = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
    const each = kindOf(content, b, i).role === "house" ? 1 : content.housing.foodResidentsPerUnitMonth;
    for (let g = 0; g < content.goods.length; g++) {
      if (content.goods[g]?.category === "food") sum += (stock.data[i * stock.width + g] as number) * each;
    }
  }
  return sum;
}

function targetFrom(state: SimState, row: number, residents: number): number {
  const step = field(state, row, STEP);
  const raw = (((residents * field(state, row, PERCENT)) / 100) | 0) + field(state, row, PLUS);
  const rounded = (((raw + step - 1) / step) | 0) * step;
  const most = field(state, row, MOST);
  return rounded > most ? most : rounded;
}

/** Days from today to the end of the question's month, both counted: how long it would run. */
function runDays(ctx: SimContext, row: number): number {
  const today = dateAtTick(ctx.content.calendar, ctx.state.tick);
  return (field(ctx.state, row, MONTH) + 1) * ctx.content.calendar.daysPerMonth - today.dayOfYear;
}

/** True when a question fits the town today: large enough, not met already, and within reach. */
function fits(ctx: SimContext, row: number, town: Census): boolean {
  const { state, content } = ctx;
  if (town.residents < field(state, row, RESIDENTS)) return false;
  if (field(state, row, WHEN) === (state.missionStatus === MISSION_GOVERNING ? WHILE_PLAYING : WHILE_GOVERNING)) return false;
  // The last answer must leave time to act.
  const days = runDays(ctx, row);
  if (days <= state.questionAnswerDays) return false;
  const low = field(state, row, LOW);
  const high = field(state, row, HIGH);
  switch (field(state, row, KIND)) {
    case STOCK: {
      const target = targetFrom(state, row, town.residents);
      const b = state.buildings;
      let room = 0;
      let tiles = 0;
      for (let i = 0; i < b.highWater; i++) {
        if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE) continue;
        const kind = kindOf(content, b, i);
        if (kind.storage !== null && hasRoadAccess(ctx, i)) room += kind.storage.capacity;
        if (kind.plot !== null) tiles += (b.w[i] as number) * (b.h[i] as number);
      }
      return room >= target && tiles >= low && unitsInStores(ctx, field(state, row, QUESTION_SUBJECT) - 1) < target;
    }
    case FED: {
      const share = ((foodMonths(ctx) * 100 * content.calendar.daysPerMonth) / (town.residents * days)) | 0;
      return share >= low && share <= high;
    }
    case WATERED:
      return town.dryResidents >= (low < 1 ? 1 : low);
    case GROWTH:
      return targetFrom(state, row, town.residents) > town.residents;
    default:
      return state.fireFreeDays < high;
  }
}

// ----------------------------------------------------------------------- the open question

export interface QuestionStand {
  /** What the town has now of what is asked for, and how much is asked for. */
  current: number;
  target: number;
  /** Percent of the residents with food at home, and the least that counts ("stock"; else 0). */
  fedPercent: number;
  fedNeeded: number;
}

/** How the town stands towards the question that is open. Call only while one is. */
export function questionStand(ctx: SimContext): QuestionStand {
  const { state } = ctx;
  const row = state.questionRowPlusOne - 1;
  const town = takeCensus(ctx, census);
  const fedPercent = town.residents === 0 ? 0 : ((town.fedResidents * 100) / town.residents) | 0;
  switch (field(state, row, KIND)) {
    case STOCK:
      return { current: unitsInStores(ctx, field(state, row, QUESTION_SUBJECT) - 1), target: state.questionTarget, fedPercent, fedNeeded: field(state, row, FED_PERCENT) };
    case FED:
      return { current: town.fedResidents, target: ((town.residents * field(state, row, PERCENT) + 99) / 100) | 0, fedPercent, fedNeeded: 0 };
    case WATERED:
      return { current: town.residents - town.dryResidents, target: town.residents, fedPercent, fedNeeded: 0 };
    case GROWTH:
      return { current: town.residents, target: state.questionTarget, fedPercent, fedNeeded: 0 };
    default: {
      const since = state.questionStage === QUESTION_TAKEN ? state.questionSinceDay : dayOfTick(ctx.content, state.tick);
      return { current: dayOfTick(ctx.content, state.tick) - since, target: state.questionLastDay + 1 - since, fedPercent, fedNeeded: 0 };
    }
  }
}

/** True when what is asked for holds now. A town without people holds nothing. */
export function questionHolds(ctx: SimContext, stand: QuestionStand): boolean {
  if (field(ctx.state, ctx.state.questionRowPlusOne - 1, KIND) === CALM && ctx.state.questionBroken === 1) return false;
  return stand.target > 0 && stand.current >= stand.target && stand.fedPercent >= stand.fedNeeded;
}

export function questionKind(state: SimState): QuestionKind {
  return QUESTION_KINDS[field(state, state.questionRowPlusOne - 1, KIND)] as QuestionKind;
}

/** Index of the good asked for, -1 for every food together and for every other kind. */
export function questionGood(state: SimState): number {
  return field(state, state.questionRowPlusOne - 1, QUESTION_SUBJECT) - 1;
}

export function questionRings(state: SimState): number {
  return field(state, state.questionRowPlusOne - 1, RINGS);
}

/** True for a question judged at the end of its last day, false for one met as soon as it holds. */
export function questionJudgedLast(state: SimState): boolean {
  return field(state, state.questionRowPlusOne - 1, KIND) !== GROWTH;
}

function close(state: SimState): void {
  state.questionStage = QUESTION_NONE;
  state.questionRowPlusOne = 0;
  state.questionTarget = 0;
  state.questionSinceDay = 0;
  state.questionAnswerBy = 0;
  state.questionLastDay = 0;
  state.questionBroken = 0;
}

/** A fire started: a question about days without one is missed (systems/risk/fire.ts). */
export function questionFire(state: SimState): void {
  if (state.questionStage === QUESTION_TAKEN && field(state, state.questionRowPlusOne - 1, KIND) === CALM) state.questionBroken = 1;
}

/** Null when an answer can be given now. Shared with the view. */
export function checkAnswer(state: SimState): Failure | null {
  return state.questionStage === QUESTION_ASKED ? null : fail("reject.question.none", -1, -1);
}

/** The steward's answer. */
export function answerQuestion(ctx: SimContext, cmd: AnswerQuestionCommand): Failure | null {
  const state = ctx.state;
  const refused = checkAnswer(state);
  if (refused !== null) return refused;
  answer(ctx, cmd.take, false);
  return null;
}

function answer(ctx: SimContext, taken: boolean, late: boolean): void {
  const state = ctx.state;
  ctx.events.push({ kind: "councilQuestionAnswered", question: questionKind(state), taken, late });
  if (taken) {
    state.questionStage = QUESTION_TAKEN;
    state.questionSinceDay = dayOfTick(ctx.content, state.tick);
    return;
  }
  state.questionsDeclined += 1;
  close(state);
}

function settle(ctx: SimContext, met: boolean, stand: QuestionStand): void {
  const state = ctx.state;
  const amount = questionRings(state);
  const told = { question: questionKind(state), good: questionGood(state), current: stand.current, target: stand.target, amount } as const;
  if (met) {
    bookIncome(state, LEDGER_QUESTIONS, amount);
    state.questionsMet += 1;
    ctx.events.push({ kind: "councilQuestionMet", ...told, funds: state.funds });
  } else {
    state.questionsMissed += 1;
    ctx.events.push({ kind: "councilQuestionMissed", ...told, hungry: stand.current >= stand.target && stand.fedPercent < stand.fedNeeded });
  }
  close(state);
}

/** Closes what has run its time. */
function judge(ctx: SimContext, today: number): void {
  const state = ctx.state;
  if (state.questionStage === QUESTION_ASKED) {
    if (today > state.questionAnswerBy) answer(ctx, false, true);
    return;
  }
  if (state.questionStage !== QUESTION_TAKEN) return;
  const over = today > state.questionLastDay;
  if (!over && questionJudgedLast(state) && state.questionBroken === 0) return;
  const stand = questionStand(ctx);
  const holds = questionHolds(ctx, stand);
  if (holds || over || state.questionBroken === 1) settle(ctx, holds, stand);
}

function ask(ctx: SimContext, today: number): void {
  const { state, content } = ctx;
  const count = questionCount(state);
  if (count === 0 || state.questionStage !== QUESTION_NONE) return;
  if (state.missionStatus !== MISSION_PLAYING && state.missionStatus !== MISSION_GOVERNING) return;
  const date = dateAtTick(content.calendar, state.tick);
  const year = date.yearIndex + 1;
  if (year < state.questionFromYear || state.questionYear === year || date.dayOfYear >= state.questionAskDays) return;
  if (state.famineMonths > 0 || state.thirstMonths > 0 || state.fewMonths > 0 || burning(state)) return;
  const town = takeCensus(ctx, census);
  let fewest = INT32_MAX;
  let found = 0;
  const open: number[] = [];
  for (let row = 0; row < count; row++) {
    const times = state.questionsAsked[row] as number;
    if (times > fewest || !fits(ctx, row, town)) continue;
    if (times < fewest) {
      fewest = times;
      open.length = 0;
    }
    open.push(row);
    found = open.length;
  }
  if (found === 0) return;
  const row = open[found === 1 ? 0 : nextInt(state.rng, STREAM, found)] as number;
  const kind = field(state, row, KIND);
  state.questionYear = year;
  state.questionsAsked[row] = (state.questionsAsked[row] as number) + 1;
  state.questionStage = QUESTION_ASKED;
  state.questionRowPlusOne = row + 1;
  state.questionTarget = kind === STOCK || kind === GROWTH ? targetFrom(state, row, town.residents) : 0;
  state.questionSinceDay = today;
  state.questionAnswerBy = today + state.questionAnswerDays - 1;
  state.questionLastDay = date.yearIndex * daysPerYear(content.calendar) + (field(state, row, MONTH) + 1) * content.calendar.daysPerMonth - 1;
  ctx.events.push({
    kind: "councilQuestionAsked", question: QUESTION_KINDS[kind] as QuestionKind, good: questionGood(state),
    target: questionStand(ctx).target, amount: questionRings(state),
  });
}

/** "council.question": see the header. */
function councilQuestion(ctx: SimContext): void {
  const state = ctx.state;
  const today = dayOfTick(ctx.content, state.tick);
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) {
    if (state.questionStage !== QUESTION_NONE) close(state);
    return;
  }
  judge(ctx, today);
  ask(ctx, today);
}

export const councilQuestionSystem: SystemDef<SimContext> = { id: "council.question", cadence: "daily", staggered: false, run: councilQuestion };
