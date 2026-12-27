// Where the nearest rings lie for a town that pays its own way (mission 2; D_mission_2_way_out),
// and how long its purse lasts. A town of huts does not live on its tax: its first money is
// ware, 200 rings from the Council for the first 20 baskets in the goods yard and then Naveth's
// order. A town the owner sent stood at its debt limit for 28 months with 24 baskets lying in the
// weaver's shop, and no line said so.
//
// ONE ANSWER for the guide's step of the baskets, the Herald's cards about the purse and the
// purse's page, so that all of them name the same thing. It is the first of these that is true:
//   reckoner   a hall stands and nobody counts the houses: the tax waits for one building;
//   send       Naveth's order can take ware now, beyond what the homes and a deed wait for;
//   yard       ware is made or lies ready, and there is no goods yard to sell it from;
//   off        the steward has switched off a link of the chain (camp, workshop, yard), or the granary for longer than the stall lasts;
//   road       a link of it stands without a road;
//   tax        the town is in debt and its months lose rings, while one step more of tax would not spoil its mood;
//   chain      a link is missing and the purse can pay it;
//   answer     Naveth waits for an answer;
//   hands      a link of it has nobody to work there;
//   stock      it all works: how much lies in the yard of what the Council pays for.
// No rule lives here: what a deed asks, what an order takes and what the purse can spend are the core's.

import type { BuildingKindDef, ContentDb } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";
import type { BuildCategoryId, CouncilPage, TextParams } from "@rc/ui";

import { reckonerMissing } from "./idleHall";
import { plentyMonths } from "./plenty";
import { stallGoods, storesFood, tenthsToHarvest } from "./townFacts";

export type EarningId = "reckoner" | "send" | "yard" | "off" | "road" | "tax" | "chain" | "answer" | "hands" | "stock";

export interface Earning {
  readonly id: EarningId;
  readonly key: string;
  readonly params: TextParams;
  /** The page of the town's sheet, or the dock's category, where it is acted upon; and the building it is about, or -1. */
  readonly page?: CouncilPage;
  readonly category?: BuildCategoryId;
  readonly slot: number;
}

/** True where the rings wait for an order of the player's that costs nothing, or for what the Council lends. */
export const isFreeStep = ({ id, key }: Earning): boolean => id === "send" || id === "yard" || id === "off" || id === "road" || id === "tax" || id === "answer" || key === "earn.hands";

interface Link {
  readonly kind: BuildingKindDef;
  readonly state: "missing" | "road" | "off" | "hands" | "works";
  readonly slot: number;
}
const BETTER: readonly Link["state"][] = ["missing", "road", "off", "hands", "works"];

/** The ware the town can live on now: what the Council pays a deed for, else what Naveth's order asks; -1 for none. */
export function wareToEarn(view: SimView, content: ContentDb): number {
  const deed = view.mission.councilSteps().find((step) => step.open && step.condition === "stock" && step.good >= 0 && content.goods[step.good]?.category !== "food");
  return deed?.good ?? view.mission.order()?.goods[0]?.good ?? -1;
}

