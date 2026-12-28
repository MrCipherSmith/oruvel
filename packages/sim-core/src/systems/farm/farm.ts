// Flood plots (PRD 7.3; FR-FARM-01, 02, 03, 07).
//
// A plot is one building whose footprint is the rectangle the player drew. "farm.grow"
// looks at every plot once a day, staggered by building slot:
//
//  - IDLE. Nothing grows. On a day of the plot's growing season on which none of its tiles
//    is under water, the plot is SOWN.
//  - SOWN. On each day of the growing season the plot's work goes up by the number of field
//    hands it has that day. On the first day it is looked at in its harvest month the crop is
//    cut once:
//        yield = yieldPerTile x (sum of the tiles' fertility / fertilityCap)
//                             x (work / (hands needed x days of the growing season)),
//    rounded down in one division, which is tiles x base yield x average fertility x share
//    of the season's days staffed. The harvest lies on the plot (its stock), every tile
//    loses `harvestSpendPercent` of its fertility, and the plot is CUT.
//  - CUT. The harvest waits for the carters (systems/goods/cartage.ts). When the stock is
//    empty and every carter is home, the plot is IDLE again and its hands are free. If
//    carting is not done when the season of the harvest month ends (no store had room, or
//    no road led to one), the plot goes IDLE all the same and its field hands are free
//    (FR-FARM-03): what is left stays on the plot and nothing is lost. An IDLE plot that
//    still holds a crop asks for carters, one per load, as soon as a store could take it,
//    and they bring it in then; it does not wait for the next harvest. While the plot is
//    under water it asks for nobody and the crop is kept (the rule is written out in
//    systems/goods/cartage.ts).
//
// The field hands hold their job from sowing until the harvest is carted away (FR-FARM-03):
// a plot needs workers while it is SOWN or CUT (systems/city/rules.ts).
//
// `plotForecast` answers the inspector's question (FR-FARM-07): the expected yield of this
// year and the three factors behind it. The yield is what the rules will most likely give
// with the town as it stands: a sown plot counts the work done and, for the days to come,
// the hands it has today; a plot that lies idle counts the hands the town's workers would
// leave it today (`handsForIdlePlot`), not a full crew (a panel that promised 137 units and
// "staffing 96%" in a town of nobody: browser round 1, efficiency player D-3). What a full
// crew would give is named apart (`expectedFullCrew`), so that the two together are the
// range the player can plan in.
import type { BuildingKindDef, ContentDb, CropDef, PlotDef } from "@rc/content";
import { idOfSlot } from "../../entities/stores";
import { wideRowSum } from "../../entities/tables";
import { dateAtTickInto, monthsPerYear } from "../../kernel/calendar";
import type { CalendarDate } from "../../kernel/calendar";
import { mulDiv } from "../../kernel/fixed";
import type { SystemDef } from "../../kernel/scheduler";
import type { SimContext } from "../../kernel/state";
import { handsForIdlePlot } from "../city/labour";
import { PLOT_CUT, PLOT_IDLE, PLOT_SOWN, footprintUnderWater, kindOf, staffOf, workersNeeded } from "../city/rules";
import { BOOK_MADE, enter } from "../goods/book";
import { ANNAL_HARVEST_CUT, tally } from "../mission/annals";
import { boonNow, tollNow } from "../keepers/boons";
import { COL_GREW, COL_HANDS, COL_NEXT_CROP, rowOf, setRow } from "../works/works-state";
import { GIFT_HARVEST, giftNow } from "../mission/guest-state";

const date: CalendarDate = { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 };

/** Days of a season. */
export function seasonDays(content: ContentDb, season: number): number {
  return (content.calendar.seasons[season]?.monthCount ?? 0) * content.calendar.daysPerMonth;
}

/** Days of the growing season that are still to come after the day of `today`, itself included; 0 outside the season. */
function seasonDaysLeft(content: ContentDb, season: number, today: CalendarDate): number {
  if (today.seasonIndex !== season) return 0;
  const calendar = content.calendar;
  let firstMonth = 0;
  for (let s = 0; s < season; s++) firstMonth += calendar.seasons[s]?.monthCount ?? 0;
  const dayOfSeason = (today.monthIndex - firstMonth) * calendar.daysPerMonth + today.dayIndex;
  return seasonDays(content, season) - dayOfSeason;
}

/** Index of the season a month lies in. */
function seasonOfMonth(content: ContentDb, month: number): number {
  const seasons = content.calendar.seasons;
  let first = 0;
  for (let s = 0; s < seasons.length; s++) {
    first += seasons[s]?.monthCount ?? 0;
    if (month < first) return s;
  }
  return seasons.length - 1;
}

