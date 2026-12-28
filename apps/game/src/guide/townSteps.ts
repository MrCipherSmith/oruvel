// The steps the guide adds in a town that pays its own way (mission 2; decision D_m2_opens). The
// first six are those of any hamlet (guide.ts); what is new here comes after them, in the order in
// which one thing needs the other: baskets first, because they are the first money (the Council pays
// for the first of them in the goods yard, Naveth for the next) and the houses that pay want them; the hall
// and the reckoner together, because one without the other brings no ring; healer and court, which
// carry baskets and care to the doors, and the menders, without whom the granary falls in the
// fourth year; then clean water and pottery for the courtyard houses.
//
// The baskets are done when the Council has paid for them, or when `HALL_FROM_PEOPLE` live here: hall and reckoner cost
// 370 rings, and bought by thirty people they put a town in debt for years (D_mission_2_way_out).
//
// A step is done when each of its buildings stands by a road. While none does, its line says what they are for
// together; from the first on it names the next one that is missing, with that building's own purpose.
//
// The step of the plot is no longer done with one field: a town of 600 needs ten to twelve, and one
// that learns it at 500 starves (check 2). So it opens again when the fields feed fewer than live here
// or are on their way, and says both numbers while a plot can still be made for the harvest (evening builder D-2).

import type { ContentDb, MissionSpec, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { BuildCategoryId } from "@rc/ui";

import type { TownFacts } from "./townFacts";

export interface TownStep {
  readonly id: "craft" | "purse" | "care" | "yard";
  /** The buildings it asks for, by content id, in the order they are named. `lineKey`: its own sentence in place of its name and purpose. */
  readonly kinds: readonly { readonly id: string; readonly category: BuildCategoryId; readonly lineKey?: TextKey }[];
}

/**
 * Residents from which the guide asks for hall and reckoner though no basket was paid for yet, and the Herald tells that no
 * hall stands. Their 14 hands take 11 rings a month and 100 people in huts pay 20; at 60 it was 12.
 */
export const HALL_FROM_PEOPLE = 100;

export const TOWN_STEPS: readonly TownStep[] = [
  { id: "craft", kinds: [{ id: "reed_camp", category: "materials_workshops" }, { id: "basket_weaver", category: "materials_workshops" }, { id: "goods_yard", category: "stores_trade", lineKey: "guide.step.craft.yard" }] },
  { id: "purse", kinds: [{ id: "steward_hall", category: "care" }, { id: "reckoner_office", category: "care" }] },
  { id: "care", kinds: [{ id: "trading_court", category: "stores_trade" }, { id: "healer_hut", category: "care" }, { id: "mender_yard", category: "care", lineKey: "guide.step.care.mender" }] },
  { id: "yard", kinds: [{ id: "carrier_station", category: "water_food" }, { id: "clay_pit", category: "materials_workshops" }, { id: "kiln", category: "materials_workshops" }] },
];

/** The state of a plot with a crop on it (`PlotForecast.state`). */
const SOWN = 1;
/** A field of the usual size is 4 by 4 tiles: what the texts call one field. */
export const FIELD_SIDE = 4;
export const FIELD_TILES = FIELD_SIDE * FIELD_SIDE;
/**
 * People one such field feeds, as the guide and the Herald count. A field of 16 tiles gives about 67
 * units in a fair year and a person eats one a year; one flood in five is low and gives about half.
 * With 55 a town of 600 is asked for eleven: the reference town has ten, the scripted settler that
 * wins every time has up to eighteen.
 */
export const FIELD_FEEDS = 55;
/** The two ends of the word "ten to twelve": a fair year needs one field for 60 people, a careful steward has one for 50. */
export const FEEDS_MOST = 60;
export const FEEDS_LEAST = 50;

export const fieldsFor = (people: number, feeds: number): number => Math.ceil(people / feeds);

/**
 * People the town's plots feed for a year, as they lie today: a plot that is sown by the core's own
 * forecast (the number its panel shows), any other by the rule of thumb, because its fertility is
 * told only once the flood has been there. In the month of the sowing the forecast is taken with a
 * full crew: the hands are still being shared out then, and the word would come and go with them.
 */
export function fieldFeeds(view: SimView, content: ContentDb): number {
  const { buildings } = view;
  const perUnit = content.housing.foodResidentsPerUnitMonth / content.calendar.months.length;
  const { monthIndex } = view.date();
  let feeds = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    const plot = buildings.alive[slot] === 1 && kind?.role === "farm_plot" ? view.plot(slot) : null;
    if (plot === null) continue;
    const sowing = monthIndex === content.calendar.seasons[kind?.plot?.growSeason ?? -1]?.firstMonth;
    feeds += plot.state === SOWN ? (sowing ? Math.floor(plot.expectedFullCrew * perUnit) : plot.feedsResidents) : Math.floor((plot.tiles * FIELD_FEEDS) / FIELD_TILES);
  }
  return feeds;
}