/** Null in a town without a purse of its own, and where nothing of all this holds. */
export function nearestRings(view: SimView, content: ContentDb): Earning | null {
  if (content.town === null || view.treasury() === null) return null;
  const { buildings } = view;
  const count = reckonerMissing(view, content);
  if (count !== null) return { id: "reckoner", key: "earn.reckoner", params: { building: { key: count.building } }, category: "care", slot: -1 };

  const more = taxStepUp(view, content);
  const tax: Earning | null = more === null ? null : { id: "tax", key: "earn.tax", params: { rings: { key: "ui.status.rings", count: more.rings }, mood: more.mood }, page: "treasury", slot: -1 };
  const store = foodStore(view, content);
  const bread = stallMonths(view, content);
  /** A granary at rest is the first thing to be told of: nothing else in the town says why the stalls run empty. */
  const wake = (slot: number): Earning => ({ id: "off", key: "earn.off.store", params: { building: { key: content.buildings[buildings.kind[slot] ?? -1]?.nameKey ?? "" } }, slot });
  const good = wareToEarn(view, content);
  if (good < 0) return store?.off === true ? wake(store.slot) : tax;
  const category = content.goods[good]?.category ?? "food";
  const ware = { key: content.goods[good]?.nameKey ?? "" };
  const deed = view.mission.councilSteps().find((step) => step.open && step.condition === "stock" && step.good === good);
  const order = view.mission.order();

  const makes = (kind: BuildingKindDef, what: number): boolean => kind.producer?.recipes.some((recipe) => recipe.output.good === what) === true;
  /** How the best building of the first kind that passes stands. */
  const link = (wanted: (kind: BuildingKindDef) => boolean): Link | null => {
    let best: Link | null = null;
    for (let slot = 0; slot < buildings.slots; slot++) {
      const kind = content.buildings[buildings.kind[slot] ?? -1];
      if (kind === undefined || buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUIN_RUBBLE || !wanted(kind)) continue;
      const state: Link["state"] = !buildings.hasRoadAccess(slot) ? "road" : buildings.switchedOff(slot) !== null ? "off"
        : buildings.efficiency(slot) >= content.labour.minEfficiencyPercent ? "works" : "hands";
      if (best === null || BETTER.indexOf(state) > BETTER.indexOf(best.state)) best = { kind, state, slot };
    }
    const kind = best?.kind ?? content.buildings.find(wanted);
    return best ?? (kind === undefined ? null : { kind, state: "missing", slot: -1 });
  };
  const yard = link((kind) => kind.storage?.accepts.includes(category) === true);
  const maker = link((kind) => makes(kind, good));
  const inputs = [...new Set(maker?.kind.producer?.recipes.filter((recipe) => recipe.output.good === good).flatMap((recipe) => recipe.inputs.map((input) => input.good)) ?? [])];
  if (yard === null || maker === null) return null;
  let lying = 0;
  for (let slot = 0; slot < buildings.slots; slot++) if (buildings.alive[slot] === 1 && buildings.producer(slot) !== null) lying += buildings.stock(slot, good);
  // The first yard is worth its six hands from the day it has something to take in: until the deed's ware lies ready beside the
  // loom, they are missing at the loom. (The workshop holds more than the deed asks.)
  const early = yard.state === "missing" && deed !== undefined && lying < deed.target && !(order !== null && order.answered);
  const chain = [...inputs.flatMap((input) => link((kind) => makes(kind, input)) ?? []), maker, ...(early ? [] : [yard])];
  const named = (one: Link): TextParams => ({ building: { key: one.kind.nameKey }, sector: { key: content.labour.sectors[one.kind.sector]?.nameKey ?? "" }, good: ware });

  if (order !== null && order.answered && order.spare.units > 0) {
    return { id: "send", key: "earn.send", params: { units: order.spare.units, rings: { key: "ui.status.rings", count: order.spare.rings } }, page: "order", slot: yard.slot };
  }
  if (!early && yard.state === "missing" && maker.state !== "missing" && view.spendable(yard.kind.id) >= yard.kind.cost) {
    const pays = deed === undefined ? "" : { key: "earn.yard.deed", params: { target: deed.target, rings: deed.rings } };
    return { id: "yard", key: lying > 0 ? "earn.yard.lying" : "earn.yard", params: { ...named(yard), units: lying, pays }, category: "stores_trade", slot: maker.slot };
  }
  // While much lies in the workshop nobody has to cut reeds: the yard needs hands to take it in, and the loom's own
  // carter to bring it. (Half a deed: else yard and loom would be told apart again on the day after the yard got its hands.)
  const piled = lying * 2 >= (deed?.target ?? content.labour.wageWorkers) && yard.state !== "missing";
  if (store?.off === true && (!piled || bread < STALL_LOW)) return wake(store.slot);
  const at = (state: Link["state"]): Link | undefined => chain.find((one) => one.state === state);
  const off = at("off");
  if (off !== undefined) {
    return buildings.switchedOff(off.slot) === "building" ? { id: "off", key: "earn.off.building", params: named(off), slot: off.slot } : { id: "off", key: "earn.off", params: named(off), page: "hands", slot: off.slot };
  }
  const cut = at("road");
  if (cut !== undefined) return { id: "road", key: "guide.step.cutOff", params: named(cut), category: "roads", slot: cut.slot };
  if (tax !== null) return tax;
  const missing = at("missing");
  if (missing !== undefined) {
    if (view.spendable(missing.kind.id) < missing.kind.cost) return null;
    return { id: "chain", key: "earn.chain", params: named(missing), category: missing === yard ? "stores_trade" : "materials_workshops", slot: -1 };
  }
  if (order !== null && !order.answered) return { id: "answer", key: "earn.answer", params: { units: order.asked }, page: "order", slot: -1 };
  // Otherwise the yard has nothing to take in, and it is the loom that lacks hands, or the camp once the reeds are used up.
  const fed = piled || inputs.every((input) => buildings.stock(maker.slot, input) > 0 || view.goodsBook().some((row) => row.good === input && row.stored > 0));
  const idle = piled ? (yard.state === "hands" ? yard : maker.state === "hands" ? maker : undefined)
    : maker.state === "hands" && fed ? maker : fed ? undefined : chain.find((one) => one !== yard && one.state === "hands");
  if (idle !== undefined) {
    const { sectors } = view.labour();
    const own = idle.kind.sector;
    const rank = sectors.findIndex((row) => row.sector === own);
    // Nor are the crews of a great work: the guide itself asks to put them above the camps and the workshops (D_hands_for_the_stair).
    const above = sectors.filter((row, at) => at < rank && row.employed > 0 && content.buildings.every((kind) => (kind.plot === null && kind.role !== "lodge") || kind.sector !== row.sector));
    // The order the player made is worth a word at once: something stands above it that every new town has below it.
    const raise = (over: number): Earning => ({ id: "hands", key: "earn.hands", params: { ...named(idle), over: { key: content.labour.sectors[over]?.nameKey ?? "" } }, page: "hands", slot: idle.slot });
    const { vacancy } = view.city();
    const moved = above.find((row) => row.sector > own && !chain.some((one) => one.kind.sector === row.sector));
    if (moved !== undefined) return raise(moved.sector);
    // More people is the lasting help. A town in debt cannot buy a lot, though (only what the Council lends for): it has to
    // share out the hands it has: loom before stores, as granary and stall get their smallest crews ahead of the order anyway, and
    // both before the camp while there are reeds. Watch and menders are never stepped over: without them the granary falls.
    const camps = new Set(chain.filter((one) => one !== maker && one !== yard).map((one) => one.kind.sector));
    const over = above.find((row) => (camps.has(row.sector) ? idle === yard || (idle === maker && fed) : row.sector === yard.kind.sector && idle !== yard && (idle === maker || !piled)));
    if (over !== undefined) return raise(over.sector);
    // Granary and yard are one sector and the older granary is filled first, so in a town of sixty no order gives loom and yard
    // hands on the same day. The stall's own bread lets the granary rest that long. Not before a harvest: the crop needs it.
    const toHarvest = tenthsToHarvest(content, view.date()) ?? 0;
    if (idle === yard && piled && view.funds < 0 && view.city().population < REST_BELOW_PEOPLE && store !== null && store.only && !store.off && buildings.workers(store.slot) > 0 && bread >= STALL_FULL && toHarvest > 10) {
      return { id: "hands", key: "earn.hands.off.store", params: { ...named(idle), what: { key: content.buildings[buildings.kind[store.slot] ?? -1]?.nameKey ?? "" }, months: { key: "guide.span.months", count: bread } }, page: "hands", slot: store.slot };
    }
    if (vacancy > 0) return { id: "hands", key: "earn.hands.wait", params: named(idle), page: "hands", slot: idle.slot };
    const spare = canWait(view, content, new Set(chain.filter((one) => !piled || one === maker || one === yard).map((one) => one.kind)));
    return spare < 0 ? { id: "hands", key: "earn.hands.off", params: named(idle), page: "hands", slot: idle.slot }
      : { id: "hands", key: "earn.hands.off.this", params: { ...named(idle), what: { key: content.buildings[buildings.kind[spare] ?? -1]?.nameKey ?? "" } }, page: "hands", slot: spare };
  }
  if (deed === undefined) return null;
  if (early) return { id: "stock", key: "earn.stock.workshop", params: { good: ware, have: lying, target: deed.target, rings: deed.rings, building: { key: yard.kind.nameKey } }, category: "homes", slot: maker.slot };
  return { id: "stock", key: "earn.stock", params: { good: ware, have: deed.current, target: deed.target, rings: deed.rings }, page: "stores", slot: yard.slot };
}

