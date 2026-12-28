// What the signs over buildings say in words: what is wrong at this building and what helps,
// with its numbers and the town's. The label at a sign, the inspector and the first cards of
// the Herald read the same answer.
//
// The advice is not made here: it is the watch's own (`TownWatch.signAdvice`), so that a
// sign never says another thing than the card about the same trouble. This file adds the
// numbers of the one building, and what the watch leaves out because it is no news: a town
// that has no people yet, and hands that are free and not shared out yet.

import type { ContentDb, SignKind } from "@rc/content";
import type { BuildingReport, SimView } from "@rc/sim-core";
import type { SignLine, SignNote } from "@rc/ui";

import { monthsToFall } from "../refbook/careFacts";
import { craftWords } from "../refbook/craftFacts";
import { haulWords } from "../refbook/haulFacts";

/** What a stall says whose buyer brings nothing: the stores are empty, or they hold their food back. */
const NOTHING: ReadonlySet<BuildingReport | null> = new Set(["report.store.nothing", "report.store.held"]);

/** True for a stall that is at work and has nothing to sell, because its buyer finds no store to fetch from. */
export const nothingToSell = (view: SimView, content: ContentDb, slot: number): boolean =>
  content.buildings[view.buildings.kind[slot] ?? -1]?.role === "vendor" && NOTHING.has(view.buildings.report(slot)) && view.buildings.stockTotal(slot) === 0;

/** True for a workshop that stands because it has nothing to work with (mission 2). */
export const nothingToWorkWith = (view: SimView, slot: number): boolean => view.buildings.producer(slot)?.idle === "noInput";

/** The signs a building has a reason for now, by the simulation's own words. A house carries only the signs of danger, of worn walls and of sickness. */
export function signKinds(view: SimView, content: ContentDb, slot: number): SignKind[] {
  const { buildings } = view;
  if (slot < 0 || buildings.alive[slot] !== 1 || (buildings.burnDays[slot] ?? 0) > 0) return [];
  const report = content.buildings[buildings.kind[slot] ?? -1]?.role === "house" ? null : buildings.report(slot);
  const out: SignKind[] = report === "report.noRoad" ? ["noRoad"] : report === "report.noWorkers" || report === "report.idle" ? ["noHands"] : nothingToSell(view, content, slot) || nothingToWorkWith(view, slot) ? ["noGoods"] : [];
  if (buildings.fireMarked(slot)) out.push("fireRisk");
  if (buildings.wearMarked(slot)) out.push("worn");
  if ((buildings.sickDays[slot] ?? 0) > 0) out.push("sick");
  return out;
}

/**
 * How many tiles of road lie between a building and the nearest road: tiles still to lay when
 * nothing is in the way. 0 when one touches it, null in a town without roads.
 */
export function roadGap(view: SimView, slot: number): number | null {
  const { buildings, grid } = view;
  const { width, layers } = grid;
  const x0 = buildings.x[slot] ?? 0;
  const y0 = buildings.y[slot] ?? 0;
  const x1 = x0 + (buildings.w[slot] ?? 1) - 1;
  const y1 = y0 + (buildings.h[slot] ?? 1) - 1;
  let best: number | null = null;
  for (let tile = 0; tile < layers.road.length; tile++) {
    if (layers.road[tile] === 0) continue;
    const x = tile % width;
    const y = Math.floor(tile / width);
    const steps = Math.max(0, x0 - x, x - x1) + Math.max(0, y0 - y, y - y1) - 1;
    if (steps >= 0 && (best === null || steps < best)) best = steps;
  }
  return best;
}

/** Months until a risk that rises by `rise` a month reaches the value at which a fire can start: 0 when it is there, null when it does not rise. */
export function monthsToFire(risk: number, cap: number, rise: number): number | null {
  if (risk >= cap) return 0;
  return rise <= 0 ? null : Math.ceil((cap - risk) / rise);
}

export interface SignWordsDeps {
  readonly view: SimView;
  readonly content: ContentDb;
  /** The watch's advice about the trouble behind a sign. */
  advice(slot: number, kind: SignKind): SignLine;
}

