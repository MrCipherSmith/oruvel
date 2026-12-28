// The interface shell (PRD 9.1): the map keeps the whole window and panels sit at its
// edges. Top row: status cluster at the left, goal pills in the middle, time control at
// the right. Middle row: free for the map, with the inspector drawer at the right edge
// while something is selected. Bottom row: the tray above the build dock in the centre,
// the undo chip and the voice setting at the right, and above them, while the herald
// speaks, the strip of his words. The overview of the valley stands at the lower left of the
// middle row, under the Herald's cards. The three rows are a grid, so panels cannot overlap by
// construction. The refusal message and the confirmation and the victory card lie over everything.
// Every panel has its own error boundary.
//
// In a low window (under 500 px of height: a phone held sideways; the page marks it, see
// theme.css) the same panels take a compact form, each in its own style sheet: the status in
// one row, every round button of the top bar in one line, the guide and the letter as
// layers under the top bar, the panels of the middle row side by side.
//
// In a tall window (narrower than 500 px: a phone held upright) the panels stand in other
// places, which is more than a style sheet can do, so that window has a shell of its own
// (`TallShell`): reading at the top, the thumb's controls at the bottom, and between them
// the map. The status is one strip across the window; under it the goals and the guide's
// switch at the left, the letter, the bell and the menu at the right. At the bottom the dock
// is two rows of five; above it stand pause with one speed button, "undo", and as one plate the
// overview's button with the camera's; the tray opens between the two. The inspector and the
// Herald log rise from the lower edge as sheets over the dock. The voice setting is in the
// settings there.
//
// That window has one place for news, at the lower end of the map's row (NewsPlace.tsx), and
// two states (D_upright_one_line): with a tool in hand the row of goals and buttons gives its
// place to the tool (ToolStrip.tsx) and news waits.
// The layers that lie over everything are the same in both shells.

import { useLayoutEffect, useRef } from "preact/hooks";

import styles from "./App.module.css";
import { BuildDock, BuildTray } from "./BuildDock";
import { CameraCluster } from "./CameraCluster";
import { ConfirmDialog } from "./ConfirmDialog";
import { ChainBar } from "./ChainBar"; // the way of a good on the map
import { Council } from "./Council"; // the town that pays its own way
import { DraftBar } from "./DraftBar";
import { GameMenu, MenuButton, NewVersionCard, SaveNotice, SlowOffer } from "./GameMenu";
import { GoalPills } from "./GoalPills";
import { SignLabel } from "./SignLabel";
import { Guide, GuideChip, GuidePill, LetterChip, PlaceLabel } from "./Guide"; // guidance
import { Announcer, HeraldCard } from "./Herald"; // guidance
import { HeraldBell, HeraldLog } from "./HeraldLog"; // guidance
import { HintCard } from "./HintCard";
import { Inspector } from "./Inspector";
import { MissionLetter } from "./MissionLetter"; // guidance
import { NewsPlace } from "./NewsPlace"; // guidance
import { Overview, OverviewButton } from "./Overview";
import { PanelBoundary } from "./PanelBoundary";
import { BookButton, RefBook } from "./RefBook";
import { RefusalMessage } from "./RefusalMessage";
import { PointerHint } from "./PointerHint";
import { GuestsPlate, GuestsWindow } from "./Guests"; // guidance
import { QuestionLetter, QuestionTile } from "./Question"; // guidance
import { CaravanPlate, Shop } from "./Shop"; // guidance
import { StatusCluster } from "./StatusCluster";
import { TimeControl, TimeStepper } from "./TimeControl";
import { ToolStrip } from "./ToolStrip";
import { Tips } from "./Tips";
import { TownStrip } from "./TownStrip"; // the town that pays its own way
import { UndoChip } from "./UndoChip";
import { TownLetter } from "./TownLetter"; // guidance
import { ValleyMap } from "./ValleyMap";
import { VictoryCard } from "./VictoryCard";
import { VoiceControl, VoiceStrip } from "./Voice"; // voice
import { logOpen } from "../guidance"; // guidance
import { cardStands, sheetOpen } from "../newsNow";
import { overview } from "../overview";
import * as store from "../store";
import { councilShown, town } from "../town";
import { heldUpright, windowClass } from "../windowClass";

export function App() {
  return (
    <>
      {windowClass.value === "tall" ? <TallShell /> : <WideShell />}
      <Layers />
    </>
  );
}

