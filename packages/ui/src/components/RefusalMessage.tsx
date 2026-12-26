// The refusal message (FR-UI-04): a short reason shown where the pointer was, so that
// nothing fails silently. The bridge gives the reason code and the screen point and takes
// the message away again; the message itself never takes the pointer. The point is kept
// inside the window by the style sheet, whatever the bridge sends.

import type { RefusalSample } from "../bridge";
import * as store from "../store";
import { t } from "../text/runtime";
import { WarnGlyph } from "./glyphs";
import { RefusalBookNote } from "./RefBook";
import plate from "./plate.module.css";
import styles from "./RefusalMessage.module.css";

/**
 * How many CSS pixels above the pointer the message wants: its widest text is seven lines high
 * with the link to the Almanac (about 11rem), and the top bar takes 4rem more. A pointer higher
 * than this has the message under it, so that the window's edge never cuts its first line
 * (D_round_3_first_player); the pointer's own hint, which stands there and says the same
 * reason, gives way to it.
 */
const ROOM_ABOVE_PX = 240;
export const refusalBelow = (refusal: Pick<RefusalSample, "y">): boolean => refusal.y < ROOM_ABOVE_PX;

/**
 * The refusal that is said at the pointer now, or null. The words of a sign wait while it stands
 * (Tips.tsx): a drag let go over the date brought the date's own words over the reason.
 */
export function refusalAtPointer(): RefusalSample | null {
  // While a draft stands, its bar says the reason in a fixed place (DraftBar): the finger that
  // made the draft is no longer where it tapped.
  // For a finger, and in the low and the tall window, the bar above the dock says it too:
  // at the finger's place the note would lie over the dock or the top bar.
  return store.draft.value !== null || store.notesAboveDock.value ? null : store.refusal.value;
}

export function RefusalMessage() {
  const refusal = refusalAtPointer();
  if (refusal === null) return null;
  return (
    <div
      key={refusal.id}
      class={`${plate.plate} ${styles.refusal}`}
      role="status"
      data-testid="refusal-message"
      data-reason={refusal.reasonKey}
      data-side={refusalBelow(refusal) ? "below" : "above"}
      style={{ "--rc-at-x": `${refusal.x}px`, "--rc-at-y": `${refusal.y}px` }}
    >
      <span class={plate.faultSign} data-tone="refused"><WarnGlyph /></span>
      <span>
        {t(refusal.reasonKey, refusal.reasonParams)}
        <RefusalBookNote reasonKey={refusal.reasonKey} />
      </span>
    </div>
  );
}
