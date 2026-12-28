// What the settler does in a town with great works (D_works): which crop its plots take turns with, how much of a good a yard may
// keep, and which recipe a workshop uses. Lodge, yards and the monument itself are lines of the plan's `chains`.
import type { ContentDb } from "@rc/content";
import { RUIN_RUBBLE } from "@rc/sim-core";
import type { Command, SimView } from "@rc/sim-core";
import type { SettlerPlan } from "./plan";

const standingOf = (view: SimView, test: (kind: number) => boolean): number[] => {
  const b = view.buildings;
  const out: number[] = [];
  for (let slot = 0; slot < b.slots; slot++) if (b.alive[slot] === 1 && b.ruin[slot] !== RUIN_RUBBLE && test(b.kind[slot] as number)) out.push(slot);
  return out;
};
const goodCalled = (content: ContentDb, id: string): number => {
  const good = content.goods.findIndex((entry) => entry.id === id);
  if (good < 0) throw new Error(`settler plan names "${id}", which the content does not have`);
  return good;
};
const placeOf = (view: SimView, slot: number): { readonly x: number; readonly y: number } => ({ x: view.buildings.x[slot] as number, y: view.buildings.y[slot] as number });

/** Plots the plan wants under a crop that is not the first one, for so many people. */
export function cropsWanted(plan: SettlerPlan, people: number): { readonly good: string; readonly plots: number; readonly feeds: boolean }[] {
  return (plan.crops ?? []).map((crop) => ({ good: crop.good, feeds: crop.feeds, plots: people < crop.atResidents ? 0 : Math.min(crop.most, Math.ceil(people / crop.residentsEach)) }));
}

/** Plots that bring no food: they come on top of those the town eats from. */
export const plotsBesides = (plan: SettlerPlan, people: number): number => cropsWanted(plan, people).reduce((sum, crop) => sum + (crop.feeds ? 0 : crop.plots), 0);

/** Share of the people, in percent, with less than a month of food at home at which the settler opens the reserves. */
const HUNGRY_PERCENT = 10;

function hungry(content: ContentDb, view: SimView): boolean {
  const b = view.buildings;
  const foods = content.goods.flatMap((good, index) => (good.category === "food" ? [index] : []));
  let [people, short] = [0, 0];
  for (const slot of standingOf(view, (kind) => content.buildings[kind]?.role === "house")) {
    const residents = b.residents[slot] as number;
    people += residents;
    if (foods.reduce((sum, good) => sum + b.stock(slot, good), 0) * content.housing.foodResidentsPerUnitMonth < residents) short += residents;
  }
  return people > 0 && short * 100 >= people * HUNGRY_PERCENT;
}

/** One order about the reserves or about silt, or null when all stands as the plan wants it. */
function leanOrder(content: ContentDb, view: SimView, plan: SettlerPlan): Command | null {
  if (plan.lean === undefined) return null;
  const { reserve, fieldsFirst } = plan.lean;
  if (view.works.fieldsFirst !== null && view.works.fieldsFirst !== fieldsFirst) return { kind: "setSiltFirst", fields: fieldsFirst };
  const all = view.works.reserves();
  if (all === null) return null;
  for (const slot of standingOf(view, (kind) => content.buildings[kind]?.storage?.reserve !== undefined)) {
    const now = view.works.reserve(slot);
    if (now !== null && now.units !== reserve && now.food * 2 >= reserve * 3) return { kind: "setReserve", ...placeOf(view, slot), units: reserve };
  }
  return !all.open && all.filled > 0 && hungry(content, view) ? { kind: "openReserves", open: true } : null;
}

/** One order about a crop, a limit or a recipe, or null when all stands as the plan wants it. */
export function worksOrder(content: ContentDb, view: SimView, plan: SettlerPlan): Command | null {
  if (!view.works.on) return null;
  const lean = leanOrder(content, view, plan);
  if (lean !== null) return lean;
  // The last plots take the other crops: the first ones lie nearest to the river and feed the town.
  if (plan.crops !== undefined) {
    const plots = standingOf(view, (kind) => content.buildings[kind]?.plot !== null);
    const main = view.works.crop(plots[0] ?? -1)?.choices[0] ?? -1;
    const others = cropsWanted(plan, view.city().population).flatMap(({ good, plots: count }) => new Array<number>(count).fill(goodCalled(content, good)));
    const from = Math.max(1, plots.length - others.length);
    for (const [i, slot] of plots.entries()) {
      const wanted = i < from ? main : (others[i - from] ?? main);
      if (wanted >= 0 && view.works.crop(slot)?.next !== wanted) return { kind: "setPlotCrop", ...placeOf(view, slot), good: content.goods[wanted]?.id ?? "" };
    }
  }
  for (const { building, good, limit } of plan.limits ?? []) {
    const index = goodCalled(content, good);
    for (const slot of standingOf(view, (kind) => content.buildings[kind]?.id === building)) {
      const now = view.buildings.goodPolicy(slot, index);
      if (now !== null && (now.policy !== "limit" || now.limit !== limit)) return { kind: "setGoodPolicy", ...placeOf(view, slot), good, policy: "limit", limit };
    }
  }
  // A workshop with nothing to work on takes the recipe the stores can feed.
  for (const slot of standingOf(view, (kind) => (content.buildings[kind]?.producer?.recipes.length ?? 0) > 1)) {
    const other = view.works.otherRecipe(slot);
    if (other >= 0 && view.buildings.producer(slot)?.idle === "noInput") return { kind: "setRecipe", ...placeOf(view, slot), recipe: other };
  }
  return null;
}
