// What the view says of fields that take turns, silt yards, works lodges and the sites of monuments (decision D_works).
// Only questions: nothing here changes the town, and every number is counted anew from the state.
import { TRADES } from "@rc/content";
import type { StageDef, Trade, WorksDef } from "@rc/content";
import { RUIN_RUBBLE } from "../entities/buildings";
import type { SimContext } from "../kernel/state";
import { hasRoadAccess, inSeason, isSwitchedOff, isWorking, kindOf, openSite } from "../systems/city/rules";
import { underWayTo } from "../systems/goods/cartage";
import { unitsHeld } from "../systems/goods/production";
import { unitsInStores } from "../systems/mission/mission";
import { crewReady, crewsOut, knowsTrade } from "../systems/works/crews";
import { cropsFor } from "../systems/works/orders";
import { fieldsCall, ownCrews } from "../systems/works/seasonal";
import { labourAllowed, siteComplete, stageOf, stagePercent } from "../systems/works/site";
import { inStores, leftBy } from "../systems/works/leave";
import { foodIn, freeFood, hasReserves } from "../systems/works/reserve";
import { dryTiles, hasSpread, spreadOf, wantsSilt } from "../systems/works/spread";
import { dateAtTickInto } from "../kernel/calendar";
import { siltUnits } from "../systems/works/silt";
import {
  COL_DOSES, COL_EXTRA, COL_FIELDS_LAST, COL_GATHERED, COL_LABOUR, COL_LEARN, COL_NEXT_CROP, COL_ORDER, COL_PAUSED, COL_RESERVE, COL_SILT, COL_SPENT, COL_STAGE, COL_TRADE, COL_TRADES, rowOf,
} from "../systems/works/works-state";

/** Why a site stands still, one plain cause: the first in this order that holds. */
export const SITE_HOLDS = [
  /** The steward paused it / no road leads to it / an older site is built first. */
  "paused", "noRoad", "otherSite",
  /** What the stage needs has not come (`waitsFor`). */
  "noMaterial",
  /** No lodge stands on a road and works / its crews have no hands / their hands are at the fields. */
  "noLodge", "noHands", "atFields",
  /** Its crews learn the trade / the steward gave them another one. */
  "learning", "otherTrade",
  /** No working building keeps the blocks / none of them has one (`waitsFor`). */
  "noYard", "noBlock",
] as const;
export type SiteHold = (typeof SITE_HOLDS)[number];

export interface SiteMaterial {
  /** Index into ContentDb.goods. */
  readonly good: number;
  readonly needed: number;
  /** Units that lie at the site / are on their way to it. For a stage that is done `held` is `needed`, for one to come 0. */
  readonly held: number;
  readonly underWay: number;
}

export interface SiteStage {
  readonly trade: Trade;
  readonly materials: readonly SiteMaterial[];
  /** Shifts it takes, and those done. */
  readonly labour: number;
  readonly labourDone: number;
  readonly percent: number;
}

export interface SiteAnswer {
  readonly stages: readonly SiteStage[];
  /** The running stage, from 0; the number of stages when the monument is complete. */
  readonly stage: number;
  readonly complete: boolean;
  readonly paused: boolean;
  /** Which of the two is behind and sets the pace; null for a complete monument. */
  readonly behind: "material" | "labour" | null;
  /** Null while it goes on, and for a complete monument. */
  readonly hold: SiteHold | null;
  /** The good behind "noMaterial", "noYard" and "noBlock", else -1. */
  readonly waitsFor: number;
  /** Crews that have their hands and the trade today. */
  readonly crews: number;
  /** Days the labour that is left takes these crews; -1 while nobody works or something holds it. */
  readonly daysLeft: number;
}

export interface CrewAnswer {
  /** Null before its first work. */
  readonly trade: Trade | null;
  /** The trade the steward named; null while it follows the site. */
  readonly named: Trade | null;
  /** Days until it knows its trade; 0 when it does. */
  readonly learning: number;
  /** Made of field hands between harvest and sowing. */
  readonly seasonal: boolean;
  /** It has all its hands / it is out on the road or at the site. */
  readonly ready: boolean;
  readonly out: boolean;
}

export interface LodgeAnswer {
  readonly crews: readonly CrewAnswer[];
  readonly crewSize: number;
  /** False while the crews follow the site's trade. */
  readonly tradesNamed: boolean;
  /** The fields get hands before this lodge at sowing time. */
  readonly fieldsFirst: boolean;
  /** Slot of the site its crews work for, or -1. */
  readonly site: number;
}

