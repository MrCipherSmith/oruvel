// The Herald (PRD 9.4; FR-UI-13, FR-UI-15): message cards at the lower left, the Bell at the
// top right, and the log the Bell opens. A card says in one sentence what happened; under it,
// smaller, why and what would help; "show me" moves the view to the place. Severity is told
// by a glyph, a word for assistive technology and the frame's colour together, never by
// colour alone.
//
// The lines of one subject stand on one card (D_hints_and_topics): it shows the weightiest, names
// the subject, and its "next" turns to the others. A chip that stands for several lines says the
// subject and how many they are.
//
// No card hangs open (D_hands_free_and_folding_notices). A card arrives open and folds by
// itself into a chip at the edge: its sign and a few words. A press on a chip opens its card
// again; the card's own button folds it; the cross puts it away into the log. One control at
// the corner folds every open card, or opens the folded ones. The Bell counts the warnings
// that have not been before the player. News is announced once, when it comes: the list of
// cards is no live region, so a card opened again is not read out a second time.
//
// A tall window has neither column nor chips (D_upright_one_line): one place for news
// (NewsPlace.tsx) draws a warning as one line or its card, everything else counts on the Bell,
// and the log marks what was news when it was opened. There the log also holds what the voice
// said, because its words are held back while the player builds.

import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

import { dismissHeraldCard, foldHeraldCard, herald, logNews, logOpen, newLines, noteHeraldLine, openHeraldCard, question, setGuestsOpen, setLogOpen, setQuestionOpen, setShopOpen, showHeraldLine, type HeraldLine, type HeraldSeverity } from "../guidance";
import { CHIP_KEYS, chipWords, heraldLayout, linesOf, mostFewer } from "../heraldChips";
import { openCouncil } from "../actions";
import { overview } from "../overview";
import { heraldBookTopic, heraldPage, heraldSign } from "../refbook";
import { guests } from "../guests";
import { visitors } from "../shop";
import { t, tp } from "../text/runtime";
import { inspector } from "../store";
import { councilTabs, town } from "../town";
import { windowClass } from "../windowClass";
import { CloseGlyph, WarnGlyph } from "./glyphs";
import { BellGlyph, FoldGlyph, NewsGlyph, NextGlyph, NoticeGlyph, UnfoldGlyph } from "./guidanceGlyphs";
import { BookLink } from "./RefBook";
import { BuildingSign } from "./BuildingSign";
import { SpeakerGlyph } from "./Voice";
import styles from "./Herald.module.css";
import plate from "./plate.module.css";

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

/** The Almanac's entry on what a line is about. */
function LineBook({ line }: { readonly line: HeraldLine }) {
  const topic = heraldBookTopic(line.topic);
  return topic === null ? null : <BookLink topic={topic} testId="herald-book" />;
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
    </span>
  );
}

function ShowLine({ line, testId, then }: { readonly line: HeraldLine; readonly testId: string; readonly then?: () => void }) {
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
      <button type="button" class={`${plate.button} ${styles.link}`} data-testid={`${testId}-page`} onClick={() => openCouncil(page)}>
        {t("council.toPage")}
      </button>
    );
  }
  return line.hasPlace ? (
    <button type="button" class={`${plate.button} ${styles.link}`} data-testid={testId} onClick={() => {
      showHeraldLine(line.id);
      then?.();
    }}>
      {t("herald.card.show")}
    </button>
  ) : null;
}

/**
 * `alone`: the card of a tall window. There is nothing to fold it into there, and "show me"
 * takes it off the map it leads to.
 */
