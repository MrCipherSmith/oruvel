// The Herald (PRD 9.4; FR-UI-13, FR-UI-15): message cards at the lower left, the Bell at the
// top right, and the log the Bell opens. A card says in one sentence what happened; under it,
// smaller, why and what would help; "show me" moves the view to the place. Severity is told
// by a glyph, a word for assistive technology and the frame's colour together, never by
// colour alone.
//
// No card hangs open (D_hands_free_and_folding_notices). A card arrives open and folds by
// itself into a chip at the edge: its sign and a few words. A press on a chip opens its card
// again; the card's own button folds it; the cross puts it away into the log. One control at
// the corner folds every open card, or opens the folded ones. The Bell counts the warnings
// that have not been before the player. News is announced once, when it comes: the list of
// cards is no live region, so a card opened again is not read out a second time.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { dismissHeraldCard, foldHeraldCard, herald, logOpen, openHeraldCard, question, setLogOpen, setQuestionOpen, showHeraldLine, type HeraldLine, type HeraldSeverity } from "../guidance";
import { CHIP_KEYS, chipWords, heraldLayout, mostFewer } from "../heraldChips";
import { openCouncil } from "../actions";
import { overview } from "../overview";
import { heraldBookTopic, heraldPage, heraldSign } from "../refbook";
import { t, tp } from "../text/runtime";
import { inspector } from "../store";
import { councilTabs, town } from "../town";
import { windowClass } from "../windowClass";
import { CloseGlyph, WarnGlyph } from "./glyphs";
import { BellGlyph, FoldGlyph, NewsGlyph, NoticeGlyph, UnfoldGlyph } from "./guidanceGlyphs";
import { BookLink } from "./RefBook";
import { BuildingSign } from "./BuildingSign";
import styles from "./Herald.module.css";
import plate from "./plate.module.css";

const SEVERITY_KEYS: Readonly<Record<HeraldSeverity, string>> = {
  info: "herald.severity.info",
  notice: "herald.severity.notice",
  warning: "herald.severity.warning",
};

function SeverityGlyph({ severity }: { readonly severity: HeraldSeverity }) {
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

function Words({ line }: { readonly line: HeraldLine }) {
  const sign = heraldSign(line.topic);
  return (
    <span class={styles.words}>
      <span class={styles.text} data-value="text">
        {/* The sign that stands over the buildings the line is about: the card and the map say one thing. */}
        {sign === null ? null : <BuildingSign kind={sign} class={styles.buildingSign} />}
        {heraldText(line)}
        {line.count > 1 && line.manyKey === null ? <span class={styles.times}> {t(line.standing === true ? "herald.card.standing" : "herald.card.times", { count: line.count })}</span> : null}
      </span>
      {line.adviceKey === null ? null : (
        <span class={styles.advice} data-value="advice">
          {t(line.adviceKey, line.adviceParams)}
        </span>
      )}
      {line.noteKey === undefined ? null : (
        <span class={styles.advice} data-value="sign-note">
          {t(line.noteKey)}
        </span>
      )}
      {/* The Almanac's entry on what the line is about. */}
      {heraldBookTopic(line.topic) === null ? null : <BookLink topic={heraldBookTopic(line.topic) ?? "watch"} testId="herald-book" />}
    </span>
  );
}

function ShowLine({ line, testId }: { readonly line: HeraldLine; readonly testId: string }) {
  // The Council's question leads to its letter, for as long as it waits for an answer.
  if (heraldBookTopic(line.topic) === "question" && line.topic.endsWith(".asked") && question.value?.taken === false) {
    return (
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-question`} onClick={() => setQuestionOpen(true)}>
        {t("question.read")}
      </button>
    );
  }
  // A card about the town's purse, hands, crown or order leads to the page where it is dealt with.
  const page = heraldPage(line.topic);
  if (page !== null && councilTabs.value.includes(page)) {
    return (
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-page`} onClick={() => openCouncil(page)}>
        {t("council.toPage")}
      </button>
    );
  }
  return line.hasPlace ? (
    <button type="button" class={`${plate.button} ${styles.link}`} data-testid={testId} onClick={() => showHeraldLine(line.id)}>
      {t("herald.card.show")}
    </button>
  ) : null;
}

function Card({ line }: { readonly line: HeraldLine }) {
  return (
    <li class={`${plate.plate} ${styles.card}`} data-testid="herald-card" data-topic={line.topic} data-severity={line.severity} data-count={line.count}>
      <SeverityGlyph severity={line.severity} />
      <Words line={line} />
      <span class={styles.actions}>
        <span class={styles.cardButtons}>
          <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-fold" aria-label={t("herald.card.fold")} title={t("herald.card.fold")} onClick={() => foldHeraldCard(line.id)}>
            <FoldGlyph />
          </button>
          <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-dismiss" aria-label={t("herald.card.dismiss")} title={t("herald.card.dismiss")} onClick={() => dismissHeraldCard(line.id)}>
            <CloseGlyph />
          </button>
        </span>
        <ShowLine line={line} testId="herald-show" />
      </span>
    </li>
  );
}

