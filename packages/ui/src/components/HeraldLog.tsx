// The bell at the top right and the Herald's log behind it (PRD 9.4; FR-UI-13, FR-UI-15; D_messages_into_the_bell):
// the one place for every message.
//
// The number on the bell is what came and was not looked at. Beside it, at another corner and in another shape, stands the
// gravest matter that still goes on: a diamond on orange clay for something worth a look, a triangle on madder for something wrong, and the
// whole bell in madder with a pale ring for what the town can be lost by. So a card that went by itself unseen is not lost.
//
// The log has two parts: "now", what still goes on, the gravest first, each with what helps and where it
// leads; and "before", newest first. A matter that is over leaves the first for the second.

import { useEffect, useRef } from "preact/hooks";

import { bellTold, herald, logOpen, setLogOpen, type HeraldLine } from "../guidance";
import { newsNow } from "../newsNow";
import { t, tp } from "../text/runtime";
import { windowClass } from "../windowClass";
import { CloseGlyph, WarnGlyph } from "./glyphs";
import { BellGlyph, NoticeGlyph } from "./guidanceGlyphs";
import { LineBook, SeverityGlyph, ShowLine, Words } from "./Herald";
import { SpeakerGlyph } from "./Voice";
import styles from "./Herald.module.css";
import plate from "./plate.module.css";

/** The most the bell counts in figures; its plate has room for two. */
const COUNT_MOST = 99;

export function HeraldBell() {
  const { unread, gravest, card } = herald.value;
  // A tall window shows few cards: the others are on the bell from the start.
  const hidden = windowClass.value === "tall" && card !== null && newsNow.value.kind !== "line" && newsNow.value.kind !== "card" ? 1 : 0;
  const count = unread + hidden;
  const open = logOpen.value;
  const label = [t("herald.bell.open"), ...(count > 0 ? [tp("herald.bell.news", count)] : []), ...(gravest === null ? [] : [t(`herald.bell.gravest.${gravest}`)])].join(". ");
  const told = bellTold.value;
  return (
    <button
      type="button" class={`${plate.plate} ${plate.button} ${styles.bell}`} data-testid="herald-bell" data-unread={count} data-gravest={gravest ?? "none"}
      aria-label={label} aria-expanded={open} title={`${label}\n${t("herald.bell.more")}`} onClick={() => setLogOpen(!open)}
    >
      <span key={told} class={told > 0 ? `${styles.bellSign} ${styles.told}` : styles.bellSign}>
        <BellGlyph />
      </span>
      {count > 0 ? <span class={styles.count} data-value="count">{count > COUNT_MOST ? `${String(COUNT_MOST)}+` : count}</span> : null}
      {gravest === null ? null : <span class={styles.gravest} data-value="gravest">{gravest === "notice" ? <NoticeGlyph /> : <WarnGlyph />}</span>}
    </button>
  );
}

const weight = (line: HeraldLine): number => (line.pressing === true ? 3 : line.severity === "warning" ? 2 : line.severity === "notice" ? 1 : 0);

/** A line. What goes on has its links under its advice; of what has passed, the way to its place stands beside the date, so that more of it is seen at once. */
function LogLine({ line }: { readonly line: HeraldLine }) {
  const show = <ShowLine line={line} testId="herald-line-show" />;
  const passed = line.open !== true;
  return (
    <li class={styles.line} data-testid="herald-line" data-topic={line.topic} data-severity={line.severity} data-count={line.count} data-open={line.open === true ? "yes" : "no"} data-over={line.over === true ? "yes" : "no"}>
      {line.said === true ? <span class={styles.mark} role="img" aria-label={t("voice.speaker")} title={t("voice.speaker")}><SpeakerGlyph /></span> : <SeverityGlyph severity={line.severity} />}
      <span class={styles.body}>
        <span class={styles.date}>
          {t("ui.date.dayMonthYear", { day: line.day, month: { key: line.monthKey }, year: line.year })}
          {line.fresh === true ? <span class={styles.fresh} data-value="fresh">{t("herald.log.new")}</span> : null}
          {passed ? <span class={styles.way}>{show}</span> : null}
        </span>
        <Words line={line} />
        <span class={styles.foot}>
          {passed ? null : show}
          {line.over === true ? null : <LineBook line={line} />}
        </span>
      </span>
    </li>
  );
}

export function HeraldLog() {
  const box = useRef<HTMLDivElement>(null);
  const all = logOpen.value ? herald.value.log : [];
  const now = all.filter((line) => line.open === true).sort((a, b) => weight(b) - weight(a) || (b.news ?? 0) - (a.news ?? 0));
  const alarm = now.filter((line) => line.pressing === true).reduce((most, line) => Math.max(most, line.news ?? 0), 0);
  // What the town can be lost by has no card while the log lies open: whoever reads further down is brought up to it.
  useEffect(() => {
    if (alarm > 0 && box.current !== null) box.current.scrollTop = 0;
  }, [alarm]);
  if (!logOpen.value) return null;
  // What the voice said stands only in the log of a tall window: elsewhere its words were on the screen.
  const before = all.filter((line) => line.open !== true && (windowClass.value === "tall" || line.said !== true));
  return (
    <section class={`${plate.plate} ${styles.log}`} data-testid="herald-log" aria-label={t("herald.log.title")}>
      <header class={styles.logHeader}>
        <h2 class={styles.logTitle}>{t("herald.log.title")}</h2>
        <button type="button" class={`${plate.button} ${styles.close}`} data-testid="herald-log-close" aria-label={t("herald.log.close")} title={t("herald.log.close")} onClick={() => setLogOpen(false)}>
          <CloseGlyph />
        </button>
      </header>
      {now.length + before.length === 0 ? (
        <p class={styles.empty}>{t("herald.log.empty")}</p>
      ) : (
        <div ref={box} class={styles.lines} data-scrolls="yes">
          <h3 class={styles.part}>{t("herald.log.now")}</h3>
          {now.length === 0 ? <p class={styles.empty}>{t("herald.log.now.none")}</p> : <ol class={styles.list} data-testid="herald-now">{now.map((line) => <LogLine key={line.id} line={line} />)}</ol>}
          {before.length === 0 ? null : (
            <>
              <h3 class={styles.part}>{t("herald.log.before")}</h3>
              <ol class={styles.list} data-testid="herald-before">{before.map((line) => <LogLine key={line.id} line={line} />)}</ol>
            </>
          )}
        </div>
      )}
    </section>
  );
}
