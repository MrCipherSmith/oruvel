// Guests from a far land (D_far_guests): their window, and the small plate that says they are here.
//
// THE WINDOW is the caravan's in its frame, a letter's in its material (linen, for it is read) and the Council's question in its manner: their portrait, two or three sentences, and
// two things one may ask of them, each with what it brings, told before the press. A press on one is
// the choice; the window then says what came of it. "Let them rest" closes it and does nothing: while they
// stand here one may come back. It never opens by itself, and the clock stands while it is open.
//
// THE PLATE keeps the rules of the caravan's (Shop.tsx); the two are never here at once.

import { useEffect, useRef, useState } from "preact/hooks";

import { answerGuests } from "../actions";
import { guide, setGuestsOpen } from "../guidance";
import { guests, type GuestChoiceSample } from "../guests";
import * as store from "../store";
import { num, t } from "../text/runtime";
import { tallWindow, windowClass } from "../windowClass";
import { BuildingSign } from "./BuildingSign";
import { CloseGlyph } from "./glyphs";
import { TimeLeftGlyph } from "./guidanceGlyphs";
import styles from "./Guests.module.css";
import letter from "./MissionLetter.module.css";
import plate from "./plate.module.css";
import shop from "./Shop.module.css";

/** The picture says nothing to a screen reader: the words stand beside it. */
const NO_WORDS = "";
const daysOf = (count: number) => ({ key: "guide.span.days", count });

export function GuestsPlate() {
  const sample = guests.value;
  if (sample === null || sample.stage !== "standing") return null;
  if (tallWindow() && guide.value !== null && !guide.value.dismissed) return null;
  if (windowClass.value === "tall" && store.tool.value !== null) return null;
  const label = t("guest.plate", { days: daysOf(sample.daysLeft) });
  return (
    <button type="button" class={`${plate.plate} ${plate.button} ${shop.tile}`} data-testid="guests-plate" title={label} aria-label={label} onClick={() => setGuestsOpen(true)}>
      <BuildingSign kind="guests" class={shop.tileSign} />
      <TimeLeftGlyph />
      <span class={shop.tileDays}>{num(sample.daysLeft)}</span>
    </button>
  );
}

function Face({ src }: { readonly src: string | null }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [src]);
  return (
    <span class={shop.face} aria-hidden="true">
      {src === null || failed ? <BuildingSign kind="guests" /> : <img src={src} alt={NO_WORDS} draggable={false} onError={() => setFailed(true)} />}
    </span>
  );
}

function Choice({ choice, row }: { readonly choice: GuestChoiceSample; readonly row: number }) {
  return (
    <button type="button" class={`${plate.button} ${styles.choice}`} data-testid={`guests-choice-${row}`} disabled={choice.refusedKey !== null} onClick={() => answerGuests(row)}>
      <span class={styles.name}>{t(choice.nameKey)}</span>
      <span class={styles.brings} data-value="brings">{t(choice.bringsKey, choice.brings)}</span>
      {choice.hintKey === null ? null : <span class={styles.brings} data-value="hint">{t(choice.hintKey)}</span>}
      {choice.refusedKey === null ? null : <span class={styles.refused} data-value="refused">{t(choice.refusedKey)}</span>}
    </button>
  );
}

export function GuestsWindow() {
  const sample = guests.value;
  const open = sample?.open === true;
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    // The window itself, not one of its choices: no key press can choose by accident.
    if (open) sheet.current?.focus({ preventScroll: true });
  }, [open]);
  if (sample === null || !open) return null;
  const close = (): void => setGuestsOpen(false);
  const asked = sample.choices.length > 0;
  return (
    <div class={shop.scrim} data-testid="guests-scrim">
      <section
        ref={sheet} tabIndex={-1} class={`${plate.plate} ${plate.linen} ${shop.shop} ${styles.window}`} role="dialog" aria-modal="true" aria-label={t(sample.nameKey)}
        data-testid="guests" data-sides="one" data-people={sample.people} data-state={asked ? "asked" : "answered"}
      >
        <header class={`${shop.head} ${styles.head}`}>
          <Face src={sample.face} />
          <div class={shop.headWords}>
            <p class={shop.kicker}>{t("guest.kicker")}</p>
            <h2 class={`${shop.title} ${styles.title}`}>{t(sample.nameKey)}</h2>
          </div>
          <button type="button" class={`${plate.button} ${shop.close} ${styles.close}`} data-testid="guests-close" aria-label={t("guest.later")} title={t("guest.later")} onClick={close}>
            <CloseGlyph />
          </button>
        </header>
        <div class={shop.wares}>
          <div class={shop.side}>
            <p class={letter.body} data-value="body">{t(sample.bodyKey, sample.body)}</p>
            {sample.choices.map((choice, row) => <Choice key={choice.nameKey} choice={choice} row={row} />)}
            {asked ? <p class={styles.free} data-value="free">{t("guest.free", { days: daysOf(sample.daysLeft) })}</p> : null}
          </div>
        </div>
        <footer class={shop.foot}>
          <div class={shop.answers}>
            <button type="button" class={`${plate.button} ${shop.later} ${styles.last}`} data-testid={asked ? "guests-rest" : "guests-thanks"} onClick={close}>
              {t(asked ? "guest.rest" : "guest.thanks")}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