/**
 * Keeps the lower left corner where it is while the bottom row grows and shrinks
 * (D_round_3_first_player: the overview jumped with every tool taken and put down, and a click
 * for a layer fell on its map). What comes and goes over the dock, the tray and the words of
 * the herald, stands in the middle; the corner reaches down beside it to where it stands
 * without it. Where a plate would lie over the corner (a narrow window, a wide tray), the
 * corner goes up over it, as before.
 */
function useStillCorner(): { readonly corner: { current: HTMLDivElement | null }; readonly bottom: { current: HTMLDivElement | null } } {
  const corner = useRef<HTMLDivElement>(null);
  const bottom = useRef<HTMLDivElement>(null);
  const shape = windowClass.value;
  useLayoutEffect(() => {
    const column = corner.current;
    const row = bottom.current;
    if (column === null || row === null || typeof ResizeObserver === "undefined") return undefined;
    let drop = 0;
    const settle = (): void => {
      const dock = row.lastElementChild;
      const first = row.firstElementChild;
      const over = dock === null || first === null ? 0 : Math.max(0, dock.getBoundingClientRect().top - first.getBoundingClientRect().top);
      const plates = [...row.children].filter((plate) => plate !== dock).map((plate) => plate.getBoundingClientRect());
      const parts = [...column.querySelectorAll("li, section, button")].map((part) => part.getBoundingClientRect());
      const free = shape === "full" && !parts.some((part) => plates.some((plate) =>
        part.right > plate.left && part.left < plate.right && part.bottom + over - drop > plate.top && part.top + over - drop < plate.bottom));
      const next = free ? over : 0;
      if (Math.abs(next - drop) < 1) return;
      drop = next;
      column.style.marginBlockEnd = drop === 0 ? "" : `-${String(drop)}px`;
    };
    const watch = new ResizeObserver(settle);
    const follow = (): void => {
      watch.disconnect();
      for (const box of [row, column, ...column.children]) watch.observe(box);
      settle();
    };
    // The overview's plate and its button are two elements: when one takes the other's place, that one is followed.
    const swaps = new MutationObserver(follow);
    swaps.observe(column, { childList: true });
    follow();
    return () => {
      watch.disconnect();
      swaps.disconnect();
      column.style.marginBlockEnd = "";
    };
  }, [shape]);
  return { corner, bottom };
}

/** The way of a good is shown: its bar stands where the town's sheet stood. */
const chainOnMap = (): boolean => (overview.value?.chain ?? null) !== null;

