// The camera buttons of the upright arrangement (D_touch_upright_phone; the touch plan
// MT-03): turn the view a quarter either way, zoom out, zoom in. They stand at the end of the
// row above the dock, as one group apart from the undo chip. Two fingers on the map do the
// same (a twist turns, a pinch zooms); the buttons are the way for one finger.
//
// The owner keeps both ways for now and chooses after trying them on a phone: to take the
// buttons away, set the pair in `CAMERA_BUTTONS` to false. Nothing else names them.
//
// The turn glyphs are arrows that go round, three quarters of a circle with a head, one each
// way: they must not read as the undo chip's turned-back arrow beside them.

import type { ComponentChildren } from "preact";

import { turnView, zoomView } from "../actions";
import * as store from "../store";
import { t } from "../text/runtime";
import styles from "./CameraCluster.module.css";
import plate from "./plate.module.css";

/** The one switch: which pairs of camera buttons are drawn. */
export const CAMERA_BUTTONS: { readonly turn: boolean; readonly zoom: boolean } = { turn: true, zoom: true };

const ROUND_SHAPES: Readonly<Record<"clockwise" | "counter", string>> = {
  clockwise: "M8 3.2A5.4 5.4 0 1 1 2.6 8.6H1L3.5 5.2 6 8.6H4.4A3.6 3.6 0 1 0 8 5Z",
  counter: "M8 3.2A5.4 5.4 0 1 0 13.4 8.6H15L12.5 5.2 10 8.6h1.6A3.6 3.6 0 1 1 8 5Z",
};

/** An arrow that goes round: three quarters of a ring with a head at its end. */
function RoundGlyph({ way }: { readonly way: "clockwise" | "counter" }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" data-glyph={`turn-${way}`}>
      <path d={ROUND_SHAPES[way]} />
    </svg>
  );
}

function MinusGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3 6.9h10v2.2H3Z" />
    </svg>
  );
}

function PlusGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M6.9 3h2.2v3.9H13v2.2H9.1V13H6.9V9.100H3V6.900h3.900Z" />
    </svg>
  );
}

const button = `${plate.button} ${styles.button}`;

function TurnButton({ direction }: { readonly direction: 1 | -1 }) {
  const label = t(direction === 1 ? "ui.view.turnClockwise" : "ui.view.turnCounter");
  // Two fingers turned the view this way: the button blinks once (the mark is drawn anew for every turn).
  const twist = store.viewTwist.value;
  return (
    <button type="button" class={button} data-testid={direction === 1 ? "view-turn-clockwise" : "view-turn-counter"} aria-label={label} title={label} onClick={() => turnView(direction)}>
      <RoundGlyph way={direction === 1 ? "clockwise" : "counter"} />
      {twist !== null && twist.direction === direction ? <span key={twist.count} class={styles.blink} data-twist={twist.count} aria-hidden="true" /> : null}
    </button>
  );
}

function ZoomButton({ direction }: { readonly direction: 1 | -1 }) {
  const label = t(direction === 1 ? "ui.view.zoomIn" : "ui.view.zoomOut");
  return (
    <button type="button" class={button} data-testid={direction === 1 ? "view-zoom-in" : "view-zoom-out"} aria-label={label} title={label} onClick={() => zoomView(direction)}>
      {direction === 1 ? <PlusGlyph /> : <MinusGlyph />}
    </button>
  );
}

/**
 * `only`: the one pair there is room for (the low window's dock row has room for the zoom
 * buttons). `lead`: what stands before the pairs on the same plate; the tall window's button of
 * the overview, because it is one more way to look at the valley (D_upright_one_line).
 */
export function CameraCluster({ only, lead = null }: { readonly only?: "zoom"; readonly lead?: ComponentChildren }) {
  const turn = CAMERA_BUTTONS.turn && only !== "zoom";
  if (!turn && !CAMERA_BUTTONS.zoom && lead === null) return null;
  return (
    <section class={`${plate.plate} ${styles.cluster}`} role="group" aria-label={t("ui.view.label")} data-testid="camera-cluster">
      {lead === null ? null : (
        <span class={styles.pair} data-pair="map">
          {lead}
        </span>
      )}
      {turn ? (
        <span class={styles.pair} data-pair="turn">
          <TurnButton direction={-1} />
          <TurnButton direction={1} />
        </span>
      ) : null}
      {CAMERA_BUTTONS.zoom ? (
        <span class={styles.pair} data-pair="zoom">
          <ZoomButton direction={-1} />
          <ZoomButton direction={1} />
        </span>
      ) : null}
    </section>
  );
}
