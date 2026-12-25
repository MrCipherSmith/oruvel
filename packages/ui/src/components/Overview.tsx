// The overview of the valley (PRD 9.1; D_desktop_controls): a small map of the whole valley,
// drawn by the shell on the canvas here, with the frame of the view on it. A press or a drag on
// it moves the view. Under it the map's layers: a button for each of the three at hand, and one
// that opens the list of all of them in the place of the map and the legend, by the question they
// answer (D_layers_and_routes). While a layer is shown its legend stands under the buttons: one
// sentence, and a swatch with a word for every step. Folded it is one button, which names the
// layer that is shown, so that a coloured town is never without its reason.
//
// The frame is an element over the canvas, not a part of the picture: moving the view moves
// the element and draws nothing anew.
//
// In a tall window the folded button is no plate of its own: it is a member of the row of
// controls (`OverviewButton`, D_upright_one_line), always there, and opens and folds the plate.

import { useEffect, useRef } from "preact/hooks";

import { guide, setGuideDismissed } from "../guidance";
import { layerListOpen, overview, overviewFrame, overviewPort, type LayerSample, type OverviewSample } from "../overview";
import { t } from "../text/runtime";
import { windowClass } from "../windowClass";
import { FoldGlyph } from "./guidanceGlyphs";
import { Swatch } from "./LayerMarks";
import styles from "./Overview.module.css";
import plate from "./plate.module.css";

const named = (label: string, cap: string | null): string => (cap === null ? label : t("ui.overview.withKey", { label, key: cap }));
const percent = (share: number): string => `${(share * 100).toFixed(2)}%`;

/** A valley seen from above: a plate of land with the river across it and the frame of a view. */
function ValleyGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.6 15.4 8 8 14.4.6 8ZM8 4.200 6.300 5.700C7.300 6.600 6.500 7.600 7.500 8.500S9 10 8.700 11.200L9.900 10.200C10 9 9.600 8.400 8.700 7.600S8.600 5.900 8 4.200Z" fill-rule="evenodd" />
    </svg>
  );
}

function BackGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M10.6 2.400 12 3.800 7.800 8 12 12.200 10.600 13.600 5 8Z" />
    </svg>
  );
}