function WideShell() {
  const { corner, bottom } = useStillCorner();
  // In a small window the plates around a card make room for it while it stands.
  const card = cardStands.value ? { "data-card": "yes" } : {};
  return (
    <>
      <div class={styles.top} {...card} {...(town.value === null ? {} : { "data-town": "yes" })}>
        <div class={styles.start}>
          <PanelBoundary panel="status">
            <StatusCluster />
          </PanelBoundary>
        </div>
        <div class={styles.middle}>
          <PanelBoundary panel="goals">
            <GoalPills />
          </PanelBoundary>
          {/* guidance: the "what next" line under the goals */}
          <PanelBoundary panel="guide">
            <Guide />
          </PanelBoundary>
        </div>
        <div class={styles.end}>
          <PanelBoundary panel="time">
            {/* A low window has one speed button, as the tall one has: the bar then stays one line. */}
            {heldUpright.value ? null : windowClass.value === "low" ? <TimeStepper /> : <TimeControl />}
          </PanelBoundary>
          {/* Two buttons wide: the menu button goes under the other two, and the bar is no wider for it. */}
          <div class={styles.buttons}>
            {/* guidance: the Bell, and the way back to the Council's letter */}
            <PanelBoundary panel="bell">
              <HeraldBell />
              <LetterChip />
            </PanelBoundary>
            <PanelBoundary panel="menuButton">
              <BookButton />
              <MenuButton />
            </PanelBoundary>
          </div>
        </div>
      </div>
      <div class={styles.side} {...(town.value === null ? {} : { "data-town": "yes" })}>
        {/* The lower left: the overview of the valley, and above it (in a low window: beside it) the Herald's cards. */}
        <div ref={corner} class={styles.sideStart} {...card} {...(store.openCategory.value === null ? {} : { "data-tray": "yes" })}>
          {/* guidance: the Herald's card at the lower left, the log above the inspector */}
          <PanelBoundary panel="herald">
            <HeraldCard />
          </PanelBoundary>
          <PanelBoundary panel="overview">
            <Overview />
          </PanelBoundary>
        </div>
        <div class={styles.sideEnd}>
          {/* the town that pays its own way: its purse, hands, crown and order at a glance; nothing is drawn in mission 1 */}
          <PanelBoundary panel="townStrip">
            <TownStrip />
          </PanelBoundary>
          {/* guidance: the Council's question of the year, small, at the edge of the map; it has a place of its own and covers nothing */}
          <PanelBoundary panel="question">
            <QuestionTile />
          </PanelBoundary>
          {/* guidance: the caravan that is in the town; nothing is drawn while there is none */}
          <PanelBoundary panel="caravan">
            <CaravanPlate />
            <GuestsPlate />
          </PanelBoundary>
          <PanelBoundary panel="saveNotice">
            <SaveNotice />
            <NewVersionCard />
            <SlowOffer />
          </PanelBoundary>
          <PanelBoundary panel="heraldLog">
            <HeraldLog />
          </PanelBoundary>
          <PanelBoundary panel="inspector">
            <Inspector />
          </PanelBoundary>
        </div>
      </div>
      {/* The town's sheet over the middle of the map's row; in a low window it takes the dock's row too. */}
      {councilShown.value === null && !chainOnMap() ? null : (
        <div class={styles.council}>
          <PanelBoundary panel="council">{councilShown.value === null ? <ChainBar /> : <Council />}</PanelBoundary>
        </div>
      )}
      <div ref={bottom} class={styles.bottom}>
        {/* voice: the words of the line the herald is saying */}
        <PanelBoundary panel="voiceStrip">
          <VoiceStrip />
        </PanelBoundary>
        {/* A draft left by a tap: its price and its two answers. Never seen with a mouse alone. */}
        <PanelBoundary panel="draft">
          <DraftBar />
        </PanelBoundary>
        <PanelBoundary panel="tray">
          <BuildTray />
        </PanelBoundary>
        <div class={styles.dockRow}>
          {/* guidance: in a low window, the guide's button; nothing is drawn here otherwise */}
          <div class={styles.dockStart}>
            <PanelBoundary panel="guideChip">
              <GuideChip />
            </PanelBoundary>
            {/* A tablet held upright: time is at the thumb, not at the top. */}
            {heldUpright.value ? (
              <PanelBoundary panel="time">
                <TimeStepper />
              </PanelBoundary>
            ) : null}
          </div>
          <PanelBoundary panel="dock">
            <BuildDock />
          </PanelBoundary>
          <div class={styles.dockEnd}>
            {/* voice: its one setting, in the lower right corner; the undo chip stands beside it */}
            <PanelBoundary panel="voice">
              <VoiceControl />
            </PanelBoundary>
            {/* A low window: the two zoom buttons, for one finger; the four do not fit beside the undo chip. */}
            {windowClass.value === "low" ? (
              <PanelBoundary panel="camera">
                <CameraCluster only="zoom" />
              </PanelBoundary>
            ) : null}
            <PanelBoundary panel="undo">
              <UndoChip />
            </PanelBoundary>
          </div>
        </div>
      </div>
    </>
  );
}