/** Whole months of bread in the stalls from which the only granary may rest, and below which it has to work again. */
const STALL_FULL = 3;
const STALL_LOW = 2;
/**
 * ... and only in a town in debt with fewer people than this. A larger one has hands for loom, yard and granary by the order alone; and
 * a town of 155 that was told to let its granary rest, and did not wake it in time, lost everything within three years.
 */
const REST_BELOW_PEOPLE = 100;

function stallMonths(view: SimView, content: ContentDb): number {
  const people = view.city().population;
  return people === 0 ? 0 : Math.floor((stallGoods(view, content, -1) * content.housing.foodResidentsPerUnitMonth) / people);
}

/** The town's first granary, whether it is the only one, and whether the steward has switched off all there are; null where none stands. */
function foodStore(view: SimView, content: ContentDb): { readonly slot: number; readonly only: boolean; readonly off: boolean } | null {
  const { buildings } = view;
  const stores: number[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    if (kind !== undefined && buildings.alive[slot] === 1 && buildings.ruin[slot] !== RUIN_RUBBLE && storesFood(kind)) stores.push(slot);
  }
  const slot = stores[0];
  return slot === undefined ? null : { slot, only: stores.length === 1, off: stores.every((one) => buildings.switchedOff(one) === "building") };
}

/** Mood below which a town in debt is not told to raise its tax: the one a new town begins with. */
const taxMoodFloor = (content: ContentDb): number => content.mood.base;

