// What the panels say of great works and of fields that take turns (D_works): the core's answers (`view.works`) with
// names and pictures. A town without these rules has none of it, and its panels stay as they are.

import type { ContentDb, TextKey } from "@rc/content";
import type { SiteAnswer, SiteHold, SimView } from "@rc/sim-core";
import type { CropSample, GatheringSample, LodgeSample, PlaceSample, ReasonLine, RecipeSample, SiteSample } from "@rc/ui";

import type { GoodPicture } from "./cityReadings";

export interface TownWorks {
  crop(slot: number): CropSample | undefined;
  recipe(slot: number): RecipeSample | undefined;
  silt(slot: number): GatheringSample | undefined;
  lodge(slot: number): LodgeSample | undefined;
  site(slot: number): SiteSample | undefined;
  /** Why a site stands still, with the way to what mends it; null while it goes on. */
  hold(slot: number): ReasonLine | null;
}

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

/** Why the site in a slot stands still, in words. The Herald, the page of knots and the panel say the same. */
export function siteHoldLine(view: SimView, content: ContentDb, site: SiteAnswer): ReasonLine | null {
  const { hold } = site;
  if (hold === null) return null;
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
      return found === null ? undefined : { gathered: found.gathered, left: found.left, inSeason: found.inSeason, from: Math.min(...found.byStrength), to: Math.max(...found.byStrength) };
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