function cropOf(plot: PlotDef, good: number): CropDef | null {
  for (let i = 0; i < plot.crops.length; i++) {
    const crop = plot.crops[i] as CropDef;
    if (crop.good === good) return crop;
  }
  return null;
}

/** Sum of the fertility of a plot's tiles. */
function fertilitySum(ctx: SimContext, slot: number): number {
  const b = ctx.state.buildings;
  const grid = ctx.state.grid;
  const fertility = grid.layers.fertility;
  const x = b.x[slot] as number;
  const y = b.y[slot] as number;
  let sum = 0;
  for (let ty = y; ty < y + (b.h[slot] as number); ty++) {
    for (let tx = x; tx < x + (b.w[slot] as number); tx++) sum += fertility[ty * grid.width + tx] as number;
  }
  return sum;
}

/**
 * The yield formula in one exact division: units = yieldPerTile x fertility sum x work / (cap x hands x days). The advice of
 * guests from far (systems/mission/guests.ts) and the boon of a Keeper (systems/keepers/boons.ts) add their
 * share of that, together and rounded down as well.
 */
function yieldUnits(ctx: SimContext, yieldPerTile: number, fertility: number, cap: number, work: number, hands: number, days: number): number {
  if (cap <= 0 || hands <= 0 || days <= 0) return 0;
  const units = mulDiv(yieldPerTile * fertility, work, cap * hands * days);
  return units + mulDiv(units, giftNow(ctx.state.guests, GIFT_HARVEST, ctx.state.tick) + boonNow(ctx, "harvest") - tollNow(ctx, "harvest"), 100);
}

function fertilityCap(content: ContentDb): number {
  return (content as { readonly flood?: { readonly fertilityCap?: number } | null }).flood?.fertilityCap ?? 255;
}

function growPlot(ctx: SimContext, slot: number, plot: PlotDef, today: CalendarDate): void {
  const state = ctx.state;
  const b = state.buildings;
  const content = ctx.content;
  const id = idOfSlot(b, slot);
  let plotState = b.state[slot] as number;
  if (plotState === PLOT_CUT) {
    const carted = wideRowSum(state.stock, slot) === 0 && b.walkersOut[slot] === 0;
    if (carted || (b.walkersOut[slot] === 0 && today.seasonIndex !== seasonOfMonth(content, plot.harvestMonth))) {
      setRow(state.works, slot, COL_HANDS, staffOf(ctx, slot));
      b.state[slot] = PLOT_IDLE;
      b.work[slot] = 0;
      plotState = PLOT_IDLE;
      ctx.events.push({ kind: "plotChanged", id, state: PLOT_IDLE });
    } else {
      return;
    }
  }
  if (plotState === PLOT_IDLE) {
    if (today.seasonIndex !== plot.growSeason || today.monthIndex === plot.harvestMonth || footprintUnderWater(state, slot)) return;
    if ((b.cropPlusOne[slot] as number) === 0) return;
    // The steward's choice counts from this sowing on (systems/works/orders.ts), and the hands are needed here again.
    const chosen = rowOf(state.works, slot, COL_NEXT_CROP);
    if (chosen !== 0) b.cropPlusOne[slot] = chosen;
    setRow(state.works, slot, COL_NEXT_CROP, 0);
    setRow(state.works, slot, COL_HANDS, 0);
    b.state[slot] = PLOT_SOWN;
    b.work[slot] = 0;
    plotState = PLOT_SOWN;
    ctx.events.push({ kind: "plotChanged", id, state: PLOT_SOWN });
  }
  // SOWN.
  if (today.monthIndex === plot.harvestMonth) {
    const good = (b.cropPlusOne[slot] as number) - 1;
    const crop = cropOf(plot, good);
    const w = b.w[slot] as number;
    const h = b.h[slot] as number;
    const hands = workersNeeded(kindOf(content, b, slot), w, h, PLOT_SOWN);
    const units = crop === null ? 0
      : yieldUnits(ctx, crop.yieldPerTile, fertilitySum(ctx, slot), fertilityCap(content), b.work[slot] as number, hands, seasonDays(content, plot.growSeason));
    // The harvest spends fertility.
    const grid = state.grid;
    const fertility = grid.layers.fertility;
    const keep = 100 - plot.harvestSpendPercent;
    const x = b.x[slot] as number;
    const y = b.y[slot] as number;
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        const t = ty * grid.width + tx;
        fertility[t] = (((fertility[t] as number) * keep) / 100) | 0;
      }
    }
    b.work[slot] = 0;
    setRow(state.works, slot, COL_GREW, good + 1);
    const hadHands = staffOf(ctx, slot);
    if (units > 0 && good >= 0) {
      const cell = slot * state.stock.width + good;
      const held = (state.stock.data[cell] as number) + units;
      state.stock.data[cell] = held > 0xffff ? 0xffff : held;
      enter(ctx, BOOK_MADE, good, units);
      b.state[slot] = PLOT_CUT;
    } else {
      b.state[slot] = PLOT_IDLE;
      setRow(state.works, slot, COL_HANDS, hadHands);
    }
    if (ctx.content.goods[good]?.category === "food") tally(ctx.state, ANNAL_HARVEST_CUT, units);
    ctx.events.push({ kind: "plotHarvested", id, good, amount: units });
    ctx.events.push({ kind: "plotChanged", id, state: b.state[slot] as number });
    return;
  }
  if (today.seasonIndex === plot.growSeason) {
    const work = (b.work[slot] as number) + staffOf(ctx, slot);
    b.work[slot] = work > 0xffff ? 0xffff : work;
  }
}

