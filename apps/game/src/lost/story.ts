// The story of a lost town (docs/planning/town-lost.md, section 3; decision D_town_lost): from
// the annals the simulation kept, at most seven months in which the town's life turned, each
// with one fact, and with the act that would have helped where one is known to help. A pure
// function of its input: the same rows give the same story, also after a load.
//
// WHICH MONTHS. The last one and the one in which "hardly anyone" began, always. The first
// sign and the first loss of each trouble that took at least a tenth of all who left. The
// month with the most people lost, and the month a granary burnt. When there are more, the
// months that only count people of a trouble that is told already go first, and then those in
// which the fewest left; never the first fork. (A sign or a cause explains more than a number.)
//
// WHAT WOULD HAVE HELPED is no guess. An act is named only when its condition held in that
// month's row AND the purse of that month could pay for it by the town's own rules. When no
// condition holds, nothing is claimed. The words say "would have helped", never "would have saved".
//
// The annals of a town from a save that is older than they are begin with the month in which it
// was opened, and so does its story.

import type { ContentDb, TextKey } from "@rc/content";
import type { AnnalMonth, LeaveCause, SimView } from "@rc/sim-core";
import type { LostMoment, LostTown, TextParams } from "@rc/ui";

import { span, storesFood } from "../guide/townFacts";

/** At most so many months are told: more are not read on one screen, and fewer cannot hold two troubles with a sign, a loss and an end. */
export const STORY_MONTHS = 7;
/** A trouble is told when it took at least one in so many of all who left. */
export const TROUBLE_SHARE = 10;

export const LEAVE_CAUSES: readonly LeaveCause[] = ["leftFire", "leftHunger", "leftThirst", "leftBoth", "leftFall", "leftCleared", "leftCollapse", "leftSick", "leftDiscontent"];

/** The kinds of buildings an act can name. */
export type Remedy = "post" | "stall" | "well" | "store" | "plot";

export interface StoryFacts {
  readonly townKey: TextKey;
  readonly months: readonly AnnalMonth[];
  /** Names of the calendar's months, in the order of the year. */
  readonly monthKeys: readonly TextKey[];
  readonly fewResidents: number;
  readonly famineSharePercent: number;
  readonly thirstSharePercent: number;
  /** The price of one building of a kind, or null when the mission does not have it; the lowest the purse may fall to for it. */
  readonly price: (remedy: Remedy) => { readonly cost: number; readonly floor: number } | null;
  readonly rebuildPercent: number;
  /** True when there is still free land on the flood plain for another plot. */
  readonly landFree: boolean;
  readonly won: boolean;
}

interface Found {
  readonly at: number;
  readonly textKey: TextKey;
  readonly params?: TextParams;
  readonly helpKey?: TextKey;
  readonly helpParams?: TextParams;
  /** The month only counts people whose trouble another month tells. */
  readonly count?: true;
}

const share = (part: number, whole: number): number => (whole === 0 ? 0 : Math.floor((part * 100) / whole));
const rings = (count: number): TextParams => ({ cost: { key: "ui.lost.rings", count } });

