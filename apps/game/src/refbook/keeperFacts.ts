// The Keepers of a town in words (D_keepers_page): one place for their page, the shrine's panel, the
// Herald and the Almanac, so that all four say the same sentence with the same number. What stands is
// the core's own answer (`view.mission.keepers()`); here it is only put into lines, and each fault gets
// the one thing to do about it. No cause is guessed: what the view does not say is not said.
//
// THE FIELDS COME FIRST (docs/planning/keepers.md, 2.10). Hands go to the kinds of work in the steward's order. Where
// the fields' kind stands before that of the shrines, sowing can leave the shrines empty, and Kesti looks at just
// those months. `handsWarning` says so before it comes: when the plots that lie idle now will ask for more hands
// than are without work, and more than those who would be taken before the shrines' own.

import { loadTownSheet, type BoonDef, type BuildingKindDef, type ContentDb, type KeeperDef, type TextKey } from "@rc/content";
import { PLOT_IDLE, PLOT_SOWN, RUIN_RUBBLE, type KeeperAnswer, type SimView, type YesAnswer } from "@rc/sim-core";
import type { GreatFeastSample, KeeperOutcome, ReasonLine, ShowMeTarget } from "@rc/ui";

import { placeKey } from "../loop/townValley";

/** A Keeper of this town: what the data says of it, and how it stands. */
export interface KeeperHere {
  readonly def: KeeperDef;
  readonly answer: KeeperAnswer;
  /** The shrine of it, as a kind of building. */
  readonly shrine: BuildingKindDef | undefined;
}

export const DAYS = (count: number) => ({ key: "guide.span.days", count });
const rings = (count: number) => ({ key: "ui.status.rings", count });
const select = (view: SimView, slot: number): ShowMeTarget => ({ select: { kind: "building", id: view.buildings.idAt(slot) } });

/** The Keepers who have arrived; empty in a mission without them. */
export function keepersHere(view: SimView, content: ContentDb): readonly KeeperHere[] {
  const { keepers } = content;
  if (keepers === null) return [];
  return view.mission.keepers().flatMap((answer) => {
    const def = keepers.keepers[answer.keeper];
    return def === undefined ? [] : [{ def, answer, shrine: content.buildings.find((kind) => kind.service === def.service) }];
  });
}

/** The Keeper whose shrine a kind of building is, or undefined. */
export const keeperOfKind = (view: SimView, content: ContentDb, kind: BuildingKindDef): KeeperHere | undefined =>
  // The core's answer counts the whole town; the tray asks for every kind, so most are turned away before it.
  content.keepers?.keepers.some((def) => def.service === kind.service) !== true ? undefined : keepersHere(view, content).find(({ def }) => def.service === kind.service);

const standing = (view: SimView, test: (slot: number) => boolean): number[] => {
  const { buildings } = view;
  const out: number[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && test(slot)) out.push(slot);
  return out;
};
const kindAt = (view: SimView, content: ContentDb, slot: number): BuildingKindDef | undefined => content.buildings[view.buildings.kind[slot] ?? -1];

export const shrinesOf = (view: SimView, content: ContentDb, def: KeeperDef): number[] => standing(view, (slot) => kindAt(view, content, slot)?.service === def.service);

/** True while a shrine more can be paid for month after month: the purse is not on debt and the month does not end in the red. */
export function canAffordShrine(view: SimView): boolean {
  const treasury = view.treasury();
  if (treasury === null) return view.funds >= 0;
  const { tax, wagesPaid, wagesUnpaid } = treasury.ifMonthEnded;
  return view.funds >= 0 && tax - wagesPaid - wagesUnpaid >= 0;
}

/** "Tended" as the day would judge it now: the months that are over and the town of today. In whole percent, rounded down as the rule compares. */
export function tendedPercent({ soFar, now }: KeeperAnswer): number {
  const all = (soFar?.all ?? 0) + now.all;
  return all === 0 ? 0 : Math.floor((((soFar?.served ?? 0) + now.served) * 100) / all);
}

