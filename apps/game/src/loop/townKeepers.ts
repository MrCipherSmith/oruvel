// What the Keepers' page of the town's sheet shows (D_keepers_page), read from the core's answer and put
// into lines by refbook/keeperFacts.ts. Null in a mission without Keepers: the sheet then has no such page.

import { MOST_CORDS, loadTownSheet, type ContentDb, type MissionSpec, type TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { KeeperBoonSample, KeeperFeastedSample, KeeperOfferedSample, KeeperSample, KeepersSample, KeeperTendedSample, ReasonLine } from "@rc/ui";

import { answersTail, boonLine, boonsHere, feastState, greatState, handsWarning, keepersHere, lastMonthOf, offeringState, outcomeOf, tendedHold, tendedPercent, type KeeperHere } from "../refbook/keeperFacts";
import type { GoodPicture } from "./cityReadings";

/**
 * Whether a town can carry a first shrine (docs/planning/keepers.md, 5.4): people enough, a purse of several times its
 * price and a last month with several times its wages over. Before that nobody advises one.
 */
export function readyForShrine(view: SimView, content: ContentDb, shrine: KeeperHere["shrine"]): boolean {
  const treasury = view.treasury();
  const last = treasury?.lastMonth ?? null;
  if (shrine === undefined || treasury === null || last === null) return false;
  const { stepResidents, stepPrices, stepWages } = loadTownSheet().keepers;
  const wages = shrine.workers * (content.labour.wageSteps[treasury.wageStep] ?? 0);
  return view.city().population >= stepResidents && view.funds >= shrine.cost * stepPrices && (last.tax - last.wagesDue) * content.labour.wageWorkers >= wages * stepWages;
}

export function createKeepersReader(view: SimView, content: ContentDb, mission: MissionSpec | null, picture: GoodPicture): () => KeepersSample | null {
  const { keepers } = content;
  if (keepers === null) return () => null;
  const allowed = mission?.allowedBuildings ?? null;
  const monthName = (month: number | undefined): { key: TextKey } => ({ key: content.calendar.months[month ?? -1]?.nameKey ?? "" });

  /** Whether something in this town yields less while this Keeper is silent (`silentToll`). */
  const tolled = (def: KeeperHere["def"]): boolean => mission?.silentToll !== undefined && boonsHere(content, allowed, def.boons).some(({ what }) => what === "output" || what === "harvest" || what === "workshops");

  const tendedOf = (here: KeeperHere, hands: boolean): KeeperTendedSample | null => {
    const { def, answer } = here;
    if (answer.next === null) return null;
    const { months } = def;
    const now = view.date().monthIndex;
    const hold = tendedHold(view, content, here);
    return {
      yes: answer.next.tended, percent: tendedPercent(answer), need: keepers.tendedPercent,
      when: { key: months.includes(now) ? "council.keepers.tended.counting" : "council.keepers.tended.later", params: { first: monthName(months[0]), last: monthName(months[months.length - 1]) } },
      // The warning over the questions says the same of the hands: once is enough.
      hold: hands && hold?.key.startsWith("council.keepers.hold.fields") === true ? null : hold,
    };
  };
  const offeredOf = (here: KeeperHere): KeeperOfferedSample | null => {
    const { next, offering } = here.answer;
    if (next === null) return null;
    const good = content.goods[offering.good];
    const { line, warn } = offeringState(view, content, here);
    return { yes: next.offered, goodKey: good?.nameKey ?? "", picture: picture(good?.id ?? ""), held: offering.held, amount: offering.amount, on: offering.on, state: line, warn };
  };
  const feastedOf = (here: KeeperHere): KeeperFeastedSample | null => {
    const { next, feast } = here.answer;
    const state = feastState(view, content, here);
    if (next === null || state === null) return null;
    const { line, warn, can } = state;
    return {
      yes: next.feasted, rings: feast.rings, food: feast.food, can, state: line, warn,
      mood: feast.moodDays === 0 ? null : { key: "council.keepers.feast.mood", params: { mood: feast.mood, days: { key: "guide.span.days", count: feast.moodDays } } },
      great: greatState(view, content, here),
    };
  };
  const boonsOf = ({ answer }: KeeperHere): KeeperBoonSample[] => {
    const boons = boonsHere(content, allowed, answer.boons);
    return [...new Set(boons.map((boon) => boon.cords))].sort((a, b) => a - b).map((cords) => ({
      cords, active: answer.bond >= cords, lines: boons.filter((boon) => boon.cords === cords).map((boon) => boonLine(content, boon)),
    }));
  };
  const dayOf = ({ def, answer, shrine }: KeeperHere): ReasonLine => {
    const keeper = { key: def.nameKey };
    if (answer.next === null) return { key: readyForShrine(view, content, shrine) ? "council.keepers.day.none.ready" : "council.keepers.day.none", params: { keeper, building: { key: shrine?.nameKey ?? "" } } };
    return { key: answer.next.first ? "council.keepers.day.first" : "council.keepers.day", params: { keeper, month: { key: lastMonthOf(content, def) } } };
  };
  const lastOf = ({ answer: { answered } }: KeeperHere): ReasonLine | null =>
    answered === null ? null : { key: `council.keepers.last.${answersTail(answered)}` };

  return () => {
    const here = keepersHere(view, content);
    const samples = here.map((one): KeeperSample => {
      const { def, answer } = one;
      const warning = handsWarning(view, content, one);
      return {
        id: def.id, nameKey: def.nameKey, aboutKey: `keeper.${def.id}.about`, bond: answer.bond, most: MOST_CORDS,
        daysLeft: answer.next?.daysLeft ?? null, day: dayOf(one),
        tended: tendedOf(one, warning?.when === "now"), offered: offeredOf(one), feasted: feastedOf(one), outcome: outcomeOf(one), last: lastOf(one), boons: boonsOf(one),
        silent: answer.bond > 0 ? null : tolled(def) ? { key: "council.keepers.silent.toll", params: { keeper: { key: def.nameKey }, mood: Math.abs(keepers.silentMood), toll: mission?.silentToll ?? 0 } }
          : { key: "council.keepers.silent", params: { keeper: { key: def.nameKey }, mood: Math.abs(keepers.silentMood) } },
        warning: warning?.line ?? null,
      };
    });
    const asking = samples.filter((sample) => sample.daysLeft !== null).sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0));
    return { keepers: samples, next: asking[0]?.id ?? null };
  };
}
