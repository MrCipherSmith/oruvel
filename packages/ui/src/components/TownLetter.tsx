// The herald's letter to a town that is about to be lost (decision D_town_lost): once when
// hardly anyone is left, once more when the last month begins. It looks like the Council's
// letter and lies in the same place, because it asks for the same thing, to be read before
// time goes on. It says how long there is, what is missing now, and leads to the place.

import { useEffect, useRef } from "preact/hooks";

import { closeTownLetter, letter, showTownLack, townLetter } from "../guidance";
import { t } from "../text/runtime";
import { CloseGlyph } from "./glyphs";
import plate from "./plate.module.css";
import frame from "./MissionLetter.module.css";
import styles from "./TownLetter.module.css";

export function TownLetter() {
  const sample = townLetter.value;
  const open = sample !== null && letter.value?.open !== true;
  const close = useRef<HTMLButtonElement>(null);
  const stage = sample?.stage;
  useEffect(() => {
    if (open) close.current?.focus({ preventScroll: true });
  }, [open, stage]);
  if (sample === null || !open) return null;
  return (
    <div class={frame.place}>
      <section class={`${plate.plate} ${plate.linen} ${frame.letter}`} data-testid="town-letter" data-stage={sample.stage} role="alertdialog" aria-label={t(sample.titleKey)}>
        <header class={frame.header}>
          <p class={frame.kicker}>{t("town.letter.kicker")}</p>
          <h2 class={frame.title}>{t(sample.titleKey)}</h2>
          <button type="button" class={`${plate.button} ${plate.cross} ${frame.close}`} data-testid="town-letter-x" aria-label={t("ui.inspector.close")} title={t("ui.inspector.close")} onClick={closeTownLetter}>
            <CloseGlyph />
          </button>
        </header>
        <div class={frame.read}>
          <p class={frame.body}>{t(sample.bodyKey, sample.bodyParams)}</p>
          <h3 class={frame.heading}>{t("town.letter.missing")}</h3>
          <ul class={frame.goals}>
            {sample.lacks.map((lack) => (
              <li key={lack.id} class={`${frame.goal} ${styles.lack}`} data-lack={lack.id}>
                <span>{t(lack.textKey, lack.textParams)}</span>
                {lack.hasPlace ? (
                  <button type="button" class={`${plate.button} ${plate.lump} ${styles.show}`} data-testid={`town-lack-${lack.id}`} onClick={() => showTownLack(lack.id)}>
                    {t("herald.card.show")}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
        <div class={frame.foot}>
          <button ref={close} type="button" class={`${plate.button} ${frame.begin}`} data-testid="town-letter-close" onClick={closeTownLetter}>
            {t("guide.letter.begin")}
          </button>
        </div>
      </section>
    </div>
  );
}
