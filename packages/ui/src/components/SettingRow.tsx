// The rows of the settings, one look for each kind of answer: a choice of a few (one of them
// is always taken), a switch, and a sound (how loud, and whether at all). The line under a row
// says in plain words what the choice in force does. Native inputs carry the answers, so the
// arrow keys, the space bar and a reader work as everywhere.

import { useId } from "preact/hooks";

import { t } from "../text/runtime";
import { VOLUME_STEP } from "../voice";
import plate from "./plate.module.css";
import styles from "./Settings.module.css";

export interface Choice<T extends string | number> {
  readonly value: T;
  readonly label: string;
  /** Off: there is no room for it now. */
  readonly disabled?: boolean;
  /** The language of the label, where it is not the page's. */
  readonly lang?: string;
}

interface ChoiceProps<T extends string | number> {
  readonly id: string;
  /** The row's words; left out where the page's title says it already. */
  readonly label?: string;
  /** What a reader calls the row when it has no words of its own. */
  readonly name?: string;
  readonly choices: readonly Choice<T>[];
  readonly value: T;
  readonly note?: string;
  readonly onChoose: (value: T) => void;
}

export function ChoiceRow<T extends string | number>({ id, label, name, choices, value, note, onChoose }: ChoiceProps<T>) {
  const group = useId();
  return (
    <div class={styles.row} role="radiogroup" aria-label={label ?? name} data-testid={id} data-value={String(value)}>
      {label === undefined ? null : <span class={styles.rowLabel}>{label}</span>}
      <div class={styles.choices}>
        {choices.map((choice) => (
          <label class={styles.choice} key={choice.value} lang={choice.lang} data-testid={`${id}-${String(choice.value)}`} data-taken={choice.value === value ? "yes" : "no"} data-off={choice.disabled === true ? "yes" : "no"}>
            <input
              type="radio"
              class={styles.input}
              name={group}
              checked={choice.value === value}
              disabled={choice.disabled === true}
              onChange={() => onChoose(choice.value)}
            />
            <span class={styles.choiceText}>{choice.label}</span>
          </label>
        ))}
      </div>
      {note === undefined ? null : <span class={styles.rowNote} data-value="note">{note}</span>}
    </div>
  );
}

interface SwitchProps {
  readonly id: string;
  readonly label: string;
  readonly note?: string;
  readonly on: boolean;
  readonly onChange: (on: boolean) => void;
}

/** On and off are told by where the peg stands, not by colour alone. */
export function SwitchRow({ id, label, note, on, onChange }: SwitchProps) {
  return (
    <label class={`${styles.row} ${styles.switchRow}`} data-testid={id} data-on={on ? "yes" : "no"}>
      <span class={styles.rowWords}>
        <span class={styles.rowLabel}>{label}</span>
        {note === undefined ? null : <span class={styles.rowNote}>{note}</span>}
      </span>
      <input type="checkbox" role="switch" class={styles.input} checked={on} onChange={(event) => onChange(event.currentTarget.checked)} />
      <span class={styles.track} aria-hidden="true" />
    </label>
  );
}

interface SoundProps {
  /** The ids of the row and, with an ending, of its slider and its switch. */
  readonly id: string;
  readonly label: string;
  readonly volumeLabel: string;
  readonly valueText: string;
  readonly percent: number;
  readonly muted: boolean;
  /** The words on the switch for what is now, and what a press would do. */
  readonly stateText: string;
  readonly switchText: string;
  readonly note?: string;
  readonly onVolume: (percent: number) => void;
  readonly onMuted: (muted: boolean) => void;
}

export function SoundRow({ id, label, volumeLabel, valueText, percent, muted, stateText, switchText, note, onVolume, onMuted }: SoundProps) {
  return (
    <div class={styles.row} role="group" aria-label={label} data-testid={`${id}-row`} data-muted={muted ? "yes" : "no"}>
      <span class={styles.rowLabel}>{label}</span>
      <div class={styles.sound}>
        <input
          type="range"
          class={`${plate.range} ${styles.slider}`}
          style={{ "--rc-share": String(percent / 100) }}
          data-testid={`${id}-volume`}
          min={0}
          max={100}
          step={VOLUME_STEP}
          value={percent}
          disabled={muted}
          aria-label={volumeLabel}
          aria-valuetext={valueText}
          title={valueText}
          onInput={(event) => onVolume(Number(event.currentTarget.value))}
        />
        <button type="button" class={`${plate.button} ${plate.lump} ${styles.state}`} data-testid={`${id}-mute`} aria-label={switchText} title={switchText} onClick={() => onMuted(!muted)}>
          {stateText}
        </button>
      </div>
      {note === undefined ? null : <span class={styles.rowNote} data-value="note">{note}</span>}
    </div>
  );
}

/** What a sound is set to, for the list of pages. */
export const soundNow = (muted: boolean, percent: number, offText: string): string => (muted ? offText : t("ui.settings.interface.scale.value", { percent }));