function TallShell() {
  const building = store.tool.value !== null;
  const news = (
    <PanelBoundary panel="herald">
      <NewsPlace />
    </PanelBoundary>
  );
  return (
    <>
      <div class={styles.tallTop}>
        <PanelBoundary panel="status">
          <StatusCluster />
        </PanelBoundary>
        {building ? (
          <PanelBoundary panel="toolStrip">
            <ToolStrip />
          </PanelBoundary>
        ) : (
          <div class={styles.tallUnder}>
            <div class={styles.tallPills}>
              <PanelBoundary panel="goals">
                <GoalPills />
              </PanelBoundary>
              {/* guidance: the guide's switch; its line opens under this row */}
              <PanelBoundary panel="guideChip">
                <GuidePill />
              </PanelBoundary>
            </div>
            <div class={styles.tallCorner}>
              <PanelBoundary panel="bell">
                <LetterChip />
                <HeraldBell />
              </PanelBoundary>
              <PanelBoundary panel="menuButton">
                <BookButton />
                <MenuButton />
              </PanelBoundary>
            </div>
          </div>
        )}
        {/* The guide's line comes back when the tool is put away: it said what to build. */}
        {building ? null : (
          <PanelBoundary panel="guide">
            <Guide />
          </PanelBoundary>
        )}
      </div>
      <div class={styles.tallMiddle}>
        {/* Like the goals, the town's signs step back while something is being built. */}
        {building ? null : (
          <PanelBoundary panel="townStrip">
            <TownStrip />
          </PanelBoundary>
        )}
        {/* guidance: the Council's question of the year, and before it the caravan, while there is one */}
        <div class={styles.tallEdge}>
          <PanelBoundary panel="caravan">
            <CaravanPlate />
            <GuestsPlate />
          </PanelBoundary>
          <PanelBoundary panel="question">
            <QuestionTile />
          </PanelBoundary>
        </div>
        <PanelBoundary panel="saveNotice">
          <SaveNotice />
          <NewVersionCard />
          <SlowOffer />
        </PanelBoundary>
        {/* What stands at the lower end: the overview's plate when it is open, and under it the one place for news. */}
        <div class={styles.tallLower}>
          <PanelBoundary panel="overview">
            <Overview />
          </PanelBoundary>
          {/* guidance: says news aloud whatever is drawn, so it stands apart from the place */}
          <PanelBoundary panel="announcer">
            <Announcer />
          </PanelBoundary>
          {sheetOpen.value ? null : news}
        </div>
      </div>
      <div class={styles.tallBottom}>
        <PanelBoundary panel="draft">
          <DraftBar />
        </PanelBoundary>
        {/* The row above the dock: time at the start, "undo" beside it, the ways to look at the valley at the end. */}
        <div class={styles.tallControls} data-testid="controls-row">
          <PanelBoundary panel="time">
            <TimeStepper />
          </PanelBoundary>
          {building ? null : (
            <PanelBoundary panel="undo">
              <UndoChip />
            </PanelBoundary>
          )}
          <PanelBoundary panel="camera">
            <CameraCluster lead={<OverviewButton />} />
          </PanelBoundary>
        </div>
        <PanelBoundary panel="tray">
          <BuildTray />
        </PanelBoundary>
        <PanelBoundary panel="dock">
          <BuildDock />
        </PanelBoundary>
      </div>
      {/* Sheets from the lower edge, over the dock and the row above it: one at a time, the log over the town's sheet over the inspector. */}
      <div class={styles.tallSheets}>
        {/* A danger is said over an open panel too; the open log holds it as its first line. */}
        {sheetOpen.value && !logOpen.value ? <div class={styles.tallOver}>{news}</div> : null}
        <PanelBoundary panel="heraldLog">
          <HeraldLog />
        </PanelBoundary>
        {logOpen.value ? null : councilShown.value !== null ? (
          <PanelBoundary panel="council">
            <Council />
          </PanelBoundary>
        ) : (
          <PanelBoundary panel="inspector">{chainOnMap() && store.inspector.value === null ? <ChainBar /> : <Inspector />}</PanelBoundary>
        )}
      </div>
    </>
  );
}

/** What lies over everything, in both shells. */
function Layers() {
  return (
    <>
      <PanelBoundary panel="hint">
        <PointerHint />
      </PanelBoundary>
      {/* guidance: the landmark's name at the pointer, the Council's letter */}
      <PanelBoundary panel="place">
        <PlaceLabel />
        <SignLabel />
      </PanelBoundary>
      <PanelBoundary panel="letter">
        <MissionLetter />
      </PanelBoundary>
      {/* guidance: the Council's question of the year, while it waits for its answer */}
      <PanelBoundary panel="questionLetter">
        <QuestionLetter />
      </PanelBoundary>
      {/* guidance: the herald's letter to a town that is about to be lost */}
      <PanelBoundary panel="townLetter">
        <TownLetter />
      </PanelBoundary>
      {/* guidance: the caravan's shop, over the whole window */}
      <PanelBoundary panel="shop">
        <Shop />
      </PanelBoundary>
      {/* guidance: the guests from a far land, in the same frame */}
      <PanelBoundary panel="guests">
        <GuestsWindow />
      </PanelBoundary>
      <PanelBoundary panel="valleyMap">
        <ValleyMap />
      </PanelBoundary>
      <PanelBoundary panel="refusal">
        <RefusalMessage />
      </PanelBoundary>
      <PanelBoundary panel="confirm">
        <ConfirmDialog />
      </PanelBoundary>
      <PanelBoundary panel="victory">
        <VictoryCard />
      </PanelBoundary>
      <PanelBoundary panel="menu">
        <GameMenu />
      </PanelBoundary>
      <PanelBoundary panel="book">
        <RefBook />
      </PanelBoundary>
      {/* A hint, and the words of the sign under the pointer (D_hints_and_topics). */}
      <PanelBoundary panel="hintCard">
        <HintCard />
      </PanelBoundary>
      <PanelBoundary panel="tips">
        <Tips />
      </PanelBoundary>
    </>
  );
}
