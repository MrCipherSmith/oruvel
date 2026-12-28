// What the panels say of great works and of fields that take turns (D_works): the core's answers (`view.works`) with
// names and pictures. A town without these rules has none of it, and its panels stay as they are.

import type { ContentDb, TextKey } from "@rc/content";
import type { SiteAnswer, SiteHold, SimView } from "@rc/sim-core";
import type { CropSample, GatheringSample, LodgeSample, PlaceSample, ReasonLine, RecipeSample, SeasonSample, SiteSample, SpreadSample } from "@rc/ui";

import type { GoodPicture } from "./cityReadings";

export interface TownWorks {
  crop(slot: number): CropSample | undefined;
  spread(slot: number): SpreadSample | undefined;
  recipe(slot: number): RecipeSample | undefined;
  silt(slot: number): GatheringSample | undefined;
  season(slot: number): SeasonSample | undefined;
  lodge(slot: number): LodgeSample | undefined;
  site(slot: number): SiteSample | undefined;
  /** Why a site stands still or is slow, with the way to what mends it; null while it goes on. */
  hold(slot: number): ReasonLine | null;
}

/** What a press can tell a workshop to leave to the stalls, in units. */
const LEFT_TO_STALLS: readonly number[] = [0, 10, 20, 40, 60, 100, 200];

/** Holds that are about hands or about crews: a lodge's own panel, or the order of work, is where they are mended. */
const AT_LODGE: ReadonlySet<SiteHold> = new Set(["atFields", "learning", "otherTrade"]);

/** What keeps the makers of a good from making it: none stands, or every one of them waits for the same kind of thing. Null while one works. */
function makerIdle(view: SimView, content: ContentDb, good: number): ReasonLine | null {
  const { buildings } = view;
  const nameOf = (index: number): { key: TextKey } => ({ key: content.goods[index]?.nameKey ?? "" });
  let idle: ReasonLine | null = null;
  let makers = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const now = buildings.alive[slot] === 1 ? buildings.producer(slot) : null;
    if (now === null || now.output.good !== good) continue;
    makers++;
    if (now.idle !== "noInput") return null;
    idle ??= {
      key: "works.hold.makerWaits", params: { good: nameOf(good), building: { key: content.buildings[buildings.kind[slot] ?? -1]?.nameKey ?? "" }, input: nameOf(now.waitsFor) },
      showMe: { select: { kind: "building", id: buildings.idAt(slot) } },
    };
  }
  if (makers > 0) return idle;
  const maker = content.buildings.find((kind) => kind.producer?.recipes.some((recipe) => recipe.output.good === good) === true);
  return maker === undefined ? null : { key: "works.hold.noMaker", params: { good: nameOf(good), building: { key: maker.nameKey } } };
}

/** The kinds of work that may wait for a site, highest first: neither bread nor safety is ever stepped over. */
const MAY_WAIT: readonly string[] = ["raw_materials", "workshops"];

/**
 * That the crews lack hands because their work stands below another that may wait, and what to move (D_hands_for_the_stair); null where the
 * order of work would not help. It is said also while one crew works: a stair built by one crew of three takes three times as long.
 */
export function crewsShort(view: SimView, content: ContentDb, site: SiteAnswer): ReasonLine | null {
  const { hold } = site;
  if (site.complete || site.paused || (hold === null ? site.behind !== "labour" : hold !== "noHands" && hold !== "atFields")) return null;
  const { buildings, works } = view;
  const { open, sectors } = view.labour();
  if (!open) return null;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const lodge = buildings.alive[slot] === 1 ? works.lodge(slot) : null;
    if (lodge === null || buildings.switchedOff(slot) !== null || lodge.crews.every((crew) => crew.seasonal || crew.ready)) continue;
    const own = content.buildings[buildings.kind[slot] ?? -1]?.sector;
    const rank = sectors.findIndex((row) => row.sector === own);
    const over = sectors.find((row, at) => at < rank && row.employed > 0 && MAY_WAIT.includes(content.labour.sectors[row.sector]?.id ?? ""));
    if (own === undefined || over === undefined) continue;
    const nameOf = (sector: number): { key: TextKey } => ({ key: content.labour.sectors[sector]?.nameKey ?? "" });
    return { key: "works.hold.crewsShort", params: { sector: nameOf(own), over: nameOf(over.sector) }, showMe: { page: "hands" } };
  }
  return null;
}

/** Why the site in a slot stands still or goes on with too few hands, in words. The Herald, the page of knots and the panel say the same. */
export function siteHoldLine(view: SimView, content: ContentDb, site: SiteAnswer): ReasonLine | null {
  const { hold } = site;
  const short = crewsShort(view, content, site);
  if (short !== null || hold === null) return short;
  const good = content.goods[site.waitsFor]?.nameKey;
  const line = { key: `works.hold.${hold}`, ...(good === undefined ? {} : { params: { good: { key: good } } }) };
  if (hold === "noMaterial") return makerIdle(view, content, site.waitsFor) ?? line;
  if (hold === "noHands") return { ...line, showMe: { page: "hands" } };
  if (!AT_LODGE.has(hold)) return line;
  const { buildings } = view;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] === 1 && view.works.lodge(slot) !== null) return { ...line, showMe: { select: { kind: "building", id: buildings.idAt(slot) } } };
  }
  return line;
}

