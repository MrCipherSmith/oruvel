// What the town's watch does for one building, and what a patrol building's round covers:
// read from the simulation view and nothing else (D_reference_book). No rule lives here. The
// rules are the core's (`sendPatrols`, `patrolChoose`, `wardenPasses`); the view's read-only
// answers `patrol`, `roundSteps` and `roundStepsTo` say what follows from them, and this file
// turns those into the sentences of a panel:
//
//   - `watchOver`: why a building's fire risk is not taken off, as one cause (no post, a post
//     without a road, a post without hands, a road that does not join, a round that ends
//     short, or a round that reaches and has not come this way), with the distance;
//   - `roundOf`: a patrol building's round in numbers, the ground it can look after, and how
//     much of that its last rounds passed.

import type { BuildingKindDef, ContentDb, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";
import type { BookTopic, TextParams } from "@rc/ui";

export type WatchCause = "noPost" | "noRoad" | "noHands" | "apart" | "far" | "seldom" | "seldomSlow";

export interface WatchVerdict {
  readonly cause: WatchCause;
  /** The post the verdict is about (its slot), or -1 in a town without one. */
  readonly post: number;
  /** Road steps from that post's road tile to the nearest tile from which the building is looked after; -1 when no road leads there. */
  readonly steps: number;
  /** Road steps the watchman takes before he turns home. */
  readonly budget: number;
  readonly staff: number;
  readonly need: number;
  /** Days between two rounds with the hands the post has now; 0 while it sends nobody. */
  readonly every: number;
}

const RUBBLE = 1;

/** The live watch posts: buildings whose patrol walker carries the fire service, or another one that is asked for (careFacts.ts). */
export function watchPosts(view: SimView, content: ContentDb, service: number = content.risk.fireService): number[] {
  const buildings = view.buildings;
  const posts: number[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1 || buildings.ruin[slot] === RUBBLE) continue;
    const kind = content.buildings[buildings.kind[slot] ?? -1];
    if (kind?.patrol != null && kind.service === service) posts.push(slot);
  }
  return posts;
}

/**
 * Why nobody takes the fire risk off the building in `target`. The best post decides: one
 * that works and reaches it, else one that would reach it, else the nearest that works.
 * With another service: why no healer or no mender comes (careFacts.ts).
 */
export function watchOver(view: SimView, content: ContentDb, target: number, service: number = content.risk.fireService): WatchVerdict {
  const buildings = view.buildings;
  let best: WatchVerdict | null = null;
  let bestRank = 99;
  for (const post of watchPosts(view, content, service)) {
    const round = buildings.patrol(post);
    if (round === null) continue;
    const steps = buildings.roundStepsTo(post, target);
    const staff = buildings.workers(post);
    const need = buildings.workersNeeded(post);
    const works = round.block === "none";
    const inReach = steps >= 0 && steps <= round.stepBudget;
    const cause: WatchCause = works
      ? inReach ? (staff < need ? "seldomSlow" : "seldom") : steps < 0 ? "apart" : "far"
      : round.block === "road" ? "noRoad" : "noHands";
    // A post that works and reaches comes first; then a working post that is too far; then
    // one that would reach if it had its hands; a post without a road last.
    const rank = cause === "seldom" || cause === "seldomSlow" ? 0 : cause === "far" ? 1 : cause === "noHands" && inReach ? 2 : cause === "apart" ? 3 : cause === "noHands" ? 4 : 5;
    const closer = best !== null && rank === bestRank && steps >= 0 && (best.steps < 0 || steps < best.steps);
    if (best === null || rank < bestRank || closer) {
      best = { cause, post, steps, budget: round.stepBudget, staff, need, every: round.intervalNow };
      bestRank = rank;
    }
  }
  return best ?? { cause: "noPost", post: -1, steps: -1, budget: 0, staff: 0, need: 0, every: 0 };
}

const tiles = (count: number): TextParams[string] => ({ key: "book.n.tiles", count });
const days = (count: number): TextParams[string] => ({ key: "guide.span.days", count });
const within = (count: number): TextParams[string] => ({ key: "guide.span.tiles", count });

/** The verdict as one sentence of the catalogue, with the numbers that sentence names and no others. */
export function watchCauseLine(verdict: WatchVerdict, words: TextKey = "ui.watch.cause"): { readonly key: TextKey; readonly params: TextParams } {
  const key: TextKey = `${words}.${verdict.cause}`;
  const reach = { steps: tiles(Math.max(0, verdict.steps)), budget: tiles(verdict.budget) };
  const crew = { staff: verdict.staff, need: verdict.need };
  switch (verdict.cause) {
    case "noHands":
      return { key, params: crew };
    case "far":
      return { key, params: reach };
    case "seldom":
      return { key, params: { ...reach, days: days(verdict.every) } };
    case "seldomSlow":
      return { key, params: { ...reach, ...crew, days: days(verdict.every) } };
    default:
      return { key, params: {} };
  }
}

