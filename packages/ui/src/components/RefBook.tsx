// The Almanac (FR-TUTR-04; D_reference_book): the game's reference book. One sheet over a
// scrim, as the menu is: in the full and the low window in the middle of the window with the
// contents at the side, in a tall window a sheet from the lower edge with one page at a time.
// Everything it says comes from the shell's sample (`refbook.ts`): text keys with their
// parameters, and the numbers the shell read from the data.
//
// `BookButton` is the small "?" beside the menu button; `BookLink` is the "how it works"
// link a panel, a card or a refusal carries.

import { useEffect, useRef } from "preact/hooks";

import {
  BOOK_TOPICS, bookConnected, bookFilter, bookHotkey, bookHotkeyCode, bookPlace, bookSample, closeBook, openBook, openBookInContext, openBookTopic, refusalBookTopic, setBookFilter,
  showBookPlace,
  type BookEntry, type BookLine, type BookSample, type BookSection, type BookTopic,
} from "../refbook";
import { t, tp } from "../text/runtime";
import { peopleLines } from "../view";
import { windowClass } from "../windowClass";
import { Sign } from "./BookSigns";
import { BuildingSign } from "./BuildingSign";
import { CloseGlyph } from "./glyphs";
import styles from "./RefBook.module.css";
import plate from "./plate.module.css";

/** An open book: two leaves and a spine. */
export function BookGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true" fill-rule="evenodd">
      <path d="M1 3c2.2-.8 4.4-.6 6.2.6v9.9C5.4 12.300 3.200 12.100 1 12.900ZM15 3c-2.200-.8-4.400-.6-6.200.6v9.900c1.800-1.200 4-1.400 6.200-.6Z" />
    </svg>
  );
}

function QuestionGlyph() {
  return (
    <svg class={plate.glyph} viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 1.500c2.400 0 4.200 1.500 4.200 3.700 0 1.700-1 2.600-2 3.300-.8.6-1.100.9-1.100 1.800H6.900c0-1.700.7-2.500 1.800-3.300.8-.6 1.300-1 1.300-1.800 0-.9-.8-1.500-2-1.500-1.200 0-2 .6-2.300 1.700L3.600 4.700C4.100 2.700 5.800 1.500 8 1.500ZM8 11.700a1.400 1.400 0 1 1 0 2.800 1.400 1.400 0 0 1 0-2.800Z" />
    </svg>
  );
}

/** The "?" beside the menu button: opens the book at its contents. */
export function BookButton() {
  if (!bookConnected.value) return null;
  const key = bookHotkey.value;
  const label = key === null ? t("book.open") : t("book.open.key", { key });
  return (
    <button type="button" class={`${plate.plate} ${plate.button} ${styles.open}`} data-testid="book-button" aria-label={label} title={label} onClick={openBookInContext}>
      <QuestionGlyph />
    </button>
  );
}

/** "How it works": opens the book at the entry of a topic. Draws nothing in a game without a book. */
export function BookLink({ topic, testId }: { readonly topic: BookTopic; readonly testId?: string }) {
  if (!bookConnected.value) return null;
  return (
    <button type="button" class={`${plate.button} ${styles.link}`} data-testid={testId ?? "book-link"} data-topic={topic} data-entry={BOOK_TOPICS[topic]} onClick={() => openBookTopic(topic)}>
      <QuestionGlyph />
      <span>{t("book.link")}</span>
    </button>
  );
}

/** Under a refusal that the book explains: where to press. A refusal takes no press itself. */
export function RefusalBookNote({ reasonKey }: { readonly reasonKey: string }) {
  if (!bookConnected.value || refusalBookTopic(reasonKey) === null) return null;
  const key = bookHotkey.value;
  return (
    <span class={styles.refusalNote} data-testid="refusal-book-note">
      {key === null ? t("book.refusal") : t("book.refusal.key", { key })}
    </span>
  );
}

/** A picture beside its own title says nothing more: it has no words for a screen reader. */
const NO_WORDS = "";

/** The words of a line of the book. */
const say = (line: BookLine): string => (line.count === undefined ? t(line.key, line.params) : tp(line.key, line.count));

function Picture({ entry }: { readonly entry: BookEntry }) {
  return (
    <span class={styles.picture} data-picture={entry.picture === null ? "sign" : entry.portrait === true ? "portrait" : "kit"}>
      {entry.picture === null ? (
        entry.buildingSigns?.[0] !== undefined ? <BuildingSign kind={entry.buildingSigns[0].kind} class={styles.buildingSign} /> : entry.sign === undefined ? <BookGlyph /> : <Sign sign={entry.sign} />
      ) : (
        <img
          src={entry.picture}
          alt={NO_WORDS}
          width={entry.portrait === true ? 96 : 64}
          height={entry.portrait === true ? 96 : 64}
          loading="lazy"
          // A picture that did not come leaves its frame; the entry reads without it.
          onError={(event) => {
            (event.currentTarget as HTMLImageElement).hidden = true;
          }}
        />
      )}
    </span>
  );
}

