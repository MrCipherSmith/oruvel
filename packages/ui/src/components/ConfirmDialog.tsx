// The confirmation of a destructive action (FR-UI-12): asked for by the bridge, answered
// through it. While it is open it covers the window and takes the pointer, so nothing under
// it can be clicked; the keyboard focus starts on the harmless answer.

import { useEffect, useRef, useState } from "preact/hooks";

import { answerConfirm } from "../actions";
import * as store from "../store";
import { t } from "../text/runtime";
// The shared plate styles come first, so that a panel's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./ConfirmDialog.module.css";

/** Large and small letters and blanks at the ends make no other word. */
const sameWord = (typed: string, word: string): boolean => typed.trim().toLocaleLowerCase() === word.trim().toLocaleLowerCase();

export function ConfirmDialog() {
  const confirm = store.confirm.value;
  const decline = useRef<HTMLButtonElement>(null);
  const id = confirm?.id;
  const [typed, setTyped] = useState("");
  useEffect(() => {
    setTyped("");
    if (id !== undefined) decline.current?.focus();
  }, [id]);
  if (confirm === null) return null;
  const word = confirm.typeKey === undefined ? null : t(confirm.typeKey);
  const ready = word === null || sameWord(typed, word);
  // Over the town's sheet too, which is raised over the map: the refusal of the order is asked about from there.
  // (The style sheet says the same for a low and a tall window; a full one had no question over an open sheet before.)
  return (
    <div class={styles.scrim} data-testid="confirm-scrim">
      <section class={`${plate.plate} ${styles.dialog}`} role="alertdialog" aria-modal="true" aria-label={t(confirm.titleKey)} data-testid="confirm-dialog">
        <h2 class={styles.title}>{t(confirm.titleKey)}</h2>
        {confirm.lines.map((line, index) => (
          <p key={index} class={styles.line}>
            {t(line.key, line.params)}
          </p>
        ))}
        {word === null ? null : (
          <label class={styles.line}>
            {t("ui.confirm.type", { word })}
            <input type="text" class={styles.word} data-testid="confirm-word" autocomplete="off" value={typed} onInput={(event) => setTyped(event.currentTarget.value)} />
          </label>
        )}
        <div class={styles.answers}>
          <button ref={decline} type="button" class={`${plate.button} ${plate.lump} ${styles.answer}`} data-testid="confirm-decline" onClick={() => answerConfirm(false)}>
            {t(confirm.declineKey)}
          </button>
          <button type="button" class={`${plate.button} ${plate.lump} ${plate.peril} ${styles.answer}`} data-testid="confirm-accept" disabled={!ready} onClick={() => answerConfirm(true)}>
            {t(confirm.acceptKey)}
          </button>
        </div>
      </section>
    </div>
  );
}
