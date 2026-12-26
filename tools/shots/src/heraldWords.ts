// Finding a message of the Herald in a walk (D_messages_into_the_bell). A message is one card for a
// few seconds of the real clock and a line of the journal from then on; a busy machine may look too
// late for the card. A walk that wants to read or press a message takes it where it is.
import type { BrowserPage } from "./browser.js";

type AnyPage = Pick<BrowserPage, "evaluate" | "locator" | "mouse">;

const id = (name: string): string => `[data-testid="${name}"]`;
const sleep = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
const there = async (page: AnyPage, selector: string): Promise<boolean> => (await page.locator(selector).count()) > 0;

export const cardOf = (topic: string): string => `${id("herald-card")}[data-topic="${topic}"]`;
export const lineOf = (topic: string): string => `${id("herald-line")}[data-topic="${topic}"]`;

/** Rests the pointer on the card, or on the line of an upright phone, moved as a hand moves it: the card's time stands still until it goes away. */
export async function holdCard(page: AnyPage): Promise<boolean> {
  const at = (await page.evaluate(`(() => { const r = document.querySelector(':is(${id("herald-card")}, ${id("news-line")}) [data-value="text"]')?.getBoundingClientRect(); return r === undefined ? null : { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`)) as { x: number; y: number } | null;
  if (at === null) return false;
  for (const step of [0, 2, 4, 0]) await page.mouse.move(at.x + step, at.y);
  return there(page, `${id("herald-card")}, ${id("news-line")}`);
}

/** Opens the journal, if it is not open. */
export async function openJournal(page: AnyPage): Promise<void> {
  if (await there(page, id("herald-log"))) return;
  await page.locator(id("herald-bell")).click({ timeout: 15_000 });
  for (let i = 0; i < 40 && !(await there(page, id("herald-log"))); i++) await sleep(100);
}
export async function closeJournal(page: AnyPage): Promise<void> {
  if (await there(page, id("herald-log"))) await page.locator(id("herald-log-close")).click({ timeout: 15_000 });
  await sleep(200);
}

/**
 * Where the message of this topic can be read and pressed now: its card, held by the pointer, or its
 * newest line in the journal, which this opens. Null when the Herald has not said it within the wait.
 */
export async function messageOf(page: AnyPage, topic: string, waitMs = 30_000): Promise<string | null> {
  // A pointer left on another card would hold it for ever.
  if (!(await there(page, cardOf(topic))) && (await there(page, id("herald-card")))) await page.mouse.move(2, 2);
  for (const until = Date.now() + waitMs; ; ) {
    if ((await there(page, cardOf(topic))) && (await holdCard(page)) && (await there(page, cardOf(topic)))) return cardOf(topic);
    // The journal is looked into every few seconds only: while it is open no card comes.
    if ((await there(page, id("herald-bell"))) && !(await there(page, id("herald-card")))) {
      await openJournal(page);
      if (await there(page, lineOf(topic))) return `${lineOf(topic)} >> nth=0`;
      await closeJournal(page);
    }
    if (Date.now() > until) return null;
    for (let i = 0; i < 12 && !(await there(page, cardOf(topic))); i++) await sleep(250);
  }
}

/** The words of a message, on one line. */
export async function wordsOf(page: AnyPage, topic: string, waitMs?: number): Promise<string | null> {
  const place = await messageOf(page, topic, waitMs);
  return place === null ? null : (await page.locator(place).innerText({ timeout: 10_000 })).replace(/\s+/g, " ").trim();
}

export interface SeenCard {
  readonly topic: string;
  readonly severity: string;
  /** Milliseconds of the page's clock it was on the screen, and those of them it was held or the page did not draw. */
  readonly ms: number;
}

/** Starts writing down in the page which cards come and for how long they stand; with it the most plates seen at once. */
export const WATCH_CARDS = `(() => {
  const seen = []; let now = null; let most = 0;
  const look = () => {
    const cards = [...document.querySelectorAll('${id("herald-card")}, ${id("news-line")}')];
    most = Math.max(most, cards.length);
    const at = performance.now(); const card = cards[0];
    const key = card === undefined ? null : card.dataset.topic + "/" + card.dataset.line;
    if (now !== null && now.key !== key) { seen.push({ topic: now.topic, severity: now.severity, ms: Math.round(at - now.since) }); now = null; }
    if (card !== undefined && now === null) now = { key, topic: card.dataset.topic, severity: card.dataset.severity, since: at };
    requestAnimationFrame(look);
  };
  look();
  window.__cards = () => ({ seen, most, now: now?.topic ?? null });
})()`;