interface FieldHands {
  /** The fields' kind of work goes before that of the shrines. */
  readonly before: boolean;
  /** Hands at work in the fields now, and hands the idle plots will ask for when they are sown. */
  readonly working: number;
  readonly wanted: number;
  /** Hands that can go to the fields before a shrine loses one: those without work and those who work for a kind behind the shrines'. */
  readonly spare: number;
}

function fieldHands(view: SimView, content: ContentDb, worship: number): FieldHands {
  const { buildings } = view;
  const plots = standing(view, (slot) => kindAt(view, content, slot)?.plot != null && buildings.hasRoadAccess(slot) && buildings.switchedOff(slot) === null);
  const fields = kindAt(view, content, plots[0] ?? -1)?.sector ?? -1;
  const labour = view.labour();
  const rank = (sector: number): number => labour.sectors.findIndex((row) => row.sector === sector);
  let working = 0;
  let wanted = 0;
  for (const slot of plots) {
    const tiles = (buildings.w[slot] ?? 0) * (buildings.h[slot] ?? 0);
    if (buildings.state[slot] === PLOT_SOWN) working += buildings.workers(slot);
    else if (buildings.state[slot] === PLOT_IDLE) wanted += Math.ceil(tiles / (kindAt(view, content, slot)?.plot?.tilesPerWorker ?? 1));
  }
  const behind = labour.sectors.slice(rank(worship) + 1).reduce((sum, row) => sum + row.employed, 0);
  return { before: fields >= 0 && rank(fields) < rank(worship), working, wanted, spare: labour.workforce - labour.employed + behind };
}

/** Hands of a Keeper's shrines: those they have of those they need. */
export function shrineHands(view: SimView, slots: readonly number[]): { readonly have: number; readonly need: number } {
  const open = slots.filter((slot) => view.buildings.hasRoadAccess(slot) && view.buildings.switchedOff(slot) === null);
  return {
    have: open.reduce((sum, slot) => sum + view.buildings.workers(slot), 0),
    need: open.reduce((sum, slot) => sum + view.buildings.workersNeeded(slot), 0),
  };
}

/** What a shrine without all its hands has to say: the fields came first, or other work did. Leads to the order of work. */
export function handsLine(view: SimView, content: ContentDb, sector: number, { have, need }: { readonly have: number; readonly need: number }): ReasonLine {
  const fields = fieldHands(view, content, sector);
  return {
    key: fields.before && fields.working > 0 ? "council.keepers.hold.fields" : "council.keepers.hold.hands",
    params: { have, need, sector: { key: content.labour.sectors[sector]?.nameKey ?? "" } }, showMe: { page: "hands" },
  };
}

/** Days until the first of a Keeper's months that is a month of the fields begins; 0 during one; null when it looks at none. */
function daysToFields(view: SimView, content: ContentDb, def: KeeperDef): number | null {
  const { calendar } = content;
  const plot = content.buildings.find((kind) => kind.plot !== null)?.plot;
  const season = calendar.seasons[plot?.growSeason ?? -1];
  if (season === undefined) return null;
  const { monthIndex, dayIndex } = view.date();
  const days = def.months.filter((month) => month >= season.firstMonth && month < season.firstMonth + season.monthCount)
    .map((month) => (month === monthIndex ? 0 : ((month - monthIndex + calendar.months.length) % calendar.months.length) * calendar.daysPerMonth - dayIndex));
  return days.length === 0 ? null : Math.min(...days);
}

export interface HandsWarning {
  /** "soon": the fields will take them; "now": they have. */
  readonly when: "soon" | "now";
  readonly line: ReasonLine;
}

/** The fields take the hands of a Keeper's shrines in the months it looks at, or soon will; null while they do not. */
export function handsWarning(view: SimView, content: ContentDb, { def, shrine }: KeeperHere): HandsWarning | null {
  const slots = shrinesOf(view, content, def);
  const sector = shrine?.sector ?? -1;
  const until = daysToFields(view, content, def);
  if (slots.length === 0 || until === null || until > loadTownSheet().keepers.handsWarnDays) return null;
  const labour = view.labour();
  if (labour.sectors.find((row) => row.sector === sector)?.on !== true) return null;
  const hands = shrineHands(view, slots);
  const fields = fieldHands(view, content, sector);
  if (!fields.before || hands.need === 0) return null;
  const named = { sector: { key: content.labour.sectors[sector]?.nameKey ?? "" } };
  if (until === 0 && fields.working > 0) return hands.have < hands.need ? { when: "now", line: { key: "council.keepers.hands.now", params: { ...hands, ...named }, showMe: { page: "hands" } } } : null;
  return fields.wanted > fields.spare
    ? { when: "soon", line: { key: "council.keepers.hands.soon", params: { wanted: fields.wanted, spare: fields.spare, ...named }, showMe: { page: "hands" } } } : null;
}

