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
import { civicSpan, distanceTo, lotStrips, overlaps, parentStreet, rankSites, streetPaths } from "./layout";
import type { Ground, Rect, Site } from "./layout";
import { edgeRows } from "./plan";
import type { SettlerPlan } from "./plan";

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

export function createSettler(content: ContentDb, mission: MissionSpec, plan: SettlerPlan, seed: number): Settler {
  const kinds = {
    house: indexOf(content.buildings, plan.house), well: indexOf(content.buildings, plan.well),
    granary: indexOf(content.buildings, plan.granary), stall: indexOf(content.buildings, plan.stall),
    post: indexOf(content.buildings, plan.post), plot: indexOf(content.buildings, plan.plot),
  };
  indexOf(content.roads, plan.road);
  const purse = plan.purse === undefined ? null : { ...plan.purse, hallKind: indexOf(content.buildings, plan.purse.hall), reckonerKind: indexOf(content.buildings, plan.purse.reckoner) };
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
  /** Rows (offsets) of the streets that exist, in the order they were opened. */
  const open: number[] = [];
  /** Rows given up because the ground takes no street there. */
  const closed = new Set<number>();
  /** Last column of the field road into the plain, or -1. */
  let fieldEnd = -1;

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
  const affordable = (view: SimView, cost: number): boolean => view.funds - cost >= plan.reserveFunds;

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
    const wet = view.groundwater();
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
    const b = view.buildings;
    for (let i = 0; i < b.slots; i++) {
      if (b.alive[i] !== 1) continue;
      const kind = b.kind[i] as number;
      const list = slots.get(kind);
      if (list === undefined) slots.set(kind, [i]); else list.push(i);
      fullJobs += kind === kinds.plot ? handsOf(b.w[i] as number, b.h[i] as number) : b.workersNeeded(i);
    }
    return { slots, fullJobs };
  }
  const have = (town: Town, kind: number): number => town.slots.get(kind)?.length ?? 0;

  /** Strips of lots along the open streets. */
  const strips = (): Rect[] => (site === null ? [] : open.flatMap((offset) => lotStrips(site as Site, offset, plan.streets.civicColumns)));

  /** The same for every street the town may still open: nothing else is built on that ground or on the streets' own rows. */
  const reserved = (): Rect[] => {
    if (site === null) return [];
    const home = site;
    return plan.streets.offsets.filter((offset) => !closed.has(offset)).flatMap((offset) => {
      const from = home.row + parentStreet(plan.streets.offsets, offset);
      const to = home.row + offset;
      const links = [home.x0, home.x1].map((x) => ({ x0: x, y0: Math.min(from, to), x1: x, y1: Math.max(from, to) }));
      return [...lotStrips(home, offset, plan.streets.civicColumns), { x0: offset === 0 ? home.edge : home.x0, y0: to, x1: home.x1, y1: to }, ...links];
    });
  };

  /** A wish for a road path, when the view allows it and the purse can bear it. */
  function road(view: SimView, path: readonly number[]): Wish {
    const answer = view.canPlaceRoad(plan.road, path);
    if (noted(answer.reason, plan.road, answer.x, answer.y) !== null) return blocked(answer.reason as string);
    if (!affordable(view, answer.cost)) return blocked("settler.reserve");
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

  /** The Council's letter: answered on the day it comes. */
  function letter(view: SimView): Wish {
    if (plan.questions === undefined) return NOTHING;
    if (view.mission.canContinue("stayAndGovern") === null) return order({ kind: "continueMission", choice: "stayAndGovern" });
    const open = view.mission.question();
    if (open === null || open.taken) return NOTHING;
    if (plan.questionYear !== undefined && plan.questionYear !== view.date().yearIndex + 1) return order({ kind: "answerQuestion", take: false });
    return order({ kind: "answerQuestion", take: plan.questions === "take" || plan.questions === "ignore" || (plan.questions === "weigh" && worthIt(view)) });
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
    if (site === null || fieldEnd >= 0) return NOTHING;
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
    // The path to ground every flood covers is longer: that ground begins some bands into the plain, and the plots need room beside it.
    const deepest = plan.site.plainDepth + (plan.careless?.fields === "sure" ? edgeRows(plan) / 2 : 0);
    for (let depth = deepest; depth >= plan.plots.side; depth--) {
      const end = site.edge - depth;
      if (end < 0) continue;
      last = road(view, roadDragPath(site.edge, site.row, end, site.row, false));
      if (last.want && last.command !== null) return last;
    }
    return last;
  }

  /** Food: a plot beside the field road where the flood comes most often, near the granary. */
  function plots(view: SimView, town: Town): Wish {
    if (site === null || ground === null || fieldEnd < 0) return NOTHING;
    const built = have(town, kinds.plot);
    const more = pursuit(view).plots;
    if (built >= plan.plots.max + more) return NOTHING;
    const city = view.city();
    const eaters = Math.max(city.population, city.population + city.vacancy);
    const wanted = Math.max(plan.plots.atStart, Math.ceil((eaters * plan.plots.foodPercent) / (100 * plan.plots.unitsPerPlot))) + more;
    if (built >= wanted) return NOTHING;
    const side = plan.plots.side;
    if (built >= plan.plots.atStart && town.fullJobs + handsOf(side, side) > city.workforce + plan.labourSlack) return blocked("settler.hands");
    let best: Rect | null = null;
    let bestScore = -Infinity;
    let reason = "settler.noPlace";
    const fields = plan.careless?.fields;
    if (fields === "edge") {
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
    for (let x = site.edge - side; x >= fieldEnd; x--) {
      for (const y of [site.row - side, site.row + 1]) {
        const rect: Rect = { x0: x, y0: y, x1: x + side - 1, y1: y + side - 1 };
        const answer = view.canPlacePlot(plan.plot, rect.x0, rect.y0, rect.x1, rect.y1);
        if (noted(answer.reason, plan.plot, x, y) !== null) { reason = answer.reason as string; continue; }
        if (!affordable(view, answer.cost)) { reason = "settler.reserve"; continue; }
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
        if (fields === "sure") {
          if (sure && x - site.edge > bestScore) { bestScore = x - site.edge; best = rect; }
          continue;
        }
        // Whole plots side by side: a gap narrower than a plot is lost ground.
        const score = Math.trunc(water / (side * side)) - (site.edge - x) * plan.plots.pointsPerRoadTile - ((site.edge - x) % side) * plan.plots.pointsPerRoadTile;
        if (score > bestScore) { bestScore = score; best = rect; }
      }
    }
    return best === null ? blocked(reason) : order({ kind: "placePlot", building: plan.plot, ...best });
  }

  /**
   * A job building on the civic strip of a street: it must touch a road, which the view does
   * not insist on, and lies nearest to the middle of the town. Ties are drawn.
   */
  function civic(view: SimView, kind: number, id: string, jobsMatter: boolean, town: Town, farthest = false, spendable = view.funds - plan.reserveFunds): Wish {
    if (site === null) return NOTHING;
    const def = kindDef(kind);
    if (view.placementCost(id) > spendable) return blocked("settler.reserve");
    if (jobsMatter && town.fullJobs + def.workers > view.city().workforce + plan.labourSlack) return blocked("settler.hands");
    const { width, height, layers } = view.grid;
    const keep = reserved();
    const [c0, c1] = civicSpan(site, plan.streets.civicColumns);
    // Not beside another of its kind while another street has room: two posts on one spot watch the same houses.
    const peers = (town.slots.get(kind) ?? []).map((slot) => ({ x: view.buildings.x[slot] as number, y: view.buildings.y[slot] as number }));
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

  function granary(view: SimView, town: Town): Wish {
    const wanted = Math.max(1, Math.ceil(view.city().population / plan.services.granaryResidentsEach));
    // The first one is built whatever the hands say: without it no harvest can be carried in.
    return have(town, kinds.granary) >= wanted ? NOTHING : civic(view, kinds.granary, plan.granary, have(town, kinds.granary) > 0, town);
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
    return built >= wanted ? NOTHING : civic(view, kinds.stall, plan.stall, built > 0, town);
  }

  function post(view: SimView, town: Town): Wish {
    if (view.city().population < plan.services.firstPostAtResidents) return NOTHING;
    const wanted = Math.min(plan.careless?.maxPosts ?? Infinity, Math.ceil(have(town, kinds.house) / plan.services.postLotsEach)) + pursuit(view).posts;
    return have(town, kinds.post) >= wanted ? NOTHING : civic(view, kinds.post, plan.post, true, town, plan.careless?.postAtStreetEnd === true);
  }

  /**
   * A building too large for the civic strip: beside any path of the town or of the road to it,
   * off the ground kept for streets and lots, as near the middle of the town as it fits.
   */
  function beside(view: SimView, kind: number, id: string): Wish {
    if (site === null) return NOTHING;
    const def = kindDef(kind);
    const { width, height, layers } = view.grid;
    const keep = reserved();
    const [c0] = civicSpan(site, plan.streets.civicColumns);
    const places: { x: number; y: number; far: number }[] = [];
    for (let y = 1; y + def.h < height; y++) {
      for (let x = 1; x + def.w < width; x++) {
        const rect: Rect = { x0: x, y0: y, x1: x + def.w - 1, y1: y + def.h - 1 };
        let touches = false;
        for (let k = 0; k < def.w && !touches; k++) touches = layers.road[(y - 1) * width + x + k] !== 0 || layers.road[(y + def.h) * width + x + k] !== 0;
        for (let k = 0; k < def.h && !touches; k++) touches = layers.road[(y + k) * width + x - 1] !== 0 || layers.road[(y + k) * width + x + def.w] !== 0;
        if (touches && !keep.some((strip) => overlaps(strip, rect))) places.push({ x, y, far: Math.max(Math.abs(x - c0), Math.abs(y - site.row)) });
      }
    }
    places.sort((p, q) => p.far - q.far || p.y - q.y || p.x - q.x);
    let reason = "settler.noPlace";
    for (const { x, y } of places) {
      const answer = noted(view.canPlaceBuilding(id, x, y), id, x, y);
      if (answer === null) return order({ kind: "placeBuilding", building: id, x, y });
      reason = answer;
    }
    return blocked(reason);
  }

  /**
   * The tax hall, once the town is worth taxing, and then its reckoners. The Council lends for
   * both, so they may take the purse below the plan's reserve; but the hall waits until the
   * reckoner can be paid for as well, because alone it only costs wages.
   */
  function hall(view: SimView, town: Town): Wish {
    if (purse === null || have(town, purse.hallKind) > 0 || view.city().population < purse.hallAtResidents) return NOTHING;
    if (view.spendable(purse.hall) < view.placementCost(purse.hall) + view.placementCost(purse.reckoner)) return blocked("settler.reserve");
    return beside(view, purse.hallKind, purse.hall);
  }
  function reckoner(view: SimView, town: Town): Wish {
    if (purse === null || have(town, purse.hallKind) === 0) return NOTHING;
    const wanted = Math.max(1, Math.ceil(view.city().population / purse.reckonerResidentsEach));
    return have(town, purse.reckonerKind) >= wanted ? NOTHING : civic(view, purse.reckonerKind, purse.reckoner, false, town, false, view.spendable(purse.reckoner));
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
    if (!affordable(view, view.placementCost(plan.well))) return blocked("settler.reserve");
    const wet = view.groundwater();
    const { width, height, layers } = view.grid;
    const keep = reserved();
    let best: { x: number; y: number }[] = [];
    let bestCover = 0;
    let reason = "settler.noPlace";
    for (let y = Math.max(0, site.row - 16); y <= Math.min(height - 1, site.row + 16); y++) {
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
    if (work.holdLots || built >= plan.lots.max + work.lots || (view.city().vacancy >= Math.max(plan.lots.vacancyBelow, work.vacancyBelow) && !onSpree(view, "houses"))) return NOTHING;
    const house = kindDef(kinds.house);
    const { width, layers } = view.grid;
    let reason: string | null = null;
    for (const strip of strips()) {
      // The free stretch of the strip, from its first free lot on.
      for (let x = strip.x0; x + house.w - 1 <= strip.x1; x += house.w) {
        if (layers.occupant[strip.y0 * width + x] !== -1) continue;
        const room = Math.min(plan.lots.perStep, plan.lots.max + work.lots - built, Math.trunc((strip.x1 - x + 1) / house.w));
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
    for (let slot = 0; slot < b.slots; slot++) {
      if (b.alive[slot] !== 1 || b.ruin[slot] !== RUIN_RUBBLE) continue;
      const x = b.x[slot] as number;
      const y = b.y[slot] as number;
      const answer = view.canRebuild(x, y);
      if (answer.reason !== null) return blocked(answer.reason);
      return affordable(view, answer.cost) ? order({ kind: "rebuild", x, y }) : blocked("settler.reserve");
    }
    return NOTHING;
  }

  /** The fixed order of the rules. */
  const RULES = (town: Town): Rule[] => {
    const rules: Rule[] = [
      { name: "letter", wish: letter },
      { name: "waste", wish: waste },
      { name: "spine", wish: spine },
      { name: "fieldRoad", wish: fieldRoad },
      { name: "rebuild", wish: rebuild },
      { name: "granary", wish: (view) => granary(view, town) },
      { name: "lots", wish: (view) => lots(view, town) },
      { name: "well", wish: (view) => well(view, town) },
      { name: "plots", wish: (view) => plots(view, town) },
      { name: "hall", wish: (view) => hall(view, town) },
      { name: "reckoner", wish: (view) => reckoner(view, town) },
      { name: "clearStalls", wish: (view) => clearStalls(view, town) },
      { name: "stall", wish: (view) => stall(view, town) },
      { name: "post", wish: (view) => post(view, town) },
    ];
    if (plan.careless?.peopleFirst !== true) return rules;
    // Lots and their water before the field road and the granary.
    const early = ["letter", "waste", "spine", "rebuild", "lots", "well"];
    return [...early.flatMap((name) => rules.filter((rule) => rule.name === name)), ...rules.filter((rule) => !early.includes(rule.name))];
  };

  /** What an accepted command changes in the settler's own picture of its town. */
  function remember(rule: string, command: Command): void {
    if (rule === "spine") open.push(0);
    if (rule === "fieldRoad" && command.kind === "placeRoad") fieldEnd = command.path[command.path.length - 2] as number;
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
      const view = port.view;
      for (let given = 0; given < plan.commandsPerDay; given++) {
        const town = count(view);
        let acted = false;
        for (const rule of RULES(town)) {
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
