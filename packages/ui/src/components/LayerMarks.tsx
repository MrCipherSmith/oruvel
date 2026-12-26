// The marks of the map's layers in words (D_layers_and_routes): the swatch of a step, as it lies
// on the ground or hangs over a building; what the layer says of the thing in the panel; the
// lines of the last walks; and the button that offers the layer which fits what is in hand or
// selected.

import type { InspectorData, RoundsSample } from "../bridge";
import { overview, overviewPort, type LayerStep } from "../overview";
import { t } from "../text/runtime";
import styles from "./LayerMarks.module.css";
import plate from "./plate.module.css";

/** Ground: a full rhombus, as a tile lies. A building: its plate in its size and with its bars over a pale footprint. */
export function Swatch({ step }: { readonly step: Pick<LayerStep, "colour" | "on" | "share" | "bars"> }) {
  return (
    <span class={styles.swatch} data-on={step.on} data-bars={step.bars ?? 0} aria-hidden="true">
      {/* The colour alone: the bars are its background picture (the stylesheet). */}
      <span style={{ backgroundColor: step.colour, "--rc-share": step.share }} />
    </span>
  );
}

/** Three sheets, one over the other. */
function LayersGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.200 15 4.900 8 8.600 1 4.900ZM2.700 7.100 8 9.900 13.300 7.100 15 8 8 11.700 1 8ZM2.700 10.200 8 13 13.300 10.200 15 11.100 8 14.800 1 11.100Z" />
    </svg>
  );
}

const offered = () => {
  const now = overview.value;
  const offer = now?.offer ?? null;
  if (now === null || offer === null) return null;
  const on = now.layer?.id === offer.id;
  const label = t(on ? "ui.layer.offer.hide" : "ui.layer.offer.show", { layer: { key: offer.nameKey } });
  return { on, label, title: now.caps.next === null ? label : t("ui.overview.withKey", { label, key: now.caps.next }), press: () => overviewPort()?.toggleLayer(offer.id) };
};

/** In the panel of a selected building: a line of words. */
export function LayerOffer() {
  const offer = offered();
  if (offer === null) return null;
  return (
    <button type="button" class={`${plate.button} ${plate.lump} ${styles.offer}`} data-testid="layer-offer" aria-pressed={offer.on} title={offer.title} onClick={offer.press}>
      <LayersGlyph />
      <span>{offer.label}</span>
    </button>
  );
}

/** Beside the tool in hand: the sign alone, in the form of its neighbours (`class`). */
export function LayerOfferButton({ class: form }: { readonly class: string | undefined }) {
  const offer = offered();
  if (offer === null) return null;
  return (
    <button type="button" class={`${form ?? ""} ${styles.offerSign}`} data-testid="hand-layer" aria-pressed={offer.on} aria-label={offer.label} title={offer.title} onClick={offer.press}>
      <LayersGlyph />
    </button>
  );
}

/** What the layer that is shown says of the thing in the panel: the first line, for it is what the press asked. */
export function LayerLine({ layer }: { readonly layer: NonNullable<InspectorData["layer"]> }) {
  return (
    <p class={styles.line} data-testid="inspector-layer" data-step={layer.step?.labelKey ?? ""}>
      {layer.step === null ? null : <Swatch step={layer.step} />}
      <span class={styles.lineWords}>
        <span class={styles.lineName}>{t(layer.nameKey)}</span>
        {layer.step === null ? null : <span>{t(layer.step.labelKey, layer.step.labelParams)}</span>}
        {layer.value === null ? null : <strong data-value="layer">{t(layer.value.key, layer.value.params)}</strong>}
      </span>
    </p>
  );
}

/** The last walks: a line for each, from the newest, and the marks over the homes with how many there are. */
export function Rounds({ rounds }: { readonly rounds: RoundsSample }) {
  if (rounds.walks.length === 0) return <p class={styles.quiet} data-testid="inspector-rounds" data-walks={0}>{t("ui.round.none")}</p>;
  return (
    <div class={styles.rounds} data-testid="inspector-rounds" data-walks={rounds.walks.length}>
      <p class={styles.line}>
        <span class={styles.walks} aria-hidden="true">{rounds.walks.map((colour, i) => <span key={i} style={{ background: colour }} />)}</span>
        <span>{t(rounds.walks.length === 1 ? "ui.round.lastWalk" : "ui.round.walks", { count: rounds.walks.length })}</span>
      </p>
      {rounds.marks.map(({ step, count }) => (
        <p key={step.labelKey} class={styles.line} data-mark={step.labelKey}>
          <Swatch step={step} />
          <span>{t(step.labelKey, { count })}</span>
        </p>
      ))}
    </div>
  );
}

/** Why a home may be missed: the last line, under the button of the layer, which matters more. */
export function RoundsWhy({ rounds }: { readonly rounds: RoundsSample }) {
  return rounds.marks.some(({ step }) => (step.bars ?? 0) > 0) ? <p class={styles.quiet} data-testid="inspector-rounds-why">{t("ui.round.why")}</p> : null;
}