/** The same for the Herald's card about several buildings: the advice that fits the commonest cause. */
export function watchAdviceKey(cause: WatchCause): TextKey {
  return `herald.fire.risk.advice.${cause}`;
}

/** The Almanac's topic for a building kind's panel ("how it works"), or null. */
export function bookTopicOf(kind: BuildingKindDef, content: ContentDb): BookTopic | null {
  if (kind.plot !== null) return "plots";
  if (content.town !== null) {
    if (kind.role === "hall" || (kind.service >= 0 && kind.service === content.town.taxService)) return "purse";
    if (kind.producer !== null && kind.producer !== undefined) return "crafts";
    if (kind.role === "storage" && !(kind.storage?.accepts.includes("food") ?? true)) return "crafts";
    if (content.townRisk !== null && kind.service >= 0 && kind.service === content.townRisk.wear.service) return "wear";
    if (content.townRisk !== null && kind.service >= 0 && kind.service === content.town.healService) return "health";
    if (content.keepers?.keepers.some((keeper) => keeper.service === kind.service) === true) return "keepers";
    if (kind.role === "service_post" && kind.service !== content.risk.fireService) return "services";
  }
  if (kind.water !== null) return "water";
  if (kind.patrol !== null && kind.service === content.risk.fireService) return "watch";
  if (kind.storage !== null || kind.vendor !== null) return "food";
  return null;
}