export function lostStory(facts: StoryFacts): LostTown {
  const { months, monthKeys } = facts;
  const leftIn = (row: AnnalMonth): number => LEAVE_CAUSES.reduce((sum, cause) => sum + row[cause], 0);
  const total = (field: LeaveCause | "burntHouses" | "burntStores"): number => months.reduce((sum, row) => sum + row[field], 0);
  const everyone = months.reduce((sum, row) => sum + leftIn(row), 0);
  const last = months.length - 1;

  const affords = (row: AnnalMonth, remedies: readonly Remedy[]): number | null => {
    let cost = 0;
    let floor = Number.NEGATIVE_INFINITY;
    for (const remedy of remedies) {
      const price = facts.price(remedy);
      if (price === null) return null;
      cost += price.cost;
      floor = Math.max(floor, price.floor);
    }
    return row.funds - cost >= floor ? cost : null;
  };
  /** The act's words when the condition held and the month's purse could pay, else nothing. */
  const act = (row: AnnalMonth, held: boolean, helpKey: TextKey, ...remedies: Remedy[]): Pick<Found, "helpKey" | "helpParams"> => {
    const cost = held ? affords(row, remedies) : null;
    return cost === null ? {} : { helpKey, helpParams: rings(cost) };
  };

  // In the order of their weight: of two facts in one month the first is told.
  const found: Found[] = [];
  const at = (holds: (row: AnnalMonth, index: number) => boolean): number => months.findIndex(holds);
  const tell = (index: number, words: (row: AnnalMonth) => Omit<Found, "at">): void => {
    const row = months[index];
    if (row !== undefined) found.push({ at: index, ...words(row) });
  };

  // The end, and the month in which "hardly anyone" began.
  let few = last;
  while (few > 0 && (months[few - 1]?.residents ?? facts.fewResidents) < facts.fewResidents) few -= 1;
  tell(last, () => ({ textKey: "ui.lost.moment.end", params: { months: span("months", last - few + 1) } }));
  if (few < last) {
    tell(few, (row) => {
      const waits = row.stalls > 0 && row.stores === 0 && row.harvestLying > 0;
      const hungry = row.stalls === 0 && row.food > 0;
      const dry = row.wells === 0;
      // Food that is nowhere in the town is brought back by a harvest, not by one building.
      const helps = hungry && dry ? act(row, true, "ui.lost.moment.hardlyAnyone.help.both", "stall", "well")
        : hungry && row.watered > 0 ? act(row, true, "ui.lost.moment.hardlyAnyone.help.stall", "stall")
          : waits && !dry ? act(row, true, "ui.lost.moment.hardlyAnyone.help.store", "store")
            : act(row, dry && row.food > 0 && row.stalls > 0, "ui.lost.moment.hardlyAnyone.help.well", "well");
      return { textKey: "ui.lost.moment.hardlyAnyone", ...helps };
    });
  }

  // A granary burnt.
  tell(at((row) => row.burntStores > 0), (row) => {
    const price = facts.price("store");
    const cost = price === null ? 0 : Math.floor((price.cost * facts.rebuildPercent) / 100);
    const held = price !== null && row.stores === 0 && row.funds - cost >= price.floor;
    return {
      textKey: row.burntHouses > 0 ? "ui.lost.moment.storeBurnt.houses" : "ui.lost.moment.storeBurnt",
      ...(row.burntHouses > 0 ? { params: { count: row.burntHouses } } : {}),
      ...(held ? { helpKey: "ui.lost.moment.storeBurnt.help", helpParams: rings(cost) } : {}),
    };
  });

  const matters = (...causes: LeaveCause[]): boolean => {
    const people = causes.reduce((sum, cause) => sum + total(cause), 0);
    return people > 0 && people * TROUBLE_SHARE >= everyone;
  };
  /** The first month of the unbroken want that came before the first family it took. */
  const wantBefore = (taken: number, wanting: (row: AnnalMonth) => boolean): number => {
    let index = taken;
    while (index > 0 && wanting(months[index - 1] as AnnalMonth)) index -= 1;
    return index;
  };

  if (matters("leftFire")) {
    tell(at((row) => row.burntHouses > 0), (row) => ({
      textKey: row.posts === 0 ? "ui.lost.moment.housesBurnt" : "ui.lost.moment.housesBurnt.post", params: { count: row.burntHouses },
    }));
    tell(at((row) => row.marked > 0), (row) => ({
      textKey: row.posts === 0 ? "ui.lost.moment.marks" : "ui.lost.moment.marks.post", params: { count: row.marked },
      ...act(row, true, row.posts === 0 ? "ui.lost.moment.marks.help" : "ui.lost.moment.marks.post.help", "post"),
    }));
  }
  if (matters("leftHunger", "leftBoth")) {
    const taken = at((row) => row.leftHunger + row.leftBoth > 0);
    const hungry = (row: AnnalMonth): boolean => row.residents > 0 && row.fed * 100 < facts.famineSharePercent * row.residents;
    tell(wantBefore(taken, hungry), (row) => {
      const helps = row.food > 0 ? act(row, row.stalls === 0, "ui.lost.moment.hunger.help.stall", "stall")
        : row.stores === 0 ? act(row, row.harvestLying > 0, "ui.lost.moment.noStore.help", "store")
          : affords(row, ["plot"]) !== null && facts.landFree ? { helpKey: "ui.lost.moment.hunger.help.fields" } : {};
      return { textKey: "ui.lost.moment.hunger", params: { share: share(row.fed, row.residents) }, ...helps };
    });
    tell(taken, (row) => ({ textKey: "ui.lost.moment.hungerLeft", params: { count: row.leftHunger + row.leftBoth }, count: true }));
    tell(at((row) => row.stores === 0 && row.harvestLying > 0), (row) => ({ textKey: "ui.lost.moment.noStore", ...act(row, true, "ui.lost.moment.noStore.help", "store") }));
  }
  if (matters("leftThirst", "leftBoth")) {
    const taken = at((row) => row.leftThirst + row.leftBoth > 0);
    const dry = (row: AnnalMonth): boolean => row.residents > 0 && row.watered * 100 < facts.thirstSharePercent * row.residents;
    tell(wantBefore(taken, dry), (row) => ({
      textKey: "ui.lost.moment.thirst", params: { share: share(row.watered, row.residents) }, ...act(row, true, "ui.lost.moment.thirst.help", "well"),
    }));
    tell(taken, (row) => ({ textKey: "ui.lost.moment.thirstLeft", params: { count: row.leftThirst + row.leftBoth }, count: true }));
  }

  // The month with the most people lost.
  const worst = months.reduce((best, row, index) => (leftIn(row) > leftIn(months[best] as AnnalMonth) ? index : best), 0);
  if (everyone > 0) {
    tell(worst, (row) => ({
      textKey: `ui.lost.moment.worst.${LEAVE_CAUSES.reduce((most, cause) => (row[cause] > row[most] ? cause : most))}`, params: { count: leftIn(row) }, count: true,
    }));
  }

  // One fact a month; what the second of them knew to help is not lost with it.
  const told = new Map<number, Found>();
  for (const fact of found) {
    const known = told.get(fact.at);
    if (known === undefined) told.set(fact.at, fact);
    else if (known.helpKey === undefined && fact.helpKey !== undefined) {
      told.set(fact.at, { ...known, helpKey: fact.helpKey, ...(fact.helpParams === undefined ? {} : { helpParams: fact.helpParams }) });
    }
  }
  const chosen = [...told.values()].sort((a, b) => a.at - b.at);
  while (chosen.length > STORY_MONTHS) {
    const fork = chosen.find((fact) => fact.helpKey !== undefined);
    const spare = chosen.filter((fact) => fact !== fork && fact.at !== last && fact.at !== few);
    const counts = spare.filter((fact) => fact.count === true);
    const least = (counts.length > 0 ? counts : spare).reduce((best, fact) => (leftIn(months[fact.at] as AnnalMonth) < leftIn(months[best.at] as AnnalMonth) ? fact : best));
    chosen.splice(chosen.indexOf(least), 1);
  }

  const moments = chosen.map(({ at: index, textKey, params, helpKey, helpParams }): LostMoment => {
    const month = months[index]?.month ?? 0;
    return {
      month: index, year: Math.floor(month / monthKeys.length) + 1, monthKey: monthKeys[month % monthKeys.length] ?? "", textKey,
      ...(params === undefined ? {} : { params }), ...(helpKey === undefined ? {} : { helpKey }), ...(helpParams === undefined ? {} : { helpParams }),
    };
  });
  return { townKey: facts.townKey, wordsKey: `ui.lost.words.${causeOf(total)}`, residents: months.map((row) => row.residents), moments, won: facts.won };
}