/** What a line says in full: its sentence, and its count where the sentence does not hold it. */
function spoken(line: HeraldLine): string {
  const text = heraldText(line);
  return line.count > 1 && line.manyKey === null ? `${text} ${t(line.standing === true ? "herald.card.standing" : "herald.card.times", { count: line.count })}` : text;
}

/** A folded card: the sign, a few words, the count, and a mark when news joined it while it was folded. */
function Chip({ line }: { readonly line: HeraldLine }) {
  const full = spoken(line);
  return (
    <li class={styles.chipItem}>
      <button
        type="button"
        class={`${plate.plate} ${plate.button} ${styles.chip}`}
        data-testid="herald-chip"
        data-topic={line.topic}
        data-severity={line.severity}
        data-count={line.count}
        data-fresh={line.fresh === true ? "yes" : "no"}
        aria-label={t("herald.chip.open", { text: `${t(SEVERITY_KEYS[line.severity])}. ${full}` })}
        title={full}
        onClick={() => openHeraldCard(line.id)}
      >
        <span class={styles.chipMark}>{line.severity === "warning" ? <WarnGlyph /> : line.severity === "notice" ? <NoticeGlyph /> : <NewsGlyph />}</span>
        <span class={styles.chipWords} data-value="words">
          {CHIP_KEYS[line.textKey] === undefined ? chipWords(heraldText(line)) : t(CHIP_KEYS[line.textKey] ?? "", { ...line.textParams, count: line.count })}
        </span>
        {line.count > 1 && line.manyKey === null ? (
          <span class={styles.chipCount} data-value="count">
            {line.count}
          </span>
        ) : null}
        {line.fresh === true ? (
          <span class={styles.chipFresh} data-value="fresh">
            {t("herald.chip.new")}
          </span>
        ) : null}
      </button>
    </li>
  );
}

/**
 * Says news once. Each line carries a stamp that goes up when a message makes or joins it;
 * a stamp not heard yet is said here, politely, whether the line is open, folded or drawn
 * behind another. What is on the screen when this is drawn anew (the window changed its
 * arrangement) is not news; what the shell hands over when a town opens is, as it was when
 * the list of cards itself was the live region.
 */
function Announcer() {
  const sample = herald.value;
  const heard = useRef<Map<number, number> | null>(null);
  const [words, setWords] = useState("");
  useEffect(() => {
    const lines = [...sample.cards, ...(sample.chips ?? [])];
    const first = heard.current === null;
    const known = heard.current ?? new Map<number, number>();
    const fresh = lines.filter((line) => known.get(line.id) !== (line.news ?? 0));
    heard.current = new Map(lines.map((line) => [line.id, line.news ?? 0]));
    if (!first && fresh.length > 0) setWords(fresh.map((line) => `${t(SEVERITY_KEYS[line.severity])}. ${spoken(line)}`).join(" "));
  }, [sample]);
  return (
    <p class={styles.announcer} data-testid="herald-announcer" role="status" aria-live="polite" aria-atomic="true">
      {words}
    </p>
  );
}

/**
 * How many things fewer the column draws, because it is lower than its cards and chips are high:
 * the overview of the valley stands under it, taller with a layer's legend. Asked of the page
 * itself, once after every change of what is drawn and of the room; one step at a time until
 * all of it fits, before the picture is shown.
 */
function useFewer(column: { readonly current: HTMLElement | null }, changed: string, most: number): number {
  const [fewer, setFewer] = useState(0);
  const last = useRef(changed);
  // The room itself changes too, also without the window: the words of the herald come and go under it.
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const row = column.current?.parentElement ?? null;
    if (row === null || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => setRoom(row.clientHeight));
    watch.observe(row);
    return () => watch.disconnect();
  }, []);
  const now = `${changed}/${String(room)}`;
  useLayoutEffect(() => {
    if (last.current !== now) {
      last.current = now;
      if (fewer !== 0) {
        setFewer(0);
        return;
      }
    }
    const box = column.current;
    if (box === null || fewer >= most) return;
    const top = box.getBoundingClientRect().top;
    const out = [...box.querySelectorAll("li")].some((item) => item.getBoundingClientRect().top < top - 1);
    if (out) setFewer(fewer + 1);
  });
  return fewer;
}