export interface CropAnswer {
  /** Goods (indices) that may be sown here; one entry means there is nothing to choose. */
  readonly choices: readonly number[];
  readonly now: number;
  /** What it will be sown with after this harvest; `now` when nothing was changed. */
  readonly next: number;
}

export interface GatheringAnswer {
  /** Units taken this year, and those still on the ground. */
  readonly gathered: number;
  readonly left: number;
  readonly inSeason: boolean;
  /** Everything within reach was taken this year. */
  readonly spent: boolean;
  /** Units a year brings here, by flood strength, as the ground is built over today. */
  readonly byStrength: readonly number[];
}

/** What a store keeps back for a lean year (systems/works/reserve.ts). */
export interface ReserveAnswer {
  /** Units it is told to keep, and the most it may be told: its room. */
  readonly units: number;
  readonly most: number;
  /** Units of food that lie in it, and those of them the stalls may not take now. */
  readonly food: number;
  readonly held: number;
}

/** What a workshop leaves to the stalls (systems/works/leave.ts). */
export interface LeavesAnswer {
  /** Index of the food. */
  readonly good: number;
  readonly units: number;
  /** Units of it the stores have to give now; below `units` the workshop asks for none. */
  readonly stored: number;
}

export interface ReservesAnswer {
  readonly open: boolean;
  /** Units all stores together are told to keep, and how much of that lies there. */
  readonly units: number;
  readonly filled: number;
}

/** Silt on a field (systems/works/spread.ts). */
export interface SpreadAnswer {
  /** It is to have silt; `ownWord`: because the steward said so at this field, not for the town. */
  readonly on: boolean;
  readonly ownWord: boolean;
  /** Tiles of it, those this year's flood does not reach, and those of them that had their silt. */
  readonly tiles: number;
  readonly dry: number;
  readonly done: number;
  /** Units all dry tiles take, those spread, and those on the way. */
  readonly needs: number;
  readonly spread: number;
  readonly coming: number;
  /** The months of silt: still to come this year, now, or over. */
  readonly season: "before" | "now" | "over";
  /** Index of the good, and the fertility a tile gains in thousandths of the cap. */
  readonly good: number;
  readonly gainPermille: number;
}

export interface WorksView {
  /** False in a town without these rules; every answer below is null there. */
  readonly on: boolean;
  /** The plot in a slot, or null. */
  crop(slot: number): CropAnswer | null;
  /** What the store in a slot keeps back; null for one that cannot. */
  reserve(slot: number): ReserveAnswer | null;
  /** What the workshop in a slot leaves to the stalls; null for one that leaves nothing. */
  leaves(slot: number): LeavesAnswer | null;
  /** All reserves together; null in a town whose stores keep none. */
  reserves(): ReservesAnswer | null;
  /** Silt on the field in a slot; null where none can be spread. */
  spread(slot: number): SpreadAnswer | null;
  /** True while silt goes to the fields before the workshops; null in a town whose fields take none. */
  readonly fieldsFirst: boolean | null;
  /** The silt yard in a slot, or null. */
  gathering(slot: number): GatheringAnswer | null;
  /** Another recipe of the workshop in a slot for which the stores hold every input, or -1. */
  otherRecipe(slot: number): number;
  lodge(slot: number): LodgeAnswer | null;
  /** The monument in a slot, begun or complete, or null. */
  site(slot: number): SiteAnswer | null;
}

const tradeOf = (code: number): Trade | null => TRADES[code - 1] ?? null;

function lodgeAnswer(ctx: SimContext, slot: number): LodgeAnswer {
  const { works } = ctx.state;
  const own = ownCrews(ctx, slot);
  const out = crewsOut(ctx, slot);
  const named = rowOf(works, slot, COL_TRADES) === 1;
  const crews: CrewAnswer[] = [];
  for (let c = 0; c < own + rowOf(works, slot, COL_EXTRA); c++) {
    const seasonal = c >= own;
    crews.push({
      trade: seasonal ? null : tradeOf(rowOf(works, slot, COL_TRADE + c)), named: seasonal || !named ? null : tradeOf(rowOf(works, slot, COL_ORDER + c)),
      learning: seasonal ? 0 : rowOf(works, slot, COL_LEARN + c), seasonal, ready: crewReady(ctx, slot, c), out: ((out >> c) & 1) === 1,
    });
  }
  return { crews, crewSize: (ctx.content.works as WorksDef).crewSize, tradesNamed: named, fieldsFirst: rowOf(works, slot, COL_FIELDS_LAST) === 0, site: openSite(ctx) };
}

