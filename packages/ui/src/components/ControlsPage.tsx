// The menu's page of controls (D_desktop_controls): what moves the map and how fast, each a row
// that a press changes, and under them the game's keys. The caps are those of the one hotkey
// table, handed over by the shell. An upright phone keeps the rows and not the keys.

import { useId } from "preact/hooks";

import { MAP_PACE_KEYS, controls, keyRows, nextPace, toggleEdgeScroll } from "../controls";
import { showMenuPage } from "../gameMenu";
import { MAP_SCROLL_KEYS, mapScroll, nextMapScroll } from "../mapScroll";
import { t } from "../text/runtime";
import styles from "./GameMenu.module.css";
import { Entry } from "./MenuEntry";
import plate from "./plate.module.css";

export function ControlsPage() {
  const titleId = useId();
  const keysId = useId();
  const scroll = mapScroll.value;
  const now = controls.value;
  const change = t("ui.menu.scroll.next");
  return (
    <section class={`${plate.plate} ${styles.sheet} ${styles.list}`} role="dialog" aria-modal="true" aria-labelledby={titleId} data-testid="menu-controls-page">
      <h2 class={styles.title} id={titleId}>
        {t("ui.controls.title")}
      </h2>
      <ul class={styles.entries}>
        <Entry id="controls-back" glyph="close" label={t("ui.menu.back")} first onSelect={() => showMenuPage("menu")} />
        {scroll === null ? null : (
          <Entry id="menu-scroll" glyph="sliders" label={t("ui.menu.scroll.label")} note={`${t(MAP_SCROLL_KEYS[scroll])}. ${change}`} onSelect={nextMapScroll} />
        )}
        {now === null ? null : (
          <>
            <Entry id="menu-edge" glyph="sliders" label={t("ui.controls.edge")} note={`${t(now.edgeScroll ? "ui.controls.edge.on" : "ui.controls.edge.off")}. ${change}`} onSelect={toggleEdgeScroll} />
            <Entry id="menu-pace" glyph="sliders" label={t("ui.controls.pace")} note={`${t(MAP_PACE_KEYS[now.pace])}. ${change}`} onSelect={nextPace} />
          </>
        )}
      </ul>
      {keyRows.value.length === 0 ? null : (
        <>
          <h3 class={styles.keysTitle} id={keysId}>
            {t("ui.keys.title")}
          </h3>
          <dl class={styles.keys} aria-labelledby={keysId} data-testid="menu-keys">
            {keyRows.value.map((row) => (
              <div class={styles.keyRow} key={row.labelKey}>
                <dt>{t(row.labelKey)}</dt>
                <dd class={styles.keyCaps} data-range={row.range === true ? "yes" : "no"}>
                  {row.caps.map((cap) => (
                    <kbd class={styles.cap} key={cap}>
                      {cap}
                    </kbd>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
