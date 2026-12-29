// The draft's bar (D_touch_upright_phone; the touch plan MT-05): shown while a draft stands
// on the map. A tap with a tool in hand builds nothing: it leaves a draft, drawn as the ghost
// is, and this bar says in a fixed place what the hint beside a mouse pointer says (the price,
// what a clearing would take, or the reason why it would be refused) and what the next tap
// would do. "Build" sends the draft to the town; "discard" throws it away and keeps the tool.
// Both are full-height buttons and stand apart: one of them spends rings. A building that has a
// front gets a third beside "discard": it turns the draft by a quarter (D_turn_buildings). It is
// pressed again and again, so nothing in the bar moves it: the words change, the buttons stay.
//
// The bar is drawn in every arrangement, because a finger can make a draft in every window;
// with a mouse alone no draft ever stands and the bar is never seen.
//
// While no draft stands the same place holds the hand bar (`HandBar`), which has two parts,
// each shown when there is something to say:
//
//   - the note: the refusal, or the hint of the tool in hand. A mouse player in a full window
//     reads these beside the pointer; for a finger, and in the low and the tall window, they
//     stand here, where they cover neither the dock nor the top bar.
//   - what is in hand: the tool's name and price, and a button that puts it away. A tray
//     folds as soon as a card is taken, so this is where the tool is named. A finger also
//     reads here what a tap would do; a mouse player gets the compact form, one low line,
//     and reads the price of what is aimed at beside the pointer as before. For a mouse the
//     same turn button stands here, with its key in its note; a finger has nothing to turn
//     before it has made a draft.
//
// In a tall window what is in hand stands at the top instead (ToolStrip.tsx,
// D_upright_one_line): here is the note alone, and the draft's bar is one row, its "discard" a
// square button with the cross.

import { confirmDraft, discardDraft, putToolAway, turnTool } from "../actions";
import type { BuildEntrySample, ToolChoice, ToolSample } from "../bridge";
import * as store from "../store";
import { t, tp } from "../text/runtime";
import { refusalBookTopic } from "../refbook";
import { windowClass } from "../windowClass";
import { BookLink, RefusalBookNote } from "./RefBook";
import styles from "./DraftBar.module.css";
import { CheckGlyph, CloseGlyph, TurnBuildingGlyph, WarnGlyph } from "./glyphs";
import { LayerOfferButton } from "./LayerMarks";
import plate from "./plate.module.css";
import { HintWords, hintVerdict } from "./PointerHint";

/** The card of the tray the tool in hand was taken from: its name, price and size. None for demolish. */
export const entryInHand = (choice: ToolChoice): BuildEntrySample | undefined =>
  store.build.value?.categories.flatMap((category) => category.entries).find((found) => found.choice.kind === choice.kind && found.choice.id === choice.id);

/** The note of a turn button for a mouse: with the key that does the same. */
export const turnTitle = (hotkey: string | null): string => (hotkey === null ? t("ui.draft.turn") : t("ui.hand.turn.mouse", { key: hotkey }));

/**
 * The name of the tool in hand and what it costs, from the card it was taken from. `compact`
 * (a mouse): one low line without the words on tapping; the button's note names the two
 * other ways to put the tool away.
 */
function InHand({ tool, compact }: { readonly tool: ToolSample; readonly compact: boolean }) {
  const { choice, turn } = tool;
  const entry = entryInHand(choice);
  const rings = entry === undefined ? null : choice.kind === "fun" ? t("ui.tray.cost.free") : tp("ui.status.rings", entry.cost);
  const away = t(compact ? "ui.hand.putAway.mouse" : "ui.hand.putAway");
  return (
    <div class={styles.hand} data-testid="hand-chip" data-tool={choice.kind} data-id={choice.id} data-form={compact ? "compact" : "full"}>
      <span class={styles.handWords}>
        <span class={styles.handName}>{choice.kind === "demolish" ? t("ui.dock.demolish") : entry === undefined ? t("ui.hand.label") : t(entry.nameKey)}</span>
        {entry === undefined || rings === null ? null : <span class={styles.handCost}>{entry.costPer === "tile" ? t("ui.tray.cost.perTile", { cost: rings }) : rings}</span>}
        {entry?.maxSide === undefined ? null : <span class={styles.handCost} data-value="size">{t("ui.tray.size.most", { max: entry.maxSide })}</span>}
        {compact ? null : <span class={styles.next}>{t("ui.hand.tap")}</span>}
      </span>
      <LayerOfferButton class={`${plate.button} ${plate.lump} ${styles.away}`} />
      {turn === undefined || !compact ? null : (
        <button type="button" class={`${plate.button} ${plate.lump} ${styles.away}`} data-testid="hand-turn" aria-label={t("ui.draft.turn")} title={turnTitle(turn.hotkey)} onClick={turnTool}>
          <TurnBuildingGlyph />
        </button>
      )}
      <button type="button" class={`${plate.button} ${plate.lump} ${styles.away}`} data-testid="hand-put-away" aria-label={t("ui.hand.putAway")} title={away} onClick={putToolAway}>
        <CloseGlyph />
      </button>
    </div>
  );
}

/**
 * In a tall window the "?" of the top bar gives its place to the tool in hand, so a refusal leads
 * to its page itself. The press is not one that takes the refusal away (mount.ts).
 */
function RefusalLink({ reasonKey }: { readonly reasonKey: string }) {
  const topic = refusalBookTopic(reasonKey);
  return topic === null ? null : <span data-refusal-link="yes"><BookLink topic={topic} testId="refusal-book" /></span>;
}

