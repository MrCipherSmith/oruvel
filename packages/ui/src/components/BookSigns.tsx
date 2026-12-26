// The signs of the Almanac: what stands beside an entry the kit has no model for, as the year,
// the river, money and the Keepers. Drawn by code on a grid of 64 units that fills the picture's square, flat, in
// three tones of the palette and in the oblique view of the kit's pictures, so that they stand
// among them. No letter and no digit; each is decoration beside its entry's title.

import type { BookSign } from "../refbook";
import * as store from "../store";
import styles from "./BookSigns.module.css";
import { BuildingSign } from "./BuildingSign";
import { RING, arcPath, levelPath, monthTicks, point, seasonArcs } from "./yearRingGeometry";

/** The year as the dial in the status row shows it: its seasons, the river inside them, the hand. */
function Year() {
  const calendar = store.calendar.value;
  const { levels, levelMax } = store.river.value;
  const tip = point(0.12, RING.hand);
  return (
    <svg class={styles.sign} viewBox="-58 -58 116 116" aria-hidden="true" data-sign="year">
      <circle class={styles.dial} r={RING.rim + RING.rimWidth / 2 + 2} />
      <path class={styles.water} d={levelPath(levels, levelMax)} />
      {seasonArcs(calendar).map((arc) => (
        <path key={arc.id} class={styles.season} data-season={arc.id} d={arcPath(arc.start, arc.end, RING.rim, RING.gapDegrees)} />
      ))}
      {monthTicks(calendar).map((fraction) => {
        const inner = point(fraction, RING.rim - RING.rimWidth / 2);
        const outer = point(fraction, RING.rim + RING.rimWidth / 2);
        return <line key={fraction} class={styles.month} x1={inner.x} y1={inner.y} x2={outer.x} y2={outer.y} />;
      })}
      <line class={styles.hand} x1={0} y1={0} x2={tip.x} y2={tip.y} />
      <circle class={styles.hub} r={4} />
    </svg>
  );
}

/** A tile with a pointer on it: a place is chosen. */
function Place() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="place">
      <path class={styles.earth} d="M4 34 32 48V54L4 40Z" />
      <path class={styles.earthDark} d="M60 34 32 48V54L60 40Z" />
      <path class={styles.ground} d="M32 20 60 34 32 48 4 34Z" />
      <path class={styles.chosen} d="M32 24.5 51 34 32 43.5 13 34Z" />
      <path class={styles.pointer} d="M29 6V35L35.8 28.8 40.3 39.2 45.6 36.9 41.1 26.7 50 26Z" />
    </svg>
  );
}

/** The valley seen whole: the river through it, the green bank, and the frame of the view. */
function Valley() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="map">
      <path class={styles.earth} d="M2 34 32 49V54L2 39Z" />
      <path class={styles.earthDark} d="M62 34 32 49V54L62 39Z" />
      <path class={styles.ground} d="M32 19 62 34 32 49 2 34Z" />
      <path class={styles.bank} d="M20 25 32 19 47 26.5C40 30 37 32 36 35S26 40 20 43L4 35Z" />
      <path class={styles.water} d="M23 23.5 32 19 38 22C33 25 31 28 28 30S17 36 12 39L5 35.5C12 32 17 28 23 23.5Z" />
      <path class={styles.chosen} d="M33 25H53V39H33Z" />
    </svg>
  );
}

const RIPPLES = ["M12 30l7 3.5", "M22 25l9 4.5", "M35 41l8-4", "M40 25l6 3"] as const;
const SPROUTS = [[20, 37], [30, 33], [30, 42], [40, 34]] as const;

/** The plain under water: the river stands over the field, and only the tops of the crop and the bank show. */
function Flood() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="flood">
      <path class={styles.silt} d="M4 42 32 56V60L4 46Z" />
      <path class={styles.siltDark} d="M60 42 32 56V60L60 46Z" />
      <path class={styles.waterSide} d="M4 32 32 46V56L4 42Z" />
      <path class={styles.waterDark} d="M60 32 32 46V56L60 42Z" />
      <path class={styles.water} d="M32 18 60 32 32 46 4 32Z" />
      <path class={styles.bank} d="M32 12 46 19 32 26 18 19Z" />
      <path class={styles.earth} d="M18 19 32 26V31L18 24Z" />
      <path class={styles.earthDark} d="M46 19 32 26V31L46 24Z" />
      {RIPPLES.map((d) => <path key={d} class={styles.ripple} d={d} />)}
      {SPROUTS.map(([x, y]) => <path key={`${String(x)}/${String(y)}`} class={styles.sprout} d={`M${String(x)} ${String(y)}v-6M${String(x - 2.5)} ${String(y - 5)}l2.5 3 2.5-3`} />)}
    </svg>
  );
}

