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

/** A folded letter that waits to be read. */
export function AskedGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd">
      <path d="M1 3h14v10.5H1ZM1.9 5.7 8 10.4l6.1-4.7-1-1.3L8 8.4 2.9 4.4Z" />
    </svg>
  );
}

/** The time that is left: a jar that runs out into another. */
export function TimeLeftGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd">
      <path d="M3 1.5h10V3h-1c0 2.4-1 3.8-2.6 5C11 9.2 12 10.6 12 13h1v1.5H3V13h1c0-2.4 1-3.8 2.6-5C5 6.8 4 5.4 4 3H3ZM5.6 3c.1 1.1.5 1.9 1 2.5h2.8c.5-.6.9-1.4 1-2.5ZM8 9.2c-1.3.9-2 1.9-2.3 3.1h4.6C10 11.1 9.3 10.1 8 9.2Z" />
    </svg>
  );
}

/** A bowl with food in it: who has something to eat at home. */
export function BowlGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 8h13a6.5 6.5 0 0 1-4 5.6V15h-5v-1.4a6.5 6.5 0 0 1-4-5.6ZM3 6.8C3.6 4.4 5.5 3.2 8 3.2s4.4 1.2 5 3.6Z" />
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

/** Fold: an angle that points down, to the edge the cards fold into. No line under it: an arrow on a line is a file's sign. */
export function FoldGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 12 1.7 5.7 3.3 4.1 8 8.8l4.700-4.700 1.600 1.600Z" />
    </svg>
  );
}

/** On to the next line of a card. */
export function NextGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5.2 2.6 11 8l-5.800 5.400V9.800L7 8 5.200 6.200Z" />
    </svg>
  );
}

/** Open: the same angle, upwards. */
export function UnfoldGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 4 14.300 10.300 12.700 11.900 8 7.200 3.300 11.900 1.700 10.300Z" />
    </svg>
  );
}
