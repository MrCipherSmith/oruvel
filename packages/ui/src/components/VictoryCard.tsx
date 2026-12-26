// The victory card (FR-MISS-05): all goals of the mission hold, the town stands still, and the
// player chooses how to go on. "Move on" stays visible without a next mission, switched off
// and with the reason in words. The card has no close button: one of the two is the answer.

import { useEffect, useRef } from "preact/hooks";

import { continueMission } from "../actions";
import * as store from "../store";
import { t } from "../text/runtime";
import { voice } from "../voice"; // voice
import { CheckGlyph } from "./glyphs";
// The shared plate styles come first, so that a panel's own rules win over the bare button's.
import plate from "./plate.module.css";
import styles from "./VictoryCard.module.css";
import { ListenButton } from "./Voice"; // voice

export function VictoryCard() {
  const victory = store.victory.value;
  const stay = useRef<HTMLButtonElement>(null);
  const open = victory !== null;
  useEffect(() => {
    if (open) stay.current?.focus();
  }, [open]);
  if (victory === null) return null;
  const { canMoveOn, nextMissionKey } = victory;
  const letterKey = voice.value?.victoryKey ?? victory.letterKey ?? null;
  return (
    <div class={styles.scrim} data-testid="victory-scrim">
      <section class={`${plate.plate} ${styles.card}`} role="dialog" aria-modal="true" aria-label={t("ui.victory.title")} data-testid="victory-card">
        {/* What is read. In a low window this part scrolls, and the choices stay in view. */}
        <div class={styles.read}>
          <h2 class={styles.title}>
            <span class={styles.done}><CheckGlyph /></span>
            <span>{t("ui.victory.title")}</span>
          </h2>
          <p class={styles.mission}>{t(victory.missionKey)}</p>
          <p class={styles.line}>{t("event.mission.won")}</p>
          {/* voice: the Council's letter on the victory, its words and the way to hear them */}
          {letterKey === null ? null : (
            <p class={`${plate.linen} ${styles.letter}`} data-value="letter">
              {t(letterKey)}
            </p>
          )}
          <ListenButton panel="victory" />
        </div>
        <div class={styles.choices}>
          <button ref={stay} type="button" class={`${plate.button} ${plate.lump} ${styles.choice}`} data-testid="victory-stay" onClick={() => continueMission("stayAndGovern")}>
            <span class={styles.name}>{t("ui.victory.stay")}</span>
            <span class={styles.note}>{t(canMoveOn ? "ui.victory.stay.note.next" : "ui.victory.stay.note")}</span>
          </button>
          <button type="button" class={`${plate.button} ${plate.lump} ${styles.choice}`} data-testid="victory-move-on" disabled={!canMoveOn} onClick={() => continueMission("moveOn")}>
            <span class={styles.name}>{t("ui.victory.moveOn")}</span>
            <span class={styles.note}>{!canMoveOn ? t("ui.victory.moveOn.notYet") : nextMissionKey === undefined ? t("ui.victory.moveOn.note") : t("ui.victory.moveOn.note.named", { mission: { key: nextMissionKey } })}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
