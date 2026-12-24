// The interface shell (PRD 9.1): the map keeps the whole window and panels sit at its
// edges. Top row: status cluster at the left, goal pills in the middle, time control at
// the right. Middle row: free for the map, with the inspector drawer at the right edge
// while something is selected. Bottom row: the tray above the build dock in the centre,
// the undo chip and the voice setting at the right, and above them, while the herald
// speaks, the strip of his words. The three rows are a grid, so panels cannot overlap by
// construction. The refusal message and the confirmation and the victory card lie over everything.
// Every panel has its own error boundary.
//
// In a low window (under 500 px of height: a phone held sideways; the page marks it, see
// theme.css) the same panels take a compact form, each in its own style sheet: the status in
// one row, every round button of the top bar in one line, the guide and the letter as
// layers under the top bar, the panels of the middle row side by side.

import styles from "./App.module.css";
import { BuildDock, BuildTray } from "./BuildDock";
import { ConfirmDialog } from "./ConfirmDialog";
import { GameMenu, MenuButton, SaveNotice } from "./GameMenu";
import { GoalPills } from "./GoalPills";
import { Guide, GuideChip, LetterChip, PlaceLabel } from "./Guide"; // guidance
import { HeraldBell, HeraldCards, HeraldLog } from "./Herald"; // guidance
import { Inspector } from "./Inspector";
import { MissionLetter } from "./MissionLetter"; // guidance
import { PanelBoundary } from "./PanelBoundary";
import { RefusalMessage } from "./RefusalMessage";
import { PointerHint } from "./PointerHint";
import { StatusCluster } from "./StatusCluster";
import { TimeControl } from "./TimeControl";
import { UndoChip } from "./UndoChip";
import { VictoryCard } from "./VictoryCard";
import { VoiceControl, VoiceStrip } from "./Voice"; // voice

export function App() {
  return (
    <>
      <div class={styles.top}>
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
            <TimeControl />
          </PanelBoundary>
          {/* Two buttons wide: the menu button goes under the other two, and the bar is no wider for it. */}
          <div class={styles.buttons}>
            {/* guidance: the Bell, and the way back to the Council's letter */}
            <PanelBoundary panel="bell">
              <HeraldBell />
              <LetterChip />
            </PanelBoundary>
            <PanelBoundary panel="menuButton">
              <MenuButton />
            </PanelBoundary>
          </div>
        </div>
      </div>
      <div class={styles.side}>
        {/* guidance: Herald cards at the lower left, the log above the inspector */}
        <PanelBoundary panel="herald">
          <HeraldCards />
        </PanelBoundary>
        <div class={styles.sideEnd}>
          <PanelBoundary panel="saveNotice">
            <SaveNotice />
          </PanelBoundary>
          <PanelBoundary panel="heraldLog">
            <HeraldLog />
          </PanelBoundary>
          <PanelBoundary panel="inspector">
            <Inspector />
          </PanelBoundary>
        </div>
      </div>
      <div class={styles.bottom}>
        {/* voice: the words of the line the herald is saying */}
        <PanelBoundary panel="voiceStrip">
          <VoiceStrip />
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
          </div>
          <PanelBoundary panel="dock">
            <BuildDock />
          </PanelBoundary>
          <div class={styles.dockEnd}>
            {/* voice: its one setting, in the lower right corner; the undo chip stands beside it */}
            <PanelBoundary panel="voice">
              <VoiceControl />
            </PanelBoundary>
            <PanelBoundary panel="undo">
              <UndoChip />
            </PanelBoundary>
          </div>
        </div>
      </div>
      <PanelBoundary panel="hint">
        <PointerHint />
      </PanelBoundary>
      {/* guidance: the landmark's name at the pointer, the Council's letter */}
      <PanelBoundary panel="place">
        <PlaceLabel />
      </PanelBoundary>
      <PanelBoundary panel="letter">
        <MissionLetter />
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
    </>
  );
}
