// The Herald's card (PRD 9.4; FR-UI-13, FR-UI-15; D_messages_into_the_bell): how a new message arrives.
// The bell and the log behind it are in HeraldLog.tsx; that is where every message stays.
//
// There is one card, at the lower left of the map. It says in one sentence what happened; under it,
// smaller, why and what would help; "show me" moves the view to the place. After a few seconds it goes into the bell
// by itself: a copy of it moves a short way there and fades (never in a calm picture), and the bell's number goes up.
// While the pointer, the focus or a finger is on it its time stands still (newsNow.ts). The cross puts it into the
// log at once. What came with it and has no card of its own is counted on it, and that count opens the log.
//
// Severity is told by a glyph, a word for assistive technology and the frame's colour together, never by
// colour alone. News is said to a screen reader once, when its card comes: politely, and at once what the town can be lost by.
//
// A tall window has one place for news (D_upright_one_line, NewsPlace.tsx): there the card is a line first.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { openCouncil } from "../actions";
import { calmPicture } from "../calm";
import { bellTold, dismissHeraldCard, herald, logOpen, question, setGuestsOpen, setLogOpen, setQuestionOpen, setShopOpen, showHeraldLine, type HeraldLine, type HeraldSeverity } from "../guidance";
import { guests } from "../guests";
import { cardStands, cardTouch, NO_TOUCH } from "../newsNow";
import { openKeeper } from "../keepers";
import { heraldBookTopic, heraldKeeper, heraldPage, heraldSign } from "../refbook";
import { visitors } from "../shop";
import { t, tp } from "../text/runtime";
import { councilTabs } from "../town";
import { BuildingSign } from "./BuildingSign";
import { CloseGlyph, WarnGlyph } from "./glyphs";
import { NewsGlyph, NoticeGlyph } from "./guidanceGlyphs";
import { BookLink } from "./RefBook";
import styles from "./Herald.module.css";
import plate from "./plate.module.css";

/** How far a card moves towards the bell while it fades, in parts of the root font size, and for how long. */
const FLIGHT_REM = 5;
const FLIGHT_MS = 320;

const SEVERITY_KEYS: Readonly<Record<HeraldSeverity, string>> = {
  info: "herald.severity.info",
  notice: "herald.severity.notice",
  warning: "herald.severity.warning",
};

export function SeverityGlyph({ severity }: { readonly severity: HeraldSeverity }) {
  const label = t(SEVERITY_KEYS[severity]);
  return (
    <span class={styles.mark} role="img" aria-label={label} title={label}>
      {severity === "warning" ? <WarnGlyph /> : severity === "notice" ? <NoticeGlyph /> : <NewsGlyph />}
    </span>
  );
}

/** The sentence of a line: the countable form when it stands for several happenings and has one. */
export function heraldText(line: HeraldLine): string {
  return line.count > 1 && line.manyKey !== null ? tp(line.manyKey, line.count) : t(line.textKey, line.textParams);
}

/** What a line says in full: its sentence, and its count where the sentence does not hold it. */
export function spoken(line: HeraldLine): string {
  const text = heraldText(line);
  return line.count > 1 && line.manyKey === null ? `${text} ${t(line.standing === true ? "herald.card.standing" : "herald.card.times", { count: line.count })}` : text;
}

/** The Almanac's entry on what a line is about. */
export function LineBook({ line }: { readonly line: HeraldLine }) {
  const topic = heraldBookTopic(line.topic);
  return topic === null ? null : <BookLink topic={topic} testId="herald-book" />;
}

export function Words({ line }: { readonly line: HeraldLine }) {
  const sign = heraldSign(line.topic);
  return (
    <span class={styles.words}>
      <span class={styles.text} data-value="text">
        {/* The sign that stands over the buildings the line is about: the card and the map say one thing. */}
        {sign === null ? null : <BuildingSign kind={sign} class={styles.buildingSign} />}
        {heraldText(line)}
        {line.count > 1 && line.manyKey === null ? <span class={styles.times}> {t(line.standing === true ? "herald.card.standing" : "herald.card.times", { count: line.count })}</span> : null}
      </span>
      {line.over === true ? <span class={styles.advice} data-value="over">{t("herald.line.over")}</span> : null}
      {line.adviceKey === null || line.over === true ? null : (
        <span class={styles.advice} data-value="advice">
          {t(line.adviceKey, line.adviceParams)}
        </span>
      )}
      {line.noteKey === undefined ? null : (
        <span class={styles.advice} data-value="sign-note">
          {t(line.noteKey)}
        </span>
      )}
    </span>
  );
}

/**
 * Where a line leads: the letter, the shop or the page where it is dealt with, or its place on the map. `then`: what
 * its card does when a window has opened (it goes), `shown`: when the view has moved to the place.
 */