/** What keeps "Tended" from yes, the first that holds, with the way to it; null when nothing does. */
export function tendedHold(view: SimView, content: ContentDb, { def, answer, shrine }: KeeperHere): ReasonLine | null {
  const { next, now } = answer;
  if (next === null || next.tended) return null;
  const { buildings } = view;
  const slots = shrinesOf(view, content, def);
  const building = { key: shrine?.nameKey ?? "" };
  if (slots.length === 0) return { key: "council.keepers.hold.noShrine", params: { building } };
  const withRoad = slots.filter((slot) => buildings.hasRoadAccess(slot));
  if (withRoad.length === 0) return { key: "council.keepers.hold.noRoad", showMe: select(view, slots[0] ?? -1) };
  const open = withRoad.filter((slot) => buildings.switchedOff(slot) === null);
  if (open.length === 0) {
    const [first] = withRoad;
    return buildings.switchedOff(first ?? -1) === "sector" ? { key: "council.keepers.hold.off", showMe: { page: "hands" } } : { key: "council.keepers.hold.off", showMe: select(view, first ?? -1) };
  }
  const hands = shrineHands(view, slots);
  if (hands.have < hands.need) return handsLine(view, content, shrine?.sector ?? -1, hands);
  if (now.enough) return { key: "council.keepers.hold.months" };
  if (now.served === 0) return { key: "council.keepers.hold.starting" };
  const lived = standing(view, (slot) => (buildings.residents[slot] ?? 0) > 0);
  const missed = lived.filter((slot) => buildings.serviceTicksLeft(slot, def.service) === 0);
  const [first] = missed;
  if (first === undefined) return null;
  // A further shrine is advised only to a town that can keep it.
  return { key: canAffordShrine(view) ? "council.keepers.hold.houses" : "council.keepers.hold.houses.poor", params: { houses: missed.length, all: lived.length }, showMe: select(view, first) };
}

/** How the offering stands: what it waits for, in the core's own words. `warn`: nothing more comes by itself. */
export function offeringState(view: SimView, content: ContentDb, { def, answer: { offering } }: KeeperHere): { readonly line: ReasonLine; readonly warn: boolean } {
  const good = { key: content.goods[offering.good]?.nameKey ?? "" };
  const [shrine] = shrinesOf(view, content, def);
  const line = (params: ReasonLine["params"], showMe?: ShowMeTarget): ReasonLine =>
    ({ key: `council.keepers.offering.${offering.wait}`, ...(params === undefined ? {} : { params }), ...(showMe === undefined ? {} : { showMe }) });
  switch (offering.wait) {
    case "whole":
    case "coming":
      return { line: line({ units: offering.underWay }), warn: false };
    case "off":
    case "noShrine":
      return { line: line({ good }), warn: true };
    case "noRoad":
      return { line: line({}, shrine === undefined ? undefined : select(view, shrine)), warn: true };
    case "boxFull":
      return { line: line({ box: content.keepers?.offering.box ?? 0 }), warn: true };
    case "noGoods":
    case "others":
      return { line: line({ good }, { page: "stores" }), warn: true };
    case "carter":
      return { line: line({ stored: offering.stored }), warn: false };
  }
}

/** Which of the first two questions had a yes, and whether there was a feast, as the tail of a text key ("tended.feast"). A feast is named only where there was one. */
export const answersTail = ({ tended, offered, feasted }: YesAnswer): string => `${tended && offered ? "both" : tended ? "tended" : offered ? "offered" : "none"}${feasted ? ".feast" : ""}`;

