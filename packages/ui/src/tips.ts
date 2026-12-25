// Where a small plate of words stands beside the thing it speaks of (D_hints_and_topics): for the
// words of a sign (components/Tips.tsx) and for a hint (components/HintCard.tsx). Pure.

export interface Rect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export type TipSide = "above" | "below" | "left" | "right";

export interface TipPlace {
  readonly side: TipSide;
  readonly left: number;
  readonly top: number;
  /** Where on the plate's edge its pointer stands, in pixels from the plate's start of that edge. */
  readonly tip: number;
}

/** The room between the plate and the thing, for its pointer, and what stays free at the window's edge. */
const GAP = 8;
const EDGE = 6;
/** The pointer stays off the plate's round corners. */
const CORNER = 14;

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(Math.max(low, high), value));

/** The first side with room, in the order given; with room nowhere the side that has the most, pushed inside the window. */
export function placeTip(target: Rect, size: { readonly width: number; readonly height: number }, window: { readonly width: number; readonly height: number }, order: readonly TipSide[] = ["below", "above", "left", "right"]): TipPlace {
  const room: Readonly<Record<TipSide, number>> = {
    above: target.top - GAP - EDGE - size.height,
    below: window.height - EDGE - target.bottom - GAP - size.height,
    left: target.left - GAP - EDGE - size.width,
    right: window.width - EDGE - target.right - GAP - size.width,
  };
  const side = order.find((one) => room[one] >= 0) ?? order.reduce((best, one) => (room[one] > room[best] ? one : best));
  const middle = { x: (target.left + target.right) / 2, y: (target.top + target.bottom) / 2 };
  const across = side === "above" || side === "below";
  const left = clamp(across ? middle.x - size.width / 2 : side === "left" ? target.left - GAP - size.width : target.right + GAP, EDGE, window.width - EDGE - size.width);
  const top = clamp(across ? (side === "above" ? target.top - GAP - size.height : target.bottom + GAP) : middle.y - size.height / 2, EDGE, window.height - EDGE - size.height);
  const tip = across ? clamp(middle.x - left, CORNER, size.width - CORNER) : clamp(middle.y - top, CORNER, size.height - CORNER);
  return { side, left: Math.round(left), top: Math.round(top), tip: Math.round(tip) };
}

/** The words of a sign: its first line is the name; what follows says more and comes a moment later. */
export function tipWords(title: string): { readonly name: string; readonly more: string } {
  const end = title.indexOf("\n");
  return end < 0 ? { name: title.trim(), more: "" } : { name: title.slice(0, end).trim(), more: title.slice(end + 1).trim() };
}
