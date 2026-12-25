// The cross of a note under the top bar. A finger has no Escape, and that a second press on what
// opened the note closes it has to be guessed. A press anywhere outside a note closes it too
// (mount.ts); `data-note-box` marks what is inside.

import * as store from "../store";
import { t } from "../text/runtime";
import { CloseGlyph } from "./glyphs";
import styles from "./NoteClose.module.css";
import plate from "./plate.module.css";

/** Stands first in its note: the line after it leaves the room. */
export function NoteClose() {
  return (
    <button
      type="button" class={`${plate.button} ${styles.close}`} data-testid="note-close" aria-label={t("ui.status.note.close")} title={t("ui.status.note.close")}
      onClick={() => {
        store.statusNote.value = null;
      }}
    >
      <CloseGlyph />
    </button>
  );
}