/** What the lodges of the town have for a stage: crews that can work on it today, or why there is none. */
function crewsFor(ctx: SimContext, stage: StageDef): { readonly crews: number; readonly hold: SiteHold | null } {
  const { buildings: b, works } = ctx.state;
  let [crews, lodges, learning, other] = [0, 0, false, false];
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || b.ruin[i] === RUIN_RUBBLE || kindOf(ctx.content, b, i).role !== "lodge" || !hasRoadAccess(ctx, i) || isSwitchedOff(ctx, i)) continue;
    lodges++;
    const own = ownCrews(ctx, i);
    for (let c = 0; c < own + rowOf(works, i, COL_EXTRA); c++) {
      if (!crewReady(ctx, i, c)) continue;
      if (knowsTrade(ctx, i, c, stage)) crews++;
      else if (c < own && rowOf(works, i, COL_LEARN + c) > 0) learning = true;
      else other = true;
    }
  }
  if (crews > 0) return { crews, hold: null };
  const hold: SiteHold = lodges === 0 ? "noLodge" : learning ? "learning" : other ? "otherTrade" : fieldsCall(ctx) ? "atFields" : "noHands";
  return { crews, hold };
}

/** The first material of a stage the site still lacks, as a good; -1 for none. */
function lacks(ctx: SimContext, slot: number, stage: StageDef): number {
  return stage.materials.find(({ good, units }) => unitsHeld(ctx, slot, good) < units)?.good ?? -1;
}

/** Why no crew can bring a block: nobody keeps them, or nobody has one; null when one lies ready or is on the way. */
function blockHold(ctx: SimContext, slot: number, good: number): SiteHold | null {
  const { buildings: b } = ctx.state;
  let yards = 0;
  let held = underWayTo(ctx, slot, good);
  for (let i = 0; i < b.highWater; i++) {
    if (b.alive[i] !== 1 || kindOf(ctx.content, b, i).storage?.accepts.includes("block") !== true || !isWorking(ctx, i)) continue;
    yards++;
    held += unitsHeld(ctx, i, good);
  }
  return held > 0 ? null : yards === 0 ? "noYard" : "noBlock";
}

function siteAnswer(ctx: SimContext, slot: number, stages: readonly StageDef[]): SiteAnswer {
  const { works } = ctx.state;
  const at = rowOf(works, slot, COL_STAGE);
  const labour = rowOf(works, slot, COL_LABOUR);
  const answer = {
    stages: stages.map((stage, i): SiteStage => ({
      trade: stage.trade, labour: stage.labour, labourDone: i < at ? stage.labour : i === at ? labour : 0,
      percent: i < at ? 100 : i === at ? stagePercent(ctx, slot, stage) : 0,
      materials: stage.materials.map(({ good, units }) => {
        const held = i < at ? units : i === at ? unitsHeld(ctx, slot, good) : 0;
        return { good, needed: units, held: held > units ? units : held, underWay: i === at ? underWayTo(ctx, slot, good) : 0 };
      }),
    })),
    stage: at, complete: siteComplete(ctx.state, ctx.content, slot), paused: rowOf(works, slot, COL_PAUSED) === 1,
  };
  const stage = stageOf(ctx, slot);
  if (stage === null) return { ...answer, behind: null, hold: null, waitsFor: -1, crews: 0, daysLeft: -1 };
  const missing = lacks(ctx, slot, stage);
  const outOfMaterial = missing >= 0 && labour >= labourAllowed(ctx, slot, stage);
  const byCrews = ctx.content.goods[missing]?.category === "block";
  const { crews, hold: noCrew } = crewsFor(ctx, stage);
  const hold = ((): SiteHold | null => {
    if (answer.paused) return "paused";
    if (!hasRoadAccess(ctx, slot)) return "noRoad";
    if (openSite(ctx) !== slot) return "otherSite";
    if (outOfMaterial && !byCrews) return "noMaterial";
    if (noCrew !== null) return noCrew;
    return outOfMaterial ? blockHold(ctx, slot, missing) : null;
  })();
  const { shiftDays, wayDays } = ctx.content.works as WorksDef;
  const work = (stage.labour - labour) * (shiftDays + wayDays);
  return {
    ...answer, behind: outOfMaterial ? "material" : "labour", hold, waitsFor: hold === "noMaterial" || hold === "noYard" || hold === "noBlock" ? missing : -1,
    crews, daysLeft: hold !== null || crews === 0 ? -1 : ((work + crews - 1) / crews) | 0,
  };
}

