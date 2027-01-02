// The words of the desktop build: they take the place of those that speak of a browser, and the
// shell is told its own ones in the language the player has chosen.

import { addTexts, t } from "@rc/ui";

import type { PageSettings } from "../settings/pageSettings";
import { SHELL_WORDS, type DesktopShell, type ShellWords } from "./shell";

export async function connectDesktopTexts(shell: DesktopShell, settings: Pick<PageSettings, "onChange">): Promise<void> {
  // Loaded here only: a browser has no use for them.
  const { desktopTexts } = await import("@rc/content/desktop");
  addTexts(desktopTexts);
  const tell = (): void => shell.setWords(Object.fromEntries(SHELL_WORDS.map((key) => [key, t(key)])) as ShellWords);
  tell();
  settings.onChange(tell);
}
