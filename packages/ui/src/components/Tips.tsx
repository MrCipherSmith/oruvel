// The words of a sign (FR-UI-06; D_hints_and_topics). Every control of the interface already
// carries its words in `title`; here they become a plate in the interface's own look, in two steps:
// the name when the pointer rests on the sign, and what more there is to say a moment later. The
// first line of `title` is the name, the lines after it are the second step. A finger holds the sign
// for the same words, both at once, and letting go then presses nothing. With the keyboard they
// come with the focus. The plate itself never takes the pointer, and any key or press ends it.
//
// While a refusal is said at the pointer no plate of words is drawn.
//
// While a plate stands the element's own `title` is taken off, or the browser would lay its own
// words over it; it is put back as it was afterwards.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { loadHints } from "@rc/content";

import { heldSign } from "../hints";
import { placeTip, tipWords, type TipPlace } from "../tips";
import plate from "./plate.module.css";
import { refusalAtPointer } from "./RefusalMessage";
import styles from "./Tips.module.css";

/** A finger that moves further than this drags or scrolls. */
const HELD_STILL_PIXELS = 10;

/** Its name stands on it to be read, and there is nothing more to say: a plate would only cover what is beside it. */
function saysItself(sign: Element, title: string): boolean {
  const { name, more } = tipWords(title);
  if (more !== "") return false;
  return [sign, ...sign.querySelectorAll("*")].some((one) => one.textContent.trim() === name && one.getBoundingClientRect().width > 1);
}

interface Shown {
  readonly target: Element;
  readonly title: string;
  readonly whole: boolean;
}

export function Tips() {
  const [shown, setShown] = useState<Shown | null>(null);
  const [place, setPlace] = useState<TipPlace | null>(null);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const { holdMs, tipMs, tipMoreMs, tipStaySeconds } = loadHints();
    let target: Element | null = null;
    let taken: string | null = null;
    let timers: number[] = [];
    let held: { readonly x: number; readonly y: number } | null = null;
    let swallow = false;
    const later = (run: () => void, ms: number): void => void timers.push(window.setTimeout(run, ms));
    const changes = new MutationObserver(() => {
      const title = target?.getAttribute("title") ?? null;
      // The words changed while they are read (a count, a purse).
      if (target !== null && title !== null && taken !== null) show(target, null);
    });
    /** `whole` null: as much as was shown. */
    const show = (element: Element, whole: boolean | null): void => {
      const title = element.getAttribute("title") ?? taken ?? "";
      if (title.trim() === "" || !element.isConnected) return;
      if (element.hasAttribute("title")) element.removeAttribute("title");
      taken = title;
      if (saysItself(element, title)) return;
      changes.observe(element, { attributes: true, attributeFilter: ["title"] });
      setShown((last) => ({ target: element, title, whole: whole ?? last?.whole ?? false }));
    };
    const end = (): void => {
      for (const timer of timers) window.clearTimeout(timer);
      timers = [];
      changes.disconnect();
      if (target !== null && taken !== null && !target.hasAttribute("title")) target.setAttribute("title", taken);
      target = null;
      taken = null;
      setShown(null);
    };
    const signAt = (node: EventTarget | null): Element | null => (node instanceof Element ? node.closest("[title]") : null);

    const over = (event: PointerEvent): void => {
      if (event.pointerType === "touch") return;
      if (target !== null && event.target instanceof Node && target.contains(event.target)) return;
      end();
      const sign = signAt(event.target);
      if (sign === null || event.buttons !== 0) return;
      target = sign;
      later(() => show(sign, false), tipMs);
      later(() => show(sign, true), tipMoreMs);
    };
    const out = (event: PointerEvent): void => {
      if (event.pointerType !== "touch" && target !== null && !(event.relatedTarget instanceof Node && target.contains(event.relatedTarget))) end();
    };
    const down = (event: PointerEvent): void => {
      end();
      swallow = false;
      held = null;
      if (event.pointerType !== "touch" || !event.isPrimary) return;
      const sign = signAt(event.target);
      if (sign === null || saysItself(sign, sign.getAttribute("title") ?? "")) return;
      target = sign;
      held = { x: event.clientX, y: event.clientY };
      later(() => {
        swallow = true;
        heldSign.value = true;
        show(sign, true);
      }, holdMs);
    };
    const move = (event: PointerEvent): void => {
      if (held !== null && !swallow && Math.hypot(event.clientX - held.x, event.clientY - held.y) > HELD_STILL_PIXELS) {
        held = null;
        end();
      }
    };
    const up = (event: PointerEvent): void => {
      if (event.pointerType !== "touch" || held === null) return;
      held = null;
      if (!swallow) return end();
      later(end, tipStaySeconds * 1000);
      // The click of this very press comes at once, or not at all.
      window.setTimeout(() => (swallow = false), 300);
    };
    // The press that asked for the words is no press on the sign.
    const click = (event: MouseEvent): void => {
      if (!swallow) return;
      swallow = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    const menu = (event: MouseEvent): void => {
      if (held !== null) event.preventDefault();
    };
    const focus = (event: FocusEvent): void => {
      const sign = signAt(event.target);
      if (sign === null || sign !== event.target || !sign.matches(":focus-visible")) return;
      end();
      target = sign;
      later(() => show(sign, true), tipMs);
    };
    const stops: (() => void)[] = [];
    const listen = <K extends keyof DocumentEventMap>(name: K, run: (event: DocumentEventMap[K]) => void): void => {
      document.addEventListener(name, run, true);
      stops.push(() => document.removeEventListener(name, run, true));
    };
    listen("pointerover", over);
    listen("pointerout", out);
    listen("pointerdown", down);
    listen("pointermove", move);
    listen("pointerup", up);
    listen("pointercancel", up);
    listen("click", click);
    listen("contextmenu", menu);
    listen("keydown", end);
    listen("wheel", end);
    listen("focusin", focus);
    listen("focusout", end);
    // What was pointed at is gone (a panel closed under the pointer): so are its words.
    const gone = window.setInterval(() => {
      if (target !== null && !target.isConnected) end();
    }, 250);
    return () => {
      window.clearInterval(gone);
      end();
      for (const stop of stops) stop();
    };
  }, []);
  // A refusal says why nothing was done, and no sign's words lie over it; they come once it has gone.
  const waits = refusalAtPointer() !== null;
  useLayoutEffect(() => {
    const words = box.current;
    if (shown === null || words === null) {
      setPlace(null);
      return;
    }
    setPlace(placeTip(shown.target.getBoundingClientRect(), { width: words.offsetWidth, height: words.offsetHeight }, { width: window.innerWidth, height: window.innerHeight }));
  }, [shown, waits]);
  if (shown === null || waits) return null;
  const { name, more } = tipWords(shown.title);
  return (
    <div
      ref={box} class={`${plate.plate} ${styles.tip} ${styles.words}`} data-testid="tip" data-whole={shown.whole ? "yes" : "no"} data-side={place?.side ?? "below"} aria-hidden="true"
      style={{ left: `${String(place?.left ?? 0)}px`, top: `${String(place?.top ?? 0)}px`, "--rc-tip": `${String(place?.tip ?? 0)}px`, visibility: place === null ? "hidden" : "visible" }}
    >
      <span class={styles.name}>{name}</span>
      {shown.whole && more !== "" ? <span class={styles.more}>{more}</span> : null}
    </div>
  );
}
