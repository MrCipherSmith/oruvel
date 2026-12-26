// A hint on how the game is handled (hints.ts): one or two sentences beside the thing they speak
// of, with a pointer to it and a cross. Only the cross takes the pointer.

import { useLayoutEffect, useRef, useState } from "preact/hooks";

import type { HintCardId } from "@rc/content";

import { dismissHint, hint } from "../hints";
import * as store from "../store";
import { t } from "../text/runtime";
import { placeTip, type Rect, type TipPlace, type TipSide } from "../tips";
import { CloseGlyph } from "./glyphs";
import plate from "./plate.module.css";
import styles from "./Tips.module.css";

/** Where the card goes first: off the panel that holds the thing. */
const SIDES: Readonly<Record<HintCardId, readonly TipSide[]>> = {
  turn: ["above", "below", "left", "right"],
  layers: ["left", "above", "below", "right"],
  layerList: ["right", "above", "below", "left"],
  sheet: ["below", "left", "above", "right"],
  press: ["below", "above", "left", "right"],
};

/** Beside a column (the town's strip in a low window), whatever comes first else; with a building in hand over its bar, or the card would lie on the dock. */
const sidesOf = (id: HintCardId, at: Rect): readonly TipSide[] =>
  store.tool.value !== null ? ["above", "below", ...SIDES[id]] : at.bottom - at.top > at.right - at.left ? ["left", "right", ...SIDES[id]] : SIDES[id];

/** What a finger does and what a mouse does are two sentences. */
const wordsOf = (id: HintCardId): string => t(id === "turn" && store.pointerKind.value === "touch" ? "hint.turn.touch" : `hint.${id}`);

export function HintCard() {
  const now = hint.value;
  const box = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<TipPlace | null>(null);
  const words = now === null ? "" : wordsOf(now.id);
  useLayoutEffect(() => {
    const card = box.current;
    if (now === null || card === null) return;
    setPlace(placeTip(now.at, { width: card.offsetWidth, height: card.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }, sidesOf(now.id, now.at)));
  }, [now, words]);
  if (now === null) return null;
  return (
    <div
      ref={box} class={`${plate.plate} ${styles.tip} ${styles.hint}`} role="status" data-testid="hint-card" data-hint={now.id} data-side={place?.side ?? "above"}
      style={{ left: `${String(place?.left ?? 0)}px`, top: `${String(place?.top ?? 0)}px`, "--rc-tip": `${String(place?.tip ?? 0)}px`, visibility: place === null ? "hidden" : "visible" }}
    >
      <span class={styles.hintWords}>
        <span class={styles.kicker}>{t("hint.label")}</span>
        <span data-value="words">{words}</span>
      </span>
      <button type="button" class={`${plate.button} ${plate.cross} ${styles.away}`} data-testid="hint-dismiss" aria-label={t("hint.dismiss")} onClick={dismissHint}>
        <CloseGlyph />
      </button>
    </div>
  );
}
