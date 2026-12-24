// The hint beside the pointer while a tool is in hand (FR-UI-03): the price of the gesture, what
// clearing would remove and pay back, or the reason why it would be refused, in words, so that the ghost's colour is never the only
// sign. A gesture that would be accepted but leaves a building that cannot work (no road
// beside it) shows its price and, under it, the warning with what would mend it. It never
// takes the pointer, and it is no live region: it changes with every move.
// Under an accepted price there may be two more lines: that it would be paid on debt, with
// what the town would then owe and what would be left to the Council's limit (browser
// round 1, efficiency player D-2: the ghost kept showing the plain price down to -1,508),
// and a plain note (a plot's ground and the flood).

import * as store from "../store";
import { clearingLines, t, tp } from "../text/runtime";
import { WarnGlyph } from "./glyphs";
import styles from "./PointerHint.module.css";

export function PointerHint() {
  const hint = store.hint.value;
  if (hint === null) return null;
  const clearing = hint.reasonKey === null && hint.clearing !== undefined ? clearingLines(hint.clearing) : null;
  const refused = hint.reasonKey !== null;
  const warned = !refused && hint.warningKey !== undefined;
  return (
    <div
      class={styles.hint}
      data-testid="pointer-hint"
      data-verdict={refused ? "refused" : warned ? "warned" : "allowed"}
      data-reason={hint.reasonKey ?? ""}
      data-warning={warned ? hint.warningKey : ""}
      style={{ "--rc-at-x": `${hint.x}px`, "--rc-at-y": `${hint.y}px` }}
    >
      {refused || warned ? <WarnGlyph /> : null}
      <span>
        {hint.reasonKey !== null
          ? t(hint.reasonKey, hint.reasonParams)
          : clearing !== null
            ? clearing.what
            : tp("ui.status.rings", hint.cost ?? 0)}
        {clearing !== null ? <span class={styles.second}>{clearing.refund}</span> : null}
        {warned && hint.warningKey !== undefined ? <span class={styles.second} data-value="warning">{t(hint.warningKey, hint.warningParams)}</span> : null}
        {!refused && hint.noteKey !== undefined ? <span class={styles.second} data-value="note">{t(hint.noteKey, hint.noteParams)}</span> : null}
        {!refused && hint.debt !== undefined ? <span class={styles.debt} data-value="debt">{t("ui.hint.debt", { owed: hint.debt.owed, left: hint.debt.left })}</span> : null}
      </span>
    </div>
  );
}
