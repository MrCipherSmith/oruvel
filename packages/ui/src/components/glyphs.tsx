// Code-drawn glyphs (PRD 5.5): simple filled shapes on a 16-unit grid, coloured by the
// text colour around them. No glyph carries text (UI-X3).

import type { BuildCategoryId } from "../bridge";
import plate from "./plate.module.css";

export type Trend = "rising" | "steady" | "falling";

const TREND_SHAPES: Readonly<Record<Trend, string>> = {
  rising: "M3 11.5 9.5 5H6V3h7v7h-2V6.5L4.5 13Z",
  steady: "M2 7h8.5L8 4.5 9.5 3l5 5-5 5L8 11.5 10.5 9H2Z",
  falling: "M3 4.5 9.5 11H6v2h7V6h-2v3.5L4.5 3Z",
};

export function PauseGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="2" width="3.5" height="12" rx="1" />
      <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
    </svg>
  );
}

export function TrendGlyph({ trend, label }: { readonly trend: Trend; readonly label: string }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" role="img" aria-label={label} data-trend={trend}>
      <path d={TREND_SHAPES[trend]} />
    </svg>
  );
}

export function CheckGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6.2 13.2 1.8 8.8l1.7-1.7 2.7 2.7 6.3-6.6 1.7 1.7Z" />
    </svg>
  );
}

// One shape per dock category (PRD 9.1), drawn for this game: a path, a hut, a drop, an ear
// of barley, stacked bricks, a jar, a shield, a flame and a stepped mound.
const EAR_SHAPE = "M8 .8c1.3 1.2 1.3 2.6 0 3.8-1.3-1.2-1.3-2.6 0-3.8ZM7.4 7.6C5.3 7.4 4.2 6.3 4.1 4.3c2.1.2 3.2 1.3 3.3 3.3ZM8.6 7.6c.1-2 1.2-3.1 3.3-3.3-.1 2-1.2 3.1-3.3 3.3ZM7.4 11C5.3 10.8 4.2 9.7 4.1 7.7c2.1.2 3.2 1.3 3.3 3.3ZM8.6 11c.1-2 1.2-3.1 3.3-3.3-.1 2-1.2 3.1-3.3 3.3ZM7.2 11.4h1.6v3.9H7.2Z";
const CATEGORY_SHAPES: Readonly<Record<BuildCategoryId, string>> = {
  roads: "M6.5 1h3l3 14h-9ZM7.6 3h.8v2.5h-.8ZM7.5 7h1v3h-1ZM7.4 11.5h1.2V14H7.4Z",
  homes: "M8 1.5 15 8h-2v6.5H9.5V10h-3v4.5H3V8H1Z",
  water_food: "M8 1.5c2.5 3.3 4.5 5.8 4.5 8.3a4.5 4.5 0 0 1-9 0c0-2.5 2-5 4.5-8.3Z",
  fields: EAR_SHAPE,
  materials_workshops: "M1 10h6v4.5H1ZM9 10h6v4.5H9ZM5 3.5h6V8H5Z",
  stores_trade: "M5 1.5h6v2l2 3v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-6l2-3Z",
  care: "M8 1 14 3.5v4c0 3.5-2.5 6-6 7.5-3.5-1.5-6-4-6-7.5v-4Z",
  worship: "M8 1c1 3 4 4.5 4 8.5a4 4 0 0 1-8 0c0-1.8.8-3 1.8-4 .2 1.5.9 2.2 1.6 2.4C7.2 6 7 3.5 8 1Z",
  works: "M1 14.5V11h3V7.5h3V4h2v3.5h3V11h3v3.5Z",
};

export function CategoryGlyph({ category }: { readonly category: BuildCategoryId }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd" data-glyph={category}>
      <path d={CATEGORY_SHAPES[category]} />
    </svg>
  );
}

/** A head and shoulders: the residents. */
export function PersonGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" data-glyph="person">
      <path d="M8 1.4a3.1 3.1 0 1 1 0 6.2 3.1 3.1 0 0 1 0-6.2ZM2 14.6c0-3.7 2.5-6 6-6s6 2.3 6 6Z" />
    </svg>
  );
}

/** Two rings, one behind the other: the money of this valley. */
export function RingsGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd" data-glyph="rings">
      <path d="M10 1.6a4.6 4.6 0 0 1 1.6 8.9 5.6 5.6 0 0 0-1-2 2.7 2.7 0 1 0-3.3-3.3 5.6 5.6 0 0 0-2 .2A4.6 4.6 0 0 1 10 1.6ZM6 5.8A4.6 4.6 0 1 1 6 15a4.6 4.6 0 0 1 0-9.2Zm0 1.9a2.7 2.7 0 1 0 0 5.4 2.7 2.7 0 0 0 0-5.4Z" />
    </svg>
  );
}

/** An ear of barley: a stalk with three pairs of grains and one at the tip. */
export function EarGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" data-glyph="ear">
      <path d={EAR_SHAPE} />
    </svg>
  );
}

/** A cord tied in a loop, its two ends hanging: a promise kept. */
export function TiedCordGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd" data-glyph="cord">
      <path d="M8 1a4 4 0 0 1 2.5 7.1l3.3 5.6-1.8 1L8 9.6l-4 5.1-1.8-1 3.3-5.6A4 4 0 0 1 8 1Zm0 2a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z" />
    </svg>
  );
}

/** A hanging cord with one large knot in it: one knot of the crown, asked for by name. */
export function OneKnotGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" data-glyph="knot">
      <path d="M7 1h2v3.6a3.6 3.6 0 0 1 2.2 5.2L9 11.9V15H7v-3.1L4.8 9.8A3.6 3.6 0 0 1 7 4.6Z" />
    </svg>
  );
}

/** A mallet: the demolish tool. */
export function DemolishGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 13 7.5 7l1.5 1.5L3 14.5ZM8 4.5 11.5 1 15 4.5 11.5 8Z" />
    </svg>
  );
}

export function CloseGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.4 2 8 6.6 12.6 2 14 3.4 9.4 8l4.6 4.6-1.4 1.4L8 9.4 3.4 14 2 12.6 6.6 8 2 3.4Z" />
    </svg>
  );
}

/** A triangle with a cut-out mark: an unmet requirement, a failing need. Never the only sign: text stands beside it. */
export function WarnGlyph({ label }: { readonly label?: string }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" fill-rule="evenodd" role={label === undefined ? undefined : "img"} aria-label={label} aria-hidden={label === undefined ? "true" : undefined}>
      <path d="M8 1.5 15 14.5H1ZM7.3 6h1.4v4.2H7.3ZM7.3 11.2h1.4v1.4H7.3Z" />
    </svg>
  );
}

/**
 * A small house and a quarter of an arrow over it: turns the building. The house and the short
 * arrow keep it apart from the arrows that go round and turn the view (CameraCluster.tsx).
 */
export function TurnBuildingGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd" data-glyph="turn-building">
      <path d="M5.3 5.8 10.4 10.2H9V15H1.6V10.2H.2ZM4.3 11.2H6.3V15H4.3ZM7 1.2A7.2 7.2 0 0 1 14.2 8.4H16L13.2 12 10.4 8.4H12.2A5.2 5.2 0 0 0 7 3.2Z" />
    </svg>
  );
}

/** A turned-back arrow: undo. */
export function UndoGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6 2 1.5 6.5 6 11V8h3.5a2.5 2.5 0 0 1 0 5H6v2h3.5a4.5 4.5 0 0 0 0-9H6Z" />
    </svg>
  );
}
