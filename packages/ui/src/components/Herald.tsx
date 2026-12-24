// The Herald (PRD 9.4; FR-UI-13, FR-UI-15): message cards at the lower left, the Bell at the
// top right, and the log the Bell opens. A card says in one sentence what happened; under it,
// smaller, why and what would help; "show me" moves the view to the place. Severity is told
// by a glyph, a word for assistive technology and the frame's colour together, never by
// colour alone. A warning stays until its "dismiss" is pressed; the others go by themselves.

import { dismissHeraldCard, herald, logOpen, setLogOpen, showHeraldLine, type HeraldLine, type HeraldSeverity } from "../guidance";
import { heraldBookTopic } from "../refbook";
import { t, tp } from "../text/runtime";
import { CloseGlyph, WarnGlyph } from "./glyphs";
import { BellGlyph, NewsGlyph, NoticeGlyph } from "./guidanceGlyphs";
import { BookLink } from "./RefBook";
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
  return (
    <span class={styles.words}>
      <span class={styles.text} data-value="text">
        {heraldText(line)}
        {line.count > 1 && line.manyKey === null ? <span class={styles.times}> {t(line.standing === true ? "herald.card.standing" : "herald.card.times", { count: line.count })}</span> : null}
      </span>
      {line.adviceKey === null ? null : (
        <span class={styles.advice} data-value="advice">
          {t(line.adviceKey, line.adviceParams)}
        </span>
      )}
      {/* The Almanac's entry on what the line is about. */}
      {heraldBookTopic(line.topic) === null ? null : <BookLink topic={heraldBookTopic(line.topic) ?? "watch"} testId="herald-book" />}
    </span>
  );
}

function ShowLine({ line, testId }: { readonly line: HeraldLine; readonly testId: string }) {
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
        <ShowLine line={line} testId="herald-show" />
        <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-dismiss" aria-label={t("herald.card.dismiss")} title={t("herald.card.dismiss")} onClick={() => dismissHeraldCard(line.id)}>
          <CloseGlyph />
        </button>
      </span>
    </li>
  );
}

/** Up to three cards, the newest at the bottom. New cards are announced politely. */
export function HeraldCards() {
  const cards = herald.value.cards;
  return (
    <ul class={styles.cards} data-testid="herald-cards" aria-label={t("herald.cards")} aria-live="polite">
      {cards.map((line) => (
        <Card key={line.id} line={line} />
      ))}
    </ul>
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
