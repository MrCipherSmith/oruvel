// The last screen of a lost town: the evening on the bank (D_town_lost). The valley of the
// title is under it, after sunset and with the town left (`mountTitlePicture` with the hour
// "leftEvening"). The herald says what happened in a few words; the story by months is one
// press away and lies beside the picture. A quiet third way leads to the title and the saves.

import { useEffect, useRef, useState } from "preact/hooks";

import { firstFork, type LostTown } from "../../lostTown";
import { t, tp } from "../../text/runtime";
import { FrontGlyph } from "../frontGlyphs";
import plate from "../plate.module.css";
import styles from "./LostEvening.module.css";

export interface LostScreenProps {
  readonly town: LostTown;
  readonly onAgain: () => void;
  readonly onTitle: () => void;
}

export function LostEvening({ town, onAgain, onTitle }: LostScreenProps) {
  const { residents, moments } = town;
  const fork = firstFork(moments);
  const last = moments.at(-1);
  const [told, tell] = useState(false);
  const again = useRef<HTMLButtonElement>(null);
  const why = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    again.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (told) close.current?.focus({ preventScroll: true });
  }, [told]);
  const shut = (): void => {
    tell(false);
    why.current?.focus({ preventScroll: true });
  };
  return (
    <main
      class={styles.screen}
      data-testid="lost-evening"
      data-told={told ? "yes" : "no"}
      onKeyDown={(event) => {
        if (event.key === "Escape" && told) shut();
      }}
    >
      <div class={styles.layout}>
        <header>
          <p class={styles.town}>
            <span>{t(town.townKey)}</span>
            {last === undefined ? null : <span class={styles.date}>{t("ui.lost.when", { month: { key: last.monthKey }, year: last.year })}</span>}
          </p>
          <h1 class={styles.title}>{t("ui.lost.title")}</h1>
          <p class={styles.words}>{t(town.wordsKey)}</p>
          {town.won ? (
            <p class={styles.won} data-testid="lost-won">
              {t("ui.lost.won")}
            </p>
          ) : null}
        </header>
        <div class={styles.choices}>
          <button ref={again} type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.primary}`} data-testid="lost-again" onClick={onAgain}>
            <span class={styles.primaryLabel}>{t("ui.lost.again")}</span>
            <span class={styles.primaryNote}>{t("ui.lost.again.note")}</span>
          </button>
          <button ref={why} type="button" class={`${plate.button} ${plate.lump} ${styles.why}`} data-testid="lost-why" aria-expanded={told} onClick={() => tell(!told)}>
            <span>{t("ui.lost.why")}</span>
            <FrontGlyph name="forward" />
          </button>
          <button type="button" class={`${plate.button} ${styles.leave}`} data-testid="lost-title" onClick={onTitle}>
            {t("ui.lost.toTitle")}
          </button>
        </div>
      </div>
      {told ? (
        <section class={`${plate.plate} ${styles.story}`} aria-label={t("ui.lost.why")} data-testid="lost-story">
          <div class={styles.storyHead}>
            <h2 class={styles.storyTitle}>{t("ui.lost.why")}</h2>
            <button ref={close} type="button" class={`${plate.button} ${plate.cross} ${styles.close}`} data-testid="lost-story-close" aria-label={t("ui.lost.why.close")} onClick={shut}>
              <FrontGlyph name="close" />
            </button>
          </div>
          <ol class={styles.moments} tabIndex={0}>
            {moments.map((moment, index) => (
              <li key={moment.month} class={styles.moment} data-fork={index === fork ? "yes" : "no"}>
                <p class={styles.when}>
                  <span class={styles.month}>{t("ui.lost.when", { month: { key: moment.monthKey }, year: moment.year })}</span>
                  <span>{tp("ui.status.residents", residents[moment.month] ?? 0)}</span>
                </p>
                <p class={styles.what}>{t(moment.textKey, moment.params)}</p>
                {moment.helpKey === undefined ? null : (
                  <p class={styles.help}>
                    {index === fork ? <strong>{t("ui.lost.first")}</strong> : null}
                    {t(moment.helpKey, moment.helpParams)}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </main>
  );
}
