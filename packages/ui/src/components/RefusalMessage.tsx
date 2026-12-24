// The refusal message (FR-UI-04): a short reason shown where the pointer was, so that
// nothing fails silently. The bridge gives the reason code and the screen point and takes
// the message away again; the message itself never takes the pointer. The point is kept
// inside the window by the style sheet, whatever the bridge sends.

import * as store from "../store";
import { t } from "../text/runtime";
import { WarnGlyph } from "./glyphs";
import styles from "./RefusalMessage.module.css";

export function RefusalMessage() {
  const refusal = store.refusal.value;
  if (refusal === null) return null;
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
      <span>{t(refusal.reasonKey, refusal.reasonParams)}</span>
    </div>
  );
}
