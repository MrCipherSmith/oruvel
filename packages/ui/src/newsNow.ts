// The news on the screen as it stands now: who has the one place of a tall window (D_upright_one_line,
// the rules of `oneLine.ts` joined to what the interface knows), and what makes the time of the
// Herald's card stand still in any window (D_messages_into_the_bell).

import { computed, effect, signal } from "@preact/signals";

import { menuPage } from "./gameMenu";
import { herald, holdHeraldCard, letter, logOpen, openedCard, question, townLetter } from "./guidance";
import { guests } from "./guests";
import { overview } from "./overview";
import { newsPlace, worthALine, type NewsPlace } from "./oneLine";
import { bookOpen } from "./refbook";
import { valleyMapOpen } from "./valleyMap";
import { shopOpen } from "./shop";
import * as store from "./store";
import { councilShown } from "./town";
import { voice } from "./voice";
import { windowClass } from "./windowClass";

/** A sheet lies over the lower part of the window: a panel, the town's sheet, the bar of a good's way, or the log. */
export const sheetOpen = computed(() => logOpen.value || store.inspector.value !== null || councilShown.value !== null || (overview.value?.chain ?? null) !== null);

/** The player is building or reads a panel: only a danger may speak up. */
export const handsBusy = computed(() => store.tool.value !== null || store.openCategory.value !== null || sheetOpen.value);

export const newsNow = computed<NewsPlace>(() => {
  const { card } = herald.value;
  return newsPlace({ card, opened: card !== null && openedCard.value === card.id, speaking: (voice.value?.strip ?? null) !== null, busy: handsBusy.value });
});

/** A tall window whose place for news is taken, or whose player is building: what can wait, waits. */
export const newsWaits = computed(() => windowClass.value === "tall" && (handsBusy.value || newsNow.value.kind !== "none"));

/**
 * A full or a low window has a card on the map. The open tray of a low window leaves no row to read a card in: only
 * a danger stands then, over the tray, and the rest goes to the bell in its time.
 */
export const cardStands = computed(() => {
  const { card } = herald.value;
  if (card === null || windowClass.value === "tall" || logOpen.value) return false;
  return windowClass.value !== "low" || store.openCategory.value === null || card.pressing === true;
});

/** What is on the card at this moment: a mouse that moved there, the focus of the keyboard, a finger that rests. */
export const cardTouch = signal({ pointer: false, focus: false, finger: false });
export const NO_TOUCH = { pointer: false, focus: false, finger: false } as const;

const pageHidden = signal(false);

/** A window lies over the game: nobody can read a card under it. */
const covered = computed(() =>
  store.confirm.value !== null || store.victory.value !== null || menuPage.value !== "closed" || bookOpen() || valleyMapOpen() || letter.value?.open === true || (townLetter.value ?? null) !== null ||
  question.value?.open === true || shopOpen.value || guests.value?.open === true);

/**
 * Whether the time of the card stands still. A pointer that builds at the corner does not hold it: the card
 * would then lie over the very place for as long as the player works there. In a tall window a card also waits until
 * the voice has given up the place.
 */
export const cardHeld = computed(() => {
  const { card } = herald.value;
  if (card === null) return false;
  const { pointer, focus, finger } = cardTouch.value;
  return focus || finger || (pointer && store.tool.value === null) || covered.value || pageHidden.value ||
    (windowClass.value === "tall" && newsNow.value.kind === "voice" && worthALine(card));
});

/** Tells the shell when the card is held and when it is let go. Returns "stop". */
export function watchCardHold(page: Document): () => void {
  const look = (): void => {
    pageHidden.value = page.visibilityState === "hidden";
  };
  look();
  page.addEventListener("visibilitychange", look);
  const stop = effect(() => holdHeraldCard(cardHeld.value));
  return () => {
    stop();
    page.removeEventListener("visibilitychange", look);
  };
}
