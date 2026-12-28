// The front of the game: the title screen, and the saves screen and the settings opened from
// it. Which of them is shown is interface state; what they show comes from the front bridge
// and, for the settings, from their own ports.

import type { Signal } from "@preact/signals";
import { useEffect } from "preact/hooks";

import type { FrontBridge, FrontScreenName, FrontState } from "../front";
import { closeSettingsLayer, settings, settingsPage, showSettingsPage } from "../settings";
import { PanelBoundary } from "./PanelBoundary";
import { SavesScreen } from "./SavesScreen";
import styles from "./Settings.module.css";
import { SettingsSheet } from "./SettingsSheet";
import { TitleScreen } from "./TitleScreen";

interface Props {
  readonly bridge: FrontBridge;
  readonly state: Signal<FrontState>;
  readonly screen: Signal<FrontScreenName>;
  readonly timeZone?: string;
}

/** The settings over the title. Escape goes one step back, wherever the keyboard is. */
function FrontSettings({ onClose }: { readonly onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      if (!closeSettingsLayer()) onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);
  return (
    <main class={styles.front} data-testid="title-settings-screen">
      <SettingsSheet inTown={false} onClose={onClose} />
    </main>
  );
}

export function Front({ bridge, state, screen, timeZone }: Props) {
  const current = state.value;
  const homeScreen = settings.value?.homeScreen ?? null;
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
  if (screen.value === "settings" && settings.value !== null) {
    return (
      <PanelBoundary panel="settings">
        <FrontSettings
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
        nextMission={current.nextMission}
        towns={current.towns ?? []}
        onContinue={(saveId) => bridge.continueGame(saveId)}
        offered={current.offered ?? []}
        onNewGame={(missionId) => bridge.newGame(missionId)}
        onLoad={() => {
          screen.value = "saves";
        }}
        {...(settings.value === null ? {} : {
          onSettings: () => {
            settingsPage.value = "list";
            screen.value = "settings";
          },
        })}
        {...(homeScreen === null ? {} : {
          homeScreen,
          onHomeScreen: () => {
            showSettingsPage("home");
            screen.value = "settings";
          },
        })}
      />
    </PanelBoundary>
  );
}
