// One path as a glyph component, for the sets of signs that hold nothing but a shape.

import plate from "./plate.module.css";

export function plateGlyph(shape: string, name: string) {
  return function Glyph() {
    return (
      <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd" data-glyph={name}>
        <path d={shape} />
      </svg>
    );
  };
}
