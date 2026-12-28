// Whether the game can be put on the Home Screen from here, and how (D_home_screen_and_copies).
// It goes by what the browser has, never by its name.

import type { HomeScreenWay } from "@rc/ui";

/** The part used of the browser's "beforeinstallprompt" event. */
export interface InstallQuestion {
  prompt(): Promise<unknown>;
}

export interface HomeScreenFacts {
  /** The page already runs in a window of its own. */
  readonly ownWindow: boolean;
  /** `navigator.standalone`: only Apple's browsers have it, true when opened from the icon. */
  readonly fromIcon: boolean | undefined;
  readonly touchPoints: number;
  readonly byFinger: boolean;
  /** The browser has handed over its own question about installing. */
  readonly canAsk: boolean;
}

export function homeScreenWay({ ownWindow, fromIcon, touchPoints, byFinger, canAsk }: HomeScreenFacts): HomeScreenWay | null {
  if (ownWindow || fromIcon === true) return null;
  if (canAsk && byFinger) return "ask";
  // A Mac has the same mark but no touch screen.
  return fromIcon === false && touchPoints > 0 ? "share" : null;
}
