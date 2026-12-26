// The undo chip (PRD 9.1, bottom right; FR-ROAD-08): shown by the bridge while the last
// placement can still be taken back. When it goes away is the shell's business.
//
// In a tall window it is a square button with its sign alone (D_upright_one_line): in the strip
// of the tool while one is in hand, else in the row of controls. What it takes back is its label.

import { undoLast } from "../actions";
import * as store from "../store";
import { t } from "../text/runtime";
import { windowClass } from "../windowClass";
import { UndoGlyph } from "./glyphs";
// The shared plate styles come first, so that a panel's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./UndoChip.module.css";

export function UndoChip() {
  const undo = store.undo.value;
  if (undo === null) return null;
  if (windowClass.value === "tall") {
    const label = t("ui.undo.label", { what: { key: undo.nameKey } });
    return (
      <button type="button" class={`${plate.plate} ${plate.button} ${styles.square}`} data-testid="undo-chip" aria-label={label} title={label} onClick={undoLast}>
        <UndoGlyph />
      </button>
    );
  }
  return (
    <button type="button" class={`${plate.plate} ${plate.button} ${styles.chip}`} data-testid="undo-chip" title={t(undo.hintKey ?? "ui.undo.hint")} onClick={undoLast}>
      <UndoGlyph />
      <span class={styles.label}>{t("ui.undo.label", { what: { key: undo.nameKey } })}</span>
      {undo.hotkey === null ? null : (
        <kbd class={`${plate.key} ${styles.keycap}`} aria-hidden="true">
          {undo.hotkey}
        </kbd>
      )}
    </button>
  );
}
