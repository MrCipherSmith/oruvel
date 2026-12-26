// The two moments of the year at which the Herald speaks of field hands (decision D_works), each once a year at the most:
//   handsFree   so many of them stand idle (`notice.hands`) while an open site has work that they could do: no lodge can lead more;
//   fieldsWait  on day `notice.day` of the growing season sown fields still lack hands because a lodge was told to keep them.
import { dateAtTickInto } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, takeCensus } from "../city/census";
import { PLOT_IDLE, hasRoadAccess, isSwitchedOff, kindOf, openSite, staffOf, workersNeededBy } from "../city/rules";
import { fieldsCall, handsKeptFromFields } from "./seasonal";
import { stageOf } from "./site";
import { COL_LABOUR, rowOf } from "./works-state";

const census = emptyCensus();
const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** Sown or cut fields that lack hands today. */
export function fieldsShort(ctx: SimContext): number {
  const b = ctx.state.buildings;
  let fields = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || kindOf(ctx.content, b, i).plot === null || b.state[i] === PLOT_IDLE || isSwitchedOff(ctx, i) || !hasRoadAccess(ctx, i)) continue;
    if (staffOf(ctx, i) < workersNeededBy(ctx, i)) fields += 1;
  }
  return fields;
}

export function tellOfFieldHands(ctx: SimContext): void {
  const { state, content } = ctx;
  const { works } = state;
  const rules = content.works;
  if (rules === null) return;
  const calling = fieldsCall(ctx);
  dateAtTickInto(content.calendar, state.tick, date);
  const year = date.yearIndex + 1;
  if (calling) {
    if (works.toldFields === year || !handsKeptFromFields(ctx)) return;
    let first = 0;
    for (let s = 0; s < date.seasonIndex; s++) first += content.calendar.seasons[s]?.monthCount ?? 0;
    if ((date.monthIndex - first) * content.calendar.daysPerMonth + date.dayIndex + 1 !== rules.noticeDay) return;
    const fields = fieldsShort(ctx);
    if (fields === 0) return;
    works.toldFields = year;
    ctx.events.push({ kind: "fieldsWait", fields });
    return;
  }
  if (works.toldHands === year) return;
  const site = openSite(ctx);
  const stage = site < 0 ? null : stageOf(ctx, site);
  if (stage === null || stage.trade === "finish" || rowOf(works, site, COL_LABOUR) >= stage.labour) return;
  const hands = takeCensus(ctx, census).seasonal;
  if (hands < rules.noticeHands) return;
  works.toldHands = year;
  ctx.events.push({ kind: "handsFree", hands });
}
