// The setting of the background music as one row of the menu, in every arrangement of the
// window: what it is, a slider for the volume and a switch. The game has no settings panel
// yet; when it gets one, this moves there with the voice's.

import { music, setMusicMuted, setMusicVolume } from "../music";
import { t } from "../text/runtime";
import { VOLUME_STEP } from "../voice";
import styles from "./Music.module.css";
import plate from "./plate.module.css";

/** Two notes under one beam; struck through while the music is off. */
function NotesGlyph({ off }: { readonly off: boolean }) {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M5 2.6 14 1v9.6a2.1 1.8 0 1 1-1.5-1.7V4.6L6.5 5.7v6.7A2.1 1.8 0 1 1 5 10.7Z" />
      {off ? <path d="M1.4 2.5 2.5 1.4 14.6 13.5 13.5 14.6Z" /> : null}
    </svg>
  );
}

export function MusicRow() {
  const snapshot = music.value;
  if (snapshot === null) return null;
  const { muted, volumePercent } = snapshot;
  const value = t("music.control.value", { percent: volumePercent });
  return (
    <div class={styles.row} data-testid="music-row" data-muted={muted ? "yes" : "no"} role="group" aria-label={t("music.control.label")}>
      <span class={styles.glyph}>
        <NotesGlyph off={muted || volumePercent === 0} />
      </span>
      <span class={styles.label}>{t("music.control.label")}</span>
      <input
        type="range"
        class={styles.slider}
        data-testid="music-volume"
        min={0}
        max={100}
        step={VOLUME_STEP}
        value={volumePercent}
        disabled={muted}
        aria-label={t("music.control.volume")}
        aria-valuetext={value}
        title={value}
        onInput={(event) => setMusicVolume(Number(event.currentTarget.value))}
      />
      <button
        type="button"
        class={`${plate.button} ${styles.switch}`}
        data-testid="music-mute"
        aria-label={t(muted ? "music.control.unmute" : "music.control.mute")}
        title={t(muted ? "music.control.unmute" : "music.control.mute")}
        onClick={() => setMusicMuted(!muted)}
      >
        {t(muted ? "music.control.off" : "music.control.on")}
      </button>
    </div>
  );
}