/** What the herald says it was: the cause that took the most people. */
function causeOf(total: (field: LeaveCause | "burntHouses" | "burntStores") => number): string {
  const hunger = total("leftHunger");
  const thirst = total("leftThirst");
  if (total("burntHouses") > 0 && total("burntStores") > 0 && hunger + total("leftBoth") > 0 && total("leftFire") > 0) return "fireHunger";
  const most = LEAVE_CAUSES.reduce((best, cause) => (total(cause) > total(best) ? cause : best));
  if (total(most) === 0) return "quiet";
  if (most === "leftFire") return "fire";
  if (most === "leftBoth" || ((most === "leftHunger" || most === "leftThirst") && Math.min(hunger, thirst) * 2 >= Math.max(hunger, thirst))) return "both";
  return most === "leftHunger" ? "hunger" : most === "leftThirst" ? "thirst" : "quiet";
}

/** The story of the town as it stands: joins the rows with the prices, the calendar and the land. */
export function storyOf(view: SimView, content: ContentDb, townKey: TextKey): LostTown {
  const kindOf = (remedy: Remedy) => content.buildings.find((kind) =>
    remedy === "post" ? kind.service === content.risk.fireService
      : remedy === "stall" ? kind.role === "vendor" : remedy === "well" ? kind.role === "water_source" : remedy === "store" ? storesFood(kind) : kind.plot !== null);
  const rule = content.trouble;
  const side = kindOf("plot")?.plot?.minSide;
  return lostStory({
    townKey,
    months: view.annals(),
    monthKeys: content.calendar.months.map((month) => month.nameKey),
    fewResidents: rule.fewResidents, famineSharePercent: rule.famine.townSharePercent, thirstSharePercent: rule.thirst.townSharePercent,
    price(remedy) {
      const kind = kindOf(remedy);
      if (kind === undefined) return null;
      const cost = kind.cost + (kind.plot === null ? 0 : kind.plot.minSide ** 2 * kind.plot.costPerTile);
      return { cost, floor: view.funds - view.spendable(kind.id) };
    },
    rebuildPercent: content.risk.rebuildCostPercent,
    landFree: side !== undefined && plainHasRoom(view, content, side),
    won: view.mission.wonTick >= 0,
  });
}

/** True when a free square of the flood plain could still take the smallest plot. */
function plainHasRoom(view: SimView, content: ContentDb, side: number): boolean {
  const { width, height, layers } = view.grid;
  const plain = content.terrain.findIndex((terrain) => terrain.id === "floodplain");
  const free = (x: number, y: number): boolean => {
    const tile = y * width + x;
    return layers.terrain[tile] === plain && (layers.occupant[tile] ?? -1) < 0 && (layers.road[tile] ?? 0) === 0;
  };
  for (let y = 0; y + side <= height; y++) {
    for (let x = 0; x + side <= width; x++) {
      let fits = true;
      for (let i = 0; i < side * side && fits; i++) fits = free(x + (i % side), y + Math.floor(i / side));
      if (fits) return true;
    }
  }
  return false;
}
