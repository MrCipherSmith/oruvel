// The browser's side of the settings: what the device and the window are now, full screen, and
// the marks of a change on the page itself (its language, its title, the calm picture).

import { pageBox } from "../window/pageBox";
import type { SettingsDevice } from "./pageSettings";

export function browserDevice(): SettingsDevice {
  const lessMovement = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(any-pointer: fine)");
  const byFinger = window.matchMedia("(pointer: coarse)");
  return {
    facts: () => ({
      pixelRatio: window.devicePixelRatio || 1,
      byFinger: byFinger.matches,
      lessMovement: lessMovement.matches,
      finePointer: finePointer.matches,
      fullScreen: document.fullscreenEnabled === true ? document.fullscreenElement !== null : null,
      box: pageBox().box,
      shape: pageBox().windowClass,
    }),
    setFullScreen(on) {
      // A browser may refuse; the switch then stays where it was, since it shows what is so.
      if (on) void document.documentElement.requestFullscreen().catch(() => undefined);
      else if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => undefined);
    },
    onChange(listener) {
      for (const query of [lessMovement, finePointer, byFinger]) query.addEventListener("change", listener);
      document.addEventListener("fullscreenchange", listener);
      // Also a window moved to a display with other pixels: browsers tell of it as a resize.
      window.addEventListener("resize", listener);
      pageBox().onChange(listener);
    },
  };
}
