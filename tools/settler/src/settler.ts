// The scripted settler (roadmap M1-45): a fixed list of placement heuristics that plays a
// mission through the public API alone. Once a game day it looks at the view and goes down
// its rules in order; the first rule that wants something and finds a legal place for it
// gives one command, and the list starts again, up to the plan's commands per day. What it
// knows: the view, the content tables (what anything costs and needs, as the build menu
// shows) and the mission's flood weights. What it never sees: the state behind the view.
//
// Its own choices come from its own seeded stream, never from the simulation's.
import type { ContentDb, MissionSpec } from "@rc/content";
import { stageRng } from "@rc/map-tools";
import type { Rng } from "@rc/map-tools";
import { RUIN_RUBBLE, roadDragPath } from "@rc/sim-core";
import type { Command, SimView } from "@rc/sim-core";
import { plotsBesides, worksOrder } from "./greatWorks";
import { civicSpan, distanceTo, lotStrips, overlaps, parentStreet, rankSites, streetPaths } from "./layout";
import type { Ground, Rect, Site } from "./layout";
import { marketOrder } from "./market";
import { edgeRows } from "./plan";
import type { SettlerPlan } from "./plan";
import { dealOfToday } from "./trade";

/** What the settler plays through: the view of the running city, and a way to give one command now. */
export interface SettlerPort {
  readonly view: SimView;
  /** Applies a command at once, as a paused shell does. Null when accepted, else the reason. */
  give(command: Command): string | null;
}

export interface Decision {
  readonly tick: number;
  readonly rule: string;
  /** The command given, or null when the rule wanted something and could not have it. */
  readonly command: Command | null;
  /** What the view answered for the place chosen (null: legal), or why the rule found none. */
  readonly verdict: string | null;
  /** What the simulation answered when the command was applied; null when accepted or not given. */
  readonly applied: string | null;
  /** Rings in the purse before the decision. */
  readonly funds: number;
}

/** A rule's answer: nothing wanted, something wanted but blocked, or a command the view calls legal. */
type Wish = { readonly want: false } | { readonly want: true; readonly command: Command | null; readonly blocked: string };
const NOTHING: Wish = { want: false };
const blocked = (why: string): Wish => ({ want: true, command: null, blocked: why });
const order = (command: Command): Wish => ({ want: true, command, blocked: "" });

interface Rule { readonly name: string; wish(view: SimView): Wish }

export interface Settler {
  readonly plan: SettlerPlan;
  /** The site chosen, or null before the first decision. */
  readonly site: Site | null;
  readonly log: readonly Decision[];
  /** Places the view refused, by reason: a place counts once per kind and reason, however often it is tried. */
  readonly refusals: ReadonlyMap<string, number>;
  /** One decision step. */
  decide(port: SettlerPort): void;
}

function indexOf(table: readonly { readonly id: string }[], id: string): number {
  const index = table.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error(`settler plan names "${id}", which the content does not have`);
  return index;
}

/** What the settler needs to know of the town it has built, counted from the view. */
interface Town {
  readonly slots: ReadonlyMap<number, readonly number[]>;
  /** Jobs once every plot is sown, whatever the season. */
  readonly fullJobs: number;
  /** Jobs without the plots: field hands work a part of the year only. */
  readonly steadyJobs: number;
  /** Of these, the hands of pits, camps and workshops: they may rest while the fields need everybody. */
  readonly makerJobs: number;
}

/** What working for a question changes in the plan (decision D_council_question). */
interface Pursuit {
  /** Plots beyond what the residents need, and beyond the plan's most. */
  readonly plots: number;
  /** No new lots while this holds. */
  readonly holdLots: boolean;
  /** No new stall while this holds. */
  readonly holdStalls: boolean;
  /** Free places wanted, in place of the plan's, and lots beyond the plan's most. */
  readonly vacancyBelow: number;
  readonly lots: number;
  readonly posts: number;
  readonly stalls: number;
}
const PLAY_ON: Pursuit = { stalls: 0, plots: 0, holdLots: false, holdStalls: false, vacancyBelow: 0, lots: 0, posts: 0 };

/** What a steward who weighs a question wants to see first, and keeps to while it runs: months of food beyond its end, one part in this many of the grain, the price of this many lots. */
const SPARE_MONTHS = 3;
const SPARE_SHARE = 3;
const SPARE_LOTS = 8;

/** Days a spree lasts, and the longest path it lays in one go. */
const SPREE_DAYS = 2;
const WASTE_PATH = 32;
/** What a town on a spree keeps back and how many lots it stops at: nothing, and never. */
const SPEND_ALL = -100000;
/** Columns from the first house lot on that are left to buildings by the river, in a town of great works. */
const SHORE_COLUMNS = 5;
const SPREE_LOTS = 1000;
/** What a house that no walker of the kind serves weighs against a tile of distance when a second one is placed. */
const UNSERVED_WEIGHT = 6;
/** Fewest units the settler sends off at once towards the yearly order. */
const ORDER_LOAD = 8;
/** Months in a row without the full wages or without a hall and in debt, after which the settler calls the town behind. */
const BEHIND_MONTHS = 3;
/** Rings from which a town that could not pay its hands is played as before. */
const RESCUED_FUNDS = 150;

/**
 * The view between two commands, when nothing changes: what it sums up over the whole town is
 * asked for each place the settler looks at, and is summed once.
 */
function standing(view: SimView): SimView {
  const once = <T>(ask: () => T): (() => T) => {
    let kept: { readonly answer: T } | null = null;
    return () => (kept ??= { answer: ask() }).answer;
  };
  return Object.create(view, { city: { value: once(() => view.city()) }, treasury: { value: once(() => view.treasury()) } }) as SimView;
}