/** One ring lying on the ground or on the one below it. */
function Ring({ x, y, owed = false }: { readonly x: number; readonly y: number; readonly owed?: boolean }) {
  if (owed) return <ellipse class={styles.owed} cx={x} cy={y} rx={10} ry={5} />;
  return (
    <g>
      <ellipse class={styles.ringSide} cx={x} cy={y + 2.6} rx={10} ry={5} />
      <ellipse class={styles.ring} cx={x} cy={y} rx={10} ry={5} />
    </g>
  );
}

/** Money of this valley: rings, stacked. */
function Rings() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="rings">
      {[45, 39, 33, 27, 21].map((y) => <Ring key={y} x={21} y={y} />)}
      {[47, 41, 35].map((y) => <Ring key={y} x={45} y={y} />)}
      <Ring x={33} y={53} />
    </svg>
  );
}

/** A deed and what the Council sends for it: a house that stands, and rings beside it. */
function Deeds() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="deeds">
      <path class={styles.earth} d="M6 22 24 31V51L6 42Z" />
      <path class={styles.earthDark} d="M42 22 24 31V51L42 42Z" />
      <path class={styles.ground} d="M24 13 42 22 24 31 6 22Z" />
      <path class={styles.siltDark} d="M12 33.5 18 36.5V48L12 45Z" />
      {[52, 46, 40].map((y) => <Ring key={y} x={47} y={y} />)}
      <Ring x={31} y={57} />
    </svg>
  );
}

/** The question of the year: a sheet tied with a cord, and the rings it may bring. */
function Question() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="question">
      <path class={styles.earth} d="M4 27 32 41V45L4 31Z" />
      <path class={styles.earthDark} d="M56 29 32 41V45L56 33Z" />
      <path class={styles.sheet} d="M28 13 56 29 32 41 4 27Z" />
      <path class={styles.cord} d="M16 20 44 35M42 21 18 34M30 27.5c-6-6-10-1-4 1M30 27.5c6 6 10 1 4-1" />
      {[56, 50].map((y) => <Ring key={y} x={48} y={y} />)}
    </svg>
  );
}

/** A debt: one ring is there, the others are owed. */
function Debt() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="debt">
      {[45, 37.5, 30, 22.5].map((y) => <Ring key={y} x={44} y={y} owed />)}
      <Ring x={19} y={45} />
    </svg>
  );
}

/** A small shrine on its step, with a cord under the roof: the Keepers (D_keepers_page). */
function Shrine() {
  return (
    <svg class={styles.sign} viewBox="0 0 64 64" aria-hidden="true" data-sign="shrine">
      <path class={styles.earth} d="M6 45 32 58V62L6 49Z" />
      <path class={styles.earthDark} d="M58 45 32 58V62L58 49Z" />
      <path class={styles.ground} d="M32 32 58 45 32 58 6 45Z" />
      <path class={styles.earth} d="M18 20 32 27V50L18 43Z" />
      <path class={styles.earthDark} d="M46 20 32 27V50L46 43Z" />
      <path class={styles.siltDark} d="M22 31 28 34V48L22 45Z" />
      <path class={styles.earth} d="M14 16 32 25V29L14 20Z" />
      <path class={styles.earthDark} d="M50 16 32 25V29L50 20Z" />
      <path class={styles.ground} d="M32 7 50 16 32 25 14 16Z" />
    </svg>
  );
}

/** The sign that stands over them on the map. */
const Guests = () => <BuildingSign kind="guests" class={styles.sign} />;

const SIGNS: Readonly<Record<BookSign, () => preact.JSX.Element>> = { year: Year, place: Place, map: Valley, flood: Flood, rings: Rings, deeds: Deeds, question: Question, debt: Debt, guests: Guests, shrine: Shrine };

export function Sign({ sign }: { readonly sign: BookSign }) {
  const Drawn = SIGNS[sign];
  return <Drawn />;
}
