// What the view says of the valley's share, the requests and the Kept Word (systems/economy/share.ts, systems/mission/requests.ts).
// Nothing here is a rule.
import type { SimContext } from "../kernel/state";
import { dayOfTick } from "../systems/city/rules";
import { shareDue } from "../systems/economy/share";
import { LEDGER_SHARE, MISSION_LOST, MISSION_MOVED_ON, rescueWithheld, unitsInStores } from "../systems/mission/mission";
import { openRequest } from "../systems/mission/requests";
import { REQUEST_TAKEN } from "../systems/mission/valley-state";

export interface ShareAnswer {
  /** The share of a year's tax, in percent. */
  readonly percent: number;
  /** Rings the tax gathered so far this year puts aside; what goes on the last day of the year if no more tax came. */
  readonly due: number;
  /** Rings that went at the end of last year, and the years so far in which any did. */
  readonly lastYear: number;
  readonly years: number;
}

export interface RequestAnswer {
  /** Plain id of who asks. */
  readonly from: string;
  /** True for the one request that is the turn of the mission. */
  readonly turn: boolean;
  /** Index into `content.goods`. */
  readonly good: number;
  readonly units: number;
  readonly sent: number;
  /** Units in the stores, and how many of them "sendRequest" with everything would send now. */
  readonly stored: number;
  readonly ready: number;
  readonly rings: number;
  readonly taken: boolean;
  /** Days left to answer, today counted (0 once taken on), and days left to send. */
  readonly daysToAnswer: number;
  readonly daysLeft: number;
}

/** The Kept Word. */
export interface WordAnswer {
  readonly kept: number;
  readonly broken: number;
  readonly declined: number;
  /** True while the Council holds its rescue gift back, because more promises were broken than kept. */
  readonly rescueWithheld: boolean;
}

export function shareAnswer({ state }: SimContext): ShareAnswer | null {
  const { sharePercent, sharesPaid } = state.valley;
  // A plain 0 and not a negative one: the line of a year without a share is 0.
  return sharePercent === 0 ? null : { percent: sharePercent, due: shareDue(state), lastYear: 0 - (state.ledgerLastYear[LEDGER_SHARE] as number), years: sharesPaid };
}

export function requestAnswer(ctx: SimContext): RequestAnswer | null {
  const { state, content } = ctx;
  const row = openRequest(state);
  if (row === null || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return null;
  const { stage, sent, answerBy, lastDay } = state.valley;
  const today = dayOfTick(content, state.tick);
  const taken = stage === REQUEST_TAKEN;
  const stored = unitsInStores(ctx, row.good);
  return {
    from: row.from, turn: row.turnYear > 0, good: row.good, units: row.units, sent, stored, ready: Math.min(stored, row.units - sent), rings: row.rings,
    taken, daysToAnswer: taken ? 0 : answerBy - today + 1, daysLeft: lastDay - today + 1,
  };
}

/** Null in a town that is never asked. */
export function wordAnswer({ state }: SimContext): WordAnswer | null {
  const { rows, kept, broken, declined } = state.valley;
  return rows.length === 0 ? null : { kept, broken, declined, rescueWithheld: rescueWithheld(state) };
}
