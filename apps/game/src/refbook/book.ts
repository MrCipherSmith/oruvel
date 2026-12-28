// The Almanac's pages (FR-TUTR-04; D_reference_book), built from the content data and the
// mission. Pure: no view, no clock, no DOM. Every number an entry shows is read here from
// `ContentDb` or the mission, and reaches the catalogue's sentence as a parameter; no text of
// the book holds a rule number (book.test.ts changes the data and looks for the change on
// the page).
//
// What is NOT here: anything about the town as it stands now. That is the panels' work
// (watchFacts.ts for the watch); the book says how the rules go. One entry asks the interface
// to add the residents' note under its rule (`now`, D_families_and_waiting).

import { FEEDS_LEAST, FEEDS_MOST, FIELD_SIDE, fieldsFor } from "../guide/townSteps";
import { MOST_CORDS, SIGN_KINDS, type BuildingKindDef, type ContentDb, type GuestChoiceDef, type KnotDef, type MissionSpec, type TextKey, type VisitorsDef } from "@rc/content";
import type { CallerAnswer, PeopleAnswer } from "@rc/sim-core";
import type { BookEntry, BookFigure, BookLine, BookSample, BookSection, TextParams } from "@rc/ui";

import { stepParams, stepWord, type StepTerms } from "../guide/councilSteps";
import { HEALTH_PARTS, partPoints } from "./careFacts";
import { placeKey } from "../loop/townValley";
import { boonLine, boonsHere } from "./keeperFacts";
import { recipeFigures, serviceWords, worksLines, worksPages, worksSee } from "./worksPages";
import type { KeyListRow } from "../input/keyList";

/** Finds the picture of a thing, or the portrait of people, in the game's kit: an address, or null when the kit has none. */
export type PictureOf = (category: "buildings" | "ground" | "goods" | "people", id: string) => string | null;

export interface BookInputs {
  readonly content: ContentDb;
  readonly mission: MissionSpec;
  readonly picture: PictureOf;
  /** The game's keys as the menu lists them (`input/keyList.ts`). */
  readonly keys: readonly KeyListRow[];
  /** The purse's terms of the running town; absent: those of the mission's data. */
  readonly terms?: PurseTerms;
  /** How often in a hundred the next Reading of the running town is right: a Keeper's gift can make it truer. Absent: as the data say. */
  readonly readingPercent?: number;
}

/** What the Council gives a town and on what terms (decision D_council_pays_for_deeds). */
export interface PurseTerms {
  readonly startFunds: number;
  /** The lowest the purse may go: zero or less. */
  readonly debtLimit: number;
  /** True when only the buildings of water and food may be bought on debt. */
  readonly debtSelective: boolean;
  /** Rings of the one rescue gift, 0 for none. */
  readonly rescueGift: number;
  readonly steps: readonly StepTerms[];
  /** Whether the Council asks this town its yearly question (decision D_council_question); absent: as the mission's data say. */
  readonly questions?: boolean;
  /** The caravans that call on this town; absent: as the mission's data say. */
  readonly callers?: readonly CallerAnswer[];
  /** The peoples from far lands, and how often each has been here: a page for whoever has come (D_far_guests). */
  readonly peoples?: readonly PeopleAnswer[];
}

/** The terms the mission's data gives a new town. */
export const termsOf = (mission: MissionSpec, economy: ContentDb["economy"]): PurseTerms => ({
  startFunds: mission.startFunds, debtLimit: mission.debtLimit ?? economy.debtLimit, debtSelective: mission.debtOnlyFor !== null,
  rescueGift: mission.rescueGift ?? economy.rescueGift,
  steps: mission.councilSteps.map((step) => ({
    condition: step.kind, tier: step.kind === "housing_tier" ? step.tier : -1, good: step.kind === "stock" ? step.good : -1, residents: step.kind === "fire_free_days" ? step.residents : 0,
    target: step.kind === "fire_free_days" ? step.days : step.atLeast, rings: step.rings,
  })),
});

// ---------------------------------------------------------------- words with numbers

type Counted = { readonly key: string; readonly count: number };
type Named = { readonly key: string };
const counted = (key: TextKey, count: number): Counted => ({ key, count });
/** Nominative and accusative: "34 клетки", "16 дней". */
const tiles = (count: number): Counted => counted("book.n.tiles", count);
const days = (count: number): Counted => counted("guide.span.days", count);
const months = (count: number): Counted => counted("guide.span.months", count);
const rings = (count: number): Counted => counted("ui.status.rings", count);
const residents = (count: number): Counted => counted("ui.status.residents", count);
const workers = (count: number): Counted => counted("book.n.workers", count);
const measures = (count: number): Counted => counted("book.n.measures", count);
/** Genitive, after "no farther than": "не дальше 2 клеток". */
const within = (count: number): Counted => counted("guide.span.tiles", count);

const line = (key: TextKey, params?: TextParams): BookLine => (params === undefined ? { key } : { key, params });
const figure = (labelKey: TextKey, key: TextKey, params?: TextParams, labelParams?: TextParams): BookFigure => ({
  labelKey, ...(labelParams === undefined ? {} : { labelParams }), value: line(key, params),
});
/** A figure whose value is one counted noun ("34 клетки") or one name. */
const plain = (labelKey: TextKey, value: { readonly key: string; readonly count?: number }, labelParams?: TextParams): BookFigure => ({
  labelKey, ...(labelParams === undefined ? {} : { labelParams }), value: value.count === undefined ? { key: value.key } : { key: value.key, count: value.count },
});
const name = (key: TextKey): Named => ({ key });

/** `ceil(a / b)` for whole numbers. */
const ceilDiv = (a: number, b: number): number => Math.floor((a + b - 1) / Math.max(1, b));

/** The fewest workers with which a building of `need` works at all (`labour.minEfficiencyPercent`). */
export function smallestCrew(need: number, minPercent: number): number {
  for (let staff = 1; staff <= need; staff++) if (Math.floor((staff * 100) / need) >= minPercent) return staff;
  return need;
}

/** Days between two rounds with a part of the crew: the rule of `sendPatrols`. */
export const intervalWith = (intervalDays: number, need: number, staff: number): number => (need === 0 || staff >= need ? intervalDays : ceilDiv(intervalDays * need, staff));

/** What a knot of the crown asks, as a figure: its name and the condition with its numbers. */
function knotFigure(content: ContentDb, knot: KnotDef): BookFigure {
  const labelKey = knot.nameKey;
  const { condition } = knot;
  switch (condition.kind) {
    case "water_share":
      return figure(labelKey, "book.val.knot.water", { percent: condition.percent });
    case "service_share":
      return figure(labelKey, "book.val.knot.service", { percent: condition.percent, service: name(content.services[condition.service]?.nameKey ?? "book.val.none") });
    case "no_empty_larder":
      return figure(labelKey, "book.val.knot.larder", { months: months(condition.months) });
    case "food_in_store":
      return figure(labelKey, "book.val.knot.store", { months: months(condition.months) });
    case "labour_in_balance":
      return figure(labelKey, "book.val.knot.hands", { idle: content.labour.unemploymentWarnPercent, vacant: content.labour.shortageWarnPercent });
    case "years_in_gain":
      return figure(labelKey, "book.val.knot.gain", { count: condition.years });
    case "keepers_heard":
      return figure(labelKey, "book.val.knot.heard", { cords: condition.cords });
    case "feasts_held":
      return figure(labelKey, "book.val.knot.feasts", { count: condition.feasts, months: months(condition.months) });
    case "monument_stage":
      return figure(labelKey, "book.val.knot.stage", { years: { key: "council.span.years", count: condition.years } });
    case "monument_complete":
      return figure(labelKey, "book.val.knot.monument");
    case "routes_traded":
      return figure(labelKey, "book.val.knot.roads", { count: condition.routes, months: months(condition.months) });
  }
}

// ---------------------------------------------------------------- the book

/** What those who go round for a town have with them, by walker kind: the first line of their entry. */
const WITH_THEM: Readonly<Record<string, TextKey>> = {
  water_carrier: "book.people.water_carrier.1", healer: "book.people.healer.1", mender: "book.people.mender.1", reckoner: "book.people.reckoner.1",
  tutor: "book.people.tutor.1", musician: "book.people.musician.1", shrine_keeper: "book.people.shrine_keeper.1", storyteller: "book.people.storyteller.1",
};