/**
 * How the third question stands, in one line, and whether a feast can be ordered now. The reason against one is the core's own; it
 * is told with the way to mend it. A town that cannot pay is not told by when it would have to: nobody is hurried into a feast.
 */
export function feastState(view: SimView, content: ContentDb, { def, answer: { feast, next, keeper } }: KeeperHere): { readonly line: ReasonLine; readonly warn: boolean; readonly can: boolean } | null {
  const { keepers } = content;
  if (next === null || keepers === null) return null;
  const prepDays = (feast.isGreat ? keepers.feast.great?.prepDays : undefined) ?? keepers.feast.prepDays;
  const today = next.day - next.daysLeft;
  const can = feast.refused === null;
  const line = (tail: string, params?: ReasonLine["params"], showMe?: ShowMeTarget): ReasonLine =>
    ({ key: `council.keepers.feast.${tail}`, ...(params === undefined ? {} : { params }), ...(showMe === undefined ? {} : { showMe }) });
  const told = (said: ReasonLine, warn = false): { line: ReasonLine; warn: boolean; can: boolean } => ({ line: said, warn, can });
  const place = def.feastPlace;
  switch (feast.stage) {
    case "preparing": {
      const left = feast.day - today;
      if (left <= 0) return told(line("preparing.soon"));
      return told(line(!feast.held && feast.lastDay >= 0 && feast.day - prepDays > ((feast.isGreat ? feast.great?.lastDay : undefined) ?? feast.lastDay) ? "preparing.late" : "preparing", { days: DAYS(left) }));
    }
    case "walking":
      return told(line("walking", undefined, { select: { kind: "walker", id: feast.walker } }));
    case "standing":
      return told(line("standing", undefined, { select: { kind: "walker", id: feast.walker } }));
    default:
  }
  if (feast.held) return told(line("held"));
  switch (feast.refused) {
    case null: {
      const left = feast.lastDay - today;
      return told(left < 0 ? line("late") : left === 0 ? line("today") : line("left", { days: DAYS(left) }));
    }
    case "reject.feast.running": {
      const other = view.mission.keepers().find((one) => one.keeper !== keeper && one.feast.stage !== "none");
      return told(line("running", undefined, other === undefined || other.feast.walker < 0 ? undefined : { select: { kind: "walker", id: other.feast.walker } }));
    }
    case "reject.funds.short":
      return told(line("funds"), true);
    case "reject.feast.food":
      return told(line("food", { food: feast.food, stored: feast.stored }, { page: "stores" }), true);
    case "reject.feast.noShrine":
      return told(line("noShrine"), true);
    case "reject.feast.noPlace":
    case "reject.feast.noRoute": {
      const why = feast.refused === "reject.feast.noPlace" ? "noPlace" : "noRoute";
      const [shrine] = shrinesOf(view, content, def);
      return told(line(`${why}.${place.at}`, place.at === "building" ? { building: { key: content.buildings[place.building]?.nameKey ?? "" } } : undefined, why === "noPlace" || shrine === undefined ? undefined : select(view, shrine)), true);
    }
    default:
      return null;
  }
}

/**
 * The great feast beside the small one, and the one thing to be said of it. Null where there is none, and while the small one is not offered either:
 * a feast is under way or was held, or there is no way for a procession. The line of the small one says so.
 */