const titleOf = (sample: BookSample, id: string): string | null => {
  for (const section of sample.sections) {
    const entry = section.entries.find((candidate) => candidate.id === id);
    if (entry !== undefined) return t(entry.titleKey);
  }
  return null;
};

const Words = ({ line }: { readonly line: BookLine }) => (
  <p class={styles.words} data-value="line">
    {say(line)}
  </p>
);

function Entry({ sample, entry, lit }: { readonly sample: BookSample; readonly entry: BookEntry; readonly lit: boolean }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    if (lit) ref.current?.scrollIntoView?.({ block: "start" });
  }, [lit, entry.id]);
  // A portrait is taller than a title: what the person does stands beside it.
  const beside = entry.portrait === true && entry.picture !== null ? 1 : 0;
  return (
    <article ref={ref} class={styles.entry} data-testid="book-entry" data-entry={entry.id} data-lit={lit ? "yes" : "no"}>
      <header class={styles.entryHead}>
        <Picture entry={entry} />
        <div class={styles.entryName}>
          <h4 class={styles.entryTitle}>{t(entry.titleKey)}</h4>
          {entry.lines.slice(0, beside).map((line) => <Words key={line.key} line={line} />)}
        </div>
      </header>
      {entry.lines.slice(beside).map((line) => <Words key={line.key} line={line} />)}
      {entry.buildingSigns === undefined ? null : (
        <ul class={styles.signRows} data-testid="book-signs">
          {entry.buildingSigns.map(({ kind, line }) => (
            <li key={kind} class={styles.signRow} data-kind={kind}>
              <BuildingSign kind={kind} class={styles.buildingSign} />
              <Words line={line} />
            </li>
          ))}
        </ul>
      )}
      {entry.now === undefined || peopleLines.value.length === 0 ? null : (
        <div class={styles.now} data-testid="book-now">
          <h5 class={styles.nowTitle}>{t("book.now")}</h5>
          {peopleLines.value.map((words) => <p key={words} class={styles.words}>{words}</p>)}
        </div>
      )}
      {entry.figures.length === 0 ? null : (
        <dl class={styles.figures}>
          {entry.figures.map((figure) => (
            <div key={`${t(figure.labelKey, figure.labelParams)}/${figure.value.key}`} class={styles.figure} data-testid="book-figure" data-figure={figure.labelKey}>
              <dt>{t(figure.labelKey, figure.labelParams)}</dt>
              <dd>{say(figure.value)}</dd>
            </div>
          ))}
        </dl>
      )}
      {entry.see.length === 0 ? null : (
        <p class={styles.see}>
          <span>{t("book.see")}</span>
          {entry.see.map((id) => {
            const title = titleOf(sample, id);
            return title === null ? null : (
              <button key={id} type="button" class={`${plate.button} ${styles.seeLink}`} data-testid="book-see" data-entry={id} onClick={() => openBook(id)}>
                {title}
              </button>
            );
          })}
        </p>
      )}
    </article>
  );
}

/** The words of an entry as one lower-case line: what the filter looks through. */
function entryWords(entry: BookEntry): string {
  return [t(entry.titleKey), ...entry.lines.map(say), ...(entry.buildingSigns ?? []).map((sign) => say(sign.line)), ...entry.figures.map((figure) => `${t(figure.labelKey, figure.labelParams)} ${say(figure.value)}`)]
    .join(" ")
    .toLocaleLowerCase();
}

