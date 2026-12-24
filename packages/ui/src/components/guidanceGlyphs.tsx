// Glyphs of guidance, drawn for this game on the same 16-unit grid as the others: a bell,
// a round mark and a lozenge for the two calmer kinds of message, a written sheet, a post
// with a pennant, a flight of steps, and the two marks of folding: a sheet drawn down to a
// line, and a line with a sheet drawn up from it. No glyph carries text (UI-X3).

import plate from "./plate.module.css";

export function BellGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5a4.2 4.2 0 0 1 4.2 4.2v3l1.6 2.6v1H2.2v-1l1.6-2.6v-3A4.2 4.2 0 0 1 8 1.5ZM6.3 13.3h3.4a1.7 1.7 0 0 1-3.4 0Z" />
    </svg>
  );
}

/** Info: a round mark. */
export function NewsGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="4.5" />
    </svg>
  );
}

/** Notice: a lozenge. */
export function NoticeGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.5 14.5 8 8 14.5 1.5 8Z" />
    </svg>
  );
}

export function SheetGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd">
      <path d="M3 1.5h7.5L13 4v10.5H3ZM5 5.2h6v1.2H5ZM5 7.8h6V9H5ZM5 10.4h4v1.2H5Z" />
    </svg>
  );
}

/** voice: to the letter before this one, or to the one after it. */
export function TurnGlyph({ step }: { readonly step: 1 | -1 }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d={step === 1 ? "M5 2.5 11.5 8 5 13.5Z" : "M11 2.5 4.5 8 11 13.5Z"} />
    </svg>
  );
}

export function PennantGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M4 1h1.6v14H4ZM6.6 2 13.5 4.6 6.6 7.2Z" />
    </svg>
  );
}

/** The guide put away: steps that rise, for "what next". */
export function StepsGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 14.5v-3.6h4.2V7.6h4.2V4.3h4.6v10.2Z" />
    </svg>
  );
}

/** Fold: an arrow head that comes down on a line, the edge the cards fold into. */
export function FoldGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 12.2h12v1.8H2ZM8 10.4 3.2 5.2h3.2V2h3.2v3.2h3.2Z" />
    </svg>
  );
}

/** Open: the arrow head rises from the line. */
export function UnfoldGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2 12.2h12v1.8H2ZM8 2l4.8 5.2H9.6v3.2H6.4V7.2H3.2Z" />
    </svg>
  );
}
