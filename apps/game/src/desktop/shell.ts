// The desktop shell as the page sees it (D_desktop_trial). The shell, `apps/desktop`, puts one
// object on the window before the page's own code runs; in a browser there is none. It offers the
// saves folder and the leave-taking of the window, and nothing else of the computer.

import type { SaveFolder } from "@rc/save";

/** The words the shell itself shows: its menu on a Mac, and the question when a town cannot be saved on leaving. */
export const SHELL_WORDS = [
  "ui.title.name",
  "desktop.menu.about", "desktop.menu.hide", "desktop.menu.hideOthers", "desktop.menu.quit",
  "desktop.menu.edit", "desktop.menu.cut", "desktop.menu.copy", "desktop.menu.paste", "desktop.menu.selectAll",
  "desktop.menu.window", "desktop.menu.minimize", "desktop.menu.fullScreen",
  "desktop.leave.question", "desktop.leave.detail", "desktop.leave.stay", "desktop.leave.quit",
] as const;
export type ShellWords = Readonly<Record<(typeof SHELL_WORDS)[number], string>>;

export interface DesktopShell {
  readonly saves: SaveFolder;
  /** Before the window closes: `save` is waited for. When it rejects the player is asked. */
  onLeave(save: () => Promise<void>): void;
  /** In the language of the game, again whenever it changes. */
  setWords(words: ShellWords): void;
}

declare global {
  interface Window {
    readonly __desktop?: DesktopShell;
  }
}

/** The shell around this page, or null in a browser. */
export function desktopShell(): DesktopShell | null {
  return window.__desktop ?? null;
}