/** True from the last month of the growing season until the year ends: a plot made now is cut a year later. */
export function sownTooLate(view: SimView, content: ContentDb): boolean {
  const { seasons } = content.calendar;
  const grow = content.buildings.find((kind) => kind.plot !== null)?.plot?.growSeason ?? -1;
  const { seasonIndex, monthIndex } = view.date();
  const lastMonth = seasons.slice(0, grow + 1).reduce((sum, season) => sum + season.monthCount, 0) - 1;
  return grow >= 0 && (seasonIndex > grow || monthIndex >= lastMonth);
}

export interface FieldFacts {
  /** Fields of the usual size the town has, rounded down, and as many as its people need. */
  readonly have: number;
  readonly need: number;
  /** People the plots feed for a year, and people who live here or are on their way: what the texts set against each other. */
  readonly feeds: number;
  readonly people: number;
  /** For the mission's goal: the people, and the fewest and the most fields for them. */
  readonly goal: { readonly people: number; readonly from: number; readonly to: number };
}

export function fieldFacts(town: Pick<TownFacts, "fieldTiles" | "fieldFeeds" | "coming">, residents: number, goalPeople: number): FieldFacts {
  const have = Math.floor(town.fieldTiles / FIELD_TILES);
  const people = residents + town.coming;
  const feeds = town.fieldFeeds;
  return {
    // Counted from what the fields there are will really give: a field that gives little needs another beside it.
    have, need: feeds >= people ? fieldsFor(people, FIELD_FEEDS) : have + fieldsFor(people - feeds, FIELD_FEEDS), feeds, people,
    goal: { people: goalPeople, from: fieldsFor(goalPeople, FEEDS_MOST), to: fieldsFor(goalPeople, FEEDS_LEAST) },
  };
}

/** Fields of the usual size for the people a mission asks for, as a text: one number, or the fewest and the most. */
export function goalFields(people: number): { readonly key: string; readonly count?: number; readonly params?: { readonly from: number; readonly to: number } } {
  const [from, to] = [fieldsFor(people, FEEDS_MOST), fieldsFor(people, FEEDS_LEAST)];
  return from === to ? { key: "guide.span.fields", count: from } : { key: "guide.fields.range", params: { from, to } };
}

/** The next building the step asks for, or null when all stand. */
export const missingOf = (step: TownStep, town: Pick<TownFacts, "standing">): TownStep["kinds"][number] | null => step.kinds.find(({ id }) => (town.standing.get(id) ?? 0) === 0) ?? null;

/** The first building the step asks for that stands without a road, while none of its kind has one; or null. */
export const cutOffOf = (step: TownStep, town: Pick<TownFacts, "standing" | "offRoad">): TownStep["kinds"][number] | null =>
  step.kinds.find(({ id }) => (town.standing.get(id) ?? 0) > 0 && (town.offRoad.get(id) ?? 0) >= (town.standing.get(id) ?? 0)) ?? null;

/** What is said with the yearly order of another town in it, and has words of its own (`.own`) for a mission that has no such order. */
const TOLD_WITH_THE_ORDER: ReadonlySet<TextKey> = new Set(["guide.step.craft", "guide.step.craft.yard", "building.goods_yard.purpose"]);

/** The key, or its words for a town that nobody orders ware from. */
export const orderWords = (mission: Pick<MissionSpec, "wareOrder"> | undefined, key: TextKey): TextKey =>
  mission?.wareOrder === null && TOLD_WITH_THE_ORDER.has(key) ? `${key}.own` : key;

/** The names of a building and of what it is for. */
export function wordsOf(content: ContentDb, id: string): { readonly name: TextKey; readonly purpose: TextKey } {
  const name = content.buildings.find((kind) => kind.id === id)?.nameKey ?? "";
  return { name, purpose: orderWords(content.missions[0], name.replace(/\.name$/, ".purpose")) };
}
