// The Almanac's words on great works (D_works): the lodge and its crews, the site of a monument, silt, and fields that take turns.
// Pure, like book.ts, and with the same rule: every number comes from the content and reaches the sentence as a parameter.
import { TRADES, type BuildingKindDef, type ContentDb, type MissionSpec, type TextKey } from "@rc/content";
import type { BookEntry, BookFigure, BookLine } from "@rc/ui";

interface WorksPageInputs {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  /** The kinds this mission allows. */
  readonly kinds: readonly BuildingKindDef[];
  readonly pictureOf: (kind: BuildingKindDef) => string | null;
  readonly pictureOfGood: (id: string) => string | null;
}

const line = (key: TextKey, params?: BookLine["params"]): BookLine => (params === undefined ? { key } : { key, params });
const days = (count: number) => ({ key: "guide.span.days", count });
const within = (count: number) => ({ key: "guide.span.tiles", count });
const measures = (count: number) => ({ key: "book.n.measures", count });
const nameOfGood = (content: ContentDb, good: number) => ({ key: content.goods[good]?.nameKey ?? "book.val.none" });

/** What a service post of the town's life brings to a home; the other posts have their sentence in book.ts. */
const SERVICE_WORDS: Readonly<Record<string, TextKey>> = { learning: "book.building.post.learning", music: "book.building.post.music", tales: "book.building.post.tales" };
export const serviceWords = (content: ContentDb, kind: BuildingKindDef): TextKey | null => SERVICE_WORDS[content.services[kind.service]?.id ?? ""] ?? null;

/** What a building of great works says of itself; null for every other kind. */
export function worksLines(content: ContentDb, kind: BuildingKindDef): BookLine[] | null {
  const { works } = content;
  const { producer, monument, storage } = kind;
  if (works !== null && monument !== null && monument !== undefined) {
    return [line("book.building.site.1"), line("book.building.site.2"), ...(monument.readingBonus > 0 ? [line("book.building.site.3", { points: monument.readingBonus })] : []), line("book.building.site.4")];
  }
  if (works !== null && kind.role === "lodge") {
    return [line("book.building.lodge.1", { crews: Math.floor(kind.workers / works.crewSize), size: works.crewSize }), line("book.building.lodge.2"), line("book.building.lodge.3")];
  }
  if (storage !== null && storage.accepts.length === 1 && storage.accepts[0] === "block") return [line("book.building.blocks.1"), line("book.building.blocks.2")];
  if (producer === null) return null;
  const own = producer.recipes[0];
  if (own === undefined) return null;
  const batch = { good: nameOfGood(content, own.output.good), units: measures(own.output.units), days: days(own.cycleDays) };
  if (producer.gathers !== null && producer.gathers !== undefined) {
    return [line("book.building.camp.1", batch), line("book.building.silt.1", { reach: within(producer.gathers.reach) }), line("book.building.silt.2")];
  }
  if (producer.recipes.length > 1) {
    return [
      line("book.building.recipes.1", { good: batch.good, count: producer.recipes.length }), line("book.building.recipes.2"), line("book.building.craft.2"), line("book.building.craft.3"),
    ];
  }
  if (own.inputs.length > 0) return null;
  const good = content.goods[own.output.good];
  if (good?.category === "food") return [line("book.building.camp.1", batch), line("book.building.jetty.1"), line("book.building.jetty.2")];
  if (good?.category === "block") return [line("book.building.camp.1", batch), line("book.building.quarry.1"), line("book.building.quarry.2")];
  return null;
}

/** What each recipe of a workshop takes and gives, where it has a choice. */
export function recipeFigures(content: ContentDb, kind: BuildingKindDef): BookFigure[] {
  const recipes = kind.producer?.recipes ?? [];
  if (recipes.length < 2) return [];
  return recipes.map((recipe): BookFigure => {
    const [main, second] = recipe.inputs;
    const params = { good: nameOfGood(content, recipe.output.good), units: measures(recipe.output.units), days: days(recipe.cycleDays), need: measures(main?.units ?? 0) };
    return {
      labelKey: "book.fig.recipe", labelParams: { good: nameOfGood(content, main?.good ?? -1) },
      value: second === undefined ? line("book.val.recipe", params) : line("book.val.recipe.two", { ...params, second: nameOfGood(content, second.good), secondNeed: measures(second.units) }),
    };
  });
}

