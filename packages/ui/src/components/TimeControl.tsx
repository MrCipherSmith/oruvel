// The time control (PRD 9.1, FR-TIME-01, FR-TIME-04): pause and the three speeds as one
// segmented control. The pressed button says the speed; only while the machine stays behind it
// are there words about the speed it does reach (D_time_said_once).
//
// `TimeStepper` is the same control for the upright arrangement, where the row above the
// dock has no room for four buttons: pause, and one button that shows the speed and steps to
// the next one (1, 2, 4 and round again). It leaves a pause as it is.

import { useEffect, useState } from "preact/hooks";

import { chooseSpeed, nextSpeed, stepSpeed, togglePause } from "../actions";
import type { SpeedStep } from "../bridge";
import * as store from "../store";
import { t } from "../text/runtime";
import { shortOfSpeed } from "../view";
import { PauseGlyph } from "./glyphs";
import plate from "./plate.module.css";
import styles from "./TimeControl.module.css";

const SPEED_STEPS: readonly SpeedStep[] = [1, 2, 4];

const segment = `${plate.button} ${styles.segment}`;

/** So long the shortfall lasts, or is over, before the words come or go: one slow moment does not move the bar. */
export const SHORT_FOR_MS = 2000;

function ShortOfSpeed() {
  const words = shortOfSpeed.value;
  const short = words !== null;
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (short === shown) return undefined;
    const timer = setTimeout(() => setShown(short), SHORT_FOR_MS);
    return () => clearTimeout(timer);
  }, [short, shown]);
  return !shown || words === null ? null : (
    <span class={styles.effective} data-value="effective-speed" title={t("ui.time.short.tip")}>
      {words}
    </span>
  );
}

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
      <ShortOfSpeed />
    </section>
  );
}

/** Pause and one speed button, for the upright arrangement. */
export function TimeStepper() {
  const paused = store.paused.value;
  const speed = store.speed.value;
  const label = t("ui.time.speedStep", { speed, next: nextSpeed(speed) });
  return (
    <section class={`${plate.plate} ${styles.time} ${styles.stepper}`} aria-label={t("ui.time.label")}>
      <div class={styles.segments} role="group" aria-label={t("ui.time.label")}>
        <button type="button" class={segment} data-time="pause" aria-pressed={paused} aria-label={t("ui.time.pause")} title={t("ui.time.pause")} onClick={togglePause}>
          <PauseGlyph />
        </button>
        <button type="button" class={segment} data-time="step" data-speed={speed} aria-label={label} title={label} onClick={stepSpeed}>
          {t("ui.time.speedShort", { speed })}
        </button>
      </div>
    </section>
  );
}
