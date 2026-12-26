// The label at a sign over a building: which building it speaks of, what is wrong and what
// helps, with the numbers of that building and of the town. A mouse shows it by resting on
// the sign or on its building, and a click there opens the panel, so the label itself takes no
// press. A finger shows it with a tap; it then stays, and carries the way to the panel and to
// the Almanac as buttons.
//
// It never covers what it speaks of: in a wide window it stands beside the sign, on the side
// with more room, and moves up when it is longer than the space below; in a tall one, where a window's half
// is too narrow for it, above the sign or below its foot.

import { openSign, signLabel } from "../guidance";
import * as store from "../store";
import { t } from "../text/runtime";
import { windowClass } from "../windowClass";
import { BuildingSign } from "./BuildingSign";
import { BookLink } from "./RefBook";
import plate from "./plate.module.css";
import styles from "./SignLabel.module.css";

export function SignLabel() {
  const label = signLabel.value;
  if (label === null) return null;
  // The panel of this building is open and says the same, and more.
  const chosen = store.selection.value;
  if (!label.pinned && store.inspector.value !== null && chosen?.kind === "building" && chosen.id === label.building) return null;
  const width = typeof window === "undefined" ? 0 : window.innerWidth;
  const height = typeof window === "undefined" ? 0 : window.innerHeight;
  const tall = windowClass.value === "tall";
  return (
    <div
      class={styles.place}
      data-side={tall ? "none" : label.x > width / 2 ? "start" : "end"}
      data-along={(label.top + label.y) / 2 > height / 2 ? "up" : "down"}
      data-beside-panel={store.inspector.value === null ? undefined : "yes"}
      style={{ "--rc-at-x": `${String(label.x)}px`, "--rc-at-top": `${String(label.top)}px`, "--rc-at-foot": `${String(label.y)}px`, "--rc-at-half": `${String(label.half)}px` }}
    >
      <section class={`${plate.plate} ${styles.label}`} data-testid="sign-label" data-building={label.building} data-pinned={label.pinned ? "yes" : "no"} role={label.pinned ? "status" : undefined}>
        <h3 class={styles.name} data-value="name">{t(label.nameKey)}</h3>
        <div class={styles.notes}>
          {label.notes.map((note) => (
            <div key={note.kind} class={styles.note} data-kind={note.kind}>
              <BuildingSign kind={note.kind} class={styles.sign} />
              <div class={styles.words}>
                <p class={styles.wrong} data-value="wrong">{t(note.wrong.key, note.wrong.params)}</p>
                {note.help.map((line) => (
                  <p key={line.key} class={styles.help} data-value="help">{t(line.key, line.params)}</p>
                ))}
              </div>
            </div>
          ))}
        </div>
        {label.pinned ? (
          <div class={styles.actions}>
            <button type="button" class={`${plate.button} ${plate.lump} ${styles.open}`} data-testid="sign-label-open" onClick={openSign}>{t("sign.label.open")}</button>
            <BookLink topic="signs" testId="sign-label-book" />
          </div>
        ) : (
          <p class={styles.hint}>{t("sign.label.click")}</p>
        )}
      </section>
    </div>
  );
}