export function Card({ line: first, alone = false }: { readonly line: HeraldLine; readonly alone?: boolean }) {
  const lines = linesOf(first);
  // Which line of the card is before the player: the first again as soon as another one leads or it has news.
  const lead = `${String(first.id)}.${String(first.news ?? 0)}`;
  const [turned, setTurned] = useState({ lead, to: 0 });
  const at = turned.lead === lead ? Math.min(turned.to, lines.length - 1) : 0;
  const line = lines[at] ?? first;
  useEffect(() => {
    if (alone) noteHeraldLine(line);
  }, [alone, line]);
  const next = (): void => {
    setTurned({ lead, to: (at + 1) % lines.length });
    // The player reads: the card stays open for as long as one they opened themselves.
    openHeraldCard(first.id);
  };
  return (
    <li class={`${plate.plate} ${styles.card}`} data-testid="herald-card" data-topic={line.topic} data-subject={first.subject ?? line.topic} data-severity={line.severity} data-count={line.count} data-lines={lines.length}>
      <SeverityGlyph severity={line.severity} />
      <div class={styles.body}>
        {lines.length < 2 ? null : (
          <span class={styles.head}>
            <span class={styles.subject} data-value="subject">{subjectName(first)}</span>
            <button type="button" class={`${plate.button} ${styles.next}`} data-testid="herald-next" data-at={at + 1} title={t("herald.card.next")} aria-label={`${t("herald.card.next")}. ${t("herald.card.place", { at: at + 1, all: lines.length })}`} onClick={next}>
              <span aria-hidden="true">{t("herald.card.place", { at: at + 1, all: lines.length })}</span>
              <NextGlyph />
            </button>
          </span>
        )}
        {/* Another line begins at its first word, wherever the one before was scrolled to. */}
        <span key={line.id} class={styles.said}>
          <Words line={line} />
          <span class={styles.foot}>
            <ShowLine line={line} testId="herald-show" {...(alone ? { then: () => foldHeraldCard(first.id) } : {})} />
            <LineBook line={line} />
          </span>
        </span>
      </div>
      <span class={styles.cardButtons}>
        {alone ? null : (
          <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-fold" aria-label={t("herald.card.fold")} title={t("herald.card.fold")} onClick={() => foldHeraldCard(line.id)}>
            <FoldGlyph />
          </button>
        )}
        <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-dismiss" aria-label={t("herald.card.dismiss")} title={t("herald.card.dismiss")} onClick={() => dismissHeraldCard(line.id)}>
          <CloseGlyph />
        </button>
      </span>
    </li>
  );
}

/** The subject a card or a chip is about, by the names of the settings. */
const subjectName = (line: HeraldLine): string => t(`herald.subject.${line.subject ?? "council"}`);

/** What a line says in full: its sentence, and its count where the sentence does not hold it. */
export function spoken(line: HeraldLine): string {
  const text = heraldText(line);
  return line.count > 1 && line.manyKey === null ? `${text} ${t(line.standing === true ? "herald.card.standing" : "herald.card.times", { count: line.count })}` : text;
}

