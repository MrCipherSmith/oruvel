// Which buildings carry which signs, which of them in full, and where on its roof a sign
// stands: the part of the sign layer that needs no engine (buildingSigns.ts draws it).
//
// Many at once. Three idle posts and four idle granaries want one thing, more hands, and
// seven equal signs would say it seven times and hide the town. So only the first few of a
// kind carry the sign in full and the others the small one; the counts are tunables
// (`fullSigns`). First come
//   noHands   the buildings that are served first when hands are shared out (the sector's
//             order, then the older one): the next newcomers go there;
//   noRoad    the older ones;
//   fireRisk  the ones in the greatest danger, then the older ones;
//   noGoods   the older stalls and workshops;
//   worn      the most worn ones, then the older ones;
//   sick      the houses that will be ill for the longest.
// And a full sign keeps its distance from the next of its kind (`fullSignSpacing`), so that a
// street of houses in the same danger is one large sign with small ones about it.
// The order depends on the town alone and not on the view, so that no sign changes its size
// because the player looks around.

import { SIGN_KINDS, type ContentDb, type SignKind, type ViewSignsDef } from "@rc/content";
import type { SimView } from "@rc/sim-core";

/** A point of a model, in its own frame. */
export interface RoofPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/** A sign over a building, as the layer is to draw it. */
export interface PlannedSign {
  readonly building: number;
  readonly slot: number;
  readonly kind: SignKind;
  readonly full: boolean;
  /** Its place among the signs of its building, and how many those are: they stand side by side. */
  readonly index: number;
  readonly of: number;
}

/** Why a building stands idle, as the sign that says so; null while it works or has another trouble. */
export function idleSign(report: string | null): "noHands" | "noRoad" | null {
  return report === "report.noRoad" ? "noRoad" : report === "report.noWorkers" || report === "report.idle" ? "noHands" : null;
}

/** The signs of one building, in the order in which they stand. A burning building and rubble have none. */
function signsOf(view: SimView, content: ContentDb, slot: number, today: number, tuning: ViewSignsDef): SignKind[] {
  const { buildings } = view;
  const kind = content.buildings[buildings.kind[slot] ?? -1];
  if (kind === undefined || (buildings.burnDays[slot] ?? 0) > 0) return [];
  const out: SignKind[] = [];
  if (kind.role !== "house" && kind.plot === null) {
    const idle = idleSign(buildings.report(slot));
    // Hands are shared out at the turn of the day: a building of today has not had its turn.
    // A stall that works and has nothing to sell, because its buyer finds no store to fetch from.
    const report = buildings.report(slot);
    if (kind.role === "vendor" && (report === "report.store.nothing" || report === "report.store.held") && buildings.stockTotal(slot) === 0) out.push("noGoods");
    // A workshop that has nothing to work with. One that is full has no sign: its goods are safe.
    if (buildings.producer(slot)?.idle === "noInput") out.push("noGoods");
    if (idle === "noRoad" || (idle === "noHands" && (buildings.builtDay[slot] ?? 0) + tuning.handsGraceDays < today)) out.push(idle);
  }
  if (buildings.fireMarked(slot)) out.push("fireRisk");
  if (buildings.wearMarked(slot)) out.push("worn");
  if ((buildings.sickDays[slot] ?? 0) > 0) out.push("sick");
  return out;
}