/**
 * The Herald on the map's row: the open cards, the newest at the bottom, and under them the
 * strip of chips with the control that folds every card or opens the folded ones.
 */
export function HeraldCards() {
  const sample = herald.value;
  const column = useRef<HTMLDivElement>(null);
  const beside = overview.value;
  const changed = [
    windowClass.value, beside?.open === true ? "open" : "folded", beside?.layer?.id ?? "",
    ...sample.cards.map((line) => `${String(line.id)}.${String(line.news ?? 0)}`), "|", ...(sample.chips ?? []).map((line) => line.id),
  ].join(" ");
  const fewer = useFewer(column, changed, mostFewer(windowClass.value));
  // A low window with the town's strip and a building's panel leaves no room for words on the chips: the count stands for them.
  const crowded = windowClass.value === "low" && town.value !== null && inspector.value !== null;
  const layout = heraldLayout(sample, windowClass.value, undefined, crowded ? mostFewer("low") : fewer);
  // Nothing is left to fold: from here on the overview under it gives way, by its legend.
  const tight = fewer >= mostFewer(windowClass.value);
  const anyOpen = sample.cards.length > 0;
  const toggle = t(anyOpen ? "herald.chips.foldAll" : "herald.chips.openAll");
  return (
    <div ref={column} class={styles.herald} data-tight={tight ? "yes" : "no"} data-testid="herald" data-open={layout.open.length} data-folded={layout.chips.length + layout.more}>
      <Announcer />
      <ul class={styles.cards} data-testid="herald-cards" aria-label={t("herald.cards")}>
        {layout.open.map((line) => (
          <Card key={line.id} line={line} />
        ))}
      </ul>
      {anyOpen || layout.chips.length + layout.more > 0 ? (
        <ul class={styles.chips} data-testid="herald-chips" aria-label={t("herald.chips")}>
          <li class={styles.chipItem}>
            <button
              type="button"
              class={`${plate.plate} ${plate.button} ${styles.chip} ${styles.toggle}`}
              data-testid="herald-fold-all"
              data-does={anyOpen ? "fold" : "open"}
              aria-label={toggle}
              title={toggle}
              onClick={() => (anyOpen ? foldHeraldCard("all") : openHeraldCard("all"))}
            >
              {anyOpen ? <FoldGlyph /> : <UnfoldGlyph />}
            </button>
          </li>
          {layout.chips.map((line) => (
            <Chip key={line.id} line={line} />
          ))}
          {layout.more > 0 ? (
            <li class={styles.chipItem}>
              <button
                type="button"
                class={`${plate.plate} ${plate.button} ${styles.chip} ${styles.more}`}
                data-testid="herald-chips-more"
                data-count={layout.more}
                aria-label={t("herald.chips.more.note", { count: layout.more })}
                title={t("herald.chips.more.note", { count: layout.more })}
                onClick={() => setLogOpen(true)}
              >
                {t("herald.chips.more", { count: layout.more })}
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

export function HeraldBell() {
  const unread = herald.value.unread;
  const open = logOpen.value;
  const label = unread > 0 ? tp("herald.bell.unread", unread) : t("herald.bell.open");
  return (
    <button
      type="button"
      class={`${plate.plate} ${plate.button} ${styles.bell}`}
      data-testid="herald-bell"
      data-unread={unread}
      aria-label={label}
      aria-expanded={open}
      title={label}
      onClick={() => setLogOpen(!open)}
    >
      <BellGlyph />
      {unread > 0 ? <span class={styles.count}>{unread}</span> : null}
    </button>
  );
}

export function HeraldLog() {
  if (!logOpen.value) return null;
  const lines = herald.value.log;
  return (
    <section class={`${plate.plate} ${styles.log}`} data-testid="herald-log" aria-label={t("herald.log.title")}>
      <header class={styles.logHeader}>
        <h2 class={styles.logTitle}>{t("herald.log.title")}</h2>
        <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-log-close" aria-label={t("herald.log.close")} title={t("herald.log.close")} onClick={() => setLogOpen(false)}>
          <CloseGlyph />
        </button>
      </header>
      {lines.length === 0 ? (
        <p class={styles.empty}>{t("herald.log.empty")}</p>
      ) : (
        <ol class={styles.lines} data-scrolls="yes">
          {lines.map((line) => (
            <li key={line.id} class={styles.line} data-testid="herald-line" data-topic={line.topic} data-severity={line.severity} data-count={line.count}>
              <SeverityGlyph severity={line.severity} />
              <span class={styles.words}>
                <span class={styles.date}>{t("ui.date.dayMonthYear", { day: line.day, month: { key: line.monthKey }, year: line.year })}</span>
                <Words line={line} />
              </span>
              <ShowLine line={line} testId="herald-line-show" />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
