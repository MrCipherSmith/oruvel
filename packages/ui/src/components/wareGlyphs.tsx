// The wares of a visiting caravan as small drawn pictures (D_visiting_caravan): a jar of dates,
// a pack donkey and a sack of grain, in the palette's own colours. They stand where the kit has no rendered picture;
// a picture the shell gives takes their place (`VisitorsSample.wares`).
// Decoration beside words that say the same: no name for a screen reader.

import type { WareKind } from "@rc/sim-core";
import type { ComponentChildren } from "preact";

const slot = (name: string) => ({ fill: `var(--rc-slot-${name})` });

function DateJar() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" data-ware="treat">
      <path style={slot("mud-brick-dark")} d="M14 10h12l2 4c4 3 6 7 6 11 0 6-5 10-9 10H15c-4 0-9-4-9-10 0-4 2-8 6-11z" />
      <path style={slot("rock-umber")} d="M28 14c4 3 6 7 6 11 0 6-5 10-9 10h-3c5-4 7-13 2-21z" />
      <path style={slot("crop-gold")} d="M7.500 21h25l1.200 4H6.300z" />
      <path style={slot("lime-wash-shade")} d="M12.500 7h15v4h-15z" />
      <g style={slot("wood-dark")}>
        <ellipse cx="15.500" cy="6.500" rx="4" ry="2.800" />
        <ellipse cx="22" cy="4.500" rx="4" ry="2.800" />
        <ellipse cx="26" cy="7" rx="3.500" ry="2.500" />
      </g>
    </svg>
  );
}

function PackDonkey() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" data-ware="pack_animal">
      <g style={slot("granite-dark")}>
        <path d="M8 16h20l5-9 2-4 2 1-1 5 3 5-2 3-4-1-3 7v3H9z" />
        <path d="M29 3l2-2 2 6-3 2z" />
        <path d="M9 25h4l-1 12H9zM15 25h3v12h-3zM23 25h3l1 12h-3zM27 25h4v12h-3z" />
        <path d="M8 16l-3 2-1 8h2l1-6 2-1z" />
      </g>
      <path style={slot("opening-dark")} d="M9 35h3v2H9zM15 35h3v2h-3zM24 35h3v2h-3zM28 35h3v2h-3zM36 14l2-2 1 2-2 3z" />
      <path style={slot("accent-saffron")} d="M12 14h13v3H12z" />
      <path style={slot("linen-undyed")} d="M11 17h7v8h-7zM20 17h6v8h-6z" />
      <path style={slot("river-silt")} d="M11 19.500h7v1.500h-7zM20 19.500h6v1.500h-6z" />
    </svg>
  );
}

function GrainSack() {
  return (
    <svg viewBox="0 0 40 40" aria-hidden="true" data-ware="good">
      <path style={slot("linen-undyed")} d="M14 12h12c5 4 8 10 8 16 0 5-3 8-6 8H12c-3 0-6-3-6-8 0-6 3-12 8-16z" />
      <path style={slot("river-silt")} d="M26 12c5 4 8 10 8 16 0 5-3 8-6 8h-4c5-5 6-15 0-24z" />
      <path style={slot("linen-undyed")} d="M12 5l4 2 4-2 4 2 4-2-3 6H15z" />
      <path style={slot("wood-dark")} d="M13 10.500h14v2.500H13z" />
    </svg>
  );
}

/** One picture per kind of ware the core knows; a new kind without one does not compile. */
const WARES: Readonly<Record<WareKind, () => ComponentChildren>> = { treat: DateJar, pack_animal: PackDonkey, good: GrainSack };

export function WareGlyph({ ware }: { readonly ware: WareKind }) {
  const Drawn = WARES[ware];
  return <Drawn />;
}
