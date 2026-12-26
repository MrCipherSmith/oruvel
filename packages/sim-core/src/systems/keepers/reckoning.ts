// "keepers.month" (PRD 7.7; decision D_keepers; docs/planning/keepers.md, 2.1 to 2.3): the day on which a Keeper asks.
//
// THE DAY of a Keeper is the first tick after the last of the months it looks at. Then it asks three things, always the
// same: were the houses tended (tended.ts), was the offering ready (offering.ts), was there a feast (`feasted`; the
// feast itself is not built yet, so this is a no). Two or three times yes tie a cord, one yes holds what
// there is, no yes loosens a cord, always within 0 and MOST_CORDS. What the cords bring is in boons.ts. An offering that was
// whole is taken, exactly the amount; one that is short is left where it lies and is a no.
//
// THE NOTICE comes `fixedDaysBefore` days before the day, on the first tick of a month like the day itself. It fixes the amount of the
// offering, so that the number the steward reads stays true while families arrive.
//
// WHO IS ASKED: a town that had a shrine for `firstAskAfterDays` (offering.ts, THE FIRST DAY). Any other is neither
// told nor judged and keeps the cords it began with.
//
// It runs right after "trouble.month" wrote the month down and before the farms, so that a cord tied at the end of Ear counts for
// the harvest of Sickle. The first tick of a town has no month before it. Nothing here is drawn by lot.
import { MOST_CORDS } from "@rc/content";
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { dayOfTick } from "../city/rules";
import { MISSION_LOST, MISSION_MOVED_ON } from "../mission/mission";
import { ANSWER_FEASTED, ANSWER_OFFERED, ANSWER_TENDED } from "./keeper-state";
import type { KeeperRow } from "./keeper-state";
import { amountNow, asksOn, firstShrineDay, gathered, takeOffering } from "./offering";
import { countMonth, isEnough, keeperOf } from "./tended";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** The cords after a day with so many times yes. */
export function cordsAfter(before: number, yes: number): number {
  const after = yes >= 2 ? before + 1 : yes === 1 ? before : before - 1;
  return after < 0 ? 0 : after > MOST_CORDS ? MOST_CORDS : after;
}

function holdDay(ctx: SimContext, row: KeeperRow): void {
  const amount = amountNow(ctx, row);
  const tended = isEnough(ctx, row.servedLast, row.allLast);
  const offered = gathered(ctx, row) >= amount;
  const feasted = row.feasted === 1;
  const before = row.bond;
  row.bond = cordsAfter(before, (tended ? 1 : 0) + (offered ? 1 : 0) + (feasted ? 1 : 0));
  if (offered) takeOffering(ctx, row, amount);
  row.asked += 1;
  row.answers = (tended ? ANSWER_TENDED : 0) + (offered ? ANSWER_OFFERED : 0) + (feasted ? ANSWER_FEASTED : 0);
  row.amount = 0;
  row.feasted = 0;
  ctx.events.push({ kind: "reckoningHeld", keeper: row.keeper, tended, offered, feasted, taken: offered ? amount : 0, before, after: row.bond });
}

function turnMonth(ctx: SimContext): void {
  const { state, content } = ctx;
  const def = content.keepers;
  if (def === null || state.keepers.length === 0 || state.tick === state.startTick) return;
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  const { months, daysPerMonth } = content.calendar;
  const month = dateAtTickInto(content.calendar, state.tick, date).monthIndex;
  const ended = (month + months.length - 1) % months.length;
  const today = dayOfTick(content, state.tick);
  const noticeMonth = (month + def.offering.fixedDaysBefore / daysPerMonth) % months.length;
  for (let i = 0; i < state.keepers.length; i++) {
    const row = state.keepers[i] as KeeperRow;
    if (row.shrineDay === 0) row.shrineDay = firstShrineDay(ctx, row) + 1;
    if (countMonth(ctx, row, ended) && asksOn(ctx, row, today)) holdDay(ctx, row);
    const looked = keeperOf(ctx, row).months;
    const day = today + def.offering.fixedDaysBefore;
    if (noticeMonth !== ((looked[looked.length - 1] as number) + 1) % months.length || !asksOn(ctx, row, day)) continue;
    row.amount = amountNow(ctx, row);
    ctx.events.push({ kind: "reckoningNotice", keeper: row.keeper, day, amount: row.amount });
  }
}

export const keepersMonthSystem: SystemDef<SimContext> = { id: "keepers.month", cadence: "monthly", staggered: false, run: turnMonth };
