// The strip of the tool in hand in a tall window (D_upright_one_line). It takes the place of the
// row of goals and buttons for as long as something is in hand, because then the window is for
// building: the sign of the category, the name and the price, "undo" for what was placed last,
// and the cross that puts the tool away and brings the row back. For a mouse a building's turn
// button stands before the cross; for a finger it is in the draft's bar. Nothing of the tool stands over
// the map or beside the dock.
//
// What a tap on the map does is said here until the player has placed something with a finger
// once (`store.tapKnown`).

import { putToolAway, turnTool } from "../actions";
import * as store from "../store";
import { t, tp } from "../text/runtime";
import { entryInHand, turnTitle } from "./DraftBar";
import { CategoryGlyph, CloseGlyph, DemolishGlyph, TurnBuildingGlyph } from "./glyphs";
import { LayerOfferButton } from "./LayerMarks";
import plate from "./plate.module.css";
import styles from "./ToolStrip.module.css";
import { UndoChip } from "./UndoChip";

export function ToolStrip() {
  const choice = store.tool.value?.choice;
  if (choice === undefined) return null;
  const turn = store.pointerKind.value === "touch" ? undefined : store.tool.value?.turn;
  const entry = entryInHand(choice);
  const from = store.dockSelection.value;
  const rings = entry === undefined ? null : choice.kind === "fun" ? t("ui.tray.cost.free") : tp("ui.status.rings", entry.cost);
  const facts = entry === undefined || rings === null ? [] : [
    entry.costPer === "tile" ? t("ui.tray.cost.perTile", { cost: rings }) : rings,
    ...(entry.maxSide === undefined ? [] : [t("ui.tray.size.most", { max: entry.maxSide })]),
  ];
  return (
    <div class={styles.row}>
      <section class={`${plate.plate} ${styles.strip}`} data-testid="hand-chip" data-tool={choice.kind} data-id={choice.id} data-form="strip" aria-label={t("ui.hand.label")}>
        <span class={styles.sign}>{from === null || from === "demolish" ? <DemolishGlyph /> : <CategoryGlyph category={from} />}</span>
        <span class={styles.words}>
          <span class={styles.head}>
            <span class={styles.name}>{choice.kind === "demolish" ? t("ui.dock.demolish") : entry === undefined ? t("ui.hand.label") : t(entry.nameKey)}</span>
            {facts.map((fact) => <span key={fact} class={styles.fact}>{fact}</span>)}
          </span>
          {store.tapKnown.value || store.pointerKind.value !== "touch" || store.draft.value !== null ? null : <span class={styles.tap} data-value="tap">{t("ui.hand.tap")}</span>}
        </span>
      </section>
      <UndoChip />
      <LayerOfferButton class={`${plate.plate} ${plate.button} ${styles.away}`} />
      {turn === undefined ? null : (
        <button type="button" class={`${plate.plate} ${plate.button} ${styles.away}`} data-testid="hand-turn" aria-label={t("ui.draft.turn")} title={turnTitle(turn.hotkey)} onClick={turnTool}>
          <TurnBuildingGlyph />
        </button>
      )}
      <button type="button" class={`${plate.plate} ${plate.button} ${styles.away}`} data-testid="hand-put-away" aria-label={t("ui.hand.putAway")} title={t("ui.hand.putAway")} onClick={putToolAway}>
        <CloseGlyph />
      </button>
    </div>
  );
}
