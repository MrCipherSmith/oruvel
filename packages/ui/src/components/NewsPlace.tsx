// The one place for news of a tall window (D_upright_one_line), at the lower end of the map's
// row, in reach of the thumb. It holds one of three things, or nothing (oneLine.ts says which):
//
//  - a line: a warning in at most two lines of text, with the number of further ones. A press
//    opens its card; the cross puts it away into the log.
//  - a card: that warning in full, with its advice, "show me" and "how it works".
//  - the words of the voice, at most two lines; a press shows them whole.
//
// Other news is not here, the Bell counts it; only a caravan that waits in the town, or is told of for the first time, may have the line. While the player builds or reads a
// panel only a danger that cannot wait comes.

import { useEffect, useState } from "preact/hooks";

import { dismissHeraldCard, herald, noteHeraldLine, openHeraldCard, type HeraldLine } from "../guidance";
import { CHIP_KEYS, linesOf } from "../heraldChips";
import { newsNow } from "../newsNow";
import { t } from "../text/runtime";
import { dismissVoiceLine, voice, type VoiceLineSnapshot } from "../voice";
import { CloseGlyph } from "./glyphs";
import { Card, SeverityGlyph, heraldText, spoken } from "./Herald";
import cards from "./Herald.module.css";
import styles from "./NewsPlace.module.css";
import plate from "./plate.module.css";
import { SpeakerGlyph } from "./Voice";

/** The words of the line: the short ones of a trouble that lasts, else its sentence. */
function lineWords(line: HeraldLine): string {
  const short = CHIP_KEYS[line.textKey];
  return short === undefined ? heraldText(line) : t(short, { ...line.textParams, count: line.count });
}

function NewsLine({ line, more }: { readonly line: HeraldLine; readonly more: number }) {
  const further = more > 0 ? t("herald.chips.more", { count: more }) : null;
  return (
    <div class={`${plate.plate} ${styles.line}`} data-testid="news-line" data-topic={line.topic} data-severity={line.severity} data-pressing={line.pressing === true ? "yes" : "no"} data-more={more}>
      <button
        type="button" class={`${plate.button} ${styles.words}`} data-testid="news-open"
        aria-label={[t("herald.chip.open", { text: spoken(line) }), ...(further === null ? [] : [further])].join(" ")} onClick={() => openHeraldCard(line.id)}
      >
        <SeverityGlyph severity={line.severity} />
        <span class={styles.text} data-value="text">{lineWords(line)}</span>
        {further === null ? null : <span class={styles.more} data-value="more">{further}</span>}
      </button>
      <button
        type="button" class={`${plate.button} ${styles.away}`} data-testid="news-dismiss" aria-label={t("herald.card.dismiss")} title={t("herald.card.dismiss")}
        onClick={() => {
          linesOf(line).forEach(noteHeraldLine);
          dismissHeraldCard(line.id);
        }}
      >
        <CloseGlyph />
      </button>
    </div>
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
  const card = place.kind === "card" ? place.line : null;
  const log = herald.value.log;
  // Heard with its words on the screen: no news any more. A card notes the line it shows itself.
  useEffect(() => {
    const words = said === null ? undefined : log.find((line) => line.said === true && line.textKey === said.textKey);
    if (words !== undefined) noteHeraldLine(words);
  }, [said, log]);
  if (place.kind === "line") return <NewsLine key={place.line.id} line={place.line} more={place.more} />;
  if (said !== null) return <VoiceWords key={said.id} line={said} />;
  return card === null ? null : (
    <ul class={`${cards.cards} ${styles.card}`} data-testid="herald-cards" aria-label={t("herald.cards")}>
      <Card key={card.subject ?? card.id} line={card} alone />
    </ul>
  );
}