/** Everything the signs over one building say, in the order in which they stand. */
export function signNotes(deps: SignWordsDeps, slot: number): SignNote[] {
  const { view, content } = deps;
  return signKinds(view, content, slot).map((kind): SignNote => {
    const note = noteOf(deps, slot, kind);
    // A whole street with one sign is one message: each of its signs says so.
    let others = 0;
    for (let other = 0; other < view.buildings.slots; other++) if (other !== slot && signKinds(view, content, other).includes(kind)) others++;
    return others === 0 ? note : { ...note, help: [...note.help, { key: "sign.others", params: { buildings: { key: "sign.buildings", count: others } } }] };
  });
}

function noteOf({ view, content, advice }: SignWordsDeps, slot: number, kind: SignKind): SignNote {
  const { buildings } = view;
  if (kind === "fireRisk") {
    const risk = buildings.fireRisk[slot] ?? 0;
    const cap = content.risk.eventAt;
    const months = monthsToFire(risk, cap, content.buildings[buildings.kind[slot] ?? -1]?.fireRisePerMonth ?? 0);
    return {
      kind, wrong: { key: "sign.fireRisk.wrong" },
      help: [
        months === null ? { key: "sign.fireRisk.now", params: { risk, cap } }
          : months === 0 ? { key: "sign.fireRisk.full", params: { cap } }
            : { key: "sign.fireRisk.grows", params: { risk, cap, months: { key: "guide.span.months", count: months } } },
        { key: "sign.fireRisk.watch" }, advice(slot, kind),
      ],
    };
  }
  if (kind === "worn") {
    const cap = content.risk.eventAt;
    const months = monthsToFall(view, content, slot);
    return {
      kind, wrong: { key: "sign.worn.wrong" },
      help: [
        months === 0 ? { key: "sign.worn.full", params: { cap } } : { key: "sign.worn.grows", params: { wear: buildings.wear[slot] ?? 0, cap, months: { key: "guide.span.months", count: months } } },
        { key: "sign.worn.mender" }, advice(slot, kind),
      ],
    };
  }
  if (kind === "sick") {
    const house = view.house(slot);
    const visited = house?.inCare === true;
    return {
      kind, wrong: { key: "sign.sick.wrong" },
      help: [{ key: "sign.sick.days", params: { days: { key: "guide.span.days", count: house?.sickDays ?? 0 } } }, ...(visited ? [{ key: "sign.sick.visited" }] : [{ key: "sign.sick.alone" }, advice(slot, kind)])],
    };
  }
  if (kind === "noRoad") {
    const gap = roadGap(view, slot);
    return {
      kind, wrong: { key: "sign.noRoad.wrong" },
      help: [...(gap === null ? [{ key: "sign.noRoad.none" }] : gap > 0 ? [{ key: "sign.noRoad.gap", params: { tiles: { key: "book.n.tiles", count: gap } } }] : []), advice(slot, kind)],
    };
  }
  if (kind === "noGoods") {
    const craft = craftWords(view, content, slot);
    if (craft !== null) return { kind, wrong: { key: "sign.noGoods.wrong.craft", params: { good: { key: craft.good } } }, help: [advice(slot, kind)] };
    const cause = haulWords(view, content, slot, "supply")?.cause;
    return { kind, wrong: { key: "sign.noGoods.wrong" }, help: [...(cause === undefined ? [] : [cause]), advice(slot, kind)] };
  }
  const staff = buildings.workers(slot);
  const city = view.city();
  return {
    kind, wrong: { key: staff > 0 ? "sign.noHands.wrong.short" : "sign.noHands.wrong", params: { staff, need: buildings.workersNeeded(slot) } },
    help: [
      advice(slot, kind),
      // With more places of work than hands, one building less helps as much as one family more.
      ...(city.population > 0 && city.jobs > city.workforce ? [{ key: "sign.noHands.clear" }] : []),
    ],
  };
}