export interface TileRect { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export interface RoundFacts {
  readonly walkerKey: TextKey;
  /** True for a watchman and a mender: their rounds look after every building that can burn or wear. False for those who call at homes. */
  readonly watch: boolean;
  /** True for a mender alone. */
  readonly mends: boolean;
  readonly budget: number;
  readonly radius: number;
  /** Days between two rounds by the data, and with the hands it has now (0 = sends nobody). */
  readonly everyFull: number;
  readonly every: number;
  readonly staff: number;
  readonly need: number;
  readonly block: "none" | "rubble" | "road" | "hands" | "goods";
  readonly out: boolean;
  readonly daysToNext: number;
  /** Road tiles the walker can stand on. */
  readonly roadTiles: number;
  /** Buildings that can burn (a watch) or lived-in houses (a vendor) within the radius of those tiles, and houses among them. */
  readonly inReach: number;
  readonly housesInReach: number;
  /** Rounds kept in the trace, and how many of the buildings in reach they passed. */
  readonly rounds: number;
  readonly passed: number;
  /** The ground the round can look after, as rectangles of tiles: for the wash on the map. */
  readonly ground: readonly TileRect[];
}

/** The round of a patrol building in a live slot, or null for a kind that sends no patrol walker. */
export function roundOf(view: SimView, content: ContentDb, slot: number): RoundFacts | null {
  const buildings = view.buildings;
  const round = buildings.patrol(slot);
  const kind = content.buildings[buildings.kind[slot] ?? -1];
  if (round === null || kind === undefined) return null;
  const width = view.grid.width;
  const height = view.grid.height;
  const radius = content.walkers.serviceRadius;
  const mends = content.townRisk !== null && kind.service === content.townRisk.wear.service;
  const watch = kind.service === content.risk.fireService || mends;
  // Copied at once: the view fills one array anew with each call.
  const steps = Int16Array.from(buildings.roundSteps(slot) as ArrayLike<number>);
  const near = (from: Uint8Array | Int16Array, wanted: (value: number) => boolean): Uint8Array => {
    const mask = new Uint8Array(width * height);
    for (let t = 0; t < from.length; t++) {
      if (!wanted(from[t] ?? -1)) continue;
      const x = t % width;
      const y = Math.floor(t / width);
      for (let ty = Math.max(0, y - radius); ty <= Math.min(height - 1, y + radius); ty++) {
        for (let tx = Math.max(0, x - radius); tx <= Math.min(width - 1, x + radius); tx++) mask[ty * width + tx] = 1;
      }
    }
    return mask;
  };
  const reach = near(steps, (value) => value >= 0 && value <= round.stepBudget);
  let roadTiles = 0;
  for (let t = 0; t < steps.length; t++) if ((steps[t] ?? -1) >= 0 && (steps[t] ?? -1) <= round.stepBudget) roadTiles += 1;
  const traces = buildings.traces(slot).filter((trace) => trace.length > 0);
  const walked = new Uint8Array(width * height);
  for (const trace of traces) for (const tile of trace) if (tile >= 0 && tile < walked.length) walked[tile] = 1;
  const passedMask = near(walked, (value) => value === 1);
  const touches = (mask: Uint8Array, other: number): boolean => {
    const x0 = buildings.x[other] ?? 0;
    const y0 = buildings.y[other] ?? 0;
    for (let y = y0; y < y0 + (buildings.h[other] ?? 1); y++) {
      for (let x = x0; x < x0 + (buildings.w[other] ?? 1); x++) if (mask[y * width + x] === 1) return true;
    }
    return false;
  };
  const counts = (other: number, otherKind: BuildingKindDef): boolean =>
    mends ? buildings.canWear(other) : watch ? otherKind.fireRisePerMonth > 0 && otherKind.plot === null : otherKind.role === "house" && (view.buildings.residents[other] ?? 0) > 0;
  let inReach = 0;
  let housesInReach = 0;
  let passed = 0;
  for (let other = 0; other < buildings.slots; other++) {
    if (other === slot || buildings.alive[other] !== 1 || buildings.ruin[other] === RUBBLE) continue;
    const otherKind = content.buildings[buildings.kind[other] ?? -1];
    if (otherKind === undefined || !counts(other, otherKind) || !touches(reach, other)) continue;
    inReach += 1;
    if (otherKind.role === "house") housesInReach += 1;
    if (touches(passedMask, other)) passed += 1;
  }
  // The ground as runs of each row.
  const ground: TileRect[] = [];
  for (let y = 0; y < height; y++) {
    let from = -1;
    for (let x = 0; x <= width; x++) {
      const on = x < width && reach[y * width + x] === 1;
      if (on && from < 0) from = x;
      if (!on && from >= 0) {
        ground.push({ x: from, y, w: x - from, h: 1 });
        from = -1;
      }
    }
  }
  return {
    walkerKey: content.walkers.kinds[round.walkerKind]?.nameKey ?? kind.nameKey, watch, mends, budget: round.stepBudget, radius,
    everyFull: round.intervalDays, every: round.intervalNow, staff: buildings.workers(slot), need: buildings.workersNeeded(slot),
    block: round.block, out: round.out, daysToNext: round.daysToNext, roadTiles, inReach, housesInReach, rounds: traces.length, passed, ground,
  };
}

export interface RoundNote { readonly key: TextKey; readonly params?: TextParams; readonly warn?: boolean }

/**
 * The round in a town that pays its own way (D_m2_panels): one line of numbers, and one
 * more only when something is wrong. There are many kinds of round there, and the panel has the
 * building's own line on what it does.
 */
export function shortRoundNotes(facts: RoundFacts): RoundNote[] {
  const walker = { key: facts.walkerKey };
  if (facts.block === "rubble") return [];
  return [
    { key: facts.watch ? "ui.inspector.round.short.watch" : "ui.inspector.round.short", params: { days: days(facts.every > 0 ? facts.every : facts.everyFull), steps: tiles(facts.budget), count: facts.inReach } },
    // No road and no hands are said by the panel's first line already.
    ...(facts.block === "goods" ? [{ key: "ui.inspector.round.blocked.goods" as TextKey, params: { walker }, warn: true }]
      : facts.block === "none" && facts.every > facts.everyFull ? [{ key: "ui.inspector.round.short.slow" as TextKey, params: { staff: facts.staff, need: facts.need }, warn: true }]
        : facts.block === "none" && facts.inReach === 0 ? [{ key: (facts.mends ? "ui.inspector.round.reachNone.mender" : facts.watch ? "ui.inspector.round.reachNone.watch" : "ui.inspector.round.reachNone.vendor") as TextKey, warn: true }] : []),
  ];
}

/** The round as the lines of the building's panel. */
export function roundNotes(facts: RoundFacts): RoundNote[] {
  const walker = { key: facts.walkerKey };
  const notes: RoundNote[] = [{
    key: facts.watch ? "ui.inspector.round.watch" : "ui.inspector.round.vendor",
    params: { walker, days: days(facts.everyFull), steps: tiles(facts.budget), radius: within(facts.radius) },
  }];
  // Why nobody leaves from here now: the one thing that is missing, by name.
  if (facts.block === "road") notes.push({ key: "ui.inspector.round.blocked.road", params: { walker }, warn: true });
  else if (facts.block === "hands") notes.push({ key: "ui.inspector.round.blocked.hands", params: { walker, staff: facts.staff, need: facts.need }, warn: true });
  else if (facts.block === "goods") notes.push({ key: "ui.inspector.round.blocked.goods", params: { walker }, warn: true });
  else if (facts.every > facts.everyFull) notes.push({ key: "ui.inspector.round.slow", params: { walker, staff: facts.staff, need: facts.need, days: days(facts.every) }, warn: true });
  if (facts.block !== "road" && facts.block !== "rubble") {
    notes.push(facts.inReach === 0
      ? { key: facts.watch ? "ui.inspector.round.reachNone.watch" : "ui.inspector.round.reachNone.vendor", warn: true }
      : { key: facts.watch ? "ui.inspector.round.reach.watch" : "ui.inspector.round.reach.vendor", params: { count: facts.inReach, houses: facts.housesInReach } });
    // How many the last rounds passed is said beside the walks drawn on the map (overview/rounds.ts).
  }
  return notes;
}