export function createSettler(content: ContentDb, mission: MissionSpec, plan: SettlerPlan, seed: number): Settler {
  const kinds = {
    house: indexOf(content.buildings, plan.house), well: indexOf(content.buildings, plan.well),
    granary: indexOf(content.buildings, plan.granary), stall: indexOf(content.buildings, plan.stall),
    post: indexOf(content.buildings, plan.post), plot: indexOf(content.buildings, plan.plot),
  };
  indexOf(content.roads, plan.road);
  const purse = plan.purse === undefined ? null : { ...plan.purse, hallKind: indexOf(content.buildings, plan.purse.hall), reckonerKind: indexOf(content.buildings, plan.purse.reckoner) };
  const chains = (plan.chains ?? []).map((entry) => ({ ...entry, kind: indexOf(content.buildings, entry.building) }));
  const sectorPlan = plan.sectors === undefined ? null : {
    good: indexOf(content.goods, plan.sectors.whileHeld.good), atLeast: plan.sectors.whileHeld.atLeast, first: plan.sectors.first.map((id) => indexOf(content.labour.sectors, id)),
    short: plan.sectors.whenShort.map((id) => indexOf(content.labour.sectors, id)),
  };
  const fine = plan.streetsOfTheBest === undefined ? null : { ...plan.streetsOfTheBest, gardenKind: indexOf(content.buildings, plan.streetsOfTheBest.garden), pavedKind: indexOf(content.roads, plan.streetsOfTheBest.paved) };
  /** Where a building with a site rule goes, once the way to it is laid. */
  const chosen = new Map<number, { readonly x: number; readonly y: number }>();
  const kindDef = (index: number): ContentDb["buildings"][number] => content.buildings[index] as ContentDb["buildings"][number];
  const plotDef = kindDef(kinds.plot).plot;
  if (plotDef === null) throw new Error(`settler plan: "${plan.plot}" is not a plot kind`);
  const wellReach = kindDef(kinds.well).water?.radius ?? 0;
  const handsOf = (w: number, h: number): number => Math.ceil((w * h) / plotDef.tilesPerWorker);
  const rng: Rng = stageRng(seed, "settler");
  const log: Decision[] = [];
  const refusals = new Map<string, number>();
  const lastBlocked = new Map<string, string>();

  let site: Site | null = null;
  let sites: Site[] | null = null;
  let ground: Ground | null = null;
  /** Where a well may be dug: it follows from the map's ground, which no rule changes. */
  let groundwater: Uint8Array | null = null;
  /** Rows (offsets) of the streets that exist, in the order they were opened. */
  const open: number[] = [];
  /** Rows given up because the ground takes no street there. */
  const closed = new Set<number>();
  /** The field roads into the plain: the row of each and its last column. */
  const fields: { readonly row: number; readonly end: number; /** First column beyond its plots: the bank of a road on the other side. Absent: the edge of the plain. */ readonly from?: number }[] = [];
  /** The orders for a bridge that are still to be given, the way to it first and the field road behind it last; null before a place is chosen. */
  let crossing: { readonly orders: { readonly road: string; readonly path: readonly number[] }[]; readonly field: { readonly row: number; readonly end: number; readonly from: number } } | null = null;

  /** Places already counted, so that a place tried again every day counts once per reason. */
  const seen = new Set<string>();
  /** Notes a refusal of the view for a kind at a tile and passes the answer on. */
  const noted = (reason: string | null, what: string, x: number, y: number): string | null => {
    if (reason === null) return null;
    const key = `${what} ${String(x)} ${String(y)} ${reason}`;
    if (!seen.has(key)) {
      seen.add(key);
      refusals.set(reason, (refusals.get(reason) ?? 0) + 1);
    }
    return reason;
  };
  /**
   * Rings the settler does not touch: the plan's reserve and, from the first workshop's day until
   * the hall stands, what those buildings need beside the Council's loan (it lends for no road).
   */
  const kept = (view: SimView): number => {
    if (chains.length > 0 && onSpree(view, "houses")) return SPEND_ALL;
    if (purse?.keepForWorks === undefined || view.treasury()?.hall !== "none") return plan.reserveFunds;
    const from = Math.min(purse.hallAtResidents, ...chains.map((entry) => entry.atResidents));
    return view.city().population >= from ? Math.max(plan.reserveFunds, purse.keepForWorks) : plan.reserveFunds;
  };
  /** True for a town that makes things and began by spending everything: it lives on the Council's loan from the start. */
  const penniless = chains.length > 0 && plan.careless?.spree !== undefined;
  /**
   * A town that is behind: for some months its hands were not paid in full, or, if it began
   * penniless, it ended in debt with people enough for a hall and without one. Until the purse holds rings again the
   * settler takes the Council's loan for the hall and the reckoner, below the purse's floor
   * (decision D_m2_streets_and_crown), gives those two their hands first and raises the tax.
   */
  let behind = false;
  const isBehind = (view: SimView): boolean => {
    const treasury = view.treasury();
    if (treasury === null || purse === null) return false;
    const rows = view.annals().slice(-BEHIND_MONTHS);
    const noHall = treasury.hall === "none";
    if (rows.length === BEHIND_MONTHS && (rows.every((row) => row.wagesUnpaid > 0) || (penniless && noHall && rows.every((row) => row.funds < 0 && row.residents >= purse.hallAtResidents)))) behind = true;
    else if (!noHall && view.funds >= RESCUED_FUNDS) behind = false;
    return behind;
  };
  /** Rings it may spend on a kind the Council lends for: down to the purse's floor, and below it only when the town is behind. */
  const onDebt = (view: SimView, id: string): number => {
    const all = view.spendable(id);
    return isBehind(view) ? all : Math.min(all, view.funds - view.city().debtLimit);
  };
  const affordable = (view: SimView, cost: number): boolean => view.funds - cost >= kept(view);

  function survey(view: SimView): Ground {
    const { width, height, layers } = view.grid;
    const flood = view.flood;
    const reached = new Int32Array(width * height);
    let total = 0;
    for (const weight of mission.floodWeights) total += weight;
    flood.strengths.forEach((_, s) => {
      const reach = flood.reach(s);
      for (let t = 0; t < reach.length; t++) if (reach[t] === 1) reached[t] = (reached[t] as number) + (mission.floodWeights[s] ?? 0) * 1000;
    });
    for (let t = 0; t < reached.length; t++) reached[t] = total === 0 ? 0 : Math.trunc((reached[t] as number) / total);
    const allows = (kind: number, t: number): number => {
      const terrain = layers.terrain[t] as number;
      return content.terrain[terrain]?.buildable === true && (kindDef(kind).placeOn as readonly number[]).includes(terrain) ? 1 : 0;
    };
    const dry = new Uint8Array(width * height);
    const plain = new Uint8Array(width * height);
    for (let t = 0; t < dry.length; t++) {
      dry[t] = allows(kinds.house, t);
      plain[t] = allows(kinds.plot, t);
    }
    // Level ground for a house, asked of the simulation itself. Before the first road the only
    // thing wrong with a good lot is that no road is near it.
    const house = kindDef(kinds.house);
    const lot = new Uint8Array(width * height);
    for (let y = 0; y + house.h <= height; y++) {
      for (let x = 0; x + house.w <= width; x++) {
        if (dry[y * width + x] !== 1) continue;
        const reason = view.canPlaceBuilding(plan.house, x, y);
        if (reason === null || reason === "reject.building.tooFarFromRoad") lot[y * width + x] = 1;
      }
    }
    const watered = new Uint8Array(width * height);
    const wet = groundwater ??= view.groundwater();
    for (let t = 0; t < wet.length; t++) {
      if (wet[t] !== 1 || dry[t] !== 1) continue;
      const wx = t % width;
      const wy = Math.trunc(t / width);
      for (let y = Math.max(0, wy - wellReach); y <= Math.min(height - 1, wy + wellReach); y++) {
        for (let x = Math.max(0, wx - wellReach); x <= Math.min(width - 1, wx + wellReach); x++) watered[y * width + x] = 1;
      }
    }
    return { width, height, dry, plain, lot, watered, reached };
  }

  function count(view: SimView): Town {
    const slots = new Map<number, number[]>();
    let fullJobs = 0;
    let steadyJobs = 0;
    let makerJobs = 0;
    const b = view.buildings;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1) continue;
      const kind = b.kind[i] as number;
      const list = slots.get(kind);
      if (list === undefined) slots.set(kind, [i]); else list.push(i);
      const isPlot = kindDef(kind).plot !== null;
      const steady = isPlot ? 0 : b.workersNeeded(i);
      steadyJobs += steady;
      if (kindDef(kind).producer !== null) makerJobs += steady;
      fullJobs += isPlot ? handsOf(b.w[i] as number, b.h[i] as number) : steady;
    }
    return { slots, fullJobs, steadyJobs, makerJobs };
  }
  const have = (town: Town, kind: number): number => town.slots.get(kind)?.length ?? 0;
  const { second } = plan.plots;
  const secondKind = second === undefined ? -1 : indexOf(content.buildings, second.building);
  const allPlots = (town: Town): number => have(town, kinds.plot) + have(town, secondKind);

  /** Strips of lots along the open streets. */
  const strips = (): Rect[] => (site === null ? [] : open.flatMap((offset) => lotStrips(site as Site, offset, plan.streets.civicColumns)));

  /** The same for every street the town may still open: nothing else is built on that ground or on the streets' own rows. */
  const reserved = (): Rect[] => {
    if (site === null) return [];
    const home = site;
    const depth = plan.plots.moreDepth ?? plan.site.plainDepth;
    const roads = plan.plots.keepRoads === true ? (plan.plots.moreRoads ?? []).flatMap((offset) => [
      { x0: home.edge - depth, y0: home.row + offset, x1: home.edge, y1: home.row + offset },
      { x0: home.edge, y0: home.row + Math.min(0, offset), x1: home.edge, y1: home.row + Math.max(0, offset) },
    ]) : [];
    return roads.concat(plan.streets.offsets.filter((offset) => !closed.has(offset)).flatMap((offset) => {
      const from = home.row + parentStreet(plan.streets.offsets, offset);
      const to = home.row + offset;
      const links = [home.x0, home.x1].map((x) => ({ x0: x, y0: Math.min(from, to), x1: x, y1: Math.max(from, to) }));
      return [...lotStrips(home, offset, plan.streets.civicColumns), { x0: offset === 0 ? home.edge : home.x0, y0: to, x1: home.x1, y1: to }, ...links];
    }));
  };

  /** Tiles a building must keep from every lot, those the town may still draw included: the reach of a stamp that spoils homes, else 0. */
  const clearOf = (kind: number): number => {
    const stamp = kindDef(kind).desirability;
    return stamp !== null && stamp.amount < 0 ? stamp.reach : 0;
  };
  const tooNearHomes = (rect: Rect, clear: number): boolean => {
    if (site === null || clear === 0) return false;
    const home = site;
    const near: Rect = { x0: rect.x0 - clear, y0: rect.y0 - clear, x1: rect.x1 + clear, y1: rect.y1 + clear };
    return plan.streets.offsets.filter((offset) => !closed.has(offset)).some((offset) => lotStrips(home, offset, plan.streets.civicColumns).some((strip) => overlaps(strip, near)));
  };

  /** A wish for a road path, when the view allows it and the purse can bear it down to `keep`. */
  function road(view: SimView, path: readonly number[], keep = kept(view)): Wish {
    const answer = view.canPlaceRoad(plan.road, path);
    if (noted(answer.reason, plan.road, answer.x, answer.y) !== null) return blocked(answer.reason as string);
    if (view.funds - answer.cost < keep) return blocked("settler.reserve");
    return order({ kind: "placeRoad", road: plan.road, path });
  }

  /** Months the food of the whole town (stores, stalls, plots, larders) lasts the people who live there and those the free lots will bring. */
  function monthsOfFood(view: SimView): number {
    const b = view.buildings;
    let fed = 0;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1) continue;
      const each = kindDef(b.kind[i] as number).role === "house" ? 1 : content.housing.foodResidentsPerUnitMonth;
      content.goods.forEach((good, g) => { if (good.category === "food") fed += b.stock(i, g) * each; });
    }
    const city = view.city();
    return fed / Math.max(1, city.population + city.vacancy);
  }

  /** What the question that was taken on asks of the plan today. */
  function pursuit(view: SimView): Pursuit {
    const open = view.mission.question();
    if (open === null || !open.taken || plan.questions === "ignore") return PLAY_ON;
    const months = open.daysLeft / content.calendar.daysPerMonth;
    switch (open.kind) {
      // Two fields more before the sowing, and no new stall that would carry the grain out of the store.
      case "stock": return { ...PLAY_ON, plots: 2, holdStalls: true };
      // Nobody is invited whom the store cannot feed well beyond the question's end, for the harvest is later still; and one more vendor walks.
      case "fed": return { ...PLAY_ON, stalls: 1, holdLots: monthsOfFood(view) < months + SPARE_MONTHS };
      case "growth": return { ...PLAY_ON, vacancyBelow: 2 * plan.lots.vacancyBelow, lots: 8 };
      case "watered": return PLAY_ON;
      case "calm": return { ...PLAY_ON, posts: 1 };
    }
  }

  /** What waits for a word: the guests' offer, on their first day, and the Council's letter on the day it comes. */
  function letter(view: SimView): Wish {
    const guests = view.mission.guests();
    if (plan.guests !== undefined && guests?.stage === "standing" && guests.answered < 0 && guests.choices[plan.guests]?.refused === null) return order({ kind: "answerGuests", choice: plan.guests });
    if (plan.raise === true && view.families()?.stage === "open") return order({ kind: "raiseFamilies" });
    if (plan.questions === undefined && plan.trade === undefined && plan.raise === undefined) return NOTHING;
    if (view.mission.canContinue("stayAndGovern") === null) return order({ kind: "continueMission", choice: "stayAndGovern" });
    if (plan.admit !== undefined && view.mission.canAdmit(plan.admit) === null) return order({ kind: "admitVisitors", from: plan.admit });
    if (plan.questions === undefined) return NOTHING;
    const open = view.mission.question();
    if (open === null || open.taken) return NOTHING;
    if (plan.questionYear !== undefined && plan.questionYear !== view.date().yearIndex + 1) return order({ kind: "answerQuestion", take: false });
    return order({ kind: "answerQuestion", take: plan.questions === "take" || plan.questions === "ignore" || (plan.questions === "weigh" && worthIt(view)) });
  }

  /** The caravan at the granary: the deal of the plan, on every day that has one (trade.ts). */
  function trade(view: SimView): Wish {
    const deal = plan.trade === undefined ? null : dealOfToday(content, view, plan.trade, Math.max(kept(view), plan.tradeKeep ?? 0));
    return deal === null ? NOTHING : order(deal);
  }

  /**
   * Whether a steward who looks at the town first would take the question on: a food question
   * only with bread in hand for longer than it runs, a store of grain only with a good part of
   * it there already, room for more people only with a purse for the lots. The other two ask
   * for what the town needs anyway.
   */
  function worthIt(view: SimView): boolean {
    const open = view.mission.question();
    switch (open?.kind) {
      case "fed": return monthsOfFood(view) >= open.daysLeft / content.calendar.daysPerMonth + SPARE_MONTHS;
      case "stock": return open.current * SPARE_SHARE >= open.target;
      case "growth": return view.funds >= SPARE_LOTS * (content.buildings[kinds.house]?.cost ?? 0);
      default: return open !== null;
    }
  }

  // ---------------------------------------------------------------------------- rules

  /**
   * The steward's order of the sectors. A small town has fewer hands than jobs, and what comes
   * last in the order rests. While the stores and the courts hold enough of the plan's good, the plan's sectors
   * come first and the workshops may rest; when it runs short, the workshops go before the hall.
   */
  function sectors(view: SimView): Wish {
    if (sectorPlan === null) return NOTHING;
    const now = view.labour().sectors.map((row) => row.sector);
    const b = view.buildings;
    let held = 0;
    for (let i = 0; i < b.slots; i++) {
      const role = b.alive[i] === 1 ? kindDef(b.kind[i] as number).role : null;
      // What lies in a workshop does not count: without hands there nobody carries it out.
      if (role === "storage" || role === "vendor") held += b.stock(i, sectorPlan.good);
    }
    const enough = held >= sectorPlan.atLeast || isBehind(view);
    const all = content.labour.sectors.map((_, sector) => sector);
    const first = enough ? sectorPlan.first : sectorPlan.short;
    const wanted = [...first, ...all.filter((sector) => !first.includes(sector))];
    if (wanted.every((sector, k) => now[k] === sector)) return NOTHING;
    return order({ kind: "setSectorOrder", order: wanted.map((sector) => content.labour.sectors[sector]?.id ?? "") });
  }

  /** Crops, limits and recipes of a town with great works. */
  function works(view: SimView): Wish {
    const command = worksOrder(content, view, plan);
    return command === null ? NOTHING : order(command);
  }

  /** Routes, the rules of the goods, and what a neighbour asks for. */
  function market(view: SimView): Wish {
    const command = plan.market === undefined ? null : marketOrder(content, view, plan.market);
    return command === null ? NOTHING : order(command);
  }

  /** The main street, joined to the map's entry by the road the first families see. */
  function spine(view: SimView): Wish {
    if (open.length > 0) return NOTHING;
    ground ??= survey(view);
    const { width } = ground;
    const entryX = view.entryTile < 0 ? 0 : view.entryTile % width;
    const entryY = view.entryTile < 0 ? 0 : Math.trunc(view.entryTile / width);
    if (sites === null) {
      sites = rankSites(ground, entryX, entryY, {
        ...plan.site, streetLength: plan.streets.length, civicColumns: plan.streets.civicColumns, offsets: plan.streets.offsets, lotsWanted: plan.lots.max,
      });
      if (sites.length > 0) {
        // The draw comes first; the others stay in line in case no road reaches it.
        const drawn = rng.int(Math.min(plan.site.pickFromBest, sites.length));
        sites.unshift(...sites.splice(drawn, 1));
      }
    }
    for (const candidate of sites) {
      const street = roadDragPath(candidate.x1, candidate.row, candidate.edge, candidate.row, false);
      const paths = plan.site.roadFromEntry && view.entryTile >= 0
        ? [false, true].map((flip) => [...roadDragPath(entryX, entryY, candidate.x1, candidate.row, flip), ...street.slice(2)])
        : [street];
      for (const path of paths) {
        const wish = road(view, path);
        if (wish.want && wish.command === null) continue;
        site = candidate;
        return wish;
      }
    }
    return blocked("settler.noSite");
  }

  /** The field road: from where the street leaves the plain straight into the plain, as far as the ground allows. */
  function fieldRoad(view: SimView): Wish {
    if (site === null || fields.length > 0) return NOTHING;
    let last = blocked("settler.noFieldRoad");
    if (plan.careless?.fields === "edge") {
      // A path along the edge of the plain, as long each way as the plots need; shorter where the ground refuses it.
      const { height } = view.grid;
      for (let rows = edgeRows(plan); rows >= plan.plots.side; rows -= plan.plots.side) {
        const north = Math.max(0, site.row - rows);
        const south = Math.min(height - 1, site.row + rows);
        last = road(view, roadDragPath(site.edge, north, site.edge, south, false));
        if (last.want && last.command !== null) return last;
      }
      return last;
    }
    // A town with next to nothing lays what it can pay, down to the last ring: without it there is no bread at all.
    const poor = penniless && view.city().population > 0;
    // The path to ground every flood covers is longer: that ground begins some bands into the plain, and the plots need room beside it.
    const deepest = plan.site.plainDepth + (plan.careless?.fields === "sure" ? edgeRows(plan) / 2 : 0);
    for (let depth = deepest; depth >= plan.plots.side; depth--) {
      const end = site.edge - depth;
      if (end < 0) continue;
      last = road(view, roadDragPath(site.edge, site.row, end, site.row, false), poor ? 0 : kept(view));
      if (last.want && last.command !== null) return last;
    }
    return last;
  }

  /** A further field road, this many rows from the main street: down the edge of the plain and into it, as far as the ground allows. */
  function nextField(view: SimView, home: Site, offset: number): Wish {
    let last = blocked("settler.noFieldRoad");
    for (let depth = plan.plots.moreDepth ?? plan.site.plainDepth; depth >= plan.plots.side; depth--) {
      if (home.edge - depth < 0) continue;
      last = road(view, roadDragPath(home.edge, home.row, home.edge - depth, home.row + offset, depth >= Math.abs(offset)));
      if (last.want && (last.command !== null || last.blocked === "settler.reserve" || last.blocked === "reject.funds.short")) return last;
    }
    return last;
  }

  /** Plots that feed everybody who lives here and everybody the free places will bring. */
  function plotsFor(view: SimView): number {
    const city = view.city();
    return Math.max(plan.plots.atStart, Math.ceil(((city.population + city.vacancy) * plan.plots.foodPercent) / (100 * plan.plots.unitsPerPlot)));
  }

  /** Food: a plot beside the field road where the flood comes most often, near the granary. */
  function plots(view: SimView, town: Town): Wish {
    if (site === null || ground === null || fields.length === 0) return NOTHING;
    const built = allPlots(town);
    const plot = second !== undefined && have(town, secondKind) < Math.min(second.most, Math.ceil((built + 1 - second.from) / second.every)) ? second.building : plan.plot;
    const more = pursuit(view).plots + plotsBesides(plan, view.city().population);
    if (built >= plan.plots.max + more) return NOTHING;
    const city = view.city();
    const wanted = plotsFor(view) + more;
    if (built >= wanted) return NOTHING;
    const side = plan.plots.side;
    // A town that makes things and has bread for less than a year sows first and asks who else goes without hands later: the fields get theirs before all others.
    const hungry = chains.length > 0 && monthsOfFood(view) < content.calendar.months.length;
    if (!hungry && built >= plan.plots.atStart && town.fullJobs - town.makerJobs + handsOf(side, side) > city.workforce + plan.labourSlack) return blocked("settler.hands");
    let best: Rect | null = null;
    let bestScore = -Infinity;
    let bestWater = 0;
    let reason = "settler.noPlace";
    const habit = plan.careless?.fields;
    if (habit === "edge") {
      // The green nearest the town, the flood never looked at: beside the path along the
      // plain's edge, the plot nearest the street first, as close to the path as it fits.
      for (let step = 0; step * side < edgeRows(plan) && best === null; step++) {
        for (const y of [site.row - side * (step + 1), site.row + 1 + side * step]) {
          for (let x1 = site.edge - 1; x1 >= site.edge - 3 && best === null; x1--) {
            const rect: Rect = { x0: x1 - side + 1, y0: y, x1, y1: y + side - 1 };
            const answer = view.canPlacePlot(plan.plot, rect.x0, rect.y0, rect.x1, rect.y1);
            if (noted(answer.reason, plan.plot, rect.x0, y) !== null) { reason = answer.reason as string; continue; }
            if (!affordable(view, answer.cost)) { reason = "settler.reserve"; continue; }
            best = rect;
          }
          if (best !== null) break;
        }
      }
      return best === null ? blocked(reason) : order({ kind: "placePlot", building: plan.plot, ...best });
    }
    const shapes = plan.plots.shapes;
    // The Council lends for fields: a town short of bread sows on debt.
    const bears = (cost: number): boolean => affordable(view, cost) || (hungry && cost <= onDebt(view, plot));
    for (const { row, end, from = site.edge } of fields) for (const [w, h] of shapes ?? [[side, side]]) {
      for (let x = from - w; x >= end; x--) {
        for (const y of [row - h, row + 1]) {
          const rect: Rect = { x0: x, y0: y, x1: x + w - 1, y1: y + h - 1 };
          const answer = view.canPlacePlot(plot, rect.x0, rect.y0, rect.x1, rect.y1);
          if (noted(answer.reason, plot, x, y) !== null) { reason = answer.reason as string; continue; }
          if (!bears(answer.cost)) { reason = "settler.reserve"; continue; }
          let water = 0;
          let sure = true;
          for (let ty = rect.y0; ty <= rect.y1; ty++) {
            for (let tx = rect.x0; tx <= rect.x1; tx++) {
              const reached = ground.reached[ty * ground.width + tx] ?? 0;
              water += reached;
              if (reached < 1000) sure = false;
            }
          }
          // Only ground every flood covers, the nearest first: what the plot tool marks as good and the guide asks for.
          if (habit === "sure") {
            if (sure && x - site.edge > bestScore) { bestScore = x - site.edge; best = rect; }
            continue;
          }
          // Whole plots side by side: a gap narrower than a plot is lost ground.
          const gap = shapes === undefined ? (site.edge - x) % side : 0;
          const score = Math.trunc(water / (side * side)) - (site.edge - x) * plan.plots.pointsPerRoadTile - gap * plan.plots.pointsPerRoadTile;
          if (score > bestScore) { bestScore = score; best = rect; bestWater = Math.trunc(water / (w * h)); }
        }
      }
    }
    // The good ground beside the field roads is used up: another road into the plain, where the
    // plan has one. While the hall is not built, poorer ground beside a road that is there will do.
    if ((best === null || (bestWater < (plan.plots.leastWater ?? 0) && view.treasury()?.hall !== "none")) && reason !== "settler.reserve") {
      for (const offset of plan.plots.moreRoads ?? []) {
        if (fields.some((field) => field.row === (site as Site).row + offset)) continue;
        const wish = nextField(view, site, offset);
        if (wish.want && (wish.command !== null || wish.blocked === "settler.reserve" || wish.blocked === "reject.funds.short")) return wish;
      }
    }
    return best === null ? blocked(reason) : order({ kind: "placePlot", building: plot, ...best });
  }

  /**
   * The bridge of the plan: of all narrow places that lie across the rows, the one that the town's roads reach over the fewest new tiles, and of
   * those the one with the most water on the ground behind it. The way to it, the bridge and the road behind it are paid for one after the other,
   * but not begun before the purse can bear all three.
   */
  function bridge(view: SimView): Wish {
    if (plan.bridge === undefined || ground === null || fields.length === 0 || view.city().population < plan.bridge.atResidents) return NOTHING;
    const { road: kind, keeps, depth } = plan.bridge;
    if (crossing === null) {
      const { width, height, layers } = view.grid;
      const maxSpan = content.roads.find(({ id }) => id === kind)?.bridge?.maxSpan ?? 0;
      const maxStep = content.roads.find(({ id }) => id === plan.road)?.maxStep ?? 0;
      const keep = reserved();
      const from = new Int32Array(width * height).fill(-1);
      const steps = new Int32Array(width * height).fill(-1);
      const queue: number[] = [];
      for (let t = 0; t < steps.length; t++) if (layers.road[t] !== 0) { steps[t] = 0; queue.push(t); }
      for (let head = 0; head < queue.length; head++) {
        const t = queue[head] as number;
        const [x, y] = [t % width, Math.trunc(t / width)];
        for (const [nx, ny] of [[x - 1, y], [x, y - 1], [x, y + 1], [x + 1, y]] as const) {
          const to = ny * width + nx;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height || steps[to] !== -1 || (ground.dry[to] !== 1 && ground.plain[to] !== 1) || layers.occupant[to] !== -1) continue;
          if (Math.abs((layers.height[to] as number) - (layers.height[t] as number)) > maxStep || keep.some((strip) => distanceTo(nx, ny, strip) === 0)) continue;
          steps[to] = (steps[t] as number) + 1;
          from[to] = t;
          queue.push(to);
        }
      }
      let best: { readonly orders: { readonly road: string; readonly path: readonly number[] }[]; readonly field: { readonly row: number; readonly end: number; readonly from: number }; readonly cost: number } | null = null;
      let bestScore = Infinity;
      for (let y = 1; y < height - 1; y++) for (let x = depth; x + 2 < width; x++) for (let span = 1; span <= maxSpan && x + span + 1 < width; span++) {
        const near = y * width + x + span + 1;
        // One of this bank and one of the other, with a way from the town to the first.
        if ((steps[near] as number) < 0 || steps[y * width + x] === 0) continue;
        const over = view.canPlaceRoad(kind, roadDragPath(x + span + 1, y, x, y, false));
        if (over.reason !== null && over.reason !== "reject.funds.short") continue;
        const behind = view.canPlaceRoad(plan.road, roadDragPath(x, y, x - depth, y, false));
        if (behind.reason !== null && behind.reason !== "reject.funds.short") continue;
        let water = 0;
        for (let tx = x - depth; tx < x; tx++) for (let ty = Math.max(0, y - plan.plots.side); ty <= Math.min(height - 1, y + plan.plots.side); ty++) water += ground.reached[ty * width + tx] ?? 0;
        const score = (steps[near] as number) * 1000 - Math.trunc(water / (depth * (2 * plan.plots.side + 1)));
        if (score >= bestScore) continue;
        const way: number[] = [];
        for (let t = near; t >= 0; t = from[t] as number) way.unshift(t % width, Math.trunc(t / width));
        const orders = [{ road: plan.road, path: way }, { road: kind, path: roadDragPath(x + span + 1, y, x, y, false) }, { road: plan.road, path: roadDragPath(x, y, x - depth, y, false) }];
        bestScore = score;
        best = { orders: steps[near] === 0 ? orders.slice(1) : orders, field: { row: y, end: x - depth, from: x }, cost: over.cost + behind.cost + (steps[near] as number) * (content.roads.find(({ id }) => id === plan.road)?.cost ?? 0) };
      }
      if (best === null) return blocked("settler.noPlace");
      if (view.funds - best.cost < keeps) return blocked("settler.reserve");
      crossing = best;
    }
    const next = crossing.orders[0];
    if (next === undefined) return NOTHING;
    const answer = view.canPlaceRoad(next.road, next.path);
    return answer.reason !== null ? blocked(answer.reason) : order({ kind: "placeRoad", road: next.road, path: next.path });
  }

  /**
   * Houses beside each street that the walker of a kind does not serve now, by the street's row:
   * the next healer or court goes where most of them are. Only in a town that makes things; a
   * plan without chains places its services by the middle of the town alone.
   */
  function unservedBy(view: SimView, town: Town, kind: number): ReadonlyMap<number, number> {
    const rows = new Map<number, number>();
    const def = kindDef(kind);
    if (chains.length === 0 || site === null || (town.slots.get(kind) ?? []).length === 0) return rows;
    const good = def.vendor !== null && def.service < 0 && sectorPlan !== null ? sectorPlan.good : -1;
    if (def.service < 0 && good < 0) return rows;
    const b = view.buildings;
    for (const slot of town.slots.get(kinds.house) ?? []) {
      if ((b.residents[slot] as number) === 0) continue;
      const served = def.service >= 0 ? b.serviceTicksLeft(slot, def.service) > 0 : (view.house(slot)?.larder.some((entry) => entry.good === good) ?? true);
      if (served) continue;
      const y = (b.y[slot] as number) - site.row;
      const street = open.find((offset) => y === offset - 2 || y === offset + 1);
      if (street !== undefined) rows.set(street, (rows.get(street) ?? 0) + 1);
    }
    return rows;
  }

  /**
   * A job building on the civic strip of a street: it must touch a road, which the view does
   * not insist on, and lies nearest to the middle of the town. Ties are drawn.
   */
  function civic(view: SimView, kind: number, id: string, jobsMatter: boolean, town: Town, farthest = false, spendable = view.funds - kept(view)): Wish {
    if (site === null) return NOTHING;
    const def = kindDef(kind);
    if (view.placementCost(id) > spendable) return blocked("settler.reserve");
    if (jobsMatter && (chains.length > 0 ? town.steadyJobs : town.fullJobs) + def.workers > view.city().workforce + plan.labourSlack) return blocked("settler.hands");
    const { width, height, layers } = view.grid;
    const keep = reserved();
    const [c0, c1] = civicSpan(site, plan.streets.civicColumns);
    // Not beside another of its kind while another street has room: two posts on one spot watch the same houses.
    const peers = (town.slots.get(kind) ?? []).map((slot) => ({ x: view.buildings.x[slot] as number, y: view.buildings.y[slot] as number }));
    const unserved = unservedBy(view, town, kind);
    let reason = "settler.noPlace";
    let best: { x: number; y: number }[] = [];
    let bestScore = Infinity;
    for (const offset of open) {
      const street = site.row + offset;
      for (const y of [street - def.h, street + 1]) {
        for (let x = site.edge; x + def.w - 1 <= site.x1 + 6; x++) {
          const rect: Rect = { x0: x, y0: y, x1: x + def.w - 1, y1: y + def.h - 1 };
          if (keep.some((strip) => overlaps(strip, rect))) continue;
          let touches = false;
          for (let k = 0; k < def.w && !touches; k++) {
            const row = y > street ? y - 1 : y + def.h;
            if (row >= 0 && row < height && layers.road[row * width + x + k] !== 0) touches = true;
          }
          if (!touches) continue;
          const answer = noted(view.canPlaceBuilding(id, x, y), id, x, y);
          if (answer !== null) { reason = answer; continue; }
          let score = Math.abs(x - c0) + (x > c1 ? 4 : 0) + Math.abs(offset);
          for (const peer of peers) score += Math.max(0, 12 - Math.max(Math.abs(peer.x - x), Math.abs(peer.y - y)));
          score -= UNSERVED_WEIGHT * (unserved.get(offset) ?? 0);
          // A careless town's post: the place the rule likes least, which is an end of a street.
          if (farthest) score = -score;
          if (score < bestScore) { bestScore = score; best = []; }
          if (score === bestScore) best.push({ x, y });
        }
      }
    }
    if (best.length === 0) return blocked(reason);
    const at = best[rng.int(best.length)] as { x: number; y: number };
    return order({ kind: "placeBuilding", building: id, x: at.x, y: at.y });
  }

  /**
   * Rings for a building the town cannot live without: the first of its kind in a town that makes
   * things is worth a debt, and in a town that is behind every one is. But nobody lends for a path, so all but the well wait for the field road.
   */
  const firstNeed = (view: SimView, town: Town, kind: number, id: string): number =>
    chains.length > 0 && (have(town, kind) === 0 || isBehind(view)) && (kind === kinds.well || fields.length > 0) ? Math.max(view.funds - kept(view), onDebt(view, id)) : view.funds - kept(view);

  function granary(view: SimView, town: Town): Wish {
    const wanted = Math.max(1, Math.ceil(view.city().population / plan.services.granaryResidentsEach));
    // The first one is built whatever the hands say: without it no harvest can be carried in.
    return have(town, kinds.granary) >= wanted ? NOTHING : civic(view, kinds.granary, plan.granary, have(town, kinds.granary) > 0, town, false, firstNeed(view, town, kinds.granary, plan.granary));
  }

  /** True in the harvest month while a goods goal of the mission is not met: the time a careless town keeps its stalls away. */
  const stallsOff = (view: SimView): boolean =>
    plan.careless?.stallsOffAtHarvest === true && view.date().monthIndex === plotDef.harvestMonth && view.goals().some((goal) => goal.kind === "stock" && !goal.met);

  /** The trick of the efficiency player: with no stall at harvest the whole crop stays in the granary, where the goal counts it. */
  function clearStalls(view: SimView, town: Town): Wish {
    if (!stallsOff(view)) return NOTHING;
    const slot = (town.slots.get(kinds.stall) ?? [])[0];
    if (slot === undefined) return NOTHING;
    const x = view.buildings.x[slot] as number;
    const y = view.buildings.y[slot] as number;
    return order({ kind: "demolishArea", x0: x, y0: y, x1: x, y1: y });
  }

  function stall(view: SimView, town: Town): Wish {
    const people = view.city().population;
    if (have(town, kinds.granary) === 0 || people < plan.services.firstStallAtResidents || stallsOff(view) || pursuit(view).holdStalls) return NOTHING;
    const wanted = Math.min(plan.careless?.maxStalls ?? Infinity, Math.ceil(people / plan.services.stallResidentsEach)) + pursuit(view).stalls;
    const built = have(town, kinds.stall);
    return built >= wanted ? NOTHING : civic(view, kinds.stall, plan.stall, built > 0, town, false, firstNeed(view, town, kinds.stall, plan.stall));
  }

  function post(view: SimView, town: Town): Wish {
    if (view.city().population < plan.services.firstPostAtResidents) return NOTHING;
    const wanted = Math.min(plan.careless?.maxPosts ?? Infinity, Math.ceil(have(town, kinds.house) / plan.services.postLotsEach)) + pursuit(view).posts;
    const built = have(town, kinds.post);
    if (built >= wanted) return NOTHING;
    // A town that pays its own way spends its last rings on the first post, and borrows for it when it is behind: without one it burns down.
    const rings = purse !== null && built === 0 ? Math.max(view.funds, isBehind(view) ? onDebt(view, plan.post) : 0) : view.funds - kept(view);
    return civic(view, kinds.post, plan.post, true, town, plan.careless?.postAtStreetEnd === true, rings);
  }

  /**
   * A building too large for the civic strip: beside any path of the town or of the road to it,
   * off the ground kept for streets and lots, as near the middle of the town as it fits. With
   * `nearHomes` the place comes first that has most homes without its service within half a round.
   */
  function beside(view: SimView, kind: number, id: string, town: Town | null = null): Wish {
    if (site === null) return NOTHING;
    const def = kindDef(kind);
    const { width, height, layers } = view.grid;
    const keep = reserved();
    const [c0] = civicSpan(site, plan.streets.civicColumns);
    const b = view.buildings;
    // A home counts when its tier or the next asks for the service, and no building of this kind that stands already has it within its round.
    const reach = (def.patrol?.stepBudget ?? 0) >> 1;
    const steps = (slot: number, x: number, y: number): number => Math.abs((b.x[slot] as number) - x) + Math.abs((b.y[slot] as number) - y);
    const peers = town?.slots.get(kind) ?? [];
    const lacking = town === null || def.service < 0 ? [] : (town.slots.get(kinds.house) ?? []).filter((slot) => {
      if ((b.residents[slot] as number) === 0 || peers.some((peer) => steps(slot, b.x[peer] as number, b.y[peer] as number) <= reach)) return false;
      const house = view.house(slot);
      return [...(house?.needs ?? []), ...(house?.nextNeeds ?? [])].some((line) => line.service === def.service && !line.met);
    });
    const homes = (x: number, y: number): number => lacking.filter((slot) => steps(slot, x, y) <= reach).length;
    const places: { x: number; y: number; far: number; homes: number }[] = [];
    for (let y = 1; y + def.h < height; y++) {
      for (let x = 1; x + def.w < width; x++) {
        const rect: Rect = { x0: x, y0: y, x1: x + def.w - 1, y1: y + def.h - 1 };
        let touches = false;
        for (let k = 0; k < def.w && !touches; k++) touches = layers.road[(y - 1) * width + x + k] !== 0 || layers.road[(y + def.h) * width + x + k] !== 0;
        for (let k = 0; k < def.h && !touches; k++) touches = layers.road[(y + k) * width + x - 1] !== 0 || layers.road[(y + k) * width + x + def.w] !== 0;
        if (touches && !keep.some((strip) => overlaps(strip, rect))) places.push({ x, y, far: Math.max(Math.abs(x - c0), Math.abs(y - site.row)), homes: homes(x, y) });
      }
    }
    // One that would reach nobody only takes hands from the others.
    if (town !== null && def.service >= 0 && !places.some((place) => place.homes > 0)) return NOTHING;
    places.sort((p, q) => q.homes - p.homes || p.far - q.far || p.y - q.y || p.x - q.x);
    let reason = "settler.noPlace";
    for (const { x, y, homes: served } of places) {
      if (town !== null && def.service >= 0 && served === 0) break;
      const answer = noted(view.canPlaceBuilding(id, x, y), id, x, y);
      if (answer === null) return order({ kind: "placeBuilding", building: id, x, y });
      reason = answer;
    }
    return blocked(reason);
  }

  /**
   * The tax hall, once the town is worth taxing, and then its reckoners. The Council lends for
   * both, so they may take the purse below the plan's reserve; but the hall waits until the
   * reckoner can be paid for as well, because alone it only costs wages. In a town that makes
   * things it also waits for one building of each line of `chains`: huts pay little more tax than
   * the hall's own wages, and the first baskets bring rings from the Council.
   */
  function hall(view: SimView, town: Town): Wish {
    if (purse === null || have(town, purse.hallKind) > 0 || view.city().population < purse.hallAtResidents || !view.mission.hallOpen()) return NOTHING;
    const { hallAtResidents } = purse;
    const help = isBehind(view);
    if (!help && chains.some((entry) => entry.keeps === undefined && entry.atResidents <= hallAtResidents && have(town, entry.kind) === 0)) return NOTHING;
    if (purse.savesUp === true && !help && view.funds < view.placementCost(purse.hall) + view.placementCost(purse.reckoner)) return blocked("settler.reserve");
    if (onDebt(view, purse.hall) < (help ? view.placementCost(purse.hall) : view.placementCost(purse.hall) + view.placementCost(purse.reckoner))) return blocked("settler.reserve");
    const wish = beside(view, purse.hallKind, purse.hall);
    // No place beside a path is large and level enough: a new path to one that is.
    return chains.length > 0 && wish.want && wish.command === null ? offTheStreets(view, purse.hallKind, purse.hall) : wish;
  }
  function reckoner(view: SimView, town: Town): Wish {
    if (purse === null || have(town, purse.hallKind) === 0) return NOTHING;
    const wanted = Math.max(1, Math.ceil(view.city().population / purse.reckonerResidentsEach));
    if (have(town, purse.reckonerKind) >= wanted) return NOTHING;
    // The first is worth any other hands; a further one only when the town has some to spare.
    const wish = civic(view, purse.reckonerKind, purse.reckoner, chains.length > 0 && have(town, purse.reckonerKind) > 0, town, false, onDebt(view, purse.reckoner));
    // A hall without a reckoner only costs wages: when the civic strip is full, any place beside a path will do.
    return wish.want && wish.command === null && wish.blocked !== "settler.reserve" && wish.blocked !== "settler.hands" ? beside(view, purse.reckonerKind, purse.reckoner) : wish;
  }

  /**
   * A building that cannot stand in the streets of the town, because of its site rule (a camp
   * beside the reeds) or because it spoils homes (a weaver, a yard): the place the town reaches
   * with the fewest new tiles of road, off the ground kept for streets and lots, and of those the
   * one nearest the middle of the town. The path first, over dry ground that a street can climb,
   * then the building at the end of it. The next such building finds the path already there.
   */
  function offTheStreets(view: SimView, kind: number, id: string, byFields = false): Wish {
    if (site === null || ground === null) return NOTHING;
    if (view.placementCost(id) > onDebt(view, id)) return blocked("settler.reserve");
    const place = chosen.get(kind);
    if (place !== undefined) {
      if (noted(view.canPlaceBuilding(id, place.x, place.y), id, place.x, place.y) === null) return order({ kind: "placeBuilding", building: id, x: place.x, y: place.y });
      chosen.delete(kind);
    }
    const def = kindDef(kind);
    const { width, height, layers } = view.grid;
    const maxStep = content.roads.find((entry) => entry.id === plan.road)?.maxStep ?? 0;
    const keep = reserved();
    // In a town with a monument the river lies far from the terrace: whatever must stand by it is reached over the plain. So is a dock in every town.
    const shore = def.site !== null && (content.works !== null || def.storage?.trades === "river");
    // And what needs no river keeps off the few places on the terrace that are near enough to it.
    const inland = content.works !== null && def.site === null && !byFields ? site.x0 + SHORE_COLUMNS : 0;
    // The way along the terrace keeps to its edge, so that the ground beside it stays free for the next one.
    const ways = content.works !== null ? [[-1, 0], [0, -1], [0, 1], [1, 0]] as const : [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;
    const steps = new Int32Array(width * height).fill(-1);
    const from = new Int32Array(width * height).fill(-1);
    const queue: number[] = [];
    for (let t = 0; t < steps.length; t++) if (layers.road[t] !== 0) { steps[t] = 0; queue.push(t); }
    const strips = plan.streets.offsets.filter((offset) => !closed.has(offset)).flatMap((offset) => lotStrips(site as Site, offset, plan.streets.civicColumns));
    for (let head = 0; head < queue.length; head++) {
      const t = queue[head] as number;
      const x = t % width;
      const y = Math.trunc(t / width);
      for (const [dx, dy] of ways) {
        const nx = x + dx;
        const ny = y + dy;
        const to = ny * width + nx;
        if (nx < inland || ny < 0 || nx >= width || ny >= height || steps[to] !== -1 || (ground.dry[to] !== 1 && !(shore && ground.plain[to] === 1)) || layers.occupant[to] !== -1) continue;
        if (Math.abs((layers.height[to] as number) - (layers.height[t] as number)) > maxStep || strips.some((strip) => distanceTo(nx, ny, strip) === 0)) continue;
        steps[to] = (steps[t] as number) + 1;
        from[to] = t;
        queue.push(to);
      }
    }
    let best: { x: number; y: number; end: number; steps: number; far: number } | null = null;
    const [c0] = civicSpan(site, plan.streets.civicColumns);
    const clear = clearOf(kind);
    let reason = "settler.noPlace";
    for (let y = 1; y + def.h < height; y++) {
      for (let x = 1; x + def.w < width; x++) {
        const rect: Rect = { x0: x, y0: y, x1: x + def.w - 1, y1: y + def.h - 1 };
        let end = -1;
        const look = (tx: number, ty: number): void => {
          const t = ty * width + tx;
          if ((steps[t] as number) >= 0 && (end < 0 || (steps[t] as number) < (steps[end] as number))) end = t;
        };
        for (let k = 0; k < def.w; k++) { look(x + k, y - 1); look(x + k, y + def.h); }
        for (let k = 0; k < def.h; k++) { look(x - 1, y + k); look(x + def.w, y + k); }
        const far = byFields ? Math.max(Math.abs(x - site.edge), Math.abs(y - site.row - Math.max(0, ...(plan.plots.moreRoads ?? [])))) : Math.max(Math.abs(x - c0), Math.abs(y - site.row));
        const worse = best !== null && (byFields ? far >= best.far : (steps[end] as number) > best.steps || (steps[end] === best.steps && far >= best.far));
        if (end < 0 || worse || x < inland || keep.some((strip) => overlaps(strip, rect)) || tooNearHomes(rect, clear)) continue;
        const answer = view.canPlaceBuilding(id, x, y);
        if (answer !== null && answer !== "reject.building.tooFarFromRoad" && answer !== "reject.funds.lentByRoad") { reason = answer; continue; }
        best = { x, y, end, steps: steps[end] as number, far };
      }
    }
    if (best === null) return blocked(reason);
    if (best.steps === 0) return order({ kind: "placeBuilding", building: id, x: best.x, y: best.y });
    const path: number[] = [];
    for (let t = best.end; t >= 0; t = from[t] as number) path.unshift(t % width, Math.trunc(t / width));
    const wish = road(view, path, 0);
    if (wish.want && wish.command !== null) chosen.set(kind, { x: best.x, y: best.y });
    return wish;
  }

  /**
   * The buildings that make, keep and sell goods, one rule for each line of the plan. A line
   * waits until one building of each line before it stands: a weaver without reeds only costs
   * wages. It does not wait for a service that is built only once homes lack it. The hands of the fields count as free, because workshops may rest while grain is sown
   * and cut; what they make lies in store.
   */
  function chain(view: SimView, town: Town, entry: (typeof chains)[number]): Wish {
    const people = view.city().population;
    if (people < entry.atResidents) return NOTHING;
    const built = have(town, entry.kind);
    if (built >= Math.min(entry.most, Math.ceil(people / entry.residentsEach))) return NOTHING;
    if (chains.slice(0, chains.indexOf(entry)).some((before) => before.keeps === undefined && before.nearHomes !== true && have(town, before.kind) === 0)) return NOTHING;
    const def = kindDef(entry.kind);
    const price = view.placementCost(entry.building);
    if (price > onDebt(view, entry.building) || (entry.keeps !== undefined && view.funds - price < entry.keeps)) return blocked("settler.reserve");
    if (town.steadyJobs + def.workers > view.city().workforce + plan.labourSlack) return blocked("settler.hands");
    if (def.site !== null || clearOf(entry.kind) > 0) return offTheStreets(view, entry.kind, entry.building, entry.byFields);
    // The menders look after every building beside the paths, homes or not: their yard leaves the
    // strips in the middle of the streets to the healers and courts, whose rounds have to reach homes.
    if (def.service >= 0 && def.service === content.townRisk?.wear.service) return beside(view, entry.kind, entry.building);
    const wish = civic(view, entry.kind, entry.building, false, town, false, onDebt(view, entry.building));
    // The civic strip fills up; then any other place beside a path will do.
    return wish.want && wish.command === null && wish.blocked !== "settler.reserve" ? beside(view, entry.kind, entry.building, entry.nearHomes === true ? town : null) : wish;
  }

  /** Houses of the town with what they get now: the lots the best tier is wanted on come first. */
  function bestLots(view: SimView, town: Town): { readonly slot: number; readonly rect: Rect; readonly have: number }[] {
    const top = Math.min(mission.maxHousingTier, content.housing.tiers.length - 1);
    const want = content.housing.tiers[top]?.waterLevel ?? 0;
    const b = view.buildings;
    const { width, layers } = view.grid;
    const lots = (town.slots.get(kinds.house) ?? []).flatMap((slot) => {
      if (b.ruin[slot] === RUIN_RUBBLE || (b.tier[slot] as number) < top - 1 || (view.house(slot)?.waterLevel ?? 0) < want) return [];
      const x = b.x[slot] as number;
      const y = b.y[slot] as number;
      const rect: Rect = { x0: x, y0: y, x1: x + (b.w[slot] as number) - 1, y1: y + (b.h[slot] as number) - 1 };
      let have = -Infinity;
      for (let ty = rect.y0; ty <= rect.y1; ty++) for (let tx = rect.x0; tx <= rect.x1; tx++) have = Math.max(have, layers.desirability[ty * width + tx] as number);
      return [{ slot, rect, have }];
    });
    return lots.sort((p, q) => q.have - p.have || p.slot - q.slot);
  }

  /** A garden where it lifts the most lots towards what the best tier asks. */
  function garden(view: SimView, town: Town): Wish {
    if (fine === null || view.city().population < fine.atResidents) return NOTHING;
    const top = Math.min(mission.maxHousingTier, content.housing.tiers.length - 1);
    const want = content.housing.tiers[top]?.minDesirability ?? 0;
    const lots = bestLots(view, town);
    const short = lots.filter((lot) => lot.have < want);
    if (short.length === 0 || lots.length - short.length >= fine.homes) return NOTHING;
    if (!affordable(view, view.placementCost(fine.garden))) return blocked("settler.reserve");
    const stamp = view.stamp(fine.garden);
    if (stamp === null) return NOTHING;
    const { width, height, layers } = view.grid;
    const keep = reserved();
    let place: { x: number; y: number } | null = null;
    let most = 0;
    let reason = "settler.noPlace";
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      if (layers.occupant[y * width + x] !== -1 || layers.road[y * width + x] !== 0) continue;
      let lift = 0;
      for (const lot of short) {
        const more = stamp.byDistance[distanceTo(x, y, lot.rect)] ?? 0;
        // A lot that one more bed brings to the mark counts most.
        lift += Math.min(more, want - lot.have) + (lot.have + more >= want ? want : 0);
      }
      if (lift <= most || keep.some((rect) => distanceTo(x, y, rect) === 0)) continue;
      // Civic ground beside a street is for buildings that need the road.
      if (plan.streets.offsets.some((offset) => Math.abs(y - (site as Site).row - offset) <= 1)) continue;
      const answer = noted(view.canPlaceBuilding(fine.garden, x, y), fine.garden, x, y);
      if (answer !== null) { reason = answer; continue; }
      most = lift;
      place = { x, y };
    }
    return place === null ? blocked(reason) : order({ kind: "placeBuilding", building: fine.garden, ...place });
  }

  /** The road beside the best houses, paved a few tiles at a time out of a full purse. */
  function pave(view: SimView, town: Town): Wish {
    if (fine === null || view.city().population < fine.atResidents) return NOTHING;
    const top = Math.min(mission.maxHousingTier, content.housing.tiers.length - 1);
    const b = view.buildings;
    const { width, height, layers } = view.grid;
    let paved = 0;
    for (let t = 0; t < layers.road.length; t++) if (layers.road[t] === fine.pavedKind + 1) paved++;
    if (paved >= fine.pavedTiles) return NOTHING;
    for (const slot of town.slots.get(kinds.house) ?? []) {
      if ((b.tier[slot] as number) < top) continue;
      const x = b.x[slot] as number;
      for (const y of [(b.y[slot] as number) - 1, (b.y[slot] as number) + (b.h[slot] as number)]) {
        if (y < 0 || y >= height) continue;
        for (let k = 0; k < (b.w[slot] as number); k++) {
          if (layers.road[y * width + x + k] !== indexOf(content.roads, plan.road) + 1) continue;
          const answer = view.canPlaceRoad(fine.paved, [x + k, y]);
          if (noted(answer.reason, fine.paved, x + k, y) !== null) continue;
          return view.funds - answer.cost < fine.keepForPaving ? blocked("settler.reserve") : order({ kind: "placeRoad", road: fine.paved, path: [x + k, y] });
        }
      }
    }
    return NOTHING;
  }

  /** The yearly order: answered on its day, then sent as the stores fill, all of it in its last month. */
  function wareOrder(view: SimView): Wish {
    const open = view.mission.order();
    if (open === null || plan.wareOrder === undefined) return NOTHING;
    if (!open.answered) return order({ kind: "answerWareOrder", answer: plan.wareOrder.answer });
    const last = open.daysLeft <= content.calendar.daysPerMonth;
    const owed = open.taken - open.sent;
    for (const row of open.goods) {
      if (plan.wareOrder.sends?.includes(content.goods[row.good]?.id ?? "") === false) continue;
      const units = Math.min(owed, last ? row.stored : row.stored - plan.wareOrder.keep);
      if (units >= Math.min(owed, ORDER_LOAD)) return order({ kind: "sendWareOrder", good: content.goods[row.good]?.id ?? "", units });
    }
    return NOTHING;
  }

  /** The tax step of the plan, or the steepest while the town is behind with its wages. */
  function tax(view: SimView): Wish {
    const treasury = view.treasury();
    if (treasury === null) return NOTHING;
    const years = (view.tick - view.start.startTick) / (content.calendar.ticksPerDay * content.calendar.daysPerMonth * content.calendar.months.length);
    const usual = plan.taxStep === undefined || years >= (plan.taxStepYears ?? Infinity) ? content.economy.defaultTaxStep : plan.taxStep;
    // The steepest step lets no house rise, so it waits until most people live in houses that pay.
    const paying = treasury.byTier.reduce((all, row) => (row.taxThousandths > 0 || treasury.taxStep === 0 ? all + row.residents : all), 0);
    const step = isBehind(view) && treasury.hall !== "none" && paying * 2 >= view.city().population ? content.economy.taxStepsPercent.length - 1 : usual;
    return treasury.taxStep === step ? NOTHING : order({ kind: "setTaxStep", step });
  }

  /** A well where it reaches most of the houses that have no water. */
  function well(view: SimView, town: Town): Wish {
    if (site === null) return NOTHING;
    const dry: Rect[] = [];
    const b = view.buildings;
    for (const slot of town.slots.get(kinds.house) ?? []) {
      if ((view.house(slot)?.waterLevel ?? 1) > 0) continue;
      const x = b.x[slot] as number;
      const y = b.y[slot] as number;
      dry.push({ x0: x, y0: y, x1: x + (b.w[slot] as number) - 1, y1: y + (b.h[slot] as number) - 1 });
    }
    if (dry.length === 0) return NOTHING;
    if (view.placementCost(plan.well) > firstNeed(view, town, kinds.well, plan.well)) return blocked("settler.reserve");
    const wet = groundwater ??= view.groundwater();
    const { width, height, layers } = view.grid;
    const keep = reserved();
    const wellRows = plan.streets.wellRows ?? 16;
    let best: { x: number; y: number }[] = [];
    let bestCover = 0;
    let reason = "settler.noPlace";
    for (let y = Math.max(0, site.row - wellRows); y <= Math.min(height - 1, site.row + wellRows); y++) {
      for (let x = Math.max(0, site.edge - wellReach); x <= Math.min(width - 1, site.x1 + wellReach); x++) {
        const t = y * width + x;
        if (wet[t] !== 1 || layers.road[t] !== 0 || layers.occupant[t] !== -1) continue;
        if (keep.some((rect) => distanceTo(x, y, rect) === 0)) continue;
        // Civic ground beside a street is for buildings that need the road.
        if (plan.streets.offsets.some((offset) => Math.abs(y - (site as Site).row - offset) <= 1)) continue;
        let cover = 0;
        for (const house of dry) if (distanceTo(x, y, house) <= wellReach) cover++;
        if (cover === 0 || cover < bestCover) continue;
        const answer = noted(view.canPlaceBuilding(plan.well, x, y), plan.well, x, y);
        if (answer !== null) { reason = answer; continue; }
        if (cover > bestCover) { bestCover = cover; best = []; }
        best.push({ x, y });
      }
    }
    if (best.length === 0) return blocked(reason);
    const at = best[rng.int(best.length)] as { x: number; y: number };
    return order({ kind: "placeBuilding", building: plan.well, x: at.x, y: at.y });
  }

  /** The next house lots, strip by strip, while few places are free; a new street when the strips are full. */
  function lots(view: SimView, town: Town): Wish {
    if (site === null || open.length === 0) return NOTHING;
    const built = have(town, kinds.house);
    const work = pursuit(view);
    const most = chains.length > 0 && onSpree(view, "houses") ? SPREE_LOTS : plan.lots.max + work.lots;
    if (work.holdLots || built >= most || (view.city().vacancy >= Math.max(plan.lots.withRings !== undefined && view.funds >= plan.lots.withRings.funds ? plan.lots.withRings.vacancyBelow : plan.lots.vacancyBelow, work.vacancyBelow) && !onSpree(view, "houses"))) return NOTHING;
    // A town that makes things grows by its bread: nobody is invited whom neither the fields nor a year in store can feed.
    if (chains.length > 0 && !onSpree(view, "houses") && allPlots(town) < Math.min(plan.plots.max, plotsFor(view)) && monthsOfFood(view) < content.calendar.months.length) return blocked("settler.bread");
    const house = kindDef(kinds.house);
    const { width, layers } = view.grid;
    let reason: string | null = null;
    for (const strip of strips()) {
      // The free stretch of the strip, from its first free lot on.
      for (let x = strip.x0; x + house.w - 1 <= strip.x1; x += house.w) {
        if (layers.occupant[strip.y0 * width + x] !== -1) continue;
        const room = Math.min(plan.lots.perStep, most - built, Math.trunc((strip.x1 - x + 1) / house.w));
        const answer = view.canPlaceLots(plan.house, x, strip.y0, x + room * house.w - 1, strip.y1);
        if (noted(answer.reason, plan.house, x, strip.y0) !== null) { reason = answer.reason; continue; }
        if (!affordable(view, answer.cost)) return blocked("settler.reserve");
        return order({ kind: "placeLots", building: plan.house, x0: x, y0: strip.y0, x1: x + room * house.w - 1, y1: strip.y1 });
      }
    }
    const next = plan.streets.offsets.find((offset) => !open.includes(offset) && !closed.has(offset));
    if (next === undefined) return blocked(reason ?? "settler.noStreetLeft");
    let wish: Wish = NOTHING;
    for (const path of streetPaths(site, parentStreet(open, next), next)) {
      wish = road(view, path);
      // Only ground that is too steep is worth another way round.
      if (wish.want && (wish.command !== null || wish.blocked !== "reject.road.tooSteep")) break;
    }
    // Ground that takes no street is passed over for good; an empty purse is not a fault of the ground.
    if (wish.want && wish.command === null && wish.blocked !== "settler.reserve" && wish.blocked !== "reject.funds.short") closed.add(next);
    return wish;
  }

  /** True on the first two days of a town that spends all it may at once (two, because rings the Council sends for a debt arrive after the first). */
  const onSpree = (view: SimView, on: "houses" | "paths"): boolean =>
    plan.careless?.spree === on && Math.trunc(view.tick / content.calendar.ticksPerDay) - Math.trunc(view.start.startTick / content.calendar.ticksPerDay) < SPREE_DAYS;

  /** A wasted purse: paths on open land far from the town, as long as the purse still bears, until it bears none. */
  function waste(view: SimView): Wish {
    if (!onSpree(view, "paths")) return NOTHING;
    const { width, height } = view.grid;
    for (let length = WASTE_PATH; length > 0; length = Math.trunc(length / 2)) {
      for (let y = height - 4; y > 4; y -= 2) {
        for (let x = width - length - 3; x > width / 2; x -= length + 1) {
          const path = roadDragPath(x, y, x + length - 1, y, false);
          const answer = view.canPlaceRoad(plan.road, path);
          if (answer.reason === "reject.funds.short") break;
          if (answer.reason === null && answer.cost > 0) return order({ kind: "placeRoad", road: plan.road, path });
        }
      }
    }
    return NOTHING;
  }

  /** Rubble is rebuilt before anything new is begun: the ground and half the price are already paid. */
  function rebuild(view: SimView): Wish {
    if (plan.careless?.rebuild === false) return NOTHING;
    const b = view.buildings;
    let first: Wish = NOTHING;
    for (let slot = 0; slot < b.slots; slot++) {
      if (b.alive[slot] !== 1 || b.ruin[slot] !== RUIN_RUBBLE) continue;
      const x = b.x[slot] as number;
      const y = b.y[slot] as number;
      const answer = view.canRebuild(x, y);
      // A town that is behind borrows for all that is not a house: its granary before its huts.
      const bears = affordable(view, answer.cost) || (isBehind(view) && b.kind[slot] !== kinds.house);
      if (answer.reason === null && bears) return order({ kind: "rebuild", x, y });
      if (!first.want) first = blocked(answer.reason ?? "settler.reserve");
      if (!isBehind(view)) return first;
    }
    return first;
  }

  /** Plots at rest this year (`plots.restAbove`), of the plan's own kind, the last built first; decided once, in the month of the sowing. */
  let resting = 0;
  let restedYear = -1;
  function rest(view: SimView, town: Town): Wish {
    const { restAbove } = plan.plots;
    if (restAbove === undefined || view.labour().sectors.length === 0) return NOTHING;
    const { yearIndex: year, monthIndex: month } = view.date();
    const { months, seasons } = content.calendar;
    const harvest = plotDef?.harvestMonth ?? 0;
    const sowing = seasons[plotDef?.growSeason ?? 0]?.firstMonth ?? 0;
    const slots = town.slots.get(kinds.plot) ?? [];
    if (month === sowing && restedYear !== year) {
      restedYear = year;
      const city = view.city();
      // What one plot brings, in months of food for the whole town.
      const each = (plan.plots.unitsPerPlot * content.housing.foodResidentsPerUnitMonth) / Math.max(1, city.population + city.vacancy);
      const spare = monthsOfFood(view) + allPlots(town) * each - (harvest - sowing + months.length + restAbove);
      resting = Math.max(0, Math.min(Math.trunc(slots.length / 2), Math.trunc(spare / each)));
    }
    for (let k = 0; k < slots.length; k++) {
      const slot = slots[k] as number;
      const off = view.buildings.switchedOff(slot) === "building";
      if (off !== k >= slots.length - resting) return order({ kind: "switchBuilding", x: view.buildings.x[slot] as number, y: view.buildings.y[slot] as number, on: off });
    }
    return NOTHING;
  }

  /** What was built for the Keepers is left to itself (`forsakes`). */
  function forsake(view: SimView): Wish {
    if (plan.forsakes === undefined) return NOTHING;
    const row = view.labour().sectors.find(({ sector }) => content.labour.sectors[sector]?.id === plan.forsakes);
    if (row !== undefined && row.on && row.buildings > 0) return order({ kind: "switchSector", sector: plan.forsakes, on: false });
    const gathering = view.mission.keepers().find(({ offering }) => offering.on);
    return gathering === undefined ? NOTHING : order({ kind: "setOffering", keeper: content.keepers?.keepers[gathering.keeper]?.id ?? "", on: false });
  }

  /** A feast for a Keeper whose day is near, where it can still count and the purse has the rings to spare (`feasts`). */
  function feast(view: SimView): Wish {
    const { keepers } = content;
    if (plan.feasts === undefined || keepers === null) return NOTHING;
    const { keeps, great, onlyNeeded } = plan.feasts;
    if (great === true) {
      const ready = view.mission.keepers().find(({ next, feast: one }) => {
        const large = one.great;
        if (large === null || next === null || one.held || large.refused !== null || large.breaksWord || view.funds - large.rings < keeps) return false;
        return next.daysLeft <= keepers.offering.fixedDaysBefore + 2 * large.prepDays && next.day - next.daysLeft <= large.lastDay;
      });
      if (ready !== undefined) return order({ kind: "holdFeast", keeper: keepers.keepers[ready.keeper]?.id ?? "", great: true });
    }
    const near = view.mission.keepers().find(({ next, feast: one }) => next !== null && !(onlyNeeded === true && next.tended && next.offered) && next.daysLeft <= keepers.offering.fixedDaysBefore && !one.held && one.refused === null && next.day - next.daysLeft <= one.lastDay && view.funds - one.rings >= keeps);
    return near === undefined ? NOTHING : order({ kind: "holdFeast", keeper: keepers.keepers[near.keeper]?.id ?? "" });
  }

  /** The fixed order of the rules. */
  const RULES = (view: SimView, town: Town): Rule[] => {
    const rules: Rule[] = [
      { name: "letter", wish: letter },
      { name: "trade", wish: trade },
      { name: "tax", wish: tax },
      { name: "wareOrder", wish: wareOrder },
      { name: "waste", wish: waste },
      { name: "sectors", wish: sectors },
      { name: "works", wish: works },
      { name: "market", wish: market },
      { name: "forsake", wish: forsake },
      { name: "feast", wish: feast },
      { name: "rest", wish: (view) => rest(view, town) },
      { name: "spine", wish: spine },
      { name: "fieldRoad", wish: fieldRoad },
      { name: "rebuild", wish: rebuild },
      { name: "granary", wish: (view) => granary(view, town) },
      { name: "lots", wish: (view) => lots(view, town) },
      { name: "well", wish: (view) => well(view, town) },
      { name: "bridge", wish: bridge },
      { name: "plots", wish: (view) => plots(view, town) },
      ...chains.map((entry) => ({ name: `chain ${entry.building}`, wish: (view: SimView) => chain(view, town, entry) })),
      { name: "hall", wish: (view) => hall(view, town) },
      { name: "reckoner", wish: (view) => reckoner(view, town) },
      { name: "clearStalls", wish: (view) => clearStalls(view, town) },
      { name: "stall", wish: (view) => stall(view, town) },
      { name: "post", wish: (view) => post(view, town) },
      { name: "garden", wish: (view) => garden(view, town) },
      { name: "pave", wish: (view) => pave(view, town) },
    ];
    const named = (names: readonly string[]): Rule[] => names.flatMap((name) => rules.filter((rule) => rule.name === name));
    if (chains.length > 0 && onSpree(view, "houses")) return named(["letter", "spine", "lots"]);
    if (chains.length > 0) {
      // A town that makes things has little in the purse: what is needed for the first good houses
      // comes first, then bread and wardens, then new lots.
      const first = ["letter", "tax", "wareOrder", "sectors", "works", "market", "forsake", "feast", "rest", "waste", "spine", "fieldRoad", "rebuild", "granary", "well", ...chains.map((entry) => `chain ${entry.building}`), "hall", "reckoner", "bridge", "plots", "stall", "post", "garden"];
      return [...named(first), ...rules.filter((rule) => !first.includes(rule.name))];
    }
    // A town of huts has nothing left after its hall, and the Council lends for no post: the wardens come first.
    if (purse !== null && have(town, kinds.post) === 0) return [...named(["letter", "tax", "sectors", "waste", "spine", "fieldRoad", "rebuild", "granary", "well", "post"]), ...rules.filter((rule) => ["lots", "plots", "hall", "reckoner", "stall"].includes(rule.name))];
    if (plan.careless?.peopleFirst !== true) return rules;
    // Lots and their water before the field road and the granary.
    const early = ["letter", "trade", "waste", "spine", "rebuild", "lots", "well"];
    return [...named(early), ...rules.filter((rule) => !early.includes(rule.name))];
  };

  /** What an accepted command changes in the settler's own picture of its town. */
  function remember(rule: string, command: Command): void {
    if (rule === "spine") open.push(0);
    if ((rule === "fieldRoad" || rule === "plots") && command.kind === "placeRoad") {
      const { length } = command.path;
      fields.push({ row: rule === "plots" ? command.path[length - 1] as number : (site as Site).row, end: command.path[length - 2] as number });
    }
    if (rule === "bridge" && crossing !== null) {
      crossing.orders.shift();
      if (crossing.orders.length === 0) fields.push(crossing.field);
    }
    if (rule === "lots" && command.kind === "placeRoad") {
      const next = plan.streets.offsets.find((offset) => !open.includes(offset) && !closed.has(offset));
      if (next !== undefined) open.push(next);
    }
  }

  return {
    plan,
    get site() { return site; },
    log,
    refusals,
    decide(port) {
      for (let given = 0; given < plan.commandsPerDay; given++) {
        let view = standing(port.view);
        const town = count(view);
        let acted = false;
        for (const rule of RULES(view, town)) {
          const wish = rule.wish(view);
          if (!wish.want) {
            lastBlocked.delete(rule.name);
            continue;
          }
          if (wish.command === null) {
            // A wish that stays blocked for the same reason is one decision, not one a day.
            if (lastBlocked.get(rule.name) !== wish.blocked) {
              lastBlocked.set(rule.name, wish.blocked);
              log.push({ tick: view.tick, rule: rule.name, command: null, verdict: wish.blocked, applied: null, funds: view.funds });
            }
            continue;
          }
          const tick = view.tick;
          const funds = view.funds;
          const applied = port.give(wish.command);
          view = standing(port.view);
          log.push({ tick, rule: rule.name, command: wish.command, verdict: null, applied, funds });
          lastBlocked.delete(rule.name);
          if (applied !== null) continue;
          remember(rule.name, wish.command);
          acted = true;
          break;
        }
        if (!acted) return;
      }
    },
  };
}