export function worksView(ctx: SimContext): WorksView {
  const { content } = ctx;
  const kindAt = (slot: number): ReturnType<typeof kindOf> | null => {
    const b = ctx.state.buildings;
    return ctx.state.works.on === 0 || slot < 0 || slot >= b.highWater || b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE ? null : kindOf(content, b, slot);
  };
  return {
    get on() { return ctx.state.works.on === 1; },
    crop(slot) {
      if ((kindAt(slot)?.plot ?? null) === null) return null;
      const now = (ctx.state.buildings.cropPlusOne[slot] as number) - 1;
      const next = rowOf(ctx.state.works, slot, COL_NEXT_CROP);
      return { choices: cropsFor(ctx, slot), now, next: next === 0 ? now : next - 1 };
    },
    reserve(slot) {
      const storage = kindAt(slot)?.storage;
      if (storage?.reserve === undefined) return null;
      const food = foodIn(ctx, slot);
      return { units: rowOf(ctx.state.works, slot, COL_RESERVE), most: storage.capacity, food, held: food - freeFood(ctx, slot) };
    },
    leaves(slot) {
      const good = kindAt(slot)?.producer?.leaves?.good;
      return good === undefined ? null : { good, units: leftBy(ctx, slot), stored: inStores(ctx, good) };
    },
    reserves() {
      if (!hasReserves(ctx)) return null;
      let [units, filled] = [0, 0];
      for (let i = 0; i < ctx.state.buildings.highWater; i++) {
        if (kindAt(i)?.storage?.reserve === undefined) continue;
        const kept = rowOf(ctx.state.works, i, COL_RESERVE);
        const food = foodIn(ctx, i);
        units += kept;
        filled += food < kept ? food : kept;
      }
      return { open: ctx.state.works.reservesOpen !== 0, units, filled };
    },
    get fieldsFirst() { return hasSpread(ctx) ? ctx.state.works.fieldsFirst === 1 : null; },
    spread(slot) {
      if (kindAt(slot) === null) return null;
      const rule = spreadOf(ctx, slot);
      if (rule === null) return null;
      const b = ctx.state.buildings;
      const dry = dryTiles(ctx, slot);
      const units = rowOf(ctx.state.works, slot, COL_DOSES);
      const { monthIndex } = dateAtTickInto(content.calendar, ctx.state.tick, { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 });
      return {
        on: wantsSilt(ctx, slot), ownWord: rowOf(ctx.state.works, slot, COL_SILT) !== 0,
        tiles: (b.w[slot] as number) * (b.h[slot] as number), dry, done: (units / rule.unitsPerTile) | 0,
        needs: dry * rule.unitsPerTile, spread: units, coming: underWayTo(ctx, slot, rule.good),
        season: rule.months.includes(monthIndex) ? "now" : rule.months.every((month) => month < monthIndex) ? "over" : "before",
        good: rule.good, gainPermille: ((rule.fertility * 1000) / content.flood.fertilityCap) | 0,
      };
    },
    gathering(slot) {
      const producer = kindAt(slot)?.producer ?? null;
      const gathers = producer?.gathers ?? null;
      if (producer === null || gathers === null) return null;
      const gathered = rowOf(ctx.state.works, slot, COL_GATHERED);
      const byStrength = content.flood.strengths.map((_, strength) => siltUnits(ctx, slot, gathers, strength));
      const left = (byStrength[ctx.state.floodStrength] ?? 0) - gathered;
      return { gathered, left: left > 0 ? left : 0, inSeason: inSeason(ctx, producer), spent: rowOf(ctx.state.works, slot, COL_SPENT) === 1, byStrength };
    },
    otherRecipe(slot) {
      const recipes = kindAt(slot)?.producer?.recipes ?? [];
      const now = ctx.state.buildings.state[slot] as number;
      return recipes.findIndex((recipe, i) => i !== now && recipe.inputs.every(({ good, units }) => unitsHeld(ctx, slot, good) >= units || unitsInStores(ctx, good) > 0));
    },
    lodge: (slot) => (kindAt(slot)?.role === "lodge" ? lodgeAnswer(ctx, slot) : null),
    site(slot) {
      const monument = kindAt(slot)?.monument ?? null;
      return monument === null ? null : siteAnswer(ctx, slot, monument.stages);
    },
  };
}