function growPlots(ctx: SimContext, phase: number, period: number): void {
  const b = ctx.state.buildings;
  let dated = false;
  for (let i = phase; i < b.highWater; i += period) {
    if (b.alive[i] !== 1) continue;
    const plot = kindOf(ctx.content, b, i).plot;
    if (plot === null) continue;
    if (!dated) {
      dateAtTickInto(ctx.content.calendar, ctx.state.tick, date);
      dated = true;
    }
    growPlot(ctx, i, plot, date);
  }
}

export const farmGrowSystem: SystemDef<SimContext> = { id: "farm.grow", cadence: "daily", staggered: true, run: growPlots };

/** The inspector's answer for a plot (FR-FARM-07). Shares are in thousandths. */
export interface PlotForecast {
  /** PLOT_IDLE (0), PLOT_SOWN (1) or PLOT_CUT (2). */
  readonly state: number;
  readonly tiles: number;
  /** Index into ContentDb.goods of the crop, or -1. */
  readonly good: number;
  /** Units the plot would give at full fertility and staffing: tiles x base yield. */
  readonly fullYield: number;
  /** Factor 1: the tiles' average fertility as a share of the cap. */
  readonly fertilityPermille: number;
  /**
   * Factor 2: the share of the growing season's days the plot is staffed, counting the work
   * done so far and, for the days still to come, the hands it has today.
   */
  readonly staffingPermille: number;
  /** Factor 3: the share of the plot's tiles this year's flood covers at its peak. It explains the fertility; it is not multiplied in again. */
  readonly floodReachPermille: number;
  /** Expected harvest of this year in units: full yield x fertility x staffing. After the cut: what still lies on the plot. */
  readonly expected: number;
  /** Residents that harvest feeds for a year. */
  readonly feedsResidents: number;
  /** Hands the plot needs while it is sown; and the hands it has now, or, while it lies idle, the hands the town would leave it today. */
  readonly handsNeeded: number;
  readonly hands: number;
  /** What the plot would give with a full crew on every day that is still to come; equals `expected` when it has one, and for a cut plot. */
  readonly expectedFullCrew: number;
}