export function planSigns(view: SimView, content: ContentDb, tuning: ViewSignsDef): PlannedSign[] {
  const { buildings } = view;
  const today = Math.floor(view.tick / Math.max(1, content.calendar.ticksPerDay));
  const found: { slot: number; building: number; kind: SignKind; index: number; of: number }[] = [];
  for (let slot = 0; slot < buildings.slots; slot++) {
    if (buildings.alive[slot] !== 1) continue;
    const signs = signsOf(view, content, slot, today, tuning);
    signs.forEach((kind, index) => found.push({ slot, building: buildings.idAt(slot), kind, index, of: signs.length }));
  }
  const older = (a: { slot: number }, b: { slot: number }): number => (buildings.builtDay[a.slot] ?? 0) - (buildings.builtDay[b.slot] ?? 0) || a.slot - b.slot;
  const sector = (entry: { slot: number }): number => content.buildings[buildings.kind[entry.slot] ?? -1]?.sector ?? 0;
  const first: Readonly<Record<SignKind, (a: { slot: number }, b: { slot: number }) => number>> = {
    noHands: (a, b) => sector(a) - sector(b) || older(a, b),
    noRoad: older,
    noGoods: older,
    fireRisk: (a, b) => (buildings.fireRisk[b.slot] ?? 0) - (buildings.fireRisk[a.slot] ?? 0) || older(a, b),
    worn: (a, b) => (buildings.wear[b.slot] ?? 0) - (buildings.wear[a.slot] ?? 0) || older(a, b),
    sick: (a, b) => (buildings.sickDays[b.slot] ?? 0) - (buildings.sickDays[a.slot] ?? 0) || older(a, b),
  };
  /** Tiles between two footprints: the longer of the ways across and along. */
  const apart = (a: number, b: number): number => {
    const gap = (at: ArrayLike<number>, size: ArrayLike<number>): number => Math.max((at[a] ?? 0) - (at[b] ?? 0) - (size[b] ?? 1), (at[b] ?? 0) - (at[a] ?? 0) - (size[a] ?? 1)) + 1;
    return Math.max(gap(buildings.x, buildings.w), gap(buildings.y, buildings.h));
  };
  return SIGN_KINDS.flatMap((kind) => {
    const chosen: number[] = [];
    return found.filter((entry) => entry.kind === kind).sort(first[kind]).map((entry): PlannedSign => {
      const full = chosen.length < tuning.fullSigns[kind] && chosen.every((slot) => apart(slot, entry.slot) >= tuning.fullSignSpacing[kind]);
      if (full) chosen.push(entry.slot);
      return { ...entry, full };
    });
  });
}

/** Of a model's height: corners this near the top count as its top, and a roof lower than this at the middle of them is a yard. */
const TOP_SHARE = 0.92;
const YARD_SHARE = 0.6;

/**
 * Where a sign stands on a model: over the middle of what reaches highest, on the surface
 * there. The middle of the footprint would not do: a granary's is its yard, and a sign over it
 * hung in the air beside the domes and seemed to belong to the house behind. When the
 * middle of the highest parts is itself open ground (domes around a yard), the highest
 * corner nearest to it is taken.
 */
export function roofPoint(positions: ArrayLike<number>, indices: ArrayLike<number>): RoofPoint {
  let top = 0;
  for (let i = 1; i < positions.length; i += 3) top = Math.max(top, positions[i] ?? 0);
  let x = 0;
  let z = 0;
  let count = 0;
  for (let i = 0; i < positions.length; i += 3) {
    if ((positions[i + 1] ?? 0) < top * TOP_SHARE) continue;
    x += positions[i] ?? 0;
    z += positions[i + 2] ?? 0;
    count += 1;
  }
  if (count === 0) return { x: 0, y: top, z: 0 };
  x /= count;
  z /= count;
  let y = surfaceAt(positions, indices, x, z);
  if (y >= top * YARD_SHARE) return { x, y, z };
  let nearest = Number.POSITIVE_INFINITY;
  const middle = { x, z };
  for (let i = 0; i < positions.length; i += 3) {
    const height = positions[i + 1] ?? 0;
    const away = Math.hypot((positions[i] ?? 0) - middle.x, (positions[i + 2] ?? 0) - middle.z);
    if (height < top * TOP_SHARE || away >= nearest) continue;
    nearest = away;
    x = positions[i] ?? 0;
    y = height;
    z = positions[i + 2] ?? 0;
  }
  return { x, y, z };
}

/** The highest surface over a point of the ground, or 0 where the model has none. */
function surfaceAt(positions: ArrayLike<number>, indices: ArrayLike<number>, x: number, z: number): number {
  const part = (corner: number, axis: number): number => positions[(indices[corner] ?? 0) * 3 + axis] ?? 0;
  let best = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const ax = part(i, 0);
    const az = part(i, 2);
    const bx = part(i + 1, 0) - ax;
    const bz = part(i + 1, 2) - az;
    const cx = part(i + 2, 0) - ax;
    const cz = part(i + 2, 2) - az;
    const area = bx * cz - cx * bz;
    if (Math.abs(area) < 1e-9) continue;
    const b = ((x - ax) * cz - cx * (z - az)) / area;
    const c = (bx * (z - az) - (x - ax) * bz) / area;
    if (b < -1e-6 || c < -1e-6 || b + c > 1 + 1e-6) continue;
    best = Math.max(best, part(i, 1) * (1 - b - c) + part(i + 1, 1) * b + part(i + 2, 1) * c);
  }
  return best;
}
