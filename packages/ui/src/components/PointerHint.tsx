// The hint beside the pointer while a tool is in hand (FR-UI-03): the price of the gesture, what
// clearing would remove and pay back, or the reason why it would be refused, in words, so that the ghost's colour is never the only
// sign. A gesture that would be accepted but leaves a building that cannot work (no road
// beside it) shows its price and, under it, the warning with what would mend it. It never
// takes the pointer, and it is no live region: it changes with every move.
// Before the price stands how much a drag lays: the lots that fit, the size of a plot, the
// length of a road (D_desktop_controls). Under an accepted price there may be two more lines: that it would be paid on debt, with
// what the town would then owe and what would be left to the Council's limit (browser
// round 1, efficiency player D-2: the ghost kept showing the plain price down to -1,508),
// and plain notes (a plot's ground and the flood, and what the plot would give this year).

import type { HintSample } from "../bridge";
import * as store from "../store";
import { clearingLines, t, tp } from "../text/runtime";
import { WarnGlyph } from "./glyphs";
import { refusalBelow } from "./RefusalMessage";
import plate from "./plate.module.css";
import styles from "./PointerHint.module.css";

/** The hint's words: the price, what a clearing takes and pays back, or the reason for a refusal, with the lines under it. */
export function HintWords({ hint }: { readonly hint: HintSample }) {
  const clearing = hint.reasonKey === null && hint.clearing !== undefined ? clearingLines(hint.clearing) : null;
  const refused = hint.reasonKey !== null;
  const warned = !refused && hint.warningKey !== undefined;
  return (
    <span>
      {!refused && hint.amount !== undefined ? <span class={styles.amount} data-value="amount">{tp(hint.amount.key, hint.amount.count, hint.amount.params)}</span> : null}
      {hint.reasonKey !== null
        ? t(hint.reasonKey, hint.reasonParams)
        : clearing !== null
          ? clearing.what
          : hint.free === true ? t("ui.tray.cost.free") : tp("ui.status.rings", hint.cost ?? 0)}
      {clearing !== null ? <span class={styles.second}>{clearing.refund}</span> : null}
      {warned && hint.warningKey !== undefined ? <span class={styles.warning} data-value="warning">{t(hint.warningKey, hint.warningParams)}</span> : null}
      {!refused && hint.noteKey !== undefined ? <span class={styles.second} data-value="note">{t(hint.noteKey, hint.noteParams)}</span> : null}
      {!refused ? (hint.moreNotes ?? []).map((note) => <span class={styles.second} data-value="note" key={note.key}>{t(note.key, note.params)}</span>) : null}
      {!refused && hint.debt !== undefined ? <span class={styles.debt} data-value="debt">{hint.debt.left < 0 ? t("ui.hint.loan", { owed: hint.debt.owed, over: -hint.debt.left }) : t("ui.hint.debt", { owed: hint.debt.owed, left: hint.debt.left })}</span> : null}
    </span>
  );
}

/** How a hint reads: refused, allowed with a warning, or allowed. */
export function hintVerdict(hint: HintSample): "refused" | "warned" | "allowed" {
  return hint.reasonKey !== null ? "refused" : hint.warningKey !== undefined ? "warned" : "allowed";
}

/** The hint's room beside the outline of a building: its widest and the gap, in the interface's rem. */
const HINT_ROOM_REM = 17.5;

/**
 * Where the hint stands: at the pointer, or beside the outline of the building in hand, on the
 * right while there is room and else on the left, so that nobody turns a thing they cannot see.
 */
function hintPlace(hint: HintSample): { readonly side: "pointer" | "right" | "left"; readonly x: number } {
  const at = { side: "pointer", x: hint.x } as const;
  if (hint.beside === undefined || typeof window === "undefined") return at;
  const room = HINT_ROOM_REM * (Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16);
  if (hint.beside.right + room <= window.innerWidth) return { side: "right", x: hint.beside.right };
  return hint.beside.left >= room ? { side: "left", x: window.innerWidth - hint.beside.left } : at;
}

export function PointerHint() {
  const hint = store.hint.value;
  // A draft stands where a tap put it: its bar says these words in a fixed place (DraftBar).
  // For a finger, and in the low and the tall window, the bar above the dock says them (DraftBar).
  if (hint === null || store.draft.value !== null || store.notesAboveDock.value) return null;
  const verdict = hintVerdict(hint);
  // The refusal message took this place under the pointer, and says the same reason.
  if (verdict === "refused" && store.refusal.value !== null && refusalBelow(store.refusal.value)) return null;
  const { side, x } = hintPlace(hint);
  return (
    <div
      class={`${plate.plate} ${styles.hint}`}
      data-side={side}
      data-testid="pointer-hint"
      data-verdict={verdict}
      data-reason={hint.reasonKey ?? ""}
      data-warning={verdict === "warned" ? hint.warningKey : ""}
      style={{ "--rc-at-x": `${x}px`, "--rc-at-y": `${hint.y}px` }}
    >
      {verdict === "allowed" ? null : <span class={plate.faultSign} data-tone={verdict}><WarnGlyph /></span>}
      <HintWords hint={hint} />
    </div>
  );
}
