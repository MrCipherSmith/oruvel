// Autosave rotation (SAV-M7): a ring of slots "<prefix>0", "<prefix>1", ... The game keeps
// `size` good saves in the ring and writes each new one over the oldest of them.
//
// Damaged saves are never rotated away (SAV-X2): a slot marked damaged keeps its place and
// does not count towards `size`, so the ring grows by one position for each damaged save
// it is keeping. An overwrite therefore happens only when the ring holds `size` good saves,
// which means at least `size - 1` other good saves remain after it; with the smallest ring
// allowed (2), the save being replaced is never the only good one.
import { fail, ok } from "./result";
import type { SaveResult } from "./result";
import type { SaveIndex, SlotInfo, WriteMode } from "./storage";
import { isSlotId } from "./storage";

export interface RingSpec {
  /** Slot ids of the ring are this prefix followed by a position number, e.g. "city-1/auto/". */
  readonly prefix: string;
  /** Number of good saves the ring keeps. At least 2. */
  readonly size: number;
}

/** The rotating autosaves of SAV-M7: three slots. */
export const AUTOSAVE_RING_SIZE = 3;

export interface RotationChoice {
  readonly slotId: string;
  readonly mode: WriteMode;
  /** The good save that will be overwritten, or null when an unused position is taken. */
  readonly replaces: SlotInfo | null;
  /** Damaged saves the ring is keeping. They are reported, never touched. */
  readonly damagedKept: readonly string[];
}

function positionOf(slotId: string, prefix: string): number {
  if (!slotId.startsWith(prefix)) return -1;
  const rest = slotId.slice(prefix.length);
  return /^(0|[1-9][0-9]{0,6})$/.test(rest) ? Number(rest) : -1;
}

/** The slots of a ring, newest first. */
export function ringSlots(index: SaveIndex, ring: RingSpec): SlotInfo[] {
  return index.slots.filter((slot) => positionOf(slot.slotId, ring.prefix) >= 0).sort((a, b) => b.seq - a.seq);
}

/**
 * Where the next autosave of a ring goes. Pure: the index in, the choice out.
 *
 * `keep` names saves that must not be written over now, such as the save the running city
 * was opened from and a save that is about to be loaded. A kept save still counts towards
 * `size`; the oldest good save that is not kept is replaced. When every good save of a full
 * ring is kept, the ring takes one more position instead.
 */
export function chooseRingSlot(index: SaveIndex, ring: RingSpec, keep: readonly string[] = []): SaveResult<RotationChoice> {
  if (!Number.isSafeInteger(ring.size) || ring.size < 2 || !isSlotId(`${ring.prefix}0`)) {
    return fail("save.unsupported.ring", "a ring needs a slot prefix and at least two slots");
  }
  const slots = ringSlots(index, ring);
  const good = slots.filter((slot) => slot.status !== "damaged");
  const damagedKept = slots.filter((slot) => slot.status === "damaged").map((slot) => slot.slotId).sort();
  const replaceable = good.filter((slot) => !keep.includes(slot.slotId));
  const oldest = replaceable[replaceable.length - 1];
  if (good.length < ring.size || oldest === undefined) {
    const used = slots.map((slot) => positionOf(slot.slotId, ring.prefix));
    let position = 0;
    while (used.includes(position)) position++;
    return ok({ slotId: `${ring.prefix}${String(position)}`, mode: "create", replaces: null, damagedKept });
  }
  return ok({ slotId: oldest.slotId, mode: "replace", replaces: oldest, damagedKept });
}
