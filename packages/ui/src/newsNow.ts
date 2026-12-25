// The one place for news of a tall window, as it stands now (D_upright_one_line): the rules of
// `oneLine.ts` joined to what the interface knows.

import { computed } from "@preact/signals";

import { herald, logOpen } from "./guidance";
import { overview } from "./overview";
import { newsPlace, type NewsPlace } from "./oneLine";
import * as store from "./store";
import { councilShown } from "./town";
import { voice } from "./voice";
import { windowClass } from "./windowClass";

/** A sheet lies over the lower part of the window: a panel, the town's sheet, the bar of a good's way, or the log. */
export const sheetOpen = computed(() => logOpen.value || store.inspector.value !== null || councilShown.value !== null || (overview.value?.chain ?? null) !== null);

/** The player is building or reads a panel: only a danger may speak up. */
export const handsBusy = computed(() => store.tool.value !== null || store.openCategory.value !== null || sheetOpen.value);

export const newsNow = computed<NewsPlace>(() =>
  newsPlace({ cards: herald.value.cards, speaking: (voice.value?.strip ?? null) !== null, busy: handsBusy.value }));

/** A tall window whose place for news is taken, or whose player is building: what can wait, waits. */
export const newsWaits = computed(() => windowClass.value === "tall" && (handsBusy.value || newsNow.value.kind !== "none"));
