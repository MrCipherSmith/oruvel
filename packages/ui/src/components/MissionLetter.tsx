// The Council's letter (FR-MISS-02): a few sentences at the start of a mission that name
// its goals, on a plate in the middle of the window. It blocks nothing: the map around it
// takes every event, and the letter goes at its button, at Escape, or when the player
// simply starts to build. It can be read again from the sheet button beside the guide.
// Letters that come during the mission (D_voice_variants) lie in the same sheet: the button
// is marked, and the player turns between the letters with two arrows once there are several.

import { letter, setLetterOpen } from "../guidance";
import { num, t } from "../text/runtime";
import { turnLetter, voice } from "../voice"; // voice
import { CloseGlyph } from "./glyphs";
import { TurnGlyph } from "./guidanceGlyphs"; // voice
import styles from "./MissionLetter.module.css";
import plate from "./plate.module.css";
import { ListenButton } from "./Voice"; // voice

const close = (): void => {
  setLetterOpen(false);
};

export function MissionLetter() {
  const sample = letter.value;
  if (sample === null || !sample.open) return null;
  // voice: a letter that came during the mission has its own words and names no goals.
  const sheet = voice.value?.letter ?? null;
  const laterKey = sheet?.textKey ?? null;
  return (
    <div class={styles.place}>
      <section class={`${plate.plate} ${plate.linen} ${styles.letter}`} data-testid="mission-letter" aria-label={t("guide.letter.title")}>
        <header class={styles.header}>
          <p class={styles.kicker}>{t("guide.letter.title")}</p>
          <h2 class={styles.title}>{t(sample.titleKey)}</h2>
          <button type="button" class={`${plate.button} ${plate.cross} ${styles.close}`} data-testid="letter-close" aria-label={t("ui.inspector.close")} title={t("ui.inspector.close")} onClick={close}>
            <CloseGlyph />
          </button>
        </header>
        {/* What is read. In a low window this part scrolls, and the header and the buttons stay. */}
        <div class={styles.read}>
          <p class={styles.body} data-value="body">
            {laterKey === null ? t(sample.bodyKey, sample.bodyParams) : t(laterKey)}
          </p>
          {laterKey === null ? (
            <>
              <h3 class={styles.heading}>{t("guide.letter.goals")}</h3>
              <ul class={styles.goals}>
                {sample.goals.map((goal) => (
                  <li key={goal.labelKey} class={styles.goal} data-goal={goal.labelKey}>
                    <span>{t(goal.labelKey, goal.labelParams)}</span>
                    <span class={styles.target}>{num(goal.target)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
        <div class={styles.foot}>
          {/* voice: the letter read aloud, where it has a recording; the arrows between several letters */}
          <ListenButton panel="letter" />
          {sheet === null || sheet.count < 2 ? null : (
            <div class={styles.turn} data-testid="letter-turn" data-number={sheet.number}>
              <button type="button" class={`${plate.button} ${plate.lump} ${styles.arrow}`} data-testid="letter-earlier" aria-label={t("guide.letter.earlier")} title={t("guide.letter.earlier")} disabled={sheet.number <= 1} onClick={() => turnLetter(-1)}>
                <TurnGlyph step={-1} />
              </button>
              <span class={styles.count} aria-live="polite">{t("guide.letter.count", { n: sheet.number, count: sheet.count })}</span>
              <button type="button" class={`${plate.button} ${plate.lump} ${styles.arrow}`} data-testid="letter-later" aria-label={t("guide.letter.later")} title={t("guide.letter.later")} disabled={sheet.number >= sheet.count} onClick={() => turnLetter(1)}>
                <TurnGlyph step={1} />
              </button>
            </div>
          )}
          <button type="button" class={`${plate.button} ${styles.begin}`} data-testid="letter-begin" onClick={close}>
            {t(laterKey === null ? "guide.letter.begin" : "guide.letter.close")}
          </button>
        </div>
      </section>
    </div>
  );
}
