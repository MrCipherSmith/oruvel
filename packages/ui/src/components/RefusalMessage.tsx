// The refusal message (FR-UI-04): a short reason shown where the pointer was, so that
// nothing fails silently. The bridge gives the reason code and the screen point and takes
// the message away again; the message itself never takes the pointer. The point is kept
// inside the window by the style sheet, whatever the bridge sends.

import * as store from "../store";
import { t } from "../text/runtime";
import { WarnGlyph } from "./glyphs";
import { RefusalBookNote } from "./RefBook";
import styles from "./RefusalMessage.module.css";

export function RefusalMessage() {
  const refusal = store.refusal.value;
  // While a draft stands, its bar says the reason in a fixed place (DraftBar): the finger that
  // made the draft is no longer where it tapped.
  // For a finger, and in the low and the tall window, the bar above the dock says it too:
  // at the finger's place the note would lie over the dock or the top bar.
  if (refusal === null || store.draft.value !== null || store.notesAboveDock.value) return null;
  return (
    <div
      key={refusal.id}
      class={styles.refusal}
      role="status"
      data-testid="refusal-message"
      data-reason={refusal.reasonKey}
      style={{ "--rc-at-x": `${refusal.x}px`, "--rc-at-y": `${refusal.y}px` }}
    >
      <WarnGlyph />
      <span>
        {t(refusal.reasonKey, refusal.reasonParams)}
        <RefusalBookNote reasonKey={refusal.reasonKey} />
      </span>
    </div>
  );
}