/** What stands above the dock while no draft does: the note, and what is in hand. */
function HandBar() {
  const above = store.notesAboveDock.value;
  const refusal = above ? store.refusal.value : null;
  const hint = above && refusal === null ? store.hint.value : null;
  const tall = windowClass.value === "tall";
  const tool = tall ? null : store.tool.value;
  const compact = store.pointerKind.value !== "touch";
  if (refusal === null && hint === null && tool === null) return null;
  // A note alone holds nothing to press, and it comes and goes as a mouse moves over the map:
  // it lets the pointer through, or the map under it would lose the pointer to the note that
  // the pointer itself called (`data-pass`). With the tool in it the bar stays where it is
  // while the tool is in hand, and takes its presses: a tap on it sets no point under it.
  // In a tall window a refusal has its link, and a touch on it is an answer to it, not to the map.
  const passes = tool === null && !(tall && refusal !== null);
  const verdict = refusal !== null ? "refused" : hint === null ? "none" : hintVerdict(hint);
  return (
    <section class={`${plate.plate} ${styles.bar} ${styles.handBar}`} data-testid="hand-bar" data-verdict={verdict} data-pass={passes ? "yes" : "no"} data-form={compact ? "compact" : "full"} aria-label={t("ui.hand.label")}>
      {refusal !== null ? (
        <p key={refusal.id} class={styles.words} role="status" data-testid="refusal-message" data-reason={refusal.reasonKey}>
          <span class={plate.faultSign} data-tone="refused"><WarnGlyph /></span>
          <span class={styles.lines}>
            <span>{t(refusal.reasonKey, refusal.reasonParams)}</span>
            {tall ? <RefusalLink reasonKey={refusal.reasonKey} /> : <RefusalBookNote reasonKey={refusal.reasonKey} />}
          </span>
        </p>
      ) : hint !== null ? (
        <p class={styles.words} role="status" data-testid="pointer-hint" data-verdict={verdict} data-reason={hint.reasonKey ?? ""} data-warning={verdict === "warned" ? hint.warningKey : ""}>
          {verdict === "allowed" ? null : <span class={plate.faultSign} data-tone={verdict}><WarnGlyph /></span>}
          <span class={styles.lines}>
            <HintWords hint={hint} />
          </span>
        </p>
      ) : null}
      {tool === null ? null : <InHand tool={tool} compact={compact} />}
    </section>
  );
}

export function DraftBar() {
  const draft = store.draft.value;
  if (draft === null) return <HandBar />;
  const hint = store.hint.value;
  // A refusal takes the hint's place for a moment (the bridge sends one of the two).
  const refusal = store.refusal.value;
  const verdict = refusal !== null ? "refused" : hint === null ? "allowed" : hintVerdict(hint);
  const clearing = store.tool.value?.choice.kind === "demolish";
  const turn = store.tool.value?.turn;
  // More than an amount and a price is to be read: between two buttons of a tall window it would stand as a narrow column.
  const long = verdict !== "allowed" || (hint !== null && (hint.noteKey !== undefined || (hint.moreNotes ?? []).length > 0 || hint.debt !== undefined || hint.clearing !== undefined));
  const tall = windowClass.value === "tall";
  const next = !draft.stretches ? "ui.draft.movePlace" : draft.points === 1 ? "ui.draft.otherEnd" : "ui.draft.moveEnd";
  return (
    <section class={`${plate.plate} ${styles.bar}`} data-testid="draft-bar" data-verdict={verdict} data-words={long ? "long" : "short"} data-points={draft.points} data-turns={turn === undefined ? "no" : "yes"} aria-label={t("ui.draft.label")}>
      <p class={styles.words} role="status" data-value="words">
        {verdict === "allowed" ? null : <span class={plate.faultSign} data-tone={verdict}><WarnGlyph /></span>}
        <span class={styles.lines}>
          {refusal !== null ? <span>{t(refusal.reasonKey, refusal.reasonParams)}</span> : hint === null ? null : <HintWords hint={hint} />}
          {/* A finger that has built before knows how a draft is moved; that a road wants its other end is said every time. */}
          {tall && store.tapKnown.value && next !== "ui.draft.otherEnd" ? null : <span class={styles.next} data-value="next">{t(next)}</span>}
        </span>
      </p>
      <span class={styles.answers}>
        <button type="button" class={`${plate.button} ${plate.lump} ${styles.discard}`} data-testid="draft-discard" aria-label={t("ui.draft.discard")} title={tall ? t("ui.draft.discard") : undefined} onClick={discardDraft}>
          <CloseGlyph />
          {tall ? null : <span>{t("ui.draft.discard")}</span>}
        </button>
        {turn === undefined ? null : (
          <button type="button" class={`${plate.button} ${plate.lump} ${styles.discard} ${styles.turn}`} data-testid="draft-turn" aria-label={t("ui.draft.turn")} title={store.pointerKind.value === "touch" ? t("ui.draft.turn") : turnTitle(turn.hotkey)} onClick={turnTool}>
            <TurnBuildingGlyph />
          </button>
        )}
        <button type="button" class={`${plate.button} ${plate.lump} ${plate.deed} ${styles.build}`} data-testid="draft-confirm" data-ready={verdict === "refused" ? "no" : "yes"} onClick={confirmDraft}>
          <CheckGlyph />
          <span>{t(clearing ? "ui.draft.clear" : "ui.draft.build")}</span>
        </button>
      </span>
    </section>
  );
}