export function ShowLine({ line, testId, then, shown }: { readonly line: HeraldLine; readonly testId: string; readonly then?: () => void; readonly shown?: () => void }) {
  if (line.over === true) return null;
  // The Council's question leads to its letter, for as long as it waits for an answer.
  if (heraldBookTopic(line.topic) === "question" && line.topic.endsWith(".asked") && question.value?.taken === false) {
    return (
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-question`} onClick={() => {
        setQuestionOpen(true);
        then?.();
      }}>
        {t("question.read")}
      </button>
    );
  }
  // The caravan leads to its shop, for as long as it stands in the town.
  if ((line.topic === "caravan.here" || line.topic === "caravan.buys") && visitors.value?.stage === "standing") {
    return (
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-shop`} onClick={() => {
        setShopOpen(true);
        then?.();
      }}>
        {t("shop.open")}
      </button>
    );
  }
  // Guests from a far land are greeted in their window, for as long as they stand here.
  if (line.topic === "guests.here" && guests.value?.stage === "standing") {
    return (
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-guests`} onClick={() => {
        setGuestsOpen(true);
        then?.();
      }}>
        {t("guest.open")}
      </button>
    );
  }
  // A card about the town's purse, hands, crown or order leads to the page where it is dealt with.
  const page = heraldPage(line.topic);
  if (page !== null && councilTabs.value.includes(page)) {
    return (
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-page`} onClick={() => {
        openKeeper.value = heraldKeeper(line.topic) ?? openKeeper.value;
        openCouncil(page);
        then?.();
      }}>
        {t("council.toPage")}
      </button>
    );
  }
  return line.hasPlace ? (
    <button type="button" class={`${plate.button} ${styles.link}`} data-testid={testId} onClick={() => {
      showHeraldLine(line.id);
      shown?.();
    }}>
      {t("herald.card.show")}
    </button>
  ) : null;
}

/** The card that was closed by hand last: it does not fly. */
let closed = -1;

/** Closes the card by hand. Whoever pressed it with the keyboard stands at the bell afterwards, not at the top of the page. */
export function closeCard(id: number, card: Element | null): void {
  const focused = card?.ownerDocument.activeElement ?? null;
  const byKey = focused !== null && card?.contains(focused) === true;
  closed = id;
  dismissHeraldCard(id);
  if (byKey) card.ownerDocument.querySelector<HTMLElement>('[data-testid="herald-bell"]')?.focus({ preventScroll: true });
}