export function greatState(view: SimView, content: ContentDb, { answer: { feast, next } }: KeeperHere): GreatFeastSample | null {
  const { great } = feast;
  if (great === null || next === null || feast.stage !== "none" || feast.held) return null;
  const line = (tail: string, params?: ReasonLine["params"], showMe?: ShowMeTarget): ReasonLine =>
    ({ key: `council.keepers.${tail}`, ...(params === undefined ? {} : { params }), ...(showMe === undefined ? {} : { showMe }) });
  const said = (): ReasonLine | null | undefined => {
    switch (great.refused) {
      case null:
        if (great.breaksWord) return line("great.word", undefined, { page: "requests" });
        return great.lastDay < next.day - next.daysLeft ? line("feast.late") : null;
      case "reject.funds.short":
        return line("great.funds");
      case "reject.feast.food":
        return line("great.food", { food: great.food, stored: feast.stored }, { page: "stores" });
      case "reject.feast.goods": {
        const short = great.goods.find((one) => one.stored < one.units);
        if (short === undefined) return undefined;
        const numbers = { good: { key: content.goods[short.good]?.nameKey ?? "" }, stored: short.stored, units: short.units };
        const seller = view.mission.trade()?.routes.find((route) => route.sells.some((row) => row.good === short.good));
        return seller === undefined ? line("great.goods", numbers, { page: "stores" }) : line("great.goods.from", { ...numbers, place: { key: placeKey(seller.partner) } }, { page: "trade" });
      }
      default:
        return undefined;
    }
  };
  const state = said();
  if (state === undefined) return null;
  return {
    rings: great.rings, food: great.food, goods: great.goods.map(({ good, units }) => ({ nameKey: content.goods[good]?.nameKey ?? "", units })),
    mood: great.mood, moodDays: great.moodDays, prepDays: great.prepDays, can: great.refused === null, state,
  };
}

/** What the day would do as the town stands; null while the Keeper asks nothing. */
export function outcomeOf({ def, answer: { bond, next } }: KeeperHere): { readonly kind: KeeperOutcome; readonly line: ReasonLine } | null {
  if (next === null) return null;
  const yes = [next.tended, next.offered, next.feasted].filter(Boolean).length;
  const said = (kind: KeeperOutcome, tail: string): { kind: KeeperOutcome; line: ReasonLine } => ({ kind, line: { key: `council.keepers.outcome.${tail}`, params: { keeper: { key: def.nameKey } } } });
  const all = yes === 3 ? ".all" : "";
  if (yes >= 2) return next.after > bond ? said("tie", `${bond === 0 ? "speaks" : "tie"}${all}`) : said("hold", `full${all}`);
  if (yes === 1) return said("hold", bond === 0 ? "silent.single" : "hold");
  return next.after < bond ? said("loosen", next.after === 0 ? "silences" : "loosen") : said("hold", "silent.none");
}

/** What a boon brings, in one sentence. */
export function boonLine(content: ContentDb, { what, good, amount }: Pick<BoonDef, "what" | "good" | "amount">): ReasonLine {
  if (what === "reading" && amount >= 100) return { key: "council.keepers.boon.reading.sure" };
  if (what === "grace") return { key: "council.keepers.boon.grace", params: { months: { key: "guide.span.months", count: amount } } };
  return { key: `council.keepers.boon.${what}`, params: { amount, ...(what === "output" ? { good: { key: content.goods[good]?.nameKey ?? "" } } : {}) } };
}

/** The boons this mission can use: more of a good that nobody here can make is no gift, nor are quicker crews where nothing is built by them. */
export function boonsHere<T extends Pick<BoonDef, "what" | "good">>(content: ContentDb, allowed: readonly number[] | null, boons: readonly T[]): T[] {
  const here = (index: number): boolean => allowed === null || allowed.includes(index);
  return boons.filter((boon) => (boon.what !== "crews" || content.buildings.some((kind, index) => kind.monument != null && here(index))) && (boon.what !== "output" || content.buildings.some((kind, index) => kind.producer?.recipes.some((recipe) => recipe.output.good === boon.good) === true && here(index))));
}

/** The month at whose end a Keeper asks. */
export const lastMonthOf = (content: ContentDb, def: KeeperDef): TextKey => content.calendar.months[def.months[def.months.length - 1] ?? -1]?.nameKey ?? "";

/** What a shrine costs and asks, before it is built: hands, rings a month at the wages of today, and the offering of a year. */
export function shrinePreview(view: SimView, content: ContentDb, kind: BuildingKindDef): ReasonLine | null {
  const here = keeperOfKind(view, content, kind);
  if (here === undefined) return null;
  const { labour } = content;
  const step = view.treasury()?.wageStep ?? labour.defaultWageStep;
  return {
    key: "ui.tray.shrine", params: {
      workers: kind.workers, rings: rings(Math.round((kind.workers * (labour.wageSteps[step] ?? 0)) / labour.wageWorkers)),
      good: { key: content.goods[here.def.offering]?.nameKey ?? "" }, amount: here.answer.offering.amount,
    },
  };
}
