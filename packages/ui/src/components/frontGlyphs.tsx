// Code-drawn glyphs of the title and saves screens (PRD 5.5): filled shapes on the 16-unit
// grid of `glyphs.tsx`, coloured by the text around them. None carries a letter or a digit
// (UI-X3); the mark inside the notice and warning shapes is a bar over a dot, as on the
// project's glyph sheet. A glyph is decoration beside its word and is hidden from readers.

import type { SaveKind } from "../front";
import plate from "./plate.module.css";
import { arcPath } from "./yearRingGeometry";

const SHAPES = {
  /** A reed pen over the line it has just written: saved by hand. */
  manual: "M11.9 1.2 14.8 4.1 7.2 11.7 3.2 12.8 4.3 8.8ZM2 14h12v1.5H2Z",
  /** An arrow that comes round again: the game saves by itself, in rotation. */
  auto: "M8 2.2a5.8 5.8 0 1 0 5.6 7.3l-1.9-.5A3.8 3.8 0 1 1 8 4.2c1 0 1.9.4 2.6 1L8.8 7h5V2l-1.8 1.8A5.8 5.8 0 0 0 8 2.2Z",
  /** Out of the tray: keep a copy in a file. */
  export: "M8 1.2 12.2 5.4H9.3V10H6.7V5.4H3.8ZM2 9.8h1.9v3.1h8.2V9.8H14v5H2Z",
  /** Into the tray: bring a copy back. */
  import: "M8 10.4 3.8 6.2h2.9V1.6h2.6v4.6h2.9ZM2 9.8h1.9v3.1h8.2V9.8H14v5H2Z",
  delete: "M6.2 1.5h3.6l.6 1.5H14v1.8H2V3h3.6ZM3.4 6h9.2l-.8 8.5H4.2Zm2.5 1.7.3 5h1.3l-.2-5Zm2.9 0-.2 5h1.3l.3-5Z",
  close: "M3.4 2 8 6.6 12.6 2 14 3.4 9.4 8 14 12.6 12.6 14 8 9.4 3.4 14 2 12.6 6.6 8 2 3.4Z",
  /** A triangle: trouble. */
  warning: "M8 1.2 15.2 14.4H.8ZM7.1 5.8v4.4h1.8V5.8ZM7.1 11.2V13h1.8v-1.8Z",
  /** A diamond: a notice. */
  notice: "M8 .8 15.2 8 8 15.2.8 8ZM7.1 4.4v4.4h1.8V4.4ZM7.1 9.8v1.8h1.8V9.8Z",
  /** A prompt mark and a line: commands were typed. */
  dev: "M2 3.6 3.5 2.2 8.6 7 3.5 11.8 2 10.4 5.6 7ZM8.6 11.6H14v1.9H8.6Z",
  /** A sprout: a new town. */
  sprout: "M7.1 14.8V9.4C4.2 9.3 2.2 7.3 2 4.2 4.7 4.1 6.7 5.2 7.6 7.2 8.2 4.3 10.4 2.2 14 2c.2 3.9-1.9 6.5-5.1 7.2v5.6Z",
  /** A stack of records: the saves. */
  stack: "M2 2.4h12v2.8H2ZM2 6.6h12v2.8H2ZM2 10.8h12v2.8H2Z",
  /** An open book, two leaves and a spine: the Almanac. */
  book: "M1 3c2.2-.8 4.4-.6 6.2.6v9.9C5.4 12.300 3.200 12.100 1 12.900ZM15 3c-2.200-.8-4.400-.6-6.200.6v9.900c1.800-1.200 4-1.400 6.200-.6Z",
  /** Two sliders: settings. */
  sliders: "M2 3.9h5.3a2.3 2.3 0 0 1 4.4 0H14v1.8h-2.3a2.3 2.3 0 0 1-4.4 0H2ZM2 10.3h2.3a2.3 2.3 0 0 1 4.4 0H14v1.8H8.7a2.3 2.3 0 0 1-4.4 0H2Z",
  forward: "M2 7h8.5L8 4.5 9.5 3l5 5-5 5L8 11.5 10.5 9H2Z",
  back: "M14 7H5.5L8 4.5 6.5 3l-5 5 5 5L8 11.5 5.5 9H14Z",
} as const;

export type FrontGlyphName = keyof typeof SHAPES;

export function FrontGlyph({ name }: { readonly name: FrontGlyphName }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" data-glyph={name}>
      <path fill-rule="evenodd" d={SHAPES[name]} />
    </svg>
  );
}

/** The year in three unequal parts, as on the Year Ring: one turn of it is one checkpoint. */
const YEAR_PARTS: readonly (readonly [number, number])[] = [[0, 0.3], [0.3, 0.7], [0.7, 1]];

function YearGlyph() {
  return (
    <svg class={plate.glyph} viewBox="-8 -8 16 16" aria-hidden="true" data-glyph="checkpoint">
      {YEAR_PARTS.map(([start, end]) => (
        <path key={start} d={arcPath(start, end, 5.6, 34)} fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" />
      ))}
      <circle r="1.5" />
    </svg>
  );
}

export function SaveKindGlyph({ kind }: { readonly kind: SaveKind }) {
  return kind === "checkpoint" ? <YearGlyph /> : <FrontGlyph name={kind} />;
}
