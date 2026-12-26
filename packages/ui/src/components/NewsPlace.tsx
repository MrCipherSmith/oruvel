// The one place for news of a tall window (D_upright_one_line), at the lower end of the map's
// row, in reach of the thumb. It holds one of three things, or nothing (oneLine.ts says which):
//
//  - a line: the Herald's card in at most two lines of text, with the number of messages that came with it. A press
//    opens it in full; the cross puts it away into the log. It goes into the bell by itself like any card.
//  - a card: the same in full, with its advice, "show me" and "how it works".
//  - the words of the voice, at most two lines; a press shows them whole.
//
// Other news is not here, the bell counts it; only a caravan that waits in the town, or is told of for the first time, may have the line. While the player builds or reads a
// panel only what the town can be lost by comes.

import { useState } from "preact/hooks";

import { openHeraldCard, type HeraldLine } from "../guidance";
import { newsNow } from "../newsNow";
import { SHORT_KEYS } from "../oneLine";
import { t } from "../text/runtime";
import { dismissVoiceLine, voice, type VoiceLineSnapshot } from "../voice";
import { CloseGlyph } from "./glyphs";
import { Card, SeverityGlyph, closeCard, heraldText, spoken, useCard } from "./Herald";
import styles from "./NewsPlace.module.css";
import plate from "./plate.module.css";
import { SpeakerGlyph } from "./Voice";

/** The words of the line: the short ones of a trouble that lasts, else its sentence. */
function lineWords(line: HeraldLine): string {
  const short = SHORT_KEYS[line.textKey];
  return short === undefined ? heraldText(line) : t(short, { ...line.textParams, count: line.count });
}

function NewsLine({ line }: { readonly line: HeraldLine }) {
  const box = useCard(line);
  const more = line.more ?? 0;
  const further = line.over === true ? t("herald.line.over") : more > 0 ? t("herald.card.more", { count: more }) : null;
  return (
    <section
      ref={box} class={`${plate.plate} ${styles.line}`} data-testid="news-line" data-line={line.id} data-topic={line.topic} data-severity={line.severity} data-pressing={line.pressing === true ? "yes" : "no"}
      data-over={line.over === true ? "yes" : "no"} data-more={more} aria-label={t(`herald.severity.${line.severity}`)}
    >
      <button
        type="button" class={`${plate.button} ${styles.words}`} data-testid="news-open"
        aria-label={[t("herald.line.open", { text: spoken(line) }), ...(further === null ? [] : [further])].join(" ")} onClick={() => openHeraldCard(line.id)}
      >
        <SeverityGlyph severity={line.severity} />
        <span class={styles.text} data-value="text">{lineWords(line)}</span>
        {further === null ? null : <span class={styles.more} data-value="more">{further}</span>}
      </button>
      <button type="button" class={`${plate.button} ${styles.away}`} data-testid="news-dismiss" aria-label={t("herald.card.dismiss")} title={t("herald.card.dismiss")} onClick={() => closeCard(line.id, box.current)}>
        <CloseGlyph />
      </button>
    </section>
  );
}

function VoiceWords({ line }: { readonly line: VoiceLineSnapshot }) {
  const [whole, setWhole] = useState(false);
  return (
    <div class={`${plate.plate} ${styles.line}`} data-testid="voice-strip" data-line={line.id} data-spoken={line.spoken ? "yes" : "no"} data-whole={whole ? "yes" : "no"} role="status" aria-label={t("voice.strip.label")}>
      <button type="button" class={`${plate.button} ${styles.words}`} data-testid="voice-whole" aria-expanded={whole} onClick={() => setWhole(!whole)}>
        <span class={styles.mark} role="img" aria-label={t("voice.speaker")} title={t("voice.speaker")}>
          <SpeakerGlyph />
        </span>
        <span class={`${styles.text} ${styles.said}`} data-value="words">{t(line.textKey)}</span>
      </button>
      <button type="button" class={`${plate.button} ${styles.away}`} data-testid="voice-dismiss" aria-label={t("voice.strip.dismiss")} title={t("voice.strip.dismiss")} onClick={() => dismissVoiceLine(line.id)}>
        <CloseGlyph />
      </button>
    </div>
  );
}

export function NewsPlace() {
  const place = newsNow.value;
  const said = place.kind === "voice" ? (voice.value?.strip ?? null) : null;
  return (
    <div class={styles.place} data-herald-place="yes">
      {place.kind === "line" ? <NewsLine key={place.line.id} line={place.line} /> : null}
      {place.kind === "card" ? <Card key={`${String(place.line.id)}.whole`} line={place.line} alone /> : null}
      {said === null ? null : <VoiceWords key={said.id} line={said} />}
    </div>
  );
}
