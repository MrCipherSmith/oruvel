// The router's shell port over the interface, the loop and the tools: where each hotkey
// that is neither camera nor tool ends up. Actions whose panels are not built yet (the
// problem list, Council, Valley Map, Herald log) and the Almanac's go to
// `other`, so adding one of them later is one case here and no change to the router.

import type { SpeedStep } from "@rc/ui";

import type { ShellAction } from "./hotkeys";
import type { ShellPort } from "./router";

export interface ShellPortDeps {
  /** The interface handle (`UiHandle` of `@rc/ui` fits). */
  readonly ui: {
    toggleCategoryAt(index: number): void;
    chooseCardAt(slot: number): boolean;
    closeTopLayer(): boolean;
    openCategory(): unknown;
    modalOpen(): boolean;
  };
  /** The game loop. */
  readonly time: { togglePause(): void; setSpeed(speed: SpeedStep): void };
  /** The tool controller's undo. */
  readonly undo: () => void;
  readonly openMenu?: () => void;
  /** The quick-save key and the quick-load key (the second asks before it loads). */
  readonly quickSave?: () => void;
  readonly quickLoad?: () => void;
  /** Takes the building or road chosen last in hand again (D_desktop_controls). */
  readonly takeLast?: () => void;
  /** The overview of the valley and the map's layers. */
  readonly overview?: { toggle(): void; nextLayer(): void; layerAt(slot: number): void };
  /** Every action nothing here handles yet. */
  readonly other?: (action: ShellAction) => void;
}

export function createShellPort(deps: ShellPortDeps): ShellPort {
  return {
    modalOpen: () => deps.ui.modalOpen(),
    trayOpen: () => deps.ui.openCategory() !== null,
    closeTopLayer: () => deps.ui.closeTopLayer(),
    openMenu: () => deps.openMenu?.(),
    run(action) {
      switch (action.kind) {
        case "pause":
          return deps.time.togglePause();
        case "speed":
          return deps.time.setSpeed(action.speed);
        case "category":
          return deps.ui.toggleCategoryAt(action.index);
        case "card":
          deps.ui.chooseCardAt(action.slot);
          return;
        case "undo":
          return deps.undo();
        case "quickSave":
          if (deps.quickSave === undefined) break;
          return deps.quickSave();
        case "quickLoad":
          if (deps.quickLoad === undefined) break;
          return deps.quickLoad();
        case "takeLast":
          if (deps.takeLast === undefined) break;
          return deps.takeLast();
        case "overview":
          if (deps.overview === undefined) break;
          return deps.overview.toggle();
        case "layerNext":
          if (deps.overview === undefined) break;
          return deps.overview.nextLayer();
        case "layerAt":
          if (deps.overview === undefined) break;
          return deps.overview.layerAt(action.slot);
        default:
      }
      deps.other?.(action);
    },
  };
}