export function plotForecast(ctx: SimContext, slot: number): PlotForecast | null {
  const state = ctx.state;
  const b = state.buildings;
  const content = ctx.content;
  if (slot < 0 || slot >= b.highWater || b.alive[slot] !== 1) return null;
  const kind = kindOf(content, b, slot);
  const plot = kind.plot;
  if (plot === null) return null;
  const w = b.w[slot] as number;
  const h = b.h[slot] as number;
  const tiles = w * h;
  const good = (b.cropPlusOne[slot] as number) - 1;
  const crop = cropOf(plot, good);
  const perTile = crop === null ? 0 : crop.yieldPerTile;
  const cap = fertilityCap(content);
  const fertility = fertilitySum(ctx, slot);
  const handsNeeded = workersNeeded(kind, w, h, PLOT_SOWN);
  const plotState = b.state[slot] as number;
  // A plot not yet sown has no hands yet: the forecast counts on what the town could give it today.
  const hands = plotState === PLOT_IDLE ? handsForIdlePlot(ctx, slot) : staffOf(ctx, slot);
  const days = seasonDays(content, plot.growSeason);
  const today = dateAtTickInto(content.calendar, state.tick, { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 });
  // Before the growing season the whole season is still to come.
  let firstMonth = 0;
  for (let s = 0; s < plot.growSeason; s++) firstMonth += content.calendar.seasons[s]?.monthCount ?? 0;
  const left = today.seasonIndex === plot.growSeason ? seasonDaysLeft(content, plot.growSeason, today) : today.monthIndex < firstMonth ? days : 0;
  const done = plotState === PLOT_SOWN ? (b.work[slot] as number) : 0;
  const work = done + hands * left;
  const fullWork = handsNeeded * days;
  const cappedWork = work > fullWork ? fullWork : work;
  const mostWork = done + handsNeeded * left > fullWork ? fullWork : done + handsNeeded * left;
  // Flood reach: tiles at or below this year's peak level.
  let reached = 0;
  const rules = ctx.derived.flood;
  if (rules !== null) {
    const peak = rules.lowWaterLevel + (rules.params.strengths[state.floodStrength]?.peakLevelSteps ?? 0);
    const grid = state.grid;
    const x = b.x[slot] as number;
    const y = b.y[slot] as number;
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) {
        const t = ty * grid.width + tx;
        if (rules.floodable[grid.layers.terrain[t] as number] === 1 && (grid.layers.height[t] as number) <= peak) reached++;
      }
    }
  }
  const expected = plotState === PLOT_CUT ? wideRowSum(state.stock, slot) : yieldUnits(ctx, perTile, fertility, cap, cappedWork, handsNeeded, days);
  return {
    state: plotState,
    tiles,
    good,
    fullYield: tiles * perTile,
    fertilityPermille: cap <= 0 ? 0 : mulDiv(fertility, 1000, tiles * cap),
    staffingPermille: fullWork <= 0 ? 0 : mulDiv(cappedWork, 1000, fullWork),
    floodReachPermille: mulDiv(reached, 1000, tiles),
    expected,
    feedsResidents: ((expected * content.housing.foodResidentsPerUnitMonth) / monthsPerYear(content.calendar)) | 0,
    handsNeeded,
    hands,
    expectedFullCrew: plotState === PLOT_CUT ? expected : yieldUnits(ctx, perTile, fertility, cap, mostWork, handsNeeded, days),
  };
}

/**
 * What a plot marked out on a rectangle of ground TODAY would give, asked by the plot tool
 * before the player pays (FR-FARM-07; browser round 2, first-time player D-1: nine plots
 * were paid for on ground whose harvest the rules could have told beforehand). The same
 * formula as the harvest's and the forecast's, with a full crew on every day that counts.
 */
export interface PlotGroundAnswer {
  readonly tiles: number;
  /** Index into ContentDb.goods of the crop a new plot of the kind sows, or -1. */
  readonly good: number;
  /** The ground's average fertility now as a share of the cap, in thousandths. */
  readonly fertilityPermille: number;
  /** Units at this year's harvest with a full crew from today on; 0 when no day of this year's growing season is left. */
  readonly thisYear: number;
  /** Units of a whole growing season with a full crew at the fertility the ground has today. */
  readonly fullSeason: number;
}

export function plotGround(ctx: SimContext, kind: BuildingKindDef, x: number, y: number, w: number, h: number): PlotGroundAnswer | null {
  const plot = kind.plot;
  const content = ctx.content;
  const grid = ctx.state.grid;
  if (plot === null || w <= 0 || h <= 0 || x < 0 || y < 0 || x + w > grid.width || y + h > grid.height) return null;
  const crop = (plot.crops[0] as CropDef | undefined) ?? null;
  const tiles = w * h;
  const cap = fertilityCap(content);
  let fertility = 0;
  for (let ty = y; ty < y + h; ty++) {
    for (let tx = x; tx < x + w; tx++) fertility += grid.layers.fertility[ty * grid.width + tx] as number;
  }
  const hands = workersNeeded(kind, w, h, PLOT_SOWN);
  const days = seasonDays(content, plot.growSeason);
  const today = dateAtTickInto(content.calendar, ctx.state.tick, { yearIndex: 0, monthIndex: 0, seasonIndex: 0, dayIndex: 0, dayOfYear: 0, tickOfDay: 0 });
  let firstMonth = 0;
  for (let s = 0; s < plot.growSeason; s++) firstMonth += content.calendar.seasons[s]?.monthCount ?? 0;
  // Before the growing season the whole of it is still to come; in the harvest month and after it, none.
  const left = today.monthIndex >= plot.harvestMonth ? 0
    : today.seasonIndex === plot.growSeason ? seasonDaysLeft(content, plot.growSeason, today) : today.monthIndex < firstMonth ? days : 0;
  const perTile = crop === null ? 0 : crop.yieldPerTile;
  return {
    tiles,
    good: crop === null ? -1 : crop.good,
    fertilityPermille: cap <= 0 ? 0 : mulDiv(fertility, 1000, tiles * cap),
    thisYear: yieldUnits(ctx, perTile, fertility, cap, hands * left, hands, days),
    fullSeason: yieldUnits(ctx, perTile, fertility, cap, hands * days, hands, days),
  };
}
