// The Council's question of the year (D_council_question): its letter, and the one small place
// it has on the screen while it runs.
//
// THE LETTER says what is asked, by when, what it brings, how much the town has now, and that
// declining costs nothing: first in Tavela's words, then as three or four figures, each a sign
// and a number in one tray. Two seals of one weight answer it. It opens when the player asks for it (at the
// tile, or at the Herald's card), never by itself; put aside, it waits at the tile.
//
// THE TILE is a sign, "so much of so much" and the days that are left. Before the answer it is a
// tied sheet and the days left to answer. Pressed, it opens the letter, or, once the question
// was taken on, says the same in words under itself. It stands in the arrangement of the
// panels (App.tsx), not over them: what is beside it moves aside.

import type { QuestionKind } from "@rc/sim-core";
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";

import { answerQuestion } from "../actions";
import { guide, letter, pressQuestion, question, questionWords, setQuestionOpen, townLetter, type QuestionSample } from "../guidance";
import * as store from "../store";
import { num, t, tp } from "../text/runtime";
import { tallWindow, windowClass } from "../windowClass";
import { CategoryGlyph, CheckGlyph, CloseGlyph, PersonGlyph, RingsGlyph, WarnGlyph } from "./glyphs";
import { AskedGlyph, BowlGlyph, TimeLeftGlyph } from "./guidanceGlyphs";
import { Cord } from "./Cord";
import frame from "./MissionLetter.module.css";
import plate from "./plate.module.css";
import styles from "./Question.module.css";
import { BookLink } from "./RefBook";

/** One sign per kind of question the core knows; a new kind without a sign does not compile. */
const SIGNS: Readonly<Record<QuestionKind, () => ComponentChildren>> = {
  stock: () => <CategoryGlyph category="stores_trade" />,
  fed: BowlGlyph,
  watered: () => <CategoryGlyph category="water_food" />,
  growth: PersonGlyph,
  calm: () => <CategoryGlyph category="care" />,
};

/** The picture says nothing to a screen reader: the words stand beside it. */
const NO_WORDS = "";

function KindSign({ sample }: { readonly sample: QuestionSample }) {
  const { kind, picture } = sample;
  // A picture that does not come gives way to the sign.
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [picture]);
  const Sign = SIGNS[kind];
  return (
    <span class={styles.sign} data-icon={picture === null || failed ? kind : "picture"} aria-hidden="true">
      {picture === null || failed ? <Sign /> : <img class={styles.picture} src={picture} alt={NO_WORDS} draggable={false} onError={() => setFailed(true)} />}
    </span>
  );
}

const daysOf = (count: number) => ({ key: "guide.span.days", count });
/** The grain is there, but too many have no food at home: like this it does not count. */
const hungry = (sample: QuestionSample): boolean => sample.fed !== null && sample.current >= sample.target && sample.fed.percent < sample.fed.needed;
/** "Barley in the granaries: 37 now, 160 asked". */
const factOf = (sample: QuestionSample): string =>
  t("question.fact.now", { what: t(sample.whatKey, sample.whatParams), value: sample.current, target: sample.target });

/** So much of so much. */
function Amount({ sample }: { readonly sample: QuestionSample }) {
  return (
    <span class={styles.amount}>
      <span class={styles.value}>{num(sample.current)}</span>
      <span class={styles.target}>{t("ui.goals.target", { target: sample.target })}</span>
    </span>
  );
}

/** What the tile says when it is pressed: the same facts in words, and what still stands in the way. */
function Words({ sample }: { readonly sample: QuestionSample }) {
  return (
    <div class={`${plate.plate} ${styles.words}`} role="status" data-testid="question-words">
      <p class={styles.title}>{t("question.title")}</p>
      <p>{factOf(sample)}</p>
      {sample.fed === null ? null : <p>{t("question.fact.fed", { value: sample.fed.percent, target: sample.fed.needed })}</p>}
      <p>{t(sample.whenKey, { month: { key: sample.monthKey } })}</p>
      <p>{t("question.fact.days", { days: daysOf(sample.daysLeft) })}</p>
      <p>{t("question.fact.rings", { amount: sample.rings })}</p>
      {hungry(sample) ? <p class={styles.warn}>{t("question.hungry")}</p> : sample.holds ? <p class={styles.holds}>{t("question.holds")}</p> : null}
      <BookLink topic="question" testId="question-book" />
    </div>
  );
}

