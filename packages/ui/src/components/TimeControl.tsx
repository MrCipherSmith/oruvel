// The time control (PRD 9.1, FR-TIME-01, FR-TIME-04): pause and the three speeds as one
// segmented control, with the speed the machine actually reaches written under it.

import { chooseSpeed, togglePause } from "../actions";
import type { SpeedStep } from "../bridge";
import * as store from "../store";
import { t } from "../text/runtime";
import { effectiveSpeedText } from "../view";
import { PauseGlyph } from "./glyphs";
import plate from "./plate.module.css";
import styles from "./TimeControl.module.css";

const SPEED_STEPS: readonly SpeedStep[] = [1, 2, 4];

const segment = `${plate.button} ${styles.segment}`;

export function TimeControl() {
  const paused = store.paused.value;
  const speed = store.speed.value;
  return (
    <section class={`${plate.plate} ${styles.time}`} aria-label={t("ui.time.label")}>
      <div class={styles.segments} role="group" aria-label={t("ui.time.label")}>
        <button type="button" class={segment} data-time="pause" aria-pressed={paused} aria-label={t("ui.time.pause")} title={t("ui.time.pause")} onClick={togglePause}>
          <PauseGlyph />
        </button>
        {SPEED_STEPS.map((step) => (
          <button
            key={step}
            type="button"
            class={segment}
            data-time={step}
            data-kept={paused && speed === step ? "yes" : "no"}
            aria-pressed={!paused && speed === step}
            title={t("ui.time.speedName", { speed: step })}
            onClick={() => chooseSpeed(step)}
          >
            {t("ui.time.speedShort", { speed: step })}
          </button>
        ))}
      </div>
      <span class={styles.effective} data-value="effective-speed">
        {effectiveSpeedText}
      </span>
    </section>
  );
}