/** Where a building of great works leads on to; null for every other kind. */
export function worksSee(content: ContentDb, kind: BuildingKindDef): string[] | null {
  if (content.works === null) return null;
  if ((kind.monument !== null && kind.monument !== undefined) || kind.role === "lodge") return ["buildings.works", "houses.sectors"];
  const makes = kind.producer?.recipes.some((recipe) => content.goods[recipe.output.good]?.category === "block") === true;
  return makes || kind.storage?.accepts.includes("block") === true ? ["buildings.works", "buildings.crafts"] : null;
}

/** The page on how a great work goes, and one on the crews in the streets: both only where the mission lets one be built. */
export function worksPages({ content, mission, kinds, pictureOf, pictureOfGood }: WorksPageInputs): { readonly buildings: BookEntry[]; readonly crews: Omit<BookEntry, "picture"> | null; readonly river: BookEntry[] } {
  const { works } = content;
  const lodge = kinds.find((kind) => kind.role === "lodge");
  const sites = kinds.filter((kind) => kind.monument !== null && kind.monument !== undefined);
  const plot = kinds.find((kind) => kind.plot !== null);
  const crops = plot?.plot?.crops.filter((crop) => mission.allowedCrops.includes(crop.good)) ?? [];
  const river: BookEntry[] = plot === undefined || crops.length < 2 ? [] : [{
    id: "river.crops", titleKey: "book.river.crops", picture: pictureOfGood(content.goods[crops[1]?.good ?? -1]?.id ?? ""),
    lines: [line("book.river.crops.1"), line("book.river.crops.2"), line("book.river.crops.3")],
    figures: crops.map((crop): BookFigure => ({
      labelKey: content.goods[crop.good]?.nameKey ?? "book.val.none",
      value: crop.carryOverPercent === undefined ? line("book.val.crop", { units: measures(crop.yieldPerTile) }) : line("book.val.crop.rests", { units: measures(crop.yieldPerTile), keep: crop.carryOverPercent }),
    })),
    see: ["river.plots", "river.silt", `buildings.${plot.id}`],
  }];
  if (works === null || lodge === undefined || sites.length === 0) return { buildings: [], crews: null, river };
  return {
    river,
    buildings: [{
      id: "buildings.works", titleKey: "book.works", picture: pictureOf(lodge),
      lines: [line("book.works.1"), line("book.works.2"), line("book.works.3"), line("book.works.4", { extra: works.seasonalCrews }), line("book.works.5")],
      figures: [
        ...sites.flatMap((site) => (site.monument?.stages ?? []).map((stage, i): BookFigure => ({
          labelKey: "book.fig.stage", labelParams: { number: i + 1, trade: { key: `works.trade.${TRADES[TRADES.indexOf(stage.trade)] ?? "earth"}` } },
          value: line("book.val.stage", { good: nameOfGood(content, stage.materials[0]?.good ?? -1), units: measures(stage.materials[0]?.units ?? 0), labour: stage.labour }),
        }))),
        { labelKey: "book.fig.shift", value: { key: "guide.span.days", count: works.shiftDays + works.wayDays } },
        { labelKey: "book.fig.retrain", value: { key: "guide.span.days", count: works.retrainDays } },
      ],
      see: [`buildings.${lodge.id}`, ...sites.map((site) => `buildings.${site.id}`), "houses.sectors", "goals.crown"],
    }],
    crews: {
      id: `people.${content.walkers.kinds[works.crewWalker]?.id ?? "crew"}`, titleKey: content.walkers.kinds[works.crewWalker]?.nameKey ?? "book.val.none",
      lines: [line("book.people.crew.1", { home: { key: lodge.nameKey } }), line("book.people.crew.2", { percent: works.sledgePercent }), line("book.people.crew.3")],
      figures: [{ labelKey: "book.fig.home", value: { key: lodge.nameKey } }],
      see: ["buildings.works", `buildings.${lodge.id}`],
    },
  };
}