/** A folded card: the sign, a few words, the count, and a mark when news joined it while it was folded. */
function Chip({ line }: { readonly line: HeraldLine }) {
  const lines = linesOf(line);
  const several = lines.length > 1;
  const full = lines.map(spoken).join(several ? "\n" : "");
  const said = lines.map((one) => `${t(SEVERITY_KEYS[one.severity])}. ${spoken(one)}`).join(" ");
  const count = several ? lines.length : line.manyKey === null ? line.count : 1;
  return (
    <li class={styles.chipItem}>
      <button
        type="button"
        class={`${plate.plate} ${plate.button} ${styles.chip}`}
        data-testid="herald-chip"
        data-topic={line.topic}
        data-severity={line.severity}
        data-subject={line.subject ?? line.topic}
        data-count={line.count}
        data-lines={lines.length}
        data-fresh={line.fresh === true ? "yes" : "no"}
        aria-label={t("herald.chip.open", { text: several ? `${subjectName(line)}. ${said}` : said })}
        title={several ? `${subjectName(line)}\n${full}` : full}
        onClick={() => openHeraldCard(line.id)}
      >
        <span class={styles.chipMark}>{line.severity === "warning" ? <WarnGlyph /> : line.severity === "notice" ? <NoticeGlyph /> : <NewsGlyph />}</span>
        <span class={styles.chipWords} data-chip-words="yes" data-value="words">
          {several ? subjectName(line) : CHIP_KEYS[line.textKey] === undefined ? chipWords(heraldText(line)) : t(CHIP_KEYS[line.textKey] ?? "", { ...line.textParams, count: line.count })}
        </span>
        {count > 1 ? (
          <span class={styles.chipCount} data-value="count">
            {count}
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
export function Announcer() {
  const sample = herald.value;
  const heard = useRef<Map<number, number> | null>(null);
  const [words, setWords] = useState("");
  useEffect(() => {
    const lines = [...sample.cards, ...(sample.chips ?? [])].flatMap(linesOf);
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
 * all of it fits, before the picture is shown. In a low window the chips stand in one line, and
 * the words of each have to be whole.
 */
function useFewer(column: { readonly current: HTMLElement | null }, changed: string, most: number): number {
  const [fewer, setFewer] = useState(0);
  const last = useRef(changed);
  // The room itself changes too, also without the window: the words of the herald come and go under it.
  // In a low window its width counts as well: a panel that opens beside it takes some of it.
  const [room, setRoom] = useState("");
  useEffect(() => {
    const box = column.current;
    const row = box?.parentElement ?? null;
    if (box === null || row === null || typeof ResizeObserver === "undefined") return undefined;
    const watch = new ResizeObserver(() => setRoom(windowClass.value === "low" ? `${String(row.clientHeight)}x${String(box.clientWidth)}` : String(row.clientHeight)));
    watch.observe(row);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);
  const now = `${changed}/${room}`;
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
    // The line of chips of a low window: a chip that shows two letters says nothing, the count says more.
    const cut = windowClass.value === "low" && [...box.querySelectorAll("[data-chip-words]")].some((words) => words.scrollWidth > words.clientWidth + 1);
    if (out || cut) setFewer(fewer + 1);
  });
  return fewer;
}

/**
 * The Herald on the map's row: the open cards, the most pressing at the top, and under them the
 * strip of chips with the control that folds every card or opens the folded ones.
 */
export function HeraldCards() {
  const sample = herald.value;
  const shape = windowClass.value === "low" ? "low" : "full";
  const column = useRef<HTMLDivElement>(null);
  const beside = overview.value;
  const changed = [
    windowClass.value, beside?.open === true ? "open" : "folded", beside?.layer?.id ?? "",
    ...sample.cards.map((line) => `${String(line.id)}.${String(line.news ?? 0)}.${String(line.others?.length ?? 0)}`), "|", ...(sample.chips ?? []).map((line) => `${String(line.id)}.${String(line.others?.length ?? 0)}`),
  ].join(" ");
  const fewer = useFewer(column, changed, mostFewer(shape));
  // A low window with the town's strip and a building's panel leaves no room for words on the chips: the count stands for them.
  const crowded = windowClass.value === "low" && town.value !== null && inspector.value !== null;
  const layout = heraldLayout(sample, shape, undefined, crowded ? mostFewer("low") : fewer);
  // Nothing is left to fold: from here on the overview under it gives way, by its legend.
  const tight = fewer >= mostFewer(shape);
  const anyOpen = sample.cards.length > 0;
  const toggle = t(anyOpen ? "herald.chips.foldAll" : "herald.chips.openAll");
  return (
    <div ref={column} class={styles.herald} data-tight={tight ? "yes" : "no"} data-testid="herald" data-open={layout.open.length} data-folded={layout.chips.length + layout.more}>
      <Announcer />
      <ul class={styles.cards} data-testid="herald-cards" aria-label={t("herald.cards")}>
        {layout.open.map((line) => (
          <Card key={line.subject ?? line.id} line={line} />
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
            <Chip key={line.subject ?? line.id} line={line} />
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

/**
 * What the Bell counts. In a full and a low window the warnings that were not before the player;
 * in a tall one every line that is news, because there most news is told by the Bell alone.
 * Warnings among them are said by the filled badge and by the label.
 */
function bellNews(): { readonly count: number; readonly label: string; readonly warned: boolean } {
  if (windowClass.value !== "tall") {
    const unread = herald.value.unread;
    return { count: unread, warned: unread > 0, label: unread > 0 ? tp("herald.bell.unread", unread) : t("herald.bell.open") };
  }
  const lines = newLines.value;
  const warnings = lines.filter((line) => line.severity === "warning").length;
  const said = [...(lines.length > 0 ? [tp("herald.bell.news", lines.length)] : []), ...(warnings > 0 ? [tp("herald.bell.warnings", warnings)] : [])];
  return { count: lines.length, warned: warnings > 0, label: said.length === 0 ? t("herald.bell.open") : `${t("herald.bell.open")}. ${said.join(", ")}` };
}

export function HeraldBell() {
  const { count: unread, label, warned } = bellNews();
  const open = logOpen.value;
  return (
    <button
      type="button"
      class={`${plate.plate} ${plate.button} ${styles.bell}`}
      data-testid="herald-bell"
      data-unread={unread}
      data-weight={warned ? "warning" : "news"}
      aria-label={label}
      aria-expanded={open}
      title={`${label}\n${t("herald.bell.more")}`}
      onClick={() => setLogOpen(!open)}
    >
      <BellGlyph />
      {unread > 0 ? <span class={styles.count}>{unread}</span> : null}
    </button>
  );
}

export function HeraldLog() {
  if (!logOpen.value) return null;
  const tall = windowClass.value === "tall";
  // What the voice said stands only in the log of a tall window: elsewhere its words were on the screen.
  const lines = herald.value.log.filter((line) => tall || line.said !== true);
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
              {line.said === true ? <span class={styles.mark} role="img" aria-label={t("voice.speaker")} title={t("voice.speaker")}><SpeakerGlyph /></span> : <SeverityGlyph severity={line.severity} />}
              <span class={styles.words}>
                <span class={styles.date}>
                  {t("ui.date.dayMonthYear", { day: line.day, month: { key: line.monthKey }, year: line.year })}
                  {tall && logNews.value.has(line.id) ? <span class={`${styles.chipFresh} ${styles.lineFresh}`} data-value="fresh">{t("herald.chip.new")}</span> : null}
                </span>
                <Words line={line} />
                <LineBook line={line} />
              </span>
              <ShowLine line={line} testId="herald-line-show" />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