/**
 * What one step more of tax would bring a town that is in debt and loses rings month by month, and the mood after it; else null. Only
 * the first step above the usual: the highest one keeps every house as it is. For a small town in debt it is the only way that
 * needs neither rings nor hands: lots are not sold on credit. Not while families still live in shelters or a house is about to
 * rise: a higher tax slows that, and a hut holds three people more; towns told so too early stayed at 46 people for years.
 */
function taxStepUp(view: SimView, content: ContentDb): { readonly rings: number; readonly mood: number } | null {
  const purse = view.treasury();
  const { economy } = content;
  if (purse === null || view.funds >= 0 || purse.hall !== "working" || purse.taxPercent === 0 || purse.taxStep > economy.defaultTaxStep) return null;
  const { buildings } = view;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const home = buildings.alive[slot] === 1 && (buildings.residents[slot] ?? 0) > 0 ? view.house(slot) : null;
    if (home !== null && (home.tier === 0 || home.nextNeeds?.every((need) => need.met) === true)) return null;
  }
  const { tax, wagesDue } = purse.ifMonthEnded;
  const rings = Math.floor((tax * (economy.taxStepsPercent[purse.taxStep + 1] ?? 0)) / purse.taxPercent) - tax;
  const mood = view.city().mood + (purse.taxStep === economy.defaultTaxStep ? economy.moodPerTaxStepAbove : -economy.moodPerTaxStepBelow);
  return tax >= wagesDue || rings <= 0 || mood < taxMoodFloor(content) ? null : { rings, mood };
}

/**
 * The slot of the building a town in debt can best do without for a while, or -1: the one with the most hands that neither feeds,
 * guards or mends the town, nor belongs to its tax or to the chain it earns by; then a second stall; then, while there is plenty, a plot that is not the last.
 */
function canWait(view: SimView, content: ContentDb, chain: ReadonlySet<BuildingKindDef>): number {
  const { buildings } = view;
  const plenty = plentyMonths(view, content) !== null;
  // The water carriers stand among the fields' work: their round is for better houses than a town in debt has.
  const fields = new Set(content.buildings.filter((kind) => kind.plot !== null).map((kind) => kind.sector));
  let best = -1;
  let most = 0;
  let stalls = 0;
  let stall = -1;
  let plots = 0;
  let plot = -1;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    const hands = buildings.workers(slot);
    if (kind === undefined || buildings.alive[slot] !== 1 || hands === 0 || chain.has(kind)) continue;
    if (kind.plot !== null) { plots++; plot = slot; }
    else if (kind.vendor !== null && content.goods.every((good) => good.category === "food" || kind.vendor?.sells.includes(good.category) !== true)) { stalls++; stall = slot; }
    else if (kind.role === "producer" || (kind.role === "service_post" && fields.has(kind.sector))) { if (hands > most) { best = slot; most = hands; } }
  }
  return best >= 0 ? best : stalls > 1 ? stall : plenty && plots > 1 ? plot : -1;
}

export interface PurseOutlook {
  /** Rings a month takes more than it brings, by tax and wages as they stand now; and whole months until the purse is empty, or in debt until its limit. */
  readonly loss: number;
  readonly months: number;
}

/**
 * Null while the purse grows or stands. Two months that are over must have lost as well: the hands of
 * a sowing, or a house that fell, move one month by itself and are no news.
 */
export function purseOutlook(view: SimView, content: ContentDb): PurseOutlook | null {
  const purse = view.treasury();
  if (purse === null || !purse.paysWages) return null;
  const loss = purse.ifMonthEnded.wagesDue - purse.ifMonthEnded.tax;
  const last = view.annals().slice(-2);
  if (loss <= 0 || last.length < 2 || last.some((row) => row.tax >= row.wages + row.wagesUnpaid) || content.town === null) return null;
  return { loss, months: Math.max(0, Math.floor((view.funds < 0 ? view.funds - view.city().debtLimit : view.funds) / loss)) };
}

/** What a card about an empty purse advises: the nearest rings, else the levers. */
export function purseAdvice(view: SimView, content: ContentDb): { readonly adviceKey: string; readonly adviceParams: TextParams } {
  const way = nearestRings(view, content);
  return way === null ? { adviceKey: "herald.fundsDebt.advice.town", adviceParams: { limit: -view.city().debtLimit } } : { adviceKey: way.key, adviceParams: way.params };
}