function Contents({ sample, current }: { readonly sample: BookSample; readonly current: string | null }) {
  return (
    <nav class={styles.contents} data-testid="book-contents" aria-label={t("book.contents")} data-scrolls="yes">
      <ul class={styles.sections}>
        {sample.sections.map((section) => (
          <li key={section.id}>
            <button
              type="button"
              class={`${plate.button} ${styles.sectionRow}`}
              data-testid="book-section"
              data-section={section.id}
              aria-current={section.id === current ? "true" : undefined}
              onClick={() => showBookPlace({ section: section.id, entry: null })}
            >
              <span class={styles.sectionName}>{t(section.titleKey)}</span>
              <span class={styles.sectionNote}>{t(section.noteKey)}</span>
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function SectionPage({ sample, section, entry }: { readonly sample: BookSample; readonly section: BookSection; readonly entry: string | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (entry === null && ref.current !== null) ref.current.scrollTop = 0;
  }, [section.id, entry]);
  return (
    <div ref={ref} class={styles.page} data-testid="book-page" data-section={section.id} data-scrolls="yes">
      <h3 class={styles.pageTitle}>{t(section.titleKey)}</h3>
      {section.entries.map((candidate) => (
        <Entry key={candidate.id} sample={sample} entry={candidate} lit={candidate.id === entry} />
      ))}
    </div>
  );
}

function FoundPage({ sample, words }: { readonly sample: BookSample; readonly words: string }) {
  const wanted = words.trim().toLocaleLowerCase();
  const found = sample.sections.flatMap((section) => section.entries.filter((entry) => entryWords(entry).includes(wanted)));
  return (
    <div class={styles.page} data-testid="book-page" data-section="found" data-found={found.length} data-scrolls="yes">
      <h3 class={styles.pageTitle}>{t("book.found")}</h3>
      {found.length === 0 ? <p class={styles.words}>{t("book.found.none")}</p> : found.map((entry) => <Entry key={entry.id} sample={sample} entry={entry} lit={false} />)}
    </div>
  );
}

/** The first page in a wide window: every section with the names of its entries. */
function Overview({ sample }: { readonly sample: BookSample }) {
  return (
    <div class={styles.page} data-testid="book-page" data-section="contents" data-scrolls="yes">
      <h3 class={styles.pageTitle}>{t("book.contents")}</h3>
      <p class={styles.words}>{t("book.intro")}</p>
      <ul class={styles.overview}>
        {sample.sections.map((section) => (
          <li key={section.id} class={styles.overviewSection}>
            <h4 class={styles.overviewTitle}>{t(section.titleKey)}</h4>
            <ul class={styles.overviewEntries}>
              {section.entries.map((entry) => (
                <li key={entry.id}>
                  <button type="button" class={`${plate.button} ${styles.seeLink}`} data-testid="book-contents-entry" data-entry={entry.id} onClick={() => openBook(entry.id)}>
                    {t(entry.titleKey)}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RefBook() {
  const sample = bookSample.value;
  const code = bookHotkeyCode.value;
  // The key that opened the book closes it. The game's keys rest under a dialog, so the book hears this one itself.
  // It listens all the time and asks at each press whether the book is open: an effect runs after the next frame,
  // so a listener that came and went with the book would be late by a frame, and a slow frame would lose a press.
  useEffect(() => {
    if (code === null) return undefined;
    const onKey = (event: KeyboardEvent): void => {
      if (bookSample.peek() === null) return;
      if (event.code !== code || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      // In the search field the key is a letter.
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      event.stopPropagation();
      closeBook();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [code]);
  if (sample === null) return null;
  const place = bookPlace.value;
  const words = bookFilter.value;
  const searching = words.trim() !== "";
  const section = sample.sections.find((candidate) => candidate.id === place.section) ?? null;
  const tall = windowClass.value === "tall";
  // A tall window shows one page at a time: the contents, or what was chosen from them.
  const leaf = searching || section !== null;
  return (
    <div
      class={styles.scrim}
      data-testid="book-scrim"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) closeBook();
      }}
    >
      <section class={`${plate.plate} ${styles.sheet}`} role="dialog" aria-modal="true" aria-label={t("book.title")} data-testid="ref-book" data-page={leaf ? "leaf" : "contents"} data-section={searching ? "found" : (section?.id ?? "contents")} data-entry={place.entry ?? ""}>
        <header class={styles.header}>
          {tall && leaf ? (
            <button type="button" class={`${plate.button} ${styles.back}`} data-testid="book-back" onClick={() => showBookPlace({ section: null, entry: null })}>
              {t("book.back")}
            </button>
          ) : (
            <h2 class={styles.title}>
              <BookGlyph />
              <span>{t("book.title")}</span>
            </h2>
          )}
          <input
            class={styles.filter}
            type="search"
            data-testid="book-filter"
            value={words}
            placeholder={t("book.filter")}
            aria-label={t("book.filter")}
            // The page gives every key to the game; the words typed here are the field's own.
            // Escape first empties the field, then closes the book (the game's Escape does not reach a text field).
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key !== "Escape") return;
              event.preventDefault();
              if (words !== "") setBookFilter("");
              else closeBook();
            }}
            onInput={(event) => setBookFilter((event.currentTarget as HTMLInputElement).value)}
          />
          <button type="button" class={`${plate.button} ${styles.close}`} data-testid="book-close" aria-label={t("book.close")} title={t("book.close")} onClick={closeBook}>
            <CloseGlyph />
          </button>
        </header>
        <div class={styles.body}>
          {tall && leaf ? null : <Contents sample={sample} current={searching ? null : (section?.id ?? null)} />}
          {searching ? <FoundPage sample={sample} words={words} /> : section !== null ? <SectionPage sample={sample} section={section} entry={place.entry} /> : tall ? null : <Overview sample={sample} />}
        </div>
      </section>
    </div>
  );
}
