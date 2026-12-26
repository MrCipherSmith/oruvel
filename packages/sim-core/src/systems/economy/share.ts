// The valley's share (PRD FR-ECON-08; decision D_valley_share_and_requests): from mission 4 on a part of the year's tax goes to
// the Council, which starts new towns with it.
//
// "valley.share" runs on the first tick of a year, after "economy.month" has brought in the tax of the last month and
// before "ledger.year" turns the page. So it takes from the whole tax of the year that ended, and it is a line of that year:
// the last thing that happens on the last day of Dust.
//
//     due = tax of the year x sharePercent / 100, rounded down
//
// From tax only: orders, trade, gifts and rewards are the town's own. IT NEVER MAKES A DEBT: a purse that
// holds less gives what it has, and the rest is forgiven, not owed. A purse in debt gives nothing. Without this a careless
// town would be pushed under the line on the last day of its year, and the share would read as a fine.
//
// It goes on after the victory, for a steward who stays to govern. A town that is lost, or that the steward has left, gives nothing.
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext, SimState } from "../../kernel/state";
import { LEDGER_SHARE, LEDGER_TAX, MISSION_LOST, MISSION_MOVED_ON, book } from "../mission/mission";

/** What the tax gathered so far this year puts aside for the valley. */
export function shareDue(state: SimState): number {
  return (((state.ledgerThisYear[LEDGER_TAX] as number) * state.valley.sharePercent) / 100) | 0;
}

function payShare(ctx: SimContext): void {
  const state = ctx.state;
  if (state.valley.sharePercent === 0 || state.tick === state.startTick) return;
  if (state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  const due = shareDue(state);
  if (due <= 0) return;
  const able = state.funds > 0 ? state.funds : 0;
  const paid = due < able ? due : able;
  book(state, LEDGER_SHARE, -paid);
  if (paid > 0) state.valley.sharesPaid += 1;
  ctx.events.push({ kind: "valleyShare", due, paid, years: state.valley.sharesPaid, funds: state.funds });
}

export const valleyShareSystem: SystemDef<SimContext> = { id: "valley.share", cadence: "yearly", staggered: false, run: payShare };
