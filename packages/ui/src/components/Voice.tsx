// The voice on screen (D_voice_in_game; FR-AUD-01: every sound has its words).
//
//  - `VoiceStrip`: the words of the line the herald is saying, above the dock, for as long
//    as the shell keeps the line. It is shown whether or not anything is heard: muted, in a
//    language without recordings, or when a file did not come, the same words stand at the
//    same moment. A press on the words goes through to the map; only "put away" takes the
//    pointer, and it also stops the voice.
//  - `ListenButton`: "listen" and "stop" of a letter of the Council, for the letter's panel
//    and the victory card. Absent where the letter has no recording in this language.
//  - `VoiceControl`: the one setting of the voice, at the lower right beside the dock: a
//    button that unfolds into a slider for the volume and a switch that turns the voice off.
//    The game has no settings panel yet; when it gets one, this moves there.

import { VOLUME_STEP, dismissVoiceLine, setVoiceMuted, setVoiceVolume, toggleReading, voice, voiceOpen, type VoicePanel } from "../voice";
import { t } from "../text/runtime";
import { CloseGlyph } from "./glyphs";
import plate from "./plate.module.css";
import styles from "./Voice.module.css";

/** A speaker with two waves of sound. */
function SpeakerGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 5.8h2.7L8 2.6v10.8L4.2 10.2H1.5ZM9.6 5.4a3.4 3.4 0 0 1 0 5.2l-.8-1a2.1 2.1 0 0 0 0-3.2ZM11.4 3.4a6 6 0 0 1 0 9.2l-.8-1a4.7 4.7 0 0 0 0-7.2Z" />
    </svg>
  );
}

/** A speaker with a cross where the sound would be: the voice is off. */
function SpeakerOffGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M1.5 5.8h2.7L8 2.6v10.8L4.2 10.2H1.5ZM9.9 5.4l1.6 1.6 1.6-1.6 1 1L12.5 8l1.6 1.6-1 1-1.6-1.6-1.6 1.6-1-1L10.5 8 8.9 6.4Z" />
    </svg>
  );
}

/** A square: stop. */
function StopGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M3.5 3.5h9v9h-9Z" />
    </svg>
  );
}

export function VoiceStrip() {
  const line = voice.value?.strip ?? null;
  if (line === null) return null;
  return (
    <div class={`${plate.plate} ${styles.strip}`} data-testid="voice-strip" data-line={line.id} data-spoken={line.spoken ? "yes" : "no"} role="status" aria-label={t("voice.strip.label")}>
      <span class={styles.speaker}>
        {line.spoken ? <SpeakerGlyph /> : null}
        <span>{t("voice.speaker")}</span>
      </span>
      <span class={styles.words} data-value="words">
        {t(line.textKey)}
      </span>
      <button type="button" class={`${plate.button} ${styles.away}`} data-testid="voice-dismiss" aria-label={t("voice.strip.dismiss")} title={t("voice.strip.dismiss")} onClick={() => dismissVoiceLine(line.id)}>
        <CloseGlyph />
      </button>
    </div>
  );
}

export function ListenButton({ panel }: { readonly panel: VoicePanel }) {
  const snapshot = voice.value;
  if (snapshot === null || !snapshot.voiced.includes(panel)) return null;
  const reading = snapshot.reading === panel;
  // A voice that is off says so here, where somebody looks for it.
  const off = snapshot.muted || snapshot.volumePercent === 0;
  return (
    <button
      type="button"
      class={`${plate.button} ${styles.listen}`}
      data-testid="voice-listen"
      data-reading={reading ? "yes" : "no"}
      aria-pressed={reading}
      disabled={off}
      title={off ? t("voice.control.muted") : undefined}
      onClick={() => toggleReading(panel)}
    >
      {reading ? <StopGlyph /> : off ? <SpeakerOffGlyph /> : <SpeakerGlyph />}
      <span>{t(reading ? "voice.letter.stop" : "voice.letter.listen")}</span>
    </button>
  );
}

export function VoiceControl() {
  const snapshot = voice.value;
  if (snapshot === null) return null;
  const open = voiceOpen.value;
  const off = snapshot.muted || snapshot.volumePercent === 0;
  const value = t("voice.control.value", { percent: snapshot.volumePercent });
  return (
    <section class={`${plate.plate} ${styles.control}`} data-testid="voice-control" data-open={open ? "yes" : "no"} data-muted={snapshot.muted ? "yes" : "no"} aria-label={t("voice.control.open")}>
      <button
        type="button"
        class={`${plate.button} ${styles.toggle}`}
        data-testid="voice-open"
        aria-label={t("voice.control.open")}
        aria-expanded={open}
        title={t("voice.control.open")}
        onClick={() => {
          voiceOpen.value = !open;
        }}
      >
        {off ? <SpeakerOffGlyph /> : <SpeakerGlyph />}
      </button>
      {open ? (
        <div class={styles.settings}>
          <input
            type="range"
            class={styles.slider}
            data-testid="voice-volume"
            min={0}
            max={100}
            step={VOLUME_STEP}
            value={snapshot.volumePercent}
            disabled={snapshot.muted}
            aria-label={t("voice.control.volume")}
            aria-valuetext={value}
            title={value}
            onInput={(event) => setVoiceVolume(Number(event.currentTarget.value))}
            // Moved with the mouse, it gives the keyboard back to the game; reached with Tab, it keeps it for the arrows.
            onPointerUp={(event) => event.currentTarget.blur()}
          />
          <output class={styles.value} data-value="volume" aria-hidden="true">
            {t("voice.control.percent", { percent: snapshot.volumePercent })}
          </output>
          <button type="button" class={`${plate.button} ${styles.mute}`} data-testid="voice-mute" aria-pressed={snapshot.muted} onClick={() => setVoiceMuted(!snapshot.muted)}>
            {t(snapshot.muted ? "voice.control.unmute" : "voice.control.mute")}
          </button>
          {snapshot.muted || !snapshot.recorded ? (
            <p class={styles.note} data-value="note">
              {t(snapshot.recorded ? "voice.control.muted" : "voice.control.none")}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

/**
 * The voice setting as one row of the menu, for the upright arrangement, where the corner
 * beside the dock has no room for it: the row says whether the voice is on, and a press
 * turns it off or on. The volume keeps the value it has.
 */
export function VoiceRow() {
  const snapshot = voice.value;
  if (snapshot === null) return null;
  const off = snapshot.muted || snapshot.volumePercent === 0;
  return (
    <button
      type="button"
      class={`${plate.button} ${styles.row}`}
      data-testid="voice-row"
      data-muted={snapshot.muted ? "yes" : "no"}
      aria-pressed={!snapshot.muted}
      disabled={!snapshot.recorded}
      title={snapshot.recorded ? t(snapshot.muted ? "voice.control.unmute" : "voice.control.mute") : t("voice.control.none")}
      onClick={() => setVoiceMuted(!snapshot.muted)}
    >
      <span class={styles.rowGlyph}>{off ? <SpeakerOffGlyph /> : <SpeakerGlyph />}</span>
      <span class={styles.rowText}>
        <span class={styles.rowLabel}>{t("voice.control.open")}</span>
        {snapshot.muted || !snapshot.recorded ? <span class={styles.rowNote}>{t(snapshot.recorded ? "voice.control.muted" : "voice.control.none")}</span> : null}
      </span>
      <span class={styles.rowState} data-value="voice-state">
        {t(!snapshot.recorded ? "voice.row.none" : snapshot.muted ? "voice.row.off" : "voice.row.on")}
      </span>
    </button>
  );
}