export function createTownWorks(view: SimView, content: ContentDb, picture: GoodPicture): TownWorks | null {
  if (content.works === null) return null;
  const { buildings, works } = view;
  const placeOf = (slot: number): PlaceSample => ({ x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0 });
  const goodKey = (good: number): TextKey => content.goods[good]?.nameKey ?? "";
  const goodId = (good: number): string => content.goods[good]?.id ?? "";

  return {
    crop(slot) {
      const crop = works.crop(slot);
      return crop === null || crop.choices.length < 2 ? undefined
        : { at: placeOf(slot), choices: crop.choices.map((good) => ({ id: goodId(good), nameKey: goodKey(good) })), now: goodId(crop.now), next: goodId(crop.next) };
    },
    spread(slot) {
      const found = works.spread(slot);
      if (found === null) return undefined;
      const { dry, tiles, done, needs, spread, coming, season } = found;
      const left = needs - spread;
      const line: ReasonLine = season === "before" ? { key: "ui.inspector.spread.before" }
        : dry === 0 ? { key: "ui.inspector.spread.wet" }
          : left <= 0 ? { key: "ui.inspector.spread.done" }
            : { key: season === "over" ? "ui.inspector.spread.over" : "ui.inspector.spread.dry", params: { dry, tiles, done } };
      const stored = view.goodsBook().find((row) => row.good === found.good)?.stored ?? 0;
      return {
        at: placeOf(slot), on: found.on, byTown: !found.ownWord, line,
        wants: found.on && season === "now" && left > 0 ? { key: "ui.inspector.spread.wants", params: { left, coming, stored } } : null,
      };
    },
    recipe(slot) {
      const recipes = content.buildings[buildings.kind[slot] ?? -1]?.producer?.recipes ?? [];
      const now = buildings.producer(slot);
      if (recipes.length < 2 || now === null) return undefined;
      const better = works.otherRecipe(slot);
      const starved = now.inputs.some(({ units }) => units === 0);
      return { at: placeOf(slot), choices: recipes.map((recipe) => ({ inputKey: goodKey(recipe.inputs[0]?.good ?? -1) })), now: now.recipe, better: starved && better >= 0 ? better : null };
    },
    silt(slot) {
      const found = works.gathering(slot);
      return found === null ? undefined : { gathered: found.gathered, left: found.left, inSeason: found.inSeason, fieldsFirst: works.fieldsFirst, from: Math.min(...found.byStrength), to: Math.max(...found.byStrength) };
    },
    season(slot) {
      const months = content.buildings[buildings.kind[slot] ?? -1]?.producer?.months ?? [];
      const left = works.leaves(slot);
      // A silt yard says its months in its own words.
      if (works.gathering(slot) !== null || (months.length === 0 && left === null)) return undefined;
      const nameOf = (month: number | undefined): TextKey => content.calendar.months[month ?? -1]?.nameKey ?? "";
      return {
        at: placeOf(slot), months: months.length === 0 ? null : { from: nameOf(months[0]), to: nameOf(months[months.length - 1]) },
        leaves: left === null ? null : { goodKey: goodKey(left.good), units: left.units, stored: left.stored, choices: LEFT_TO_STALLS },
      };
    },
    lodge(slot) {
      const lodge = works.lodge(slot);
      if (lodge === null) return undefined;
      const site = lodge.site < 0 ? null : works.site(lodge.site);
      return { at: placeOf(slot), crews: lodge.crews, size: lodge.crewSize, fieldsFirst: lodge.fieldsFirst, asked: site?.stages[site.stage]?.trade ?? null };
    },
    site(slot) {
      const site = works.site(slot);
      if (site === null) return undefined;
      return {
        at: placeOf(slot), complete: site.complete, paused: site.paused, behind: site.behind, crews: site.crews, daysLeft: site.daysLeft < 0 ? null : site.daysLeft,
        stages: site.stages.map((stage, index) => ({
          trade: stage.trade, state: index < site.stage ? "done" : index === site.stage ? "now" : "next", percent: stage.percent, labour: stage.labour, labourDone: stage.labourDone,
          materials: stage.materials.map(({ good, held, needed, underWay }) => ({ goodKey: goodKey(good), picture: picture(goodId(good)), held, needed, underWay })),
        })),
      };
    },
    hold(slot) {
      const site = works.site(slot);
      return site === null ? null : siteHoldLine(view, content, site);
    },
  };
}
