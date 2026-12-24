// The Council's letter (FR-MISS-02): a few sentences at the start of a mission that name
// its goals, on a plate in the middle of the window. It blocks nothing: the map around it
// takes every event, and the letter goes at its button, at Escape, or when the player
// simply starts to build. It can be read again from the sheet button beside the guide.

import { letter, setLetterOpen } from "../guidance";
import { num, t } from "../text/runtime";
import { CloseGlyph } from "./glyphs";
import styles from "./MissionLetter.module.css";
import plate from "./plate.module.css";
import { ListenButton } from "./Voice"; // voice

const close = (): void => {
  setLetterOpen(false);
};

export function MissionLetter() {
  const sample = letter.value;
  if (sample === null || !sample.open) return null;
  return (
    <div class={styles.place}>
      <section class={`${plate.plate} ${styles.letter}`} data-testid="mission-letter" aria-label={t("guide.letter.title")}>
        <header class={styles.header}>
          <p class={styles.kicker}>{t("guide.letter.title")}</p>
          <h2 class={styles.title}>{t(sample.titleKey)}</h2>
          <button type="button" class={`${plate.button} ${styles.close}`} data-testid="letter-close" aria-label={t("ui.inspector.close")} title={t("ui.inspector.close")} onClick={close}>
            <CloseGlyph />
          </button>
        </header>
        {/* What is read. In a low window this part scrolls, and the header and the buttons stay. */}
        <div class={styles.read}>
          <p class={styles.body} data-value="body">
            {t(sample.bodyKey, sample.bodyParams)}
          </p>
          <h3 class={styles.heading}>{t("guide.letter.goals")}</h3>
          <ul class={styles.goals}>
            {sample.goals.map((goal) => (
              <li key={goal.labelKey} class={styles.goal} data-goal={goal.labelKey}>
                <span>{t(goal.labelKey, goal.labelParams)}</span>
                <span class={styles.target}>{num(goal.target)}</span>
              </li>
            ))}
          </ul>
        </div>
        <div class={styles.foot}>
          {/* voice: the letter read aloud, where it has a recording */}
          <ListenButton panel="letter" />
          <button type="button" class={`${plate.button} ${styles.begin}`} data-testid="letter-begin" onClick={close}>
            {t("guide.letter.begin")}
          </button>
        </div>
      </section>
    </div>
  );
}