export function buildBook(inputs: BookInputs): BookSample {
  const { content, mission, picture, keys } = inputs;
  const { calendar, walkers, housing, flood, economy, labour, mood, risk, trouble } = content;
  const kinds = mission.allowedBuildings.flatMap((index) => (content.buildings[index] === undefined ? [] : [content.buildings[index]]));
  const isShrine = (kind: BuildingKindDef): boolean => content.keepers?.keepers.some((keeper) => keeper.service === kind.service) === true;
  const byRole = (role: BuildingKindDef["role"]): BuildingKindDef | undefined => kinds.find((kind) => kind.role === role);
  const house = byRole("house");
  const well = kinds.find((kind) => kind.water !== null);
  const plot = kinds.find((kind) => kind.plot !== null);
  const store = kinds.find((kind) => kind.storage !== null);
  const stall = kinds.find((kind) => kind.vendor !== null);
  const post = kinds.find((kind) => kind.patrol !== null && kind.service === risk.fireService);
  /** What a hamlet begins with, whatever else the mission allows: homes, water, bread, a watch. */
  const first = kinds.filter((kind) => kind === house || kind === well || kind === plot || kind === store || kind === stall || kind === post);
  const goalPeople = mission.goals.reduce((most, goal) => (goal.kind === "population" ? Math.max(most, goal.atLeast) : most), 0);
  const walkerKind = (index: number | undefined) => (index === undefined ? undefined : walkers.kinds[index]);
  const walkerId = (index: number | undefined): string => walkerKind(index)?.id ?? "";
  /** The picture of people: a portrait by its name in `portraits.json`, a walker kind's by the kind. */
  const person = (id: string): Pick<BookEntry, "picture" | "portrait"> => ({ picture: picture("people", id), portrait: true });
  const tilesPerDay = Math.floor(calendar.ticksPerDay / Math.max(1, walkers.ticksPerTile));
  const daysPerYear = calendar.daysPerMonth * calendar.months.length;
  const monthName = (index: number): Named => name(calendar.months[index]?.nameKey ?? "book.val.none");
  const tierAt = (index: number) => housing.tiers[index];
  const topTier = Math.min(mission.maxHousingTier, housing.tiers.length - 1);
  const crewOf = (kind: BuildingKindDef): number => smallestCrew(kind.workers, labour.minEfficiencyPercent);
  const sectorOrder = (kind: BuildingKindDef): number => kind.sector + 1;
  const firstCrop = plot?.plot?.crops.find((crop) => mission.allowedCrops.includes(crop.good)) ?? plot?.plot?.crops[0];
  const roadWords = (kind: BuildingKindDef): BookFigure =>
    kind.roadAccess === "none"
      ? figure("book.fig.road", "book.val.road.none")
      : kind.roadAccess === "adjacent"
        ? figure("book.fig.road", "book.val.road.adjacent")
        : figure("book.fig.road", "book.val.road.within", { tiles: within(kind.roadDistance) });
  const fireWords = (kind: BuildingKindDef): BookFigure =>
    kind.fireRisePerMonth > 0 ? figure("book.fig.fireRise", "book.val.riskPerMonth", { count: kind.fireRisePerMonth, cap: risk.eventAt }) : figure("book.fig.fireRise", "book.val.never");

  // ---- what every building says in numbers
  const buildingFigures = (kind: BuildingKindDef): BookFigure[] => {
    const out: BookFigure[] = [];
    const field = kind.plot;
    if (field !== null) {
      out.push(figure("book.fig.cost", "book.val.perTile", { amount: rings(field.costPerTile) }));
      out.push(figure("book.fig.size", "book.val.sizeRange", { min: field.minSide, max: field.maxSide }));
      out.push(figure("book.fig.workers", "book.val.perTiles", { tiles: tiles(field.tilesPerWorker) }));
      out.push(figure("book.fig.carters", "book.val.perTiles", { tiles: tiles(field.tilesPerCarter) }));
      if (firstCrop !== undefined) out.push(plain("book.fig.yield", measures(firstCrop.yieldPerTile)));
    } else {
      out.push(plain("book.fig.cost", rings(kind.cost)));
      out.push(figure("book.fig.size", "book.val.size", { w: kind.w, h: kind.h }));
      if (kind.workers > 0) {
        out.push(plain("book.fig.workers", workers(kind.workers)));
        out.push(plain("book.fig.crew", workers(crewOf(kind))));
      } else out.push(figure("book.fig.workers", "book.val.noWorkers"));
    }
    if (field !== null || kind.workers > 0) {
      const sector = labour.sectors[kind.sector];
      if (sector !== undefined) out.push(figure("book.fig.sector", "book.val.sector", { sector: name(sector.nameKey), order: sectorOrder(kind) }));
    }
    out.push(...recipeFigures(content, kind), roadWords(kind));
    if (kind.water !== null) out.push(plain("book.fig.waterReach", tiles(kind.water.radius)));
    if (kind.needsGroundwater) out.push(figure("book.fig.groundwater", "book.val.groundwater", { tiles: within(flood.groundwaterDistance) }));
    if (kind.storage !== null) out.push(plain(kind.storage.accepts.includes("food") ? "book.fig.capacity" : "book.fig.capacity.yard", measures(kind.storage.capacity)));
    if (kind.vendor !== null) out.push(plain(kind.vendor.sells.includes("crafted") ? "book.fig.capacity.yard" : "book.fig.stallRoom", measures(kind.vendor.stockRoom)));
    if (kind.patrol !== null) {
      out.push(figure("book.fig.round", "book.val.roadTiles", { tiles: tiles(kind.patrol.stepBudget) }));
      out.push(figure("book.fig.every", "book.val.every", { days: days(kind.patrol.intervalDays) }));
      if (kind.workers > 0 && crewOf(kind) < kind.workers) {
        out.push(figure("book.fig.everySlow", "book.val.every", { days: days(intervalWith(kind.patrol.intervalDays, kind.workers, crewOf(kind))) }, { staff: crewOf(kind), need: kind.workers }));
      }
      out.push(plain("book.fig.lookAround", tiles(walkers.serviceRadius)));
    }
    if (kind.role === "house") {
      for (let tier = 0; tier <= topTier; tier++) {
        const def = tierAt(tier);
        if (def !== undefined) out.push(plain("book.fig.tierHolds", residents(def.capacity), { tier: name(def.nameKey) }));
      }
    }
    out.push(fireWords(kind));
    return out;
  };

  // ---- what the kinds of a town that pays its own way say (mission 2); null for the kinds of mission 1
  const goodName = (index: number | undefined): Named => name(content.goods[index ?? -1]?.nameKey ?? "book.val.none");
  const townLines = (kind: BuildingKindDef): BookLine[] | null => {
    const { town } = content;
    if (town === null) return null;
    const great = worksLines(content, kind);
    if (great !== null) return great;
    const recipe = kind.producer?.recipes[0];
    const grove = kind.producer?.grove ?? null;
    if (recipe !== undefined && grove !== null) {
      return [
        line("book.building.grove.1", { good: goodName(recipe.output.good), units: measures(recipe.output.units), month: monthName(grove.picksInMonth) }),
        line("book.building.grove.2", { age: grove.bearsFromAge, hands: workers(grove.youngWorkers) }),
        ...(kind.needsGroundwater ? [line("book.building.grove.3", { ground: within(flood.groundwaterDistance) })] : []),
      ];
    }
    if (recipe !== undefined) {
      const batch = { good: goodName(recipe.output.good), units: measures(recipe.output.units), days: days(recipe.cycleDays) };
      const input = recipe.inputs[0];
      return [
        input === undefined ? line("book.building.camp.1", batch) : line("book.building.craft.1", { ...batch, input: goodName(input.good), need: measures(input.units) }),
        line(input === undefined ? "book.building.camp.2" : "book.building.craft.2"), line("book.building.craft.3"),
      ];
    }
    if (kind.role === "hall") return [line("book.building.hall.1"), line("book.building.hall.2"), ...(kind.onePerTown ? [line("book.building.hall.3")] : [])];
    if (kind.role === "garden") return [line("book.building.garden.1"), line("book.building.garden.2")];
    if (kind.storage !== null && !kind.storage.accepts.includes("food")) return [line("book.building.yard.1"), line(mission.wareOrder === null ? "book.building.yard.2.own" : "book.building.yard.2"), line("book.building.yard.3"), line("book.building.yard.4")];
    if (kind.vendor?.sells.includes("crafted") === true) return [line("book.building.court.1"), line("book.building.court.2"), line("book.building.court.3")];
    if (kind.patrol !== null && kind.role === "service_post" && kind.service !== risk.fireService) {
      const own: TextKey = isShrine(kind) ? "book.building.post.shrine" : kind.carriedWaterLevel > 0 ? "book.building.post.water" : kind.service === town.healService ? "book.building.post.heal" : kind.service === town.taxService ? "book.building.post.tax" : kind.service === content.townRisk?.wear.service ? "book.building.post.mend" : serviceWords(content, kind) ?? "book.building.post.service";
      return [line(own), line(kind.service === content.townRisk?.wear.service ? "book.building.post.round.mend" : "book.building.post.round", { days: days(kind.patrol.intervalDays), steps: tiles(kind.patrol.stepBudget), radius: within(walkers.serviceRadius) }), line("book.building.post.lasts", { days: days(content.services[kind.service]?.durationDays ?? 0) })];
    }
    return null;
  };

  const great = worksPages({ content, mission, kinds, pictureOf: (kind) => picture("buildings", kind.id), pictureOfGood: (id) => picture("goods", id) });

  // ---- what each building says in words
  const buildingLines = (kind: BuildingKindDef): BookLine[] => {
    if (kind.role === "house") {
      return [
        line("book.building.house.1", { road: within(kind.roadDistance) }),
        line("book.building.house.2"),
        line("book.building.house.3", { months: months(housing.abandonMonths) }),
      ];
    }
    if (kind.water !== null) {
      return [
        line("book.building.well.1", { reach: within(kind.water.radius) }),
        ...(kind.needsGroundwater ? [line("book.building.well.2", { ground: within(flood.groundwaterDistance) })] : []),
        line("book.building.well.3"),
      ];
    }
    if (kind.plot !== null) {
      const season = calendar.seasons[kind.plot.growSeason];
      return [
        line("book.building.plot.1", { min: kind.plot.minSide, max: kind.plot.maxSide, road: within(kind.roadDistance) }),
        line("book.building.plot.2", { season: name(season?.nameKey ?? "book.val.none"), month: monthName(kind.plot.harvestMonth) }),
        line("book.building.plot.3", { spend: kind.plot.harvestSpendPercent }),
        line("book.building.plot.4"),
        ...(great.river.length === 0 ? [] : [line("book.building.plot.5")]),
      ];
    }
    const own = townLines(kind);
    if (own !== null) return own;
    if (kind.storage !== null && kind.storage.trades !== null) return [line(`book.building.tradePost.1.${kind.storage.trades}`), line("book.building.tradePost.2"), line("book.building.tradePost.3")];
    if (kind.storage !== null) {
      return [line("book.building.store.1"), line("book.building.store.2"), line("book.building.store.3", { crew: workers(crewOf(kind)) })];
    }
    if (kind.vendor !== null && kind.patrol !== null) {
      const vendor = walkerKind(kind.patrol.walkerKind);
      return [
        line("book.building.stall.1"),
        line("book.building.stall.2", { days: days(kind.patrol.intervalDays), steps: tiles(kind.patrol.stepBudget), radius: within(walkers.serviceRadius) }),
        line("book.building.stall.3", { carry: measures(vendor?.carry ?? 0), months: months(housing.larderMaxMonths) }),
        line("book.building.stall.4"),
      ];
    }
    if (kind.patrol !== null && kind.service === risk.fireService) {
      return [
        line("book.building.post.1", { days: days(kind.patrol.intervalDays), steps: tiles(kind.patrol.stepBudget) }),
        line("book.building.post.2", { radius: within(walkers.serviceRadius) }),
        line("book.building.post.3"),
        line("book.building.post.4"),
      ];
    }
    return [line("book.building.unknown")];
  };
  const townSee = (kind: BuildingKindDef): string[] | null =>
    content.town === null || townLines(kind) === null ? null
      : worksSee(content, kind) ?? (kind.role === "garden" ? ["houses.steps"]
        : kind.role === "hall" || kind.service === content.town.taxService ? ["treasury.tax"]
          : isShrine(kind) ? ["keepers.rule", "houses.sectors"]
          : content.townRisk !== null && kind.service === content.townRisk.wear.service ? ["care.wear", "fire.watch"]
            : content.townRisk !== null && kind.service === content.town.healService ? ["care.health", "buildings.services"]
          : kind.role === "service_post" ? ["buildings.services", "goals.crown"] : ["buildings.crafts", "houses.sectors"]);
  const buildingSee = (kind: BuildingKindDef): string[] =>
    kind.storage !== null && kind.storage.trades !== null ? (mission.trade === null ? [] : ["trade.routes"]) : townSee(kind) ?? (kind.role === "house" ? ["houses.steps", "houses.needs"]
      : kind.water !== null ? ["houses.needs"]
        : kind.plot !== null ? ["river.plots", "river.silt"]
          : kind.storage !== null || kind.vendor !== null ? ["food.chain", "houses.hands"]
            : kind.patrol !== null ? ["fire.watch", "houses.hands"] : []);
  /** The entry of a kind: its role gives the id the links use, so that a second well kind would still be found. */
  const buildingEntryId = (kind: BuildingKindDef): string => `buildings.${kind.id}`;

  const roads = mission.allowedRoads.flatMap((index) => (content.roads[index] === undefined ? [] : [content.roads[index]]));
  const townBuildings: BookEntry[] = content.town === null ? [] : [
    ...great.buildings,
    {
      id: "buildings.crafts", titleKey: "book.town.crafts", picture: picture("goods", "baskets"),
      lines: [line("book.town.crafts.1"), line("book.town.crafts.2", { send: content.town.sendAtPercent, ask: content.town.askAtPercent }), line("book.town.crafts.3"), line("book.town.crafts.4")],
      figures: kinds.flatMap((kind) => {
        const recipe = kind.producer?.recipes[0];
        return recipe === undefined ? [] : [figure(kind.nameKey, "book.val.batch", { good: goodName(recipe.output.good), units: measures(recipe.output.units), days: days(recipe.cycleDays) })];
      }),
      see: ["houses.sectors", ...(mission.wareOrder === null ? [] : ["treasury.order"])],
    },
    {
      id: "buildings.services", titleKey: "book.town.services", picture: picture("buildings", kinds.find((kind) => kind.role === "service_post" && kind.service !== risk.fireService)?.id ?? ""),
      lines: [line("book.town.services.1", { radius: within(walkers.serviceRadius) }), line("book.town.services.2"), line("book.town.services.3")],
      figures: kinds.flatMap((kind) => (kind.role === "service_post" && kind.service !== risk.fireService && kind.patrol !== null
        ? [figure(kind.nameKey, "book.val.lasts", { days: days(content.services[kind.service]?.durationDays ?? 0), every: days(kind.patrol.intervalDays) })] : [])),
      see: [...(content.strands === null ? [] : ["goals.crown"]), "houses.needs"],
    },
  ];
  const buildings: BookSection = {
    id: "buildings", titleKey: "book.section.buildings", noteKey: "book.section.buildings.note",
    entries: [
      ...roads.map((road): BookEntry => ({
        id: `buildings.${road.id}`, titleKey: road.nameKey, picture: picture("ground", road.id),
        lines: road.bridge !== null ? [line("book.building.bridge.1", { span: tiles(road.bridge.maxSpan) }), line("book.building.bridge.2")] : road.paving === null ? [line("book.building.road.1"), line("book.building.road.3"), line("book.building.road.2")] : [
          line("book.building.paved.1"),
          line("book.building.paved.2", { tier: name(tierAt(road.paving.minTier)?.nameKey ?? "book.val.none"), radius: within(road.paving.radius) }),
          line("book.building.paved.3"),
          line("book.building.road.2"),
        ],
        figures: [
          figure("book.fig.cost", "book.val.perTile", { amount: rings(road.cost) }),
          ...(road.speedBonusPercent > 0 ? [figure("book.fig.faster", "book.val.percent", { percent: road.speedBonusPercent })] : []),
          figure("book.fig.climb", "book.val.climb", { count: road.maxStep }),
          figure("book.fig.fireRise", "book.val.never"),
        ],
        see: ["people.warden", "food.chain"],
      })),
      ...kinds.map((kind): BookEntry => ({
        id: buildingEntryId(kind), titleKey: kind.nameKey,
        // A house is only a staked lot until somebody moves in: that is what the player puts down.
        picture: picture(kind.plot !== null ? "ground" : "buildings", kind.role === "house" ? `${kind.id}@empty` : kind.id),
        lines: buildingLines(kind), figures: buildingFigures(kind), see: buildingSee(kind),
      })),
      ...townBuildings,
    ],
  };

  // ---- the people of the streets
  const homeOf = (kind: BuildingKindDef | undefined): BookFigure[] => (kind === undefined ? [] : [plain("book.fig.home", name(kind.nameKey))]);
  const speed: BookFigure = figure("book.fig.speed", "book.val.perDay", { tiles: tiles(tilesPerDay) });
  const people: BookEntry[] = [];
  if (post?.patrol != null) {
    const kind = walkerKind(post.patrol.walkerKind);
    people.push({
      id: "people.warden", titleKey: kind?.nameKey ?? post.nameKey, ...person(walkerId(post.patrol.walkerKind)),
      lines: [
        line("book.people.warden.1", { home: name(post.nameKey) }),
        line("book.people.warden.2", { steps: tiles(post.patrol.stepBudget), weight: walkers.patrolFreshWeight, memory: tiles(walkers.recentMemory) }),
        line("book.people.warden.3", { radius: within(walkers.serviceRadius) }),
        line("book.people.warden.4"),
      ],
      figures: [
        ...homeOf(post),
        figure("book.fig.round", "book.val.roadTiles", { tiles: tiles(post.patrol.stepBudget) }),
        figure("book.fig.every", "book.val.every", { days: days(post.patrol.intervalDays) }),
        plain("book.fig.lookAround", tiles(walkers.serviceRadius)),
        speed,
      ],
      see: ["fire.watch", buildingEntryId(post)],
    });
  }
  if (stall?.patrol != null && stall.vendor !== null) {
    const vendor = walkerKind(stall.patrol.walkerKind);
    const buyer = walkerKind(stall.vendor.buyerWalker);
    people.push({
      id: "people.vendor", titleKey: vendor?.nameKey ?? stall.nameKey, ...person(walkerId(stall.patrol.walkerKind)),
      lines: [
        line("book.people.vendor.1", { home: name(stall.nameKey) }),
        line("book.people.vendor.2", { steps: tiles(stall.patrol.stepBudget) }),
        line("book.people.vendor.3", { radius: within(walkers.serviceRadius), months: months(housing.larderMaxMonths), carry: measures(vendor?.carry ?? 0) }),
      ],
      figures: [
        ...homeOf(stall),
        figure("book.fig.round", "book.val.roadTiles", { tiles: tiles(stall.patrol.stepBudget) }),
        figure("book.fig.every", "book.val.every", { days: days(stall.patrol.intervalDays) }),
        plain("book.fig.lookAround", tiles(walkers.serviceRadius)),
        plain("book.fig.perRound", measures(vendor?.carry ?? 0)),
        speed,
      ],
      see: ["food.chain", buildingEntryId(stall)],
    });
    if (buyer !== undefined) {
      people.push({
        id: "people.buyer", titleKey: buyer.nameKey, ...person(buyer.id),
        lines: [line("book.people.buyer.1", { home: name(stall.nameKey) }), line("book.people.buyer.2", { carry: measures(buyer.carry) })],
        figures: [...homeOf(stall), plain("book.fig.load", measures(buyer.carry)), plain("book.fig.stallRoom", measures(stall.vendor.stockRoom))],
        see: ["food.chain"],
      });
    }
  }
  if (plot?.plot != null) {
    const carter = walkerKind(plot.plot.carterWalker);
    if (carter !== undefined) {
      people.push({
        id: "people.carter", titleKey: carter.nameKey, ...person(carter.id),
        lines: [
          line("book.people.carter.1"),
          line("book.people.carter.2", { limit: within(walkers.cartSearchLimit) }),
          line("book.people.carter.3", { tiles: tiles(plot.plot.tilesPerCarter), carry: measures(carter.carry) }),
        ],
        figures: [...homeOf(plot), plain("book.fig.load", measures(carter.carry)), figure("book.fig.cartLimit", "book.val.roadTiles", { tiles: tiles(walkers.cartSearchLimit) })],
        see: ["food.chain", "river.plots"],
      });
    }
  }
  // Those who go round from the service posts of a town: what they do is said once, with their building.
  for (const kind of content.town === null ? [] : kinds) {
    if (kind.patrol === null || kind.role !== "service_post" || kind.service === risk.fireService) continue;
    const walker = walkerKind(kind.patrol.walkerKind);
    // The shrines of all Keepers send the same shrine-keeper: one entry.
    if (walker === undefined || people.some((entry) => entry.id === `people.${walker.id}`)) continue;
    const out = WITH_THEM[walker.id];
    people.push({
      id: `people.${walker.id}`, titleKey: walker.nameKey, ...person(walker.id),
      lines: [...(out === undefined ? [] : [line(out, { home: name(kind.nameKey) })]), ...(townLines(kind) ?? [])],
      figures: [
        ...homeOf(kind),
        figure("book.fig.round", "book.val.roadTiles", { tiles: tiles(kind.patrol.stepBudget) }),
        figure("book.fig.every", "book.val.every", { days: days(kind.patrol.intervalDays) }),
        plain("book.fig.lookAround", tiles(walkers.serviceRadius)),
        speed,
      ],
      see: [buildingEntryId(kind), ...buildingSee(kind)],
    });
  }
  if (great.crews !== null) people.push({ ...great.crews, ...person(walkerId(content.works?.crewWalker)) });
  // Who comes from a partner town by road (D_seen_routes). Nobody is seen on a boat, so there is no entry for one.
  for (const kind of kinds) {
    const caller = kind.storage?.trades === "land" ? walkerKind(kind.storage.callerWalker) : undefined;
    if (caller === undefined) continue;
    people.push({
      id: `people.${caller.id}`, titleKey: caller.nameKey, ...person(caller.id),
      lines: [line("book.people.routeLeader.1"), line("book.people.routeLeader.2", { home: name(kind.nameKey) })], figures: [speed], see: mission.trade === null ? [buildingEntryId(kind)] : ["trade.routes", buildingEntryId(kind)],
    });
  }
  const arriving = walkerKind(housing.migrationArriveWalker);
  if (arriving !== undefined) {
    people.push({
      id: "people.migrants", titleKey: arriving.nameKey, ...person(arriving.id),
      lines: [line("book.people.migrants.1"), line("book.people.migrants.2"), line("book.people.migrants.3", { mood: housing.migrationMinMood })],
      figures: [
        plain("book.fig.familySize", residents(housing.migrationFamilySize)),
        figure("book.fig.minMood", "book.val.outOf", { value: housing.migrationMinMood, of: 100 }),
        plain("book.fig.familiesMost", counted("book.n.families", mission.maxFamiliesPerMonth ?? housing.migrationMaxFamiliesPerMonth)),
      ],
      see: ["houses.arrivals"],
    });
  }
  const leaving = walkerKind(housing.migrationLeaveWalker);
  if (leaving !== undefined) {
    people.push({
      id: "people.leaving", titleKey: leaving.nameKey, ...person(leaving.id),
      lines: [line("book.people.leaving.1"), line("book.people.leaving.3"), line("book.people.leaving.2")],
      figures: [plain("book.fig.abandon", months(housing.abandonMonths)), plain("book.fig.fall", counted("book.n.checks", housing.fallGraceMonths))],
      see: ["houses.needs", "houses.steps"],
    });
  }
  // The townspeople are drawn by the renderer and follow no rule: their portrait has no walker kind.
  people.push({
    id: "people.townspeople", titleKey: "book.people.townspeople", ...person("townspeople"),
    lines: [line("book.people.townspeople.1"), line("book.people.townspeople.2"), line("book.people.townspeople.3")],
    figures: [],
    see: ["houses.needs", "houses.hands"],
  });

  // ---- houses
  const tierEntries: BookEntry[] = [];
  for (let tier = 0; tier <= topTier; tier++) {
    const def = tierAt(tier);
    const below = tierAt(tier - 1);
    if (def === undefined) continue;
    tierEntries.push({
      id: `houses.tier.${def.id}`, titleKey: def.nameKey, picture: house === undefined ? null : picture("buildings", `${house.id}#${String(tier + 1)}`),
      lines: tier === 0 || below === undefined ? [line("book.tier.first.1"), line("book.tier.first.2")] : [line("book.tier.next.1", { from: name(below.nameKey) }), line("book.tier.next.2")],
      figures: [
        plain("book.fig.holds", residents(def.capacity)),
        figure("book.fig.workforce", "book.val.percentOfResidents", { percent: def.workforcePercent }),
        figure("book.fig.needWater", def.waterLevel > 1 ? "book.val.needWater.carried" : def.waterLevel > 0 ? "book.val.needWater" : "book.val.notNeeded"),
        def.foodKinds > 0 ? plain("book.fig.needFood", counted("book.n.foodKinds", def.foodKinds)) : figure("book.fig.needFood", "book.val.notNeeded"),
        ...def.goods.map((good) => figure("book.fig.needGood", content.goods[good]?.nameKey ?? "book.val.none")),
        ...def.services.map((service) => figure("book.fig.needService", content.services[service]?.nameKey ?? "book.val.none")),
        ...(def.minDesirability === null ? [] : [figure("book.fig.desirability", "book.val.atLeast", { value: def.minDesirability })]),
      ],
      see: ["houses.steps"],
    });
  }
  const top = tierAt(topTier);
  const sectorName = (index: number): Named => name(labour.sectors[index]?.nameKey ?? "book.val.none");
  const houses: BookSection = {
    id: "houses", titleKey: "book.section.houses", noteKey: "book.section.houses.note",
    entries: [
      {
        id: "houses.steps", titleKey: "book.houses.steps", picture: house === undefined ? null : picture("buildings", house.id),
        lines: [
          line("book.houses.steps.1"),
          line("book.houses.steps.2", { rise: counted("book.n.checks", housing.riseDelayMonths), fall: counted("book.n.checks", housing.fallGraceMonths) }),
          ...(top === undefined ? [] : [line("book.houses.steps.3", { tier: name(top.nameKey) })]),
        ],
        figures: [
          plain("book.fig.rise", counted("book.n.checks", housing.riseDelayMonths)),
          plain("book.fig.fall", counted("book.n.checks", housing.fallGraceMonths)),
        ],
        see: tierEntries.map((entry) => entry.id),
      },
      ...tierEntries,
      {
        id: "houses.needs", titleKey: "book.houses.needs", picture: well === undefined ? null : picture("buildings", well.id),
        lines: [
          line(content.town === null ? "book.houses.needs.1" : "book.houses.needs.1.town"),
          line("book.houses.needs.2", { eaters: residents(housing.foodResidentsPerUnitMonth) }),
          line("book.houses.needs.3", { months: months(housing.abandonMonths) }),
          line("book.houses.needs.4"),
          ...(content.town === null ? [] : [line("book.houses.needs.5")]),
        ],
        figures: [
          ...(well?.water == null ? [] : [plain("book.fig.waterReach", tiles(well.water.radius))]),
          plain("book.fig.larder", months(housing.larderMaxMonths)),
          plain("book.fig.abandon", months(housing.abandonMonths)),
        ],
        see: [...(well === undefined ? [] : [buildingEntryId(well)]), "food.chain", "houses.arrivals"],
      },
      {
        id: "houses.arrivals", titleKey: "book.houses.arrivals", ...person(arriving?.id ?? "townspeople"),
        lines: [line("book.houses.arrivals.1", { min: housing.migrationMinMood }), line("book.houses.arrivals.2"), line("book.houses.arrivals.3"), line("book.houses.arrivals.4"),
          line("book.houses.arrivals.5", { stood: residents(trouble.stoodAt) }),
          ...(mission.foundingFamilies > 0 ? [line("book.houses.arrivals.6", { families: mission.foundingFamilies })] : [])],
        now: "people",
        figures: [
          figure("book.fig.moodBase", "book.val.outOf", { value: mood.base, of: 100 }),
          figure("book.fig.minMood", "book.val.outOf", { value: housing.migrationMinMood, of: 100 }),
          plain("book.fig.familiesLeast", counted("book.n.families", 1)),
          plain("book.fig.familiesMost", counted("book.n.families", mission.maxFamiliesPerMonth ?? housing.migrationMaxFamiliesPerMonth)),
          plain("book.fig.familySize", residents(housing.migrationFamilySize)),
          figure("book.fig.moodWork", "book.val.span", { low: mood.idlePenalty, high: mood.employedBonus }),
          figure("book.fig.moodFood", "book.val.span", { low: mood.hungryPenalty, high: mood.fedBonus }),
          figure("book.fig.moodWater", "book.val.span", { low: mood.dryPenalty, high: 0 }),
        ],
        see: ["people.migrants", "houses.needs", "houses.lost"],
      },
      {
        // How a town is lost, and saved (D_town_lost; data/trouble.json).
        id: "houses.lost", titleKey: "book.houses.lost", ...(leaving === undefined ? { picture: null } : person(leaving.id)),
        lines: [
          line("book.houses.lost.1", { stood: trouble.stoodAt, share: trouble.famine.townSharePercent }), line("book.houses.lost.2", { from: trouble.famine.months }),
          line("book.houses.lost.3", { few: trouble.fewResidents, months: months(trouble.fewMonths) }), line("book.houses.lost.4"),
        ],
        figures: [
          plain("book.fig.townStood", residents(trouble.stoodAt)),
          figure("book.fig.famineShare", "book.val.percent", { percent: trouble.famine.townSharePercent }),
          figure("book.fig.thirstShare", "book.val.percent", { percent: trouble.thirst.townSharePercent }),
          plain("book.fig.famineMonths", months(trouble.famine.months)),
          plain("book.fig.thirstMonths", months(trouble.thirst.months)),
          figure("book.fig.leaveChance", "book.val.percent", { percent: Math.max(trouble.famine.leaveChancePercent, trouble.thirst.leaveChancePercent) }),
          plain("book.fig.townFew", residents(trouble.fewResidents)),
          plain("book.fig.fewMonths", months(trouble.fewMonths)),
        ],
        see: ["houses.arrivals", "food.chain", "fire.watch"],
      },
      {
        id: "houses.hands", titleKey: "book.houses.hands", ...person("field_hand"),
        lines: [
          line("book.houses.hands.1"),
          line("book.houses.hands.2", { first: sectorName(0), second: sectorName(1), third: sectorName(2) }),
          line("book.houses.hands.3"),
          line("book.houses.hands.4", { percent: labour.minEfficiencyPercent }),
          line("book.houses.hands.5"),
        ],
        figures: [
          ...Array.from({ length: topTier + 1 }, (_, tier) => tierAt(tier)).flatMap((def) =>
            def === undefined ? [] : [figure("book.fig.tierWorks", "book.val.percentOfResidents", { percent: def.workforcePercent }, { tier: name(def.nameKey) })]),
          figure("book.fig.minCrew", "book.val.percentOfCrew", { percent: labour.minEfficiencyPercent }),
          ...kinds.filter((kind) => kind.workers > 0).map((kind) => plain(kind.nameKey, workers(kind.workers))),
          figure("book.fig.wages", mission.councilPaysWages ? "book.val.wages.council" : "book.val.wages.town"),
        ],
        see: [...(post === undefined ? [] : [buildingEntryId(post)]), "food.chain", ...(content.town === null ? [] : ["houses.sectors"])],
      },
      ...(content.town === null ? [] : [{
        id: "houses.sectors", titleKey: "book.town.sectors" as TextKey, ...person("townspeople"),
        lines: [line("book.town.sectors.1"), line("book.town.sectors.2"), line("book.town.sectors.3"), line("book.town.sectors.4"), line("book.town.sectors.5")],
        figures: [
          figure("book.fig.warnIdle", "book.val.percent", { percent: labour.unemploymentWarnPercent }), figure("book.fig.warnVacant", "book.val.percent", { percent: labour.shortageWarnPercent }),
        ],
        see: ["houses.hands", "treasury.wages"],
      }]),
    ],
  };

  // ---- the river and the fields
  const weightSum = mission.floodWeights.reduce((sum, weight) => sum + weight, 0);
  const strengths = flood.strengths.flatMap((strength, index) => {
    const weight = mission.floodWeights[index] ?? 0;
    return weight <= 0 || weightSum <= 0 ? [] : [figure(strength.nameKey, "book.val.flood", { level: strength.peakLevelSteps, percent: Math.round((weight * 100) / weightSum) })];
  });
  const monthOfDay = (dayOfYear: number): number => Math.min(calendar.months.length - 1, Math.floor(dayOfYear / calendar.daysPerMonth));
  const peakFrom = flood.curve.find((point) => point.percentOfPeak >= 100);
  const peakIndex = peakFrom === undefined ? -1 : flood.curve.indexOf(peakFrom);
  const riseFrom = peakIndex > 0 ? flood.curve[peakIndex - 1] : undefined;
  const goneAt = flood.curve.find((point, index) => index > peakIndex && point.percentOfPeak <= 0);
  const fillDays = ceilDiv(flood.fertilityCap, flood.fertilityPerFloodedDay);
  /** The next Reading of this town, which a Keeper's gift can make truer (D_keepers_page). */
  const readingPercent = inputs.readingPercent ?? flood.forecastAccuracyPercent;
  const growSeason = plot?.plot == null ? undefined : calendar.seasons[plot.plot.growSeason];
  const growDays = (growSeason?.monthCount ?? 0) * calendar.daysPerMonth;
  const side = content.closure.referencePlotSide;
  /** Residents a full harvest of the reference plot feeds for a year. */
  const plotFeeds = firstCrop === undefined ? 0 : Math.floor((side * side * firstCrop.yieldPerTile * housing.foodResidentsPerUnitMonth) / calendar.months.length);
  const firstFlood = mission.firstFloodStrength === undefined ? undefined : flood.strengths[mission.firstFloodStrength];
  const river: BookSection = {
    id: "river", titleKey: "book.section.river", noteKey: "book.section.river.note",
    entries: [
      {
        id: "river.flood", titleKey: "book.river.flood", picture: null, sign: "flood",
        lines: [
          ...(riseFrom === undefined || peakFrom === undefined || goneAt === undefined ? [] : [line("book.river.flood.1", {
            rise: monthName(monthOfDay(riseFrom.dayOfYear)), peak: monthName(monthOfDay(peakFrom.dayOfYear)), gone: monthName(monthOfDay(goneAt.dayOfYear)),
          })]),
          line("book.river.flood.2"),
          line("book.river.flood.3", { month: monthName(flood.forecastMonth), percent: readingPercent }),
          line("book.river.flood.4"),
        ],
        figures: [
          ...strengths,
          ...(firstFlood === undefined ? [] : [plain("book.fig.firstFlood", name(firstFlood.nameKey))]),
          figure("book.fig.forecast", "book.val.percent", { percent: readingPercent }),
        ],
        see: ["river.silt", "river.plots"],
      },
      {
        id: "river.silt", titleKey: "book.river.silt", picture: plot === undefined ? null : picture("ground", `${plot.id}@sown`),
        lines: [
          line("book.river.silt.1", { days: days(fillDays) }),
          line("book.river.silt.2", { keep: flood.fertilityCarryOverPercent, spend: plot?.plot?.harvestSpendPercent ?? 0 }),
          line("book.river.silt.3"),
        ],
        figures: [
          plain("book.fig.siltFill", days(fillDays)),
          figure("book.fig.siltKeep", "book.val.percent", { percent: flood.fertilityCarryOverPercent }),
          ...(plot?.plot == null ? [] : [figure("book.fig.siltSpend", "book.val.percent", { percent: plot.plot.harvestSpendPercent })]),
        ],
        see: ["river.plots", "river.flood"],
      },
      ...(plot?.plot == null ? [] : [{
        id: "river.plots", titleKey: "book.river.plots", picture: picture("ground", `${plot.id}@ripe`),
        lines: [
          line("book.river.plots.1", { season: name(growSeason?.nameKey ?? "book.val.none"), month: monthName(plot.plot.harvestMonth) }),
          line("book.river.plots.2", { yield: measures(firstCrop?.yieldPerTile ?? 0) }),
          line("book.river.plots.3"),
          line("book.river.plots.4"),
          ...(content.town === null || goalPeople === 0 ? [] : [line("book.river.plots.5", { people: goalPeople, from: fieldsFor(goalPeople, FEEDS_MOST), to: fieldsFor(goalPeople, FEEDS_LEAST), side: FIELD_SIDE })]),
        ],
        figures: [
          plain("book.fig.yield", measures(firstCrop?.yieldPerTile ?? 0)),
          plain("book.fig.growDays", days(growDays)),
          plain("book.fig.harvestMonth", monthName(plot.plot.harvestMonth)),
          figure("book.fig.plotFeeds", "book.val.upTo", { value: residents(plotFeeds) }, { side }),
          figure("book.fig.workers", "book.val.perTiles", { tiles: tiles(plot.plot.tilesPerWorker) }),
        ],
        see: [buildingEntryId(plot), "river.silt", "food.chain"],
      } satisfies BookEntry]),
      ...great.river,
    ],
  };

  // ---- food
  const vendor = walkerKind(stall?.patrol?.walkerKind);
  const buyer = walkerKind(stall?.vendor?.buyerWalker);
  const carter = walkerKind(plot?.plot?.carterWalker);
  const good = firstCrop === undefined ? undefined : content.goods[firstCrop.good];
  const food: BookSection = {
    id: "food", titleKey: "book.section.food", noteKey: "book.section.food.note",
    entries: [
      {
        id: "food.chain", titleKey: "book.food.chain", picture: good === undefined ? null : picture("goods", good.id),
        lines: [
          line("book.food.chain.1"),
          line("book.food.chain.2"),
          line("book.food.chain.3", { radius: within(walkers.serviceRadius) }),
          line("book.food.chain.4"),
        ],
        figures: [
          ...(carter === undefined ? [] : [plain("book.fig.carterLoad", measures(carter.carry))]),
          ...(store?.storage == null ? [] : [plain("book.fig.capacity", measures(store.storage.capacity))]),
          ...(buyer === undefined ? [] : [plain("book.fig.buyerLoad", measures(buyer.carry))]),
          ...(stall?.vendor == null ? [] : [plain("book.fig.stallRoom", measures(stall.vendor.stockRoom))]),
          ...(vendor === undefined ? [] : [plain("book.fig.perRound", measures(vendor.carry))]),
          ...(stall?.patrol == null ? [] : [figure("book.fig.vendorRound", "book.val.roadTiles", { tiles: tiles(stall.patrol.stepBudget) })]),
          plain("book.fig.larder", months(housing.larderMaxMonths)),
          ...(mission.councilGrain > 0 ? [plain("book.fig.councilGrain", measures(mission.councilGrain))] : []),
        ],
        see: [...(stall === undefined ? [] : [buildingEntryId(stall)]), ...(store === undefined ? [] : [buildingEntryId(store)]), "people.vendor", "food.eating"],
      },
      {
        id: "food.eating", titleKey: "book.food.eating", picture: stall === undefined ? null : picture("buildings", stall.id),
        lines: [
          line("book.food.eating.1", { eaters: residents(housing.foodResidentsPerUnitMonth) }),
          line("book.food.eating.2"),
          line("book.food.eating.3", { months: months(housing.larderMaxMonths) }),
        ],
        figures: [
          plain("book.fig.eatPerYear", measures(Math.floor((100 * calendar.months.length) / Math.max(1, housing.foodResidentsPerUnitMonth))), { residents: residents(100) }),
          plain("book.fig.larder", months(housing.larderMaxMonths)),
        ],
        see: ["food.chain", "houses.needs"],
      },
    ],
  };

  // ---- the care for a town: wear, health, discontent (mission 2; D_m2_risks)
  const care: BookSection[] = [];
  if (content.townRisk !== null && content.town !== null) {
    const { wear, health, discontent } = content.townRisk;
    const { healService } = content.town;
    const usual = wear.risePerMonth[house === undefined ? -1 : content.buildings.indexOf(house)] ?? 0;
    const monthsAt = (rise: number, value: number): number => (rise > 0 ? Math.ceil(value / rise) : 0);
    const yard = kinds.find((kind) => kind.service === wear.service);
    const hut = kinds.find((kind) => kind.service === healService);
    const faster = kinds.filter((kind) => (wear.risePerMonth[content.buildings.indexOf(kind)] ?? 0) > usual);
    const entries: BookEntry[] = [];
    if (yard !== undefined) {
      entries.push({
        id: "care.wear", titleKey: "book.care.wear", picture: picture("buildings", yard.id),
        lines: [
          line("book.care.wear.1", { rise: usual, cap: risk.eventAt }),
          line("book.care.wear.2", { mark: risk.markerAt, cap: risk.eventAt, months: months(monthsAt(usual, risk.markerAt)) }),
          line("book.care.wear.3", { chance: wear.collapseChancePercent, percent: risk.rebuildCostPercent }),
          line("book.care.wear.4", { radius: within(walkers.serviceRadius) }),
        ],
        figures: [
          ...faster.map((kind) => figure(kind.nameKey, "book.val.riskPerMonth", { count: wear.risePerMonth[content.buildings.indexOf(kind)] ?? 0, cap: risk.eventAt })),
          figure("book.fig.wearRest", "book.val.riskPerMonth", { count: usual, cap: risk.eventAt }),
          figure("book.fig.wearMark", "book.val.outOf", { value: risk.markerAt, of: risk.eventAt }),
          plain("book.fig.wearFullAfter", months(monthsAt(usual, risk.eventAt))),
          figure("book.fig.wearChance", "book.val.percentPerMonth", { percent: wear.collapseChancePercent }),
        ],
        see: [buildingEntryId(yard), "fire.risk"],
      });
    }
    if (hut !== undefined) {
      entries.push({
        id: "care.health", titleKey: "book.care.health", picture: picture("buildings", hut.id),
        lines: [
          line("book.care.health.1"), line("book.care.health.2", { below: health.sickBelow, months: months(health.noticeMonths) }),
          line("book.care.health.3", { days: days(health.sickDays), percent: health.maxSickPercent }), line("book.care.health.4", { days: days(health.visitSavesDays), share: health.leavePercent }),
        ],
        figures: [
          ...HEALTH_PARTS.map((part) => figure(`council.care.part.${part}`, "book.val.upTo", { value: partPoints(content, part) })),
          figure("book.fig.sickBelow", "book.val.outOf", { value: health.sickBelow, of: 100 }),
          figure("book.fig.sickChance", "book.val.percentPerMonth", { percent: health.sickChancePercent }),
        ],
        see: [buildingEntryId(hut), "buildings.services", "houses.needs"],
      });
    }
    entries.push({
      id: "care.unhappy", titleKey: "book.care.unhappy", picture: house === undefined ? null : picture("buildings", `${house.id}#1`),
      lines: [
        line("book.care.unhappy.1", { below: discontent.belowMood, months: months(discontent.noticeMonths) }), line("book.care.unhappy.2"), line("book.care.unhappy.3", { few: content.trouble.fewResidents }),
      ],
      figures: [figure("book.fig.unhappyBelow", "book.val.outOf", { value: discontent.belowMood, of: 100 })],
      see: ["houses.arrivals", "treasury.tax", "treasury.wages"],
    });
    care.push({ id: "care", titleKey: "book.section.care", noteKey: "book.section.care.note", entries });
  }

  // ---- fire and the watch
  const houseRise = house?.fireRisePerMonth ?? 0;
  const monthsTo = (level: number): number => (houseRise <= 0 ? 0 : ceilDiv(level, houseRise));
  const fire: BookSection = {
    id: "fire", titleKey: "book.section.fire", noteKey: "book.section.fire.note",
    entries: [
      {
        id: "fire.risk", titleKey: "book.fire.risk", picture: house === undefined ? null : picture("buildings", `${house.id}#1`),
        lines: [
          line("book.fire.risk.1", { house: houseRise, cap: risk.eventAt }),
          line("book.fire.risk.2", { mark: risk.markerAt, cap: risk.eventAt, months: months(monthsTo(risk.markerAt)) }),
          line("book.fire.risk.3", { chance: risk.eventChancePercentPerMonth, months: months(monthsTo(risk.eventAt)) }),
          line("book.fire.risk.4"),
        ],
        figures: [
          ...kinds.map((kind) => fireWordsFor(kind, risk.eventAt)),
          figure("book.fig.fireMark", "book.val.outOf", { value: risk.markerAt, of: risk.eventAt }),
          plain("book.fig.fireMarkAfter", months(monthsTo(risk.markerAt))),
          plain("book.fig.fireFullAfter", months(monthsTo(risk.eventAt))),
          figure("book.fig.fireChance", "book.val.percentPerMonth", { percent: risk.eventChancePercentPerMonth }),
        ],
        see: ["fire.watch", "fire.burning"],
      },
      ...(post?.patrol == null ? [] : [{
        id: "fire.watch", titleKey: "book.fire.watch", ...person("watch"),
        lines: [
          line("book.fire.watch.1", { days: days(post.patrol.intervalDays), steps: tiles(post.patrol.stepBudget) }),
          line("book.fire.watch.2", { radius: within(walkers.serviceRadius) }),
          line("book.fire.watch.3", { weight: walkers.patrolFreshWeight }),
          line("book.fire.watch.4", { staff: crewOf(post), need: post.workers, slow: days(intervalWith(post.patrol.intervalDays, post.workers, crewOf(post))) }),
          line("book.fire.watch.5"),
        ],
        figures: [
          figure("book.fig.round", "book.val.roadTiles", { tiles: tiles(post.patrol.stepBudget) }),
          figure("book.fig.every", "book.val.every", { days: days(post.patrol.intervalDays) }),
          ...(crewOf(post) < post.workers
            ? [figure("book.fig.everySlow", "book.val.every", { days: days(intervalWith(post.patrol.intervalDays, post.workers, crewOf(post))) }, { staff: crewOf(post), need: post.workers })]
            : []),
          plain("book.fig.lookAround", tiles(walkers.serviceRadius)),
          plain("book.fig.workers", workers(post.workers)),
          speed,
        ],
        see: [buildingEntryId(post), "people.warden", "fire.risk", "houses.hands"],
      } satisfies BookEntry]),
      {
        id: "fire.burning", titleKey: "book.fire.burning", picture: house === undefined ? null : picture("buildings", `rubble:${String(house.w)}x${String(house.h)}`),
        lines: [
          line("book.fire.burning.1", { days: days(risk.fireBurnDays), above: risk.fireSpreadAboveRisk, spread: risk.fireSpreadPercentPerDay }),
          line("book.fire.burning.2"),
          line("book.fire.burning.3", { percent: risk.rebuildCostPercent }),
        ],
        figures: [
          plain("book.fig.burnDays", days(risk.fireBurnDays)),
          figure("book.fig.spread", "book.val.percentPerDay", { percent: risk.fireSpreadPercentPerDay }),
          figure("book.fig.spreadAbove", "book.val.outOf", { value: risk.fireSpreadAboveRisk, of: risk.eventAt }),
          figure("book.fig.rebuild", "book.val.percentOfPrice", { percent: risk.rebuildCostPercent }),
        ],
        see: ["fire.watch"],
      },
    ],
  };

  // ---- the treasury
  const terms = inputs.terms ?? termsOf(mission, economy);
  const debtLimit = Math.abs(terms.debtLimit);
  const deeds = terms.steps.length > 0;
  const asks = terms.questions === false ? null : mission.councilQuestions;
  const caravan = mission.visitors;
  const { town } = content;
  const { wareOrder } = mission;
  const stepWords = (delay: number): Counted | Named => (delay < 0 ? name("book.val.noRise") : counted("book.n.checks", delay));
  /** One page for each caravan that calls on this town: the mission's own, and those of later towns that were admitted (D_soku_bend_caravan). */
  const caravanPage = (id: string, one: Omit<VisitorsDef, "fromYear" | "fromMonth">, titleKey: TextKey, lines: BookEntry["lines"], own: "" | ".soku" = ""): BookEntry => ({
    id, titleKey, ...person(walkerId(one.walker)), lines,
    figures: [
      ...one.buys.map(({ good, price }) => plain("book.fig.caravan.buys", rings(price), { good: goodName(good) })),
      ...one.wares.map((ware) => plain(ware.kind === "treat" ? `book.fig.caravan.treat${own}` : `book.fig.caravan.${ware.kind}`, rings(ware.price), ...(ware.good < 0 ? [] : [{ good: goodName(ware.good) }]))),
      ...one.wares.filter((ware) => ware.kind === "good").flatMap((ware) => [plain("book.fig.caravan.load", measures(ware.load)), ...(ware.gift > 0 ? [plain("book.fig.caravan.gift", measures(ware.gift))] : [])]),
      ...one.wares.filter((ware) => ware.kind === "treat").flatMap((ware) => [
        plain(`book.fig.caravan.treats${own}`, residents(ware.residents)), figure(`book.fig.caravan.mood${own}`, "book.val.moodPart", { value: ware.mood }), plain(`book.fig.caravan.lasts${own}`, days(ware.days)),
      ]),
      ...(store?.storage == null || store.storage.packAnimalHands === 0 || !one.wares.some((ware) => ware.kind === "pack_animal") ? []
        : [figure("book.fig.caravan.hands", "book.val.ofWorkers", { count: store.workers - store.storage.packAnimalHands, of: store.workers })]),
    ],
    see: ["treasury.rings", ...(store === undefined ? [] : [buildingEntryId(store)])],
  });
  const later = mission.laterVisitors.filter((one) => inputs.terms?.callers?.some((caller) => caller.walkerKind === one.walker) === true);
  const taken = later.flatMap((one) => one.months);
  const caravanPages: BookEntry[] = [
    ...(caravan === null ? [] : walkerId(caravan.walker) === "naveth_carter" ? [caravanPage("treasury.caravan", caravan, "book.treasury.caravan.naveth", [
      line("book.treasury.caravan.naveth.1", { first: monthName(caravan.months[0] ?? -1), second: monthName(caravan.months.at(-1) ?? -1), year: caravan.fromYear, people: residents(caravan.residents) }),
      line("book.treasury.caravan.naveth.2", { days: days(caravan.stayDays) }), line("book.treasury.caravan.naveth.3"), line("book.treasury.caravan.naveth.4"),
      line("book.treasury.caravan.naveth.5", { first: rings(caravan.purseFirst), step: rings(caravan.purseStep), most: rings(caravan.purseMost) }), line("book.treasury.caravan.naveth.6"), line("book.treasury.caravan.naveth.7"),
    ])] : [caravanPage("treasury.caravan", caravan, "book.treasury.caravan", [
      taken.length === 0 ? line("book.treasury.caravan.1", { first: monthName(caravan.fromMonth), year: caravan.fromYear, people: residents(caravan.residents) })
        : line("book.treasury.caravan.1.shared", { month: monthName(caravan.months.find((month) => !taken.includes(month)) ?? -1), people: residents(caravan.residents) }),
      line("book.treasury.caravan.2", { days: days(caravan.stayDays) }),
      line("book.treasury.caravan.3", { step: rings(caravan.purseStep), most: rings(caravan.purseMost) }), line("book.treasury.caravan.4"), line("book.treasury.caravan.5"),
    ])]),
    ...mission.moreVisitors.map((one) => caravanPage(`treasury.caravan.${walkerId(one.walker)}`, one, "book.treasury.caravan.imrel", [
      line("book.treasury.caravan.imrel.1", { first: monthName(one.months[0] ?? -1), second: monthName(one.months.at(-1) ?? -1), year: one.fromYear, people: residents(one.residents) }),
      line("book.treasury.caravan.2", { days: days(one.stayDays) }), line("book.treasury.caravan.3", { step: rings(one.purseStep), most: rings(one.purseMost) }),
      line("book.treasury.caravan.imrel.4"), line("book.treasury.caravan.5"),
    ])),
    ...later.map((one) => caravanPage(`treasury.caravan.${walkerId(one.walker)}`, one, "book.treasury.caravan.soku", [
      line("book.treasury.caravan.soku.1", { month: monthName(one.months[0] ?? -1), people: residents(one.residents) }), line("book.treasury.caravan.soku.2", { days: days(one.stayDays) }),
      line("book.treasury.caravan.soku.3", { most: rings(one.purseMost) }), line("book.treasury.caravan.soku.4"),
    ], ".soku")),
  ];
  // Guests from far lands: one page about them all, and one for each people once it has been here.
  const { guests } = mission;
  const giftFigure = (people: string, row: number, { kind, amount, days: lasting }: GuestChoiceDef): BookEntry["figures"][number] =>
    figure(`guest.${people}.${row === 0 ? "first" : "second"}`, `book.val.guests.${kind}`, { amount, value: amount, ...(lasting > 0 ? { lasts: days(lasting) } : {}) });
  const guestPages: BookEntry[] = guests === null ? [] : [
    {
      id: "treasury.guests", titleKey: "book.guests", picture: null, sign: "guests",
      lines: [
        line("book.guests.1", { month: monthName(guests.month), year: guests.firstFrom, people: residents(guests.residents) }), line("book.guests.2", { days: days(guests.stayDays) }),
        line("book.guests.3"), line("book.guests.4"),
      ],
      figures: [], see: [...(caravan === null ? [] : ["treasury.caravan"]), ...(store === undefined ? [] : [buildingEntryId(store)])],
    },
    ...guests.peoples.flatMap((one) => {
      const visits = inputs.terms?.peoples?.find((people) => people.walkerKind === one.walker)?.visits ?? 0;
      const people = walkerId(one.walker);
      return visits === 0 ? [] : [{
        id: `treasury.guests.${people}`, titleKey: `guest.${people}.name`, ...person(people), lines: [line(`book.guests.${people}.1`), line(`book.guests.${people}.2`)],
        figures: [figure("book.fig.guests.came", "book.val.guests.came", { count: visits }), ...one.choices.map((choice, row) => giftFigure(people, row, choice))],
        see: ["treasury.guests"],
      } satisfies BookEntry];
    }),
  ];
  const townPurse: BookEntry[] = town === null ? [] : [
    {
      id: "treasury.tax", titleKey: "book.town.tax", picture: picture("buildings", content.buildings[town.taxHall]?.id ?? ""),
      lines: [
        line("book.town.tax.1", { hall: name(content.buildings[town.taxHall]?.nameKey ?? "book.val.none") }), line("book.town.tax.2", { days: days(content.services[town.taxService]?.durationDays ?? 0) }),
        line("book.town.tax.3"), line("book.town.tax.4"),
      ],
      figures: [
        ...economy.taxStepsPercent.map((percent, step) => figure("book.fig.taxStep", "book.val.taxStep", { rise: stepWords(town.riseDelayByTaxStep[step] ?? 0) }, { percent })),
        ...Array.from({ length: topTier + 1 }, (_, tier) => tierAt(tier)).flatMap((def) => (def === undefined ? [] : [figure("book.fig.tierTax", "book.val.tierTax", { count: def.taxPerTenResidents }, { tier: name(def.nameKey) })])),
      ],
      see: ["treasury.wages", "houses.steps"],
    },
    {
      id: "treasury.wages", titleKey: "book.town.wages", picture: null, sign: "rings",
      lines: [line("book.town.wages.1", { hands: labour.wageWorkers }), line("book.town.wages.2"), line("book.town.wages.3", { mood: town.unpaidWagesMood })],
      figures: labour.wageSteps.map((rate, step) => figure("book.fig.wageStep", "book.val.moodPart", { value: (step - labour.defaultWageStep) * labour.moodPerWageStep }, { rings: rings(rate) })),
      see: ["treasury.tax", "houses.sectors"],
    },
    ...(wareOrder === null ? [] : [{
      id: "treasury.order", titleKey: "book.town.order" as TextKey, picture: picture("goods", content.goods[wareOrder.goods[0] ?? -1]?.id ?? ""),
      lines: [line("book.town.order.1", { month: monthName(wareOrder.untilMonth) }), line("book.town.order.2"), line("book.town.order.3"), line("book.town.order.4"), ...(caravan === null || caravan.buys.length === 0 ? [] : [line("book.town.order.5")])],
      figures: [
        plain("book.fig.orderFirst", measures(wareOrder.firstUnits)), plain("book.fig.orderStep", measures(wareOrder.stepUnits)), plain("book.fig.orderMost", measures(wareOrder.mostUnits)),
        ...wareOrder.goods.map((good) => figure("book.fig.orderPrice", "book.val.orderPrice", { percent: wareOrder.pricePercent, rings: content.goods[good]?.basePrice ?? 0 }, { good: goodName(good) })),
      ],
      see: ["buildings.crafts"],
    }]),
  ];
  const treasury: BookSection = {
    id: "treasury", titleKey: "book.section.treasury", noteKey: "book.section.treasury.note",
    entries: [
      {
        id: "treasury.rings", titleKey: "book.treasury.rings", picture: null, sign: "rings",
        lines: [
          line(mission.councilPaysWages ? "book.treasury.rings.1.stock" : "book.treasury.rings.1.plain", { start: rings(terms.startFunds) }),
          ...(mission.yearlyAllowance > 0 ? [line(!deeds ? "book.treasury.rings.2" : asks === null ? "book.treasury.rings.2.deeds" : "book.treasury.rings.2.asks", { allowance: rings(mission.yearlyAllowance) })] : []),
          line("book.treasury.rings.3", { percent: risk.rebuildCostPercent }),
          line("book.treasury.rings.4", { days: days(economy.fullRefundDays), percent: economy.refundPercent }),
          line(mission.councilPaysWages ? "book.treasury.rings.5" : "book.treasury.rings.5.town"),
        ],
        figures: [
          plain("book.fig.startFunds", rings(terms.startFunds)),
          ...(mission.yearlyAllowance > 0 ? [plain("book.fig.allowance", rings(mission.yearlyAllowance))] : []),
          figure("book.fig.income", mission.councilPaysWages ? "book.val.income.none" : "book.val.income.later"),
          figure("book.fig.wages", mission.councilPaysWages ? "book.val.wages.council" : "book.val.wages.town"),
          plain("book.fig.refundDays", days(economy.fullRefundDays)),
          plain("book.fig.lowFunds", rings(mission.lowFunds)),
        ],
        see: [...(deeds ? ["treasury.deeds"] : []), ...(asks === null ? [] : ["treasury.question"]), ...(caravan === null ? [] : ["treasury.caravan"]), "treasury.debt", "goals.mission"],
      },
      ...(deeds ? [{
        id: "treasury.deeds", titleKey: "book.treasury.deeds" as TextKey, picture: null, sign: "deeds" as const,
        lines: [line("book.treasury.deeds.1"), line("book.treasury.deeds.2"), line("book.treasury.deeds.3")],
        figures: terms.steps.map((step) => plain(`book.fig.deed.${stepWord(content, step)}` as TextKey, rings(step.rings), stepParams(content, step))),
        see: ["treasury.rings", "goals.mission"],
      }] : []),
      ...(asks === null ? [] : [{
        id: "treasury.question", titleKey: "book.treasury.question" as TextKey, picture: null, sign: "question" as const,
        lines: [
          line("book.treasury.question.1"), line("book.treasury.question.2", { days: days(asks.answerDays) }), line("book.treasury.question.3"),
          line("book.treasury.question.4"), line("book.treasury.question.5"),
        ],
        figures: asks.rows.map((row) => plain(`book.fig.question.${row.kind}`, rings(row.rings), {
          month: monthName(row.month), percent: row.percent ?? 0, good: name(row.good === undefined || row.good < 0 ? "goal.foodStock.label" : (content.goods[row.good]?.nameKey ?? "book.val.none")),
        })),
        see: ["treasury.rings", "goals.mission"],
      }]),
      ...caravanPages,
      ...guestPages,
      ...townPurse,
      {
        id: "treasury.debt", titleKey: "book.treasury.debt", picture: null, sign: "debt",
        lines: [
          line(!terms.debtSelective ? "book.treasury.debt.1" : mission.councilPaysWages ? "book.treasury.debt.1.only" : "book.treasury.debt.1.town", { limit: rings(debtLimit) }),
          ...(terms.rescueGift > 0 ? [line("book.treasury.debt.2", { gift: rings(terms.rescueGift) })] : []),
          ...(mission.yearlyAllowance > 0 ? [line(deeds ? "book.treasury.debt.3.deeds" : "book.treasury.debt.3", { allowance: rings(mission.yearlyAllowance) })] : []),
          ...(content.town === null || content.town.lentWhenNone.length === 0 ? [] : [line("book.treasury.debt.5")]),
          line("book.treasury.debt.4"),
        ],
        figures: [
          plain("book.fig.debtLimit", rings(debtLimit)),
          ...(terms.rescueGift > 0 ? [plain("book.fig.rescueGift", rings(terms.rescueGift))] : []),
          ...(mission.yearlyAllowance > 0 ? [plain("book.fig.allowance", rings(mission.yearlyAllowance))] : []),
        ],
        see: ["treasury.rings"],
      },
    ],
  };

  // ---- goals
  const { strands } = content;
  const goalFigures = mission.goals.flatMap((goal): BookFigure[] => {
    if (goal.kind === "population") return [plain("goal.population.label", residents(goal.atLeast))];
    if (goal.kind === "stock") return [plain("goal.stock.label.food", measures(goal.atLeast), { good: name(content.goods[goal.good]?.nameKey ?? "book.val.none") })];
    if (goal.kind === "funds") return [plain("goal.funds.label", rings(goal.atLeast))];
    if (goal.kind === "strand") return [figure("goal.strand.label", "book.val.atLeast", { value: goal.atLeast }, { strand: name(content.strands?.strands[goal.strand]?.nameKey ?? "book.val.none") })];
    if (goal.kind === "housing_tier") return [plain("goal.housingTier.label", residents(goal.residents), { tier: name(tierAt(goal.tier)?.nameKey ?? "book.val.none") })];
    if (goal.kind === "knot") return (strands === null ? [] : strands.knots.slice(goal.knot, goal.knot + 1)).map((knot) => knotFigure(content, knot));
    if (goal.kind === "monument") return [figure("goal.monument.label", "book.val.monument", {}, { building: name(content.buildings[goal.building]?.nameKey ?? "book.val.none") })];
    return [figure("goal.promisesKept.label", "book.val.atLeast", { value: goal.atLeast })];
  });
  const crown: BookEntry[] = strands === null || mission.knots.length === 0 ? [] : [{
    id: "goals.crown", titleKey: "book.town.crown", picture: null, sign: "deeds",
    lines: [line("book.town.crown.1"), line("book.town.crown.2", { tie: months(strands.tieMonths), loose: months(strands.looseMonths) }), line("book.town.crown.3"), line("book.town.crown.4")],
    figures: mission.knots.flatMap((index) => {
      const knot = strands.knots[index];
      return knot === undefined ? [] : [knotFigure(content, knot)];
    }),
    see: ["goals.mission", "buildings.services", "houses.sectors"],
  }];
  const goals: BookSection = {
    id: "goals", titleKey: "book.section.goals", noteKey: "book.section.goals.note",
    entries: [{
      id: "goals.mission", titleKey: "book.goals.mission", picture: store === undefined ? null : picture("buildings", store.id),
      lines: [
        line(mission.yearLimit === null ? "book.goals.mission.1.noLimit" : "book.goals.mission.1.limit", { years: mission.yearLimit ?? 0 }),
        ...(mission.goals.some((goal) => goal.kind === "stock") ? [line("book.goals.mission.2")] : []),
        line("book.goals.mission.3"),
      ],
      figures: goalFigures,
      see: ["food.chain", "houses.arrivals", ...crown.map((entry) => entry.id)],
    }, ...crown],
  };

  // ---- partner towns, neighbours who ask, and the valley's share, in a mission that has them (D_trade_pages)
  const { trade, requests, valleySharePercent } = mission;
  const months12 = (indices: readonly number[]): TextParams => ({ first: monthName(indices[0] ?? -1), last: monthName(indices[indices.length - 1] ?? -1), visits: indices.length });
  const valley: BookEntry[] = [
    ...(trade === null ? [] : [{
      id: "trade.routes", titleKey: "book.trade.routes", picture: null, sign: "guests" as const,
      lines: [line("book.trade.routes.1"), line("book.trade.routes.2"), line("book.trade.routes.3"), line("book.trade.routes.4"), line("book.trade.routes.5"), line("book.trade.routes.6"), ...(trade.priceChanges.length > 0 ? [line("book.trade.routes.7")] : [])],
      figures: trade.routes.map((route) => plain(placeKey(route.partner), rings(route.cost))),
      see: trade.routes.map((route) => `trade.${route.partner}`),
    }, ...trade.routes.map((route): BookEntry => ({
      id: `trade.${route.partner}`, titleKey: placeKey(route.partner), picture: null, sign: "map",
      lines: [line(`book.trade.partner.${route.kind}`), line("book.trade.partner.months", months12(route.months)), line("book.trade.partner.load", { load: route.load })],
      figures: [
        plain("book.fig.trade.cost", rings(route.cost)),
        ...(["buys", "sells"] as const).flatMap((side) => route[side].map((row) => figure(`book.fig.trade.${side}`, "book.val.trade", { rings: rings(row.price), quota: row.quota }, { good: goodName(row.good) }))),
      ],
      see: ["trade.routes", ...kinds.filter((kind) => kind.storage?.trades === route.kind).map(buildingEntryId)],
    }))]),
    ...(requests === null ? [] : [{
      id: "trade.requests", titleKey: "book.trade.requests", picture: null, sign: "question" as const,
      lines: [line("book.trade.requests.1"), line("book.trade.requests.2", { days: days(requests.answerDays) }), line("book.trade.requests.3"), line("book.trade.requests.4"), line("book.trade.requests.5")],
      figures: requests.rows.map((row) => figure(placeKey(row.from), "book.val.request", { good: goodName(row.good), units: row.units, months: months(row.months) })),
      see: trade === null ? [] : ["trade.routes"],
    }]),
    ...(valleySharePercent === 0 ? [] : [{
      id: "trade.share", titleKey: "book.trade.share", picture: null, sign: "rings" as const,
      lines: [line("book.trade.share.1", { percent: valleySharePercent }), line("book.trade.share.2"), line("book.trade.share.3")],
      figures: [figure("book.fig.trade.share", "book.val.percent", { percent: valleySharePercent })],
      see: content.town === null ? [] : ["treasury.tax"],
    }]),
  ];
  const valleySection: BookSection[] = valley.length === 0 ? [] : [{ id: "trade", titleKey: "book.section.trade", noteKey: "book.section.trade.note", entries: valley }];

  // ---- the Keepers, in a mission that has some (D_keepers_page)
  const { keepers: honoured } = content;
  const feast = honoured?.feast;
  const arrived = honoured === null ? [] : [...mission.keepers, ...mission.keepersComing.map(({ keeper }) => keeper)].flatMap((index) => honoured.keepers[index] ?? []);
  const comes = (id: string) => mission.keepersComing.find(({ keeper }) => honoured?.keepers[keeper]?.id === id);
  const greatFeast = feast?.great ?? null;
  const keepers: BookSection[] = honoured === null || feast === undefined || arrived.length === 0 ? [] : [{
    id: "keepers", titleKey: "book.section.keepers", noteKey: "book.section.keepers.note",
    entries: [
      {
        id: "keepers.rule", titleKey: "book.keepers.rule", picture: null, sign: "shrine",
        lines: [
          line("book.keepers.rule.1"), line("book.keepers.rule.2", { most: MOST_CORDS }), line("book.keepers.rule.3", { percent: honoured.tendedPercent }), line("book.keepers.rule.4"),
          line("book.keepers.rule.5", { mood: Math.abs(honoured.silentMood) }), ...(mission.silentToll === undefined ? [] : [line("book.keepers.rule.6", { toll: mission.silentToll })]),
        ],
        figures: [
          figure("book.fig.keeper.start", "book.val.keeper.ofCords", { value: honoured.bondStart, most: MOST_CORDS }),
          figure("book.fig.keeper.tended", "book.val.percentOfResidents", { percent: honoured.tendedPercent }),
          figure("book.fig.keeper.offering", "book.val.keeper.offering", { amount: honoured.offering.perHundred, least: honoured.offering.least }),
          plain("book.fig.keeper.fixed", days(honoured.offering.fixedDaysBefore)),
          plain("book.fig.keeper.first", days(honoured.firstAskAfterDays)),
        ],
        see: ["keepers.feasts", ...arrived.map((keeper) => `keepers.${keeper.id}`)],
      },
      {
        id: "keepers.feasts", titleKey: "book.keepers.feast", ...person(walkerId(feast.walker)),
        lines: [line("book.keepers.feast.1"), line("book.keepers.feast.2"), line("book.keepers.feast.3"), line("book.keepers.feast.4"), line("book.keepers.feast.5", { mood: feast.mood }), ...(greatFeast === null ? [] : [line("book.keepers.feast.6", { mood: greatFeast.mood })])],
        figures: [
          plain("book.fig.feast.rings", rings(feast.ringsPerHundred)),
          plain("book.fig.feast.food", measures(feast.foodPerHundred)),
          plain("book.fig.feast.least", residents(feast.leastHundreds * 100)),
          plain("book.fig.feast.prep", days(feast.prepDays)),
          plain("book.fig.feast.mood", days(feast.moodDays)),
          ...(greatFeast === null ? [] : [
            figure("book.fig.feast.great", "book.val.feast.great", { rings: rings(greatFeast.rings), food: measures(greatFeast.food) }),
            ...greatFeast.goods.map(({ good, units }) => plain("book.fig.feast.great.good", measures(units), { good: name(content.goods[good]?.nameKey ?? "") })),
            plain("book.fig.feast.great.prep", days(greatFeast.prepDays)),
            plain("book.fig.feast.great.mood", days(greatFeast.moodDays)),
          ]),
          ...arrived.map(({ nameKey, feastPlace: place }) => figure(
            "book.fig.feast.place", place.at === "water" ? "book.val.feast.water" : "book.val.feast.building",
            place.at === "water" ? undefined : { building: name(content.buildings[place.building]?.nameKey ?? "") }, { keeper: name(nameKey) },
          )),
        ],
        see: ["keepers.rule", "care.unhappy"],
      },
      ...arrived.map((keeper): BookEntry => {
        const shrine = kinds.find((kind) => kind.service === keeper.service);
        return {
          id: `keepers.${keeper.id}`, titleKey: keeper.nameKey, picture: shrine === undefined ? null : picture("buildings", shrine.id), sign: "shrine",
          lines: [
            line(`keeper.${keeper.id}.about`), line("book.keepers.when", { first: monthName(keeper.months[0] ?? -1), last: monthName(keeper.months[keeper.months.length - 1] ?? -1) }),
            ...[comes(keeper.id)].flatMap((row) => (row === undefined ? [] : [line("book.keepers.coming", { year: row.year, month: monthName(row.month) })])),
            line("book.keepers.asks", { good: name(content.goods[keeper.offering]?.nameKey ?? "") }),
          ],
          figures: [
            ...(shrine === undefined ? [] : [plain("book.fig.cost", rings(shrine.cost)), plain("book.fig.workers", workers(shrine.workers))]),
            ...(keeper.firstAskAfterDays === undefined ? [] : [plain("book.fig.keeper.first", days(keeper.firstAskAfterDays))]),
            ...boonsHere(content, mission.allowedBuildings, keeper.boons).map((boon): BookFigure => {
              const { key, params } = boonLine(content, boon);
              return { labelKey: "book.fig.keeper.gift", labelParams: { cords: boon.cords }, value: { key, ...(params === undefined ? {} : { params }) } };
            }),
          ],
          see: ["keepers.rule", ...(shrine === undefined ? [] : [buildingEntryId(shrine)]), "houses.sectors"],
        };
      }),
    ],
  }];

  // ---- the town in brief
  const minutesPerYear = Math.round((daysPerYear * calendar.ticksPerDay * calendar.tickMs) / 60_000);
  const start: BookSection = {
    id: "start", titleKey: "book.section.start", noteKey: "book.section.start.note",
    entries: [
      {
        id: "start.first", titleKey: "book.start.first", picture: house === undefined ? null : picture("buildings", `${house.id}@awaited`),
        lines: [
          line("book.start.first.1", { road: within(house?.roadDistance ?? 0) }),
          line("book.start.first.2"),
          line("book.start.first.3"),
          line("book.start.first.4"),
        ],
        figures: [
          plain("book.fig.startFunds", rings(mission.startFunds)),
          ...roads.slice(0, 1).map((road) => figure(road.nameKey, "book.val.perTile", { amount: rings(road.cost) })),
          ...first.map((kind) => (kind.plot !== null
            ? figure(kind.nameKey, "book.val.perTile", { amount: rings(kind.plot.costPerTile) })
            : plain(kind.nameKey, rings(kind.cost)))),
        ],
        see: [...(well === undefined ? [] : [buildingEntryId(well)]), "food.chain", "fire.watch", "houses.hands", "treasury.rings"],
      },
      {
        id: "start.time", titleKey: "book.start.time", picture: null, sign: "year",
        lines: [
          line("book.start.time.1", { days: days(calendar.daysPerMonth), months: months(calendar.months.length) }),
          line("book.start.time.2"),
          line("book.start.time.3"),
        ],
        figures: [
          ...calendar.seasons.map((season) => plain(season.nameKey, months(season.monthCount))),
          figure("book.fig.yearLasts", "book.val.minutes", { count: minutesPerYear }),
          figure("book.fig.walk", "book.val.perDay", { tiles: tiles(tilesPerDay) }),
        ],
        see: ["river.flood", "houses.steps"],
      },
      {
        id: "start.bar", titleKey: "book.start.bar", picture: null, sign: "rings",
        lines: [line("book.start.bar.1"), line("book.start.bar.2"), line(mission.goals.some((goal) => goal.kind === "stock") ? "book.start.bar.3" : "book.start.bar.3.own"), line("book.start.bar.4")],
        figures: [],
        see: ["treasury.rings", "houses.arrivals", "goals.mission"],
      },
      {
        id: "start.controls", titleKey: "book.start.controls", picture: null, sign: "place",
        lines: [line("book.start.controls.1"), line("book.start.controls.2"), line("book.start.controls.3"), line("book.start.controls.4"), line("book.start.controls.5")],
        figures: [
          ...keys.map(({ labelKey, caps, range }) => (range === true
            ? figure(labelKey, "book.val.keyRun", { from: caps[0] ?? "", to: caps[caps.length - 1] ?? "" })
            : figure(labelKey, caps.length === 1 ? "book.val.key" : "book.val.keys", { value: caps.join(" ") }))),
        ],
        see: ["start.map", "start.first"],
      },
      {
        id: "start.map", titleKey: "book.start.map", picture: null, sign: "map",
        lines: [line("book.start.map.1"), line("book.start.map.2"), line("book.start.map.4"), line("book.start.map.3")],
        figures: [],
        see: ["start.controls"],
      },
      {
        // The signs as the map draws them (D_signs_speak), each with its sentence.
        id: "start.signs", titleKey: "book.start.signs", picture: null,
        buildingSigns: SIGN_KINDS.filter((kind) => content.townRisk !== null || (kind !== "worn" && kind !== "sick")).map((kind) => ({ kind, line: line(`book.start.signs.${kind}`) })),
        lines: [line("book.start.signs.1"), line("book.start.signs.2"), line("book.start.signs.3"), line("book.start.signs.4")],
        figures: [],
        see: ["houses.hands", "fire.watch", "start.controls"],
      },
    ],
  };

  return {
    sections: [
      start, buildings,
      { id: "people", titleKey: "book.section.people", noteKey: "book.section.people.note", entries: people },
      houses, river, food, fire, ...care, treasury, ...valleySection, ...keepers, goals,
    ],
  };
}

function fireWordsFor(kind: BuildingKindDef, cap: number): BookFigure {
  return kind.fireRisePerMonth > 0
    ? { labelKey: kind.nameKey, value: { key: "book.val.riskPerMonth", params: { count: kind.fireRisePerMonth, cap } } }
    : { labelKey: kind.nameKey, value: { key: "book.val.never" } };
}

/** Every entry id of a book, in reading order. */
export function entryIds(book: BookSample): string[] {
  return book.sections.flatMap((section) => section.entries.map((entry) => entry.id));
}