/** A copy of the card that has just gone moves a short way towards the bell and fades. It is no part of the page: nothing can be pressed on it. */
function flyToBell(card: HTMLElement): void {
  const page = card.ownerDocument;
  const bell = page.querySelector('[data-testid="herald-bell"]')?.getBoundingClientRect();
  const box = card.getBoundingClientRect();
  bellTold.value = bellTold.peek() + 1;
  if (bell === undefined || calmPicture() || typeof card.animate !== "function") return;
  const copy = card.cloneNode(true) as HTMLElement;
  for (const part of [copy, ...copy.querySelectorAll("[data-testid]")]) part.removeAttribute("data-testid");
  copy.dataset["testid"] = "herald-card-leaving";
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  Object.assign(copy.style, { position: "fixed", insetInlineStart: `${String(box.left)}px`, insetBlockStart: `${String(box.top)}px`, inlineSize: `${String(box.width)}px`, blockSize: `${String(box.height)}px`, margin: "0", pointerEvents: "none" });
  (card.closest("[data-herald-place]") ?? card.parentElement ?? page.body).append(copy);
  const [dx, dy] = [bell.left + bell.width / 2 - (box.left + box.width / 2), bell.top + bell.height / 2 - (box.top + box.height / 2)];
  const reach = Math.min(1, (FLIGHT_REM * parseFloat(getComputedStyle(page.documentElement).fontSize)) / Math.max(1, Math.hypot(dx, dy)));
  const flight = copy.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${String(dx * reach)}px, ${String(dy * reach)}px) scale(0.9)`, opacity: 0 }], { duration: FLIGHT_MS, easing: "ease-in", fill: "forwards" });
  const gone = (): void => copy.remove();
  flight.finished.then(gone, gone);
}

/**
 * What a card on the screen does, in whatever form it is drawn: it knows what is on it, so that its time
 * can stand still, and it leaves for the bell when its time is over. For an element with `key={line.id}`.
 */
export function useCard(line: HeraldLine): { readonly current: HTMLElement | null } {
  const box = useRef<HTMLElement>(null);
  const drawn = useRef(line);
  drawn.current = line;
  useLayoutEffect(() => {
    const card = box.current;
    return () => {
      // Its line is still the news, and no hand closed it: then it went by itself.
      const left = herald.peek().card?.id !== line.id && !logOpen.peek();
      const read = closed === line.id || drawn.current.over === true;
      if (card !== null && left && !read) flyToBell(card);
    };
  }, []);
  useEffect(() => {
    const card = box.current;
    if (card === null) return undefined;
    const page = card.ownerDocument;
    const touch = (now: Partial<typeof cardTouch.value>): void => {
      const next = { ...cardTouch.value, ...now };
      if (Object.entries(next).some(([key, on]) => cardTouch.value[key as keyof typeof next] !== on)) cardTouch.value = next;
    };
    const within = ({ clientX: x, clientY: y }: PointerEvent): boolean => {
      const area = card.getBoundingClientRect();
      return x >= area.left && x < area.right && y >= area.top && y < area.bottom;
    };
    // Asked of the place and not of the card, whose words let the pointer through to the town. A mouse that
    // rested there before the card came has not moved, and does not hold it.
    const move = (event: PointerEvent): void => {
      if (event.pointerType !== "touch") touch({ pointer: within(event) });
    };
    const out = (): void => touch({ pointer: false });
    const down = (event: PointerEvent): void => {
      if (event.pointerType === "touch") touch({ finger: within(event) });
    };
    const up = (): void => touch({ finger: false });
    // A press with the mouse leaves the focus on the button too: only the keyboard's holds the card.
    const focus = (): void => touch({ focus: page.activeElement !== null && card.contains(page.activeElement) && page.activeElement.matches(":focus-visible") });
    page.addEventListener("pointermove", move, true);
    page.documentElement.addEventListener("pointerleave", out);
    page.addEventListener("pointerdown", down, true);
    page.addEventListener("pointerup", up, true);
    page.addEventListener("pointercancel", up, true);
    page.addEventListener("focusin", focus);
    page.addEventListener("focusout", focus);
    return () => {
      page.removeEventListener("pointermove", move, true);
      page.documentElement.removeEventListener("pointerleave", out);
      page.removeEventListener("pointerdown", down, true);
      page.removeEventListener("pointerup", up, true);
      page.removeEventListener("pointercancel", up, true);
      page.removeEventListener("focusin", focus);
      page.removeEventListener("focusout", focus);
      cardTouch.value = NO_TOUCH;
    };
  }, []);
  return box;
}

/** The card. `alone`: the one of a tall window, which "show me" takes off the map it leads to. */
export function Card({ line, alone = false }: { readonly line: HeraldLine; readonly alone?: boolean }) {
  const box = useCard(line);
  const close = (): void => closeCard(line.id, box.current);
  const more = line.more ?? 0;
  return (
    <section
      ref={box} class={`${plate.plate} ${styles.card}`} data-testid="herald-card" data-line={line.id} data-topic={line.topic} data-subject={line.subject ?? line.topic} data-severity={line.severity}
      data-count={line.count} data-pressing={line.pressing === true ? "yes" : "no"} data-over={line.over === true ? "yes" : "no"} data-more={more} aria-label={t(SEVERITY_KEYS[line.severity])}
    >
      <SeverityGlyph severity={line.severity} />
      <div class={styles.body}>
        <Words line={line} />
        <span class={styles.foot}>
          <ShowLine line={line} testId="herald-show" then={close} {...(alone ? { shown: close } : {})} />
          <LineBook line={line} />
          {more === 0 ? null : (
            <button type="button" class={`${plate.button} ${styles.more}`} data-testid="herald-card-more" title={t("herald.card.more.note")} aria-label={`${t("herald.card.more", { count: more })}. ${t("herald.card.more.note")}`} onClick={() => setLogOpen(true)}>
              {t("herald.card.more", { count: more })}
            </button>
          )}
        </span>
      </div>
      <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-dismiss" aria-label={t("herald.card.dismiss")} title={t("herald.card.dismiss")} onClick={close}>
        <CloseGlyph />
      </button>
    </section>
  );
}

/** The card on the map's row of a full and a low window. */
export function HeraldCard() {
  const { card } = herald.value;
  return (
    <div class={styles.place} data-herald-place="yes">
      <Announcer />
      {card === null || !cardStands.value ? null : <Card key={card.id} line={card} />}
    </div>
  );
}

/**
 * Says news once. A line carries a stamp that goes up when a message makes or joins it; a stamp not heard yet
 * is said here when it stands on the card, and what the town can be lost by also while the log lies open. What is on the screen when
 * this is drawn anew (the window changed its arrangement) is not news.
 */
export function Announcer() {
  const { card, log } = herald.value;
  const heard = useRef<Map<number, number> | null>(null);
  const [words, setWords] = useState({ polite: "", now: "" });
  const lines = card === null ? log.filter((line) => line.pressing === true && line.open === true) : [card];
  const stamp = lines.map((line) => `${String(line.id)}.${String(line.news ?? 0)}`).join(" ");
  useEffect(() => {
    const known = heard.current ?? new Map<number, number>();
    const first = heard.current === null;
    const fresh = lines.filter((line) => known.get(line.id) !== (line.news ?? 0));
    for (const line of fresh) known.set(line.id, line.news ?? 0);
    heard.current = known;
    if (first || fresh.length === 0) return;
    const said = fresh.map((line) => `${t(SEVERITY_KEYS[line.severity])}. ${spoken(line)}`).join(" ");
    setWords(fresh.some((line) => line.pressing === true) ? { polite: "", now: said } : { polite: said, now: "" });
  }, [stamp]);
  return (
    <>
      <p class={styles.announcer} data-testid="herald-announcer" role="status" aria-live="polite" aria-atomic="true">
        {words.polite}
      </p>
      <p class={styles.announcer} data-testid="herald-alarm" role="alert" aria-live="assertive" aria-atomic="true">
        {words.now}
      </p>
    </>
  );
}