export function QuestionTile() {
  const sample = question.value;
  if (sample === null || sample.open) return null;
  // In a tall window the guide's line, when it is called, lies over this place: one of the two at a time.
  if (tallWindow() && guide.value !== null && !guide.value.dismissed) return null;
  const { taken } = sample;
  // With a tool in hand a tall window is for building: the question waits. Its 48 days are long, and it is back when the tool is put away.
  if (windowClass.value === "tall" && store.tool.value !== null) return null;
  const label = taken
    ? t("question.tile.taken", { fact: factOf(sample), left: t("question.fact.days", { days: daysOf(sample.daysLeft) }) })
    : t("question.tile.asked", { days: daysOf(sample.daysToAnswer) });
  return (
    <div class={styles.place} data-testid="question">
      <button
        type="button" class={`${plate.plate} ${plate.button} ${styles.tile}`} data-testid="question-tile" data-state={taken ? "taken" : "asked"} data-kind={sample.kind}
        data-holds={taken && sample.holds ? "yes" : "no"} title={label} aria-label={label} aria-expanded={taken ? questionWords.value : undefined} onClick={pressQuestion}
      >
        {taken ? (
          <>
            <span class={styles.part}>
              <span class={styles.marked}>
                <KindSign sample={sample} />
                {hungry(sample) ? <span class={styles.trouble}><WarnGlyph /></span> : sample.holds ? <span class={styles.check}><CheckGlyph /></span> : null}
              </span>
              <Amount sample={sample} />
            </span>
            <span class={styles.part}>
              <TimeLeftGlyph />
              <span class={styles.value}>{num(sample.daysLeft)}</span>
            </span>
          </>
        ) : (
          <span class={styles.part}>
            <span class={styles.asked}>
              <AskedGlyph />
            </span>
            <TimeLeftGlyph />
            <span class={styles.value}>{num(sample.daysToAnswer)}</span>
          </span>
        )}
      </button>
      {taken && questionWords.value ? <Words sample={sample} /> : null}
    </div>
  );
}

/** One figure of the letter: a sign, a number, and a word or two under it. */
function Fact({ id, sign, words, cord, children }: { readonly cord?: ComponentChildren; readonly id: string; readonly sign: ComponentChildren; readonly words: string; readonly children: ComponentChildren }) {
  return (
    <li class={styles.fact} data-fact={id}>
      <span class={styles.factNumber}>
        <span class={styles.factSign}>{sign}</span>
        {children}
      </span>
      {cord ?? null}
      <span class={styles.caption}>{words}</span>
    </li>
  );
}

export function QuestionLetter() {
  const sample = question.value;
  // One letter at a time: the Council's first letter and the herald's come before it.
  const open = sample?.open === true && letter.value?.open !== true && townLetter.value === null;
  const sheet = useRef<HTMLElement>(null);
  useEffect(() => {
    // The letter itself, not one of its two answers: no key press can answer by accident.
    if (open) sheet.current?.focus({ preventScroll: true });
  }, [open]);
  if (sample === null || !open) return null;
  const month = { month: { key: sample.monthKey } };
  return (
    <div class={frame.place}>
      <section ref={sheet} tabIndex={-1} class={`${plate.plate} ${plate.linen} ${frame.letter} ${styles.letter}`} data-testid="question-letter" data-kind={sample.kind} role="dialog" aria-label={t("question.title")}>
        <header class={frame.header}>
          <p class={frame.kicker}>{t("guide.letter.title")}</p>
          <h2 class={frame.title}>{t("question.title")}</h2>
          <button type="button" class={`${plate.button} ${plate.cross} ${frame.close}`} data-testid="question-later" aria-label={t("question.later")} title={t("question.later")} onClick={() => setQuestionOpen(false)}>
            <CloseGlyph />
          </button>
        </header>
        <div class={`${frame.read} ${styles.read}`}>
          <p class={frame.body} data-value="body">
            {t(sample.bodyKey, month)}
          </p>
          <div class={styles.figures}>
            <p class={styles.what} data-value="what">
              {t(sample.whatKey, sample.whatParams)}
            </p>
            <ul class={styles.facts}>
              <Fact id="now" sign={<KindSign sample={sample} />} words={t("question.cell.now")} cord={<Cord share={sample.target === 0 ? 0 : Math.round((sample.current * 100) / sample.target)} tone={hungry(sample) ? "lacks" : sample.holds ? "met" : "plain"} />}>
                <Amount sample={sample} />
              </Fact>
              {sample.fed === null ? null : (
                <Fact id="fed" sign={<BowlGlyph />} words={t("question.cell.fed")}>
                  {t("question.percent", { value: sample.fed.percent, target: sample.fed.needed })}
                </Fact>
              )}
              <Fact id="days" sign={<TimeLeftGlyph />} words={t("question.cell.days")}>
                {tp("guide.span.days", sample.daysLeft)}
              </Fact>
              <Fact id="rings" sign={<RingsGlyph />} words={t("question.cell.rings")}>
                {num(sample.rings, { signed: true })}
              </Fact>
            </ul>
            <p class={styles.when} data-value="when">
              {t(sample.whenKey, month)}
            </p>
            <p class={styles.free} data-value="free">
              {t("question.free", { days: daysOf(sample.daysToAnswer) })}
            </p>
          </div>
        </div>
        <div class={`${frame.foot} ${styles.answers}`}>
          <button type="button" class={`${plate.button} ${frame.begin} ${styles.answer}`} data-testid="question-decline" onClick={() => answerQuestion(false)}>
            {t("question.decline")}
          </button>
          <button type="button" class={`${plate.button} ${frame.begin} ${styles.answer}`} data-testid="question-take" onClick={() => answerQuestion(true)}>
            {t("question.take")}
          </button>
        </div>
      </section>
    </div>
  );
}
