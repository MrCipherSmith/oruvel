// Which buildings make the ground around them a worse place to live, said before one is placed and
// named when a house has suffered from it (evening builder D-5: a clay pit put two houses down a step,
// and neither its card nor the Herald's named it). The numbers are the content's own (`desirability`
// of a building kind) and fall off with distance as the core has them (systems/desirability).

import type { ContentDb, TextKey } from "@rc/content";
import type { SimView } from "@rc/sim-core";

import { span } from "./townFacts";
import type { FloodLine, GroundRect } from "./floodOutlook";

/** Tiles between two footprints, a diagonal counted as one; 0 when they touch the same tile. */
const gap = (a: GroundRect, b: GroundRect): number =>
  Math.max(0, b.x - (a.x + a.w - 1), a.x - (b.x + b.w - 1), b.y - (a.y + a.h - 1), a.y - (b.y + b.h - 1));

const rectAt = ({ buildings }: SimView, slot: number): GroundRect =>
  ({ x: buildings.x[slot] ?? 0, y: buildings.y[slot] ?? 0, w: buildings.w[slot] ?? 1, h: buildings.h[slot] ?? 1 });

/** The name of the building that takes most from the place of a house, or null when none does. */
export function spoilerOf(view: SimView, content: ContentDb, house: number): TextKey | null {
  const { buildings } = view;
  const home = rectAt(view, house);
  let worst = 0;
  let name: TextKey | null = null;
  for (let slot = 0; slot < buildings.slots; slot++) {
    const kind = buildings.alive[slot] === 1 ? content.buildings[buildings.kind[slot] ?? -1] : undefined;
    const stamp = kind?.desirability ?? null;
    if (kind === undefined || stamp === null || stamp.amount >= 0) continue;
    const away = gap(home, rectAt(view, slot));
    const takes = away > stamp.reach ? 0 : Math.trunc((stamp.amount * (stamp.reach + 1 - away)) / (stamp.reach + 1));
    if (takes < worst) {
      worst = takes;
      name = kind.nameKey;
    }
  }
  return name;
}

/** What the building in hand would do to its neighbours at this place: a plain line under the price, or nothing for a kind that harms nobody. */
export function neighbourLines(view: SimView, content: ContentDb, building: string, rect: GroundRect): FloodLine[] {
  const stamp = content.buildings.find((kind) => kind.id === building)?.desirability ?? null;
  if (stamp === null || stamp.amount >= 0) return [];
  const { buildings } = view;
  let homes = 0;
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] === 1 && content.buildings[buildings.kind[slot] ?? -1]?.role === "house" && gap(rectAt(view, slot), rect) <= stamp.reach) homes += 1;
  }
  const reach = span("tiles", stamp.reach);
  return [homes === 0 ? { key: "ui.hint.spoils", params: { reach }, warn: false } : { key: "ui.hint.spoils.homes", params: { reach, houses: span("houses", homes) }, warn: true }];
}
