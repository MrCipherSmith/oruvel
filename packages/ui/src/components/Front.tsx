// The front of the game: the title screen, and the saves screen opened from it. Which of
// the two is shown is interface state; what they show comes from the front bridge.

import type { Signal } from "@preact/signals";

import type { FrontBridge, FrontScreenName, FrontState } from "../front";
import { PanelBoundary } from "./PanelBoundary";
import { SavesScreen } from "./SavesScreen";
import { TitleScreen } from "./TitleScreen";

interface Props {
  readonly bridge: FrontBridge;
  readonly state: Signal<FrontState>;
  readonly screen: Signal<FrontScreenName>;
  readonly timeZone?: string;
}

export function Front({ bridge, state, screen, timeZone }: Props) {
  const current = state.value;
  if (screen.value === "saves") {
    return (
      <PanelBoundary panel="saves">
        <SavesScreen
          calendar={bridge.calendar}
          currentVersion={bridge.version}
          cities={current.cities}
          storageNotice={current.storageNotice}
          {...(timeZone === undefined ? {} : { timeZone })}
          onLoad={(saveId) => bridge.loadSave(saveId)}
          onExport={(saveId) => bridge.exportSave(saveId)}
          onDelete={(saveId) => bridge.deleteSave(saveId)}
          onImport={() => bridge.importSave()}
          onNewGame={() => bridge.newGame()}
          onDismissNotice={() => bridge.dismissStorageNotice()}
          onClose={() => {
            screen.value = "title";
          }}
        />
      </PanelBoundary>
    );
  }
  return (
    <PanelBoundary panel="title">
      <TitleScreen
        calendar={bridge.calendar}
        version={bridge.version}
        continueSave={current.continueSave}
        onContinue={(saveId) => bridge.continueGame(saveId)}
        onNewGame={() => bridge.newGame()}
        onLoad={() => {
          screen.value = "saves";
        }}
        {...(bridge.openSettings === undefined ? {} : { onSettings: () => bridge.openSettings?.() })}
      />
    </PanelBoundary>
  );
}
