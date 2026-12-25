// The end of a lost town on the page (decision D_town_lost): the last evening over the map,
// then the last screen over the picture of the bank. The simulation has said that the town is
// lost; nothing here decides that. The town's saves are left as they are: "start again" founds
// a new city in a folder of its own, and the title has the list of all of them (FR-SAVE-01).
//
// A town that was lost before (its save was opened again) comes to the last screen at once,
// and so does every town when the player asked the system for less movement.

import type { ContentDb, TextKey } from "@rc/content";
import { RUIN_RUBBLE, type SimView } from "@rc/sim-core";
import { mountLostTown, mountTitlePicture, playLastEvening, type Language, type TitlePictureOptions } from "@rc/ui";

import type { StartIntent } from "../saves/startPlan";
import { storyOf } from "./story";

/** Lamps lit on the last evening: about as many as are told apart when they go out one by one in four seconds. */
export const EVENING_LAMPS = 12;
/** Seconds in which the view goes over to the middle of the houses. */
const VIEW_SECONDS = 6;
/** Milliseconds in which the picture of the bank comes in under the shade. */
const BANK_MS = 1100;

export type EndingState = "none" | "evening" | "screen";

export interface TownEndingOptions {
  readonly view: SimView;
  readonly content: ContentDb;
  readonly townKey: TextKey;
  /** The mission of the town: "start again" begins the same one. */
  readonly missionId: string;
  readonly language: () => Language;
  /** The interface's root, and the place of the title's picture under it. */
  readonly root: HTMLElement;
  readonly pictureHost: HTMLElement;
  readonly pictureAsked: TitlePictureOptions["asked"];
  readonly lessMovement: () => boolean;
  /** Client pixel of the middle of a tile. */
  tileToClient(x: number, y: number): { readonly x: number; readonly y: number };
  readonly camera: { at(): { readonly x: number; readonly y: number }; moveTo(x: number, y: number): void; stepBack(): void };
  /** Takes the running game's interface away, stops its clock and writes the town once more. Resolves when it is written. */
  close(): Promise<unknown>;
  /** The map is not seen any more. */
  covered(): void;
  leave(intent: StartIntent): boolean;
}

export interface TownEnding {
  readonly state: EndingState;
  /** `played` false: straight to the last screen. A second call does nothing. */
  begin(played: boolean): Promise<void>;
}

export interface House {
  readonly x: number;
  readonly y: number;
}

/** The houses that still stand, those with people first and then those nearest to their middle, in the order their lamps go out: the last lamp burns where somebody lived to the end. */
export function lampHouses(view: SimView, content: ContentDb, most = EVENING_LAMPS): { readonly houses: readonly House[]; readonly middle: House | null } {
  const b = view.buildings;
  const standing: (House & { readonly empty: number })[] = [];
  for (let slot = 0; slot < b.slots; slot++) {
    if (b.alive[slot] !== 1 || b.ruin[slot] === RUIN_RUBBLE || content.buildings[b.kind[slot] ?? -1]?.role !== "house") continue;
    standing.push({ x: b.x[slot] ?? 0, y: b.y[slot] ?? 0, empty: (b.residents[slot] ?? 0) > 0 ? 0 : 1 });
  }
  if (standing.length === 0) return { houses: [], middle: null };
  const middle = { x: standing.reduce((sum, at) => sum + at.x, 0) / standing.length, y: standing.reduce((sum, at) => sum + at.y, 0) / standing.length };
  const off = (at: House): number => Math.hypot(at.x - middle.x, at.y - middle.y);
  const near = standing.sort((a, c) => a.empty - c.empty || off(a) - off(c) || a.y - c.y || a.x - c.x).slice(0, most);
  return { houses: near.reverse().map(({ x, y }) => ({ x, y })), middle };
}

export function createTownEnding(options: TownEndingOptions): TownEnding {
  const { view, content, root, pictureHost } = options;
  let state: EndingState = "none";

  const showBank = (fade: boolean): void => {
    mountTitlePicture(pictureHost, { kitUrl: new URL("kit/", document.baseURI).href, asked: options.pictureAsked ?? null, hour: "leftEvening" });
    if (fade) pictureHost.animate([{ opacity: 0 }, { opacity: 1 }], { duration: BANK_MS, easing: "ease-in-out" });
  };

  const evening = async (): Promise<void> => {
    const { houses, middle } = lampHouses(view, content);
    const from = options.camera.at();
    options.camera.stepBack();
    await playLastEvening(root, {
      lamps: houses.length,
      lampAt(index) {
        const house = houses[index];
        return house === undefined ? null : options.tileToClient(house.x, house.y);
      },
      onFrame(seconds) {
        const share = Math.min(1, seconds / VIEW_SECONDS);
        const eased = share * share * (3 - 2 * share);
        if (middle !== null) options.camera.moveTo(from.x + (middle.x - from.x) * eased, from.y + (middle.y - from.y) * eased);
      },
      onBank: () => showBank(true),
    }).over;
  };

  return {
    get state() {
      return state;
    },
    async begin(played) {
      if (state !== "none") return;
      const plays = played && !options.lessMovement();
      state = plays ? "evening" : "screen";
      const town = storyOf(view, content, options.townKey);
      const written = options.close().catch((error: unknown) => console.error(error));
      if (plays) await evening();
      else showBank(false);
      const leave = (intent: StartIntent): void => {
        // The way out waits for the town's last save, and opens the title when the page cannot keep the wish.
        void written.then(() => options.leave(intent) || options.leave({ kind: "title" }));
      };
      await mountLostTown(root, { town, language: options.language(), onAgain: () => leave({ kind: "new", mission: options.missionId }), onTitle: () => leave({ kind: "title" }) });
      state = "screen";
      options.covered();
    },
  };
}
