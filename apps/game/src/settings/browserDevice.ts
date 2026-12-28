// The browser's side of the settings: what the device and the window are now, full screen, and
// the marks of a change on the page itself (its language, its title, the calm picture).

import { pageBox } from "../window/pageBox";
import { homeScreenWay, type InstallQuestion } from "./homeScreen";
import type { SettingsDevice } from "./pageSettings";

export function browserDevice(): SettingsDevice {
  const lessMovement = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(any-pointer: fine)");
  const byFinger = window.matchMedia("(pointer: coarse)");
  const ownWindow = window.matchMedia("(display-mode: standalone)");
  /** The browser's own question, kept until the player asks for it. It can be put once. */
  let question: InstallQuestion | null = null;
  return {
    facts: () => ({
      pixelRatio: window.devicePixelRatio || 1,
      byFinger: byFinger.matches,
      lessMovement: lessMovement.matches,
      finePointer: finePointer.matches,
      fullScreen: document.fullscreenEnabled === true ? document.fullscreenElement !== null : null,
      homeScreen: homeScreenWay({
        ownWindow: ownWindow.matches,
        fromIcon: (navigator as Navigator & { readonly standalone?: boolean }).standalone,
        touchPoints: navigator.maxTouchPoints,
        byFinger: byFinger.matches,
        canAsk: question !== null,
      }),
      box: pageBox().box,
      shape: pageBox().windowClass,
    }),
    setFullScreen(on) {
      // A browser may refuse; the switch then stays where it was, since it shows what is so.
      if (on) void document.documentElement.requestFullscreen().catch(() => undefined);
      else if (document.fullscreenElement !== null) void document.exitFullscreen().catch(() => undefined);
    },
    putOnHomeScreen() {
      const asked = question;
      question = null;
      // Refused or closed: the browser brings the question again when it sees fit.
      void asked?.prompt().catch(() => undefined);
    },
    onChange(listener) {
      window.addEventListener("beforeinstallprompt", (event) => {
        // A computer keeps the browser's own way: the offer here is for a phone or a tablet.
        if (!byFinger.matches) return;
        event.preventDefault();
        question = event as Event & InstallQuestion;
        listener();
      });
      window.addEventListener("appinstalled", () => {
        question = null;
        listener();
      });
      for (const query of [lessMovement, finePointer, byFinger, ownWindow]) query.addEventListener("change", listener);
      document.addEventListener("fullscreenchange", listener);
      // Also a window moved to a display with other pixels: browsers tell of it as a resize.
      window.addEventListener("resize", listener);
      pageBox().onChange(listener);
    },
  };
}
