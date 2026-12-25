// Discontent (PRD FR-RISK-09; decision D_m2_risks): people do not riot, steal or break anything. They
// leave.
//
// "discontent.month" runs on the first tick of a month, after the month was written down, in content
// with the rules of data/risk-2.json and once the town has stood. A month that begins with a mood
// below `belowMood` adds one to `discontentMonths`, any other sets it to 0, and each change is told
// ("townDiscontent"). From the count `noticeMonths` on families leave on that day:
//     residents x leavePercentAtZero x (belowMood - mood) / belowMood, in percent,
// rounded down to whole families, one at least, one from each house: first the houses that
// lack something of their own tier, then the lower tiers, then the lower slot. No draw is made.
//
// NEVER THE END OF A TOWN. Nobody leaves for this reason while fewer than `trouble.fewResidents`
// would stay: a town is lost by hunger, thirst or fire, not by a mood. And in a month in which a
// famine or a thirst of the whole town is counted this rule is silent: those have their own way to
// drive families away (systems/housing), and nobody is to leave twice for one trouble.
import { RUIN_RUBBLE } from "../../entities/buildings";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { emptyCensus, moodOf, takeCensus } from "../city/census";
import { sendAway } from "../housing/housing";
import { ANNAL_LEFT_DISCONTENT } from "../mission/annals";
import { MISSION_LOST, MISSION_MOVED_ON } from "../mission/mission";

const census = emptyCensus();

/** Families that leave in a month at a mood, in a town of so many residents. */
export function familiesLeaving(ctx: SimContext, mood: number, residents: number): number {
  const rules = ctx.content.townRisk?.discontent;
  const size = ctx.content.housing.migrationFamilySize;
  if (rules === undefined || mood >= rules.belowMood) return 0;
  const people = ((residents * rules.leavePercentAtZero * (rules.belowMood - mood)) / (100 * rules.belowMood)) | 0;
  const wanted = people < size ? 1 : (people / size) | 0;
  const most = ((residents - ctx.content.trouble.fewResidents) / size) | 0;
  return most <= 0 ? 0 : wanted < most ? wanted : most;
}

let homes = new Int32Array(64);

function sendFamiliesAway(ctx: SimContext, families: number): number {
  const b = ctx.state.buildings;
  let count = 0;
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.residents[i] === 0 || b.ruin[i] === RUIN_RUBBLE) continue;
    if (count === homes.length) {
      const grown = new Int32Array(count * 2);
      grown.set(homes);
      homes = grown;
    }
    homes[count++] = i;
  }
  const list = homes.subarray(0, count);
  list.sort((p, q) => {
    const lacks = (b.failCode[q] === 0 ? 0 : 1) - (b.failCode[p] === 0 ? 0 : 1);
    if (lacks !== 0) return lacks;
    const byTier = (b.tier[p] as number) - (b.tier[q] as number);
    return byTier !== 0 ? byTier : p - q;
  });
  const size = ctx.content.housing.migrationFamilySize;
  const going = families < count ? families : count;
  let people = 0;
  for (let k = 0; k < going; k++) {
    const slot = list[k] as number;
    const here = b.residents[slot] as number;
    const family = here < size ? here : size;
    people += family;
    sendAway(ctx, slot, family, ANNAL_LEFT_DISCONTENT);
  }
  return people;
}

function turnMonth(ctx: SimContext): void {
  const { state, content } = ctx;
  if (content.townRisk === null || state.tick === state.startTick || state.townStood === 0
    || state.missionStatus === MISSION_LOST || state.missionStatus === MISSION_MOVED_ON) return;
  const rules = content.townRisk.discontent;
  takeCensus(ctx, census);
  const mood = moodOf(ctx, census).total;
  const counts = census.residents > 0 && mood < rules.belowMood && state.famineMonths === 0 && state.thirstMonths === 0;
  const before = state.discontentMonths;
  if (!counts && before === 0) return;
  const months = counts ? before + 1 : 0;
  state.discontentMonths = months;
  const left = months >= rules.noticeMonths && counts ? sendFamiliesAway(ctx, familiesLeaving(ctx, mood, census.residents)) : 0;
  ctx.events.push({ kind: "townDiscontent", mood, months, monthsUntilLeaving: counts && months < rules.noticeMonths ? rules.noticeMonths - months : 0, left });
}

export const discontentMonthSystem: SystemDef<SimContext> = { id: "discontent.month", cadence: "monthly", staggered: false, run: turnMonth };