function Legend({ layer }: { readonly layer: LayerSample }) {
  return (
    <div class={styles.legend} data-testid="layer-legend" data-layer={layer.id}>
      <p class={styles.about}>{t(layer.aboutKey)}</p>
      <ul class={styles.steps}>
        {layer.steps.map((step) => (
          <li class={styles.step} key={step.labelKey} data-bars={step.bars ?? 0}>
            <Swatch step={step} />
            {t(step.labelKey, step.labelParams)}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The canvas with the frame over it. The pointer that went down on it is followed until it lifts, also beyond the plate. */
function ValleyMap() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const held = useRef<number | null>(null);
  useEffect(() => {
    overviewPort()?.attach(canvas.current);
    return () => overviewPort()?.attach(null);
  }, []);
  const go = (event: PointerEvent): void => {
    const box = canvas.current?.getBoundingClientRect();
    if (box === undefined || box.width === 0 || box.height === 0) return;
    const share = (value: number): number => Math.min(1, Math.max(0, value));
    overviewPort()?.moveTo(share((event.clientX - box.left) / box.width), share((event.clientY - box.top) / box.height));
  };
  const frame = overviewFrame.value;
  return (
    <div class={styles.map}>
      <canvas
        ref={canvas}
        class={styles.canvas}
        data-testid="overview-map"
        role="img"
        aria-label={t("ui.overview.map")}
        title={t("ui.overview.map")}
        onPointerDown={(event) => {
          if (event.button !== 0 || held.current !== null) return;
          held.current = event.pointerId;
          canvas.current?.setPointerCapture?.(event.pointerId);
          go(event);
        }}
        onPointerMove={(event) => {
          if (held.current === event.pointerId) go(event);
        }}
        onPointerUp={(event) => {
          if (held.current === event.pointerId) held.current = null;
        }}
        onPointerCancel={(event) => {
          if (held.current === event.pointerId) held.current = null;
        }}
      />
      {frame === null ? null : (
        <span
          class={styles.frame}
          data-testid="overview-frame"
          aria-hidden="true"
          style={{ insetInlineStart: percent(frame.left), insetBlockStart: percent(frame.top), inlineSize: percent(frame.width), blockSize: percent(frame.height) }}
        />
      )}
    </div>
  );
}

/** The three layers at hand, and the button that opens the list of all. */
function LayerButtons({ now }: { readonly now: OverviewSample }) {
  const all = t("ui.overview.allLayers");
  return (
    <div class={styles.layers} role="group" aria-label={named(t("ui.overview.layers"), now.caps.next)} data-testid="layer-buttons">
      {now.layers.map((layer) => {
        const on = now.layer?.id === layer.id;
        const name = t(layer.nameKey);
        return (
          <button
            type="button" key={layer.id} class={`${plate.button} ${styles.layer}`} data-testid={`layer-${layer.id}`} aria-pressed={on}
            title={named(name, layer.cap)} onClick={() => overviewPort()?.toggleLayer(layer.id)}
          >
            {name}
          </button>
        );
      })}
      <button
        type="button" class={`${plate.button} ${styles.layer} ${styles.all}`} data-testid="layer-all" aria-label={all} title={all} aria-expanded={layerListOpen.value}
        onClick={() => {
          layerListOpen.value = !layerListOpen.value;
        }}
      >
        <span>{t("ui.overview.allLayers.short")}</span>
      </button>
    </div>
  );
}

/** All layers, by the question they answer. A press shows one and brings the map and its legend back. */
function LayerList({ now }: { readonly now: OverviewSample }) {
  return (
    <div class={styles.list} data-testid="layer-list" data-scrolls="yes">
      {now.groups.map((group) => (
        <div key={group.id} class={styles.group} role="group" aria-label={t(group.nameKey)}>
          <h3 class={styles.groupName}>{t(group.nameKey)}</h3>
          <div class={styles.choices}>
            {group.layers.map((layer) => (
              <button
                type="button" key={layer.id} class={`${plate.button} ${styles.layer}`} data-testid={`layer-pick-${layer.id}`} aria-pressed={now.layer?.id === layer.id}
                onClick={() => {
                  layerListOpen.value = false;
                  overviewPort()?.toggleLayer(layer.id);
                }}
              >
                {t(layer.nameKey)}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/**
 * In a low and a tall window the guide's line opens over the row the overview stands in: one of
 * the two is open at a time, the one that was opened last.
 */
function useOneOrGuide(open: boolean): void {
  const small = windowClass.value !== "full";
  const line = guide.value !== null && !guide.value.dismissed;
  const before = useRef({ small: false, open: false });
  useEffect(() => {
    const both = small && open && line;
    const cameOpen = !before.current.open || !before.current.small;
    before.current = { small, open };
    if (!both) return;
    if (cameOpen) setGuideDismissed(true);
    else overviewPort()?.setOpen(false);
  }, [small, open, line]);
}

/** The tall window's button: lit while the plate is open or a layer is shown, and then with the layer's name. */
export function OverviewButton() {
  const now = overview.value;
  if (now === null) return null;
  const layer = now.layer;
  const label = [t(now.open ? "ui.overview.fold" : "ui.overview.unfold"), ...(layer === null ? [] : [t("ui.overview.shown", { layer: { key: layer.nameKey } })])].join(". ");
  return (
    <button
      type="button" class={`${plate.button} ${styles.control}`} data-testid="overview-open" data-layer={layer?.id ?? ""} data-lit={now.open || layer !== null ? "yes" : "no"}
      aria-expanded={now.open} aria-label={label} title={label} onClick={() => overviewPort()?.setOpen(!now.open)}
    >
      <ValleyGlyph />
      {layer === null ? null : <span class={styles.controlLayer}>{t(layer.nameKey)}</span>}
    </button>
  );
}

export function Overview() {
  const now = overview.value;
  useOneOrGuide(now?.open === true);
  if (now === null) return null;
  const title = t("ui.overview.title");
  if (!now.open) {
    if (windowClass.value === "tall") return null;
    const layer = now.layer;
    const label = named(t("ui.overview.unfold"), now.caps.fold);
    return (
      <button
        type="button" class={`${plate.plate} ${plate.button} ${styles.folded}`} data-testid="overview-open" data-layer={layer?.id ?? ""}
        aria-label={label} title={label} onClick={() => overviewPort()?.setOpen(true)}
      >
        <ValleyGlyph />
        {layer === null ? null : <span class={styles.foldedLayer}>{t("ui.overview.shown", { layer: { key: layer.nameKey } })}</span>}
      </button>
    );
  }
  const fold = named(t("ui.overview.fold"), now.caps.fold);
  const listed = layerListOpen.value;
  const back = t("ui.overview.back");
  return (
    <section class={`${plate.plate} ${styles.overview}`} aria-label={title} data-testid="overview" data-layer={now.layer?.id ?? ""} data-list={listed ? "yes" : "no"}>
      <header class={styles.header}>
        {listed ? (
          <button
            type="button" class={`${plate.button} ${styles.back}`} data-testid="layer-list-back" aria-label={back} title={back}
            onClick={() => {
              layerListOpen.value = false;
            }}
          >
            <BackGlyph />
            <h2 class={styles.title}>{t("ui.overview.layers")}</h2>
          </button>
        ) : <h2 class={styles.title}>{title}</h2>}
        <button type="button" class={`${plate.button} ${styles.fold}`} data-testid="overview-fold" aria-label={fold} title={fold} onClick={() => overviewPort()?.setOpen(false)}>
          <FoldGlyph />
        </button>
      </header>
      {listed ? <LayerList now={now} /> : <ValleyMap />}
      {listed ? null : <LayerButtons now={now} />}
      {listed ? null : now.layer !== null ? <Legend layer={now.layer} /> : windowClass.value === "low" ? <p class={styles.hint}>{t("ui.overview.hint")}</p> : null}
    </section>
  );
}
