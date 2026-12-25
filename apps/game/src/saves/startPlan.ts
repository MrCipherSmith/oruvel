// What a page start opens: the title, the newest save, a new city or one named save.
//
// Two things decide it. The first is an intent, which the running game leaves behind just
// before it reloads the page ("load this save", "back to the title"): replacing a running
// city is done by starting the page again on the save that was chosen, so the new city is
// built by the same code as any other, with nothing left of the old one. The intent lives in
// the tab's session storage and is taken out as it is read, so it acts once.
//
// The second is the address. A player's address has no parameters and gets the title. The
// addresses the browser checks and the playtest runner use skip it and act as they did
// before there was a title, because they describe a session completely:
//
//   new=1     a new city in the fixed folder of the mission, whatever saves there are;
//             with mission=<id> of that mission, without it of the first
//   debug=1   the newest save, or a new city when there is none
//   title=1   the title all the same (with debug=1: the title and the debug handle)
//   title=0   no title, like debug=1 without the handle
//
// An intent wins over the address: a save loaded from the menu of a page opened with
// `?new=1` is that save, not another new city.

import { FIRST_MISSION, knownMission } from "../campaign";

export type StartIntent =
  | { readonly kind: "title" }
  | { readonly kind: "continue" }
  /** `mission`: the first when it is left out. */
  | { readonly kind: "new"; readonly mission?: string }
  | { readonly kind: "load"; readonly slotId: string };

export type StartPlan =
  | { readonly kind: "title" }
  /** The newest save that loads. With none: a new city in the mission's fixed folder (the address), or the title (an intent). */
  | { readonly kind: "continue"; readonly otherwise: "newCity" | "title" }
  /** `fixedFolder`: the mission's own folder (the address `new=1`), not the next free one. */
  | { readonly kind: "new"; readonly fixedFolder: boolean; readonly mission: string }
  | { readonly kind: "load"; readonly slotId: string };

export const INTENT_KEY = "silt-and-sun.start";

/** The part of `sessionStorage` used here. */
export interface IntentStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** An intent from what was stored, or null for anything else: the store is not trusted. */
export function parseIntent(text: string | null): StartIntent | null {
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { kind, slotId, mission } = value as Record<string, unknown>;
  if (kind === "title" || kind === "continue") return { kind };
  if (kind === "new") {
    if (mission === undefined) return { kind };
    const known = knownMission(mission);
    return known === null ? null : { kind, mission: known };
  }
  if (kind === "load" && typeof slotId === "string" && slotId.length > 0 && slotId.length <= 120) return { kind, slotId };
  return null;
}

/** Reads the intent and takes it out, so that a later reload by hand starts as the address says. */
export function takeIntent(store: IntentStore | null): StartIntent | null {
  if (store === null) return null;
  try {
    const intent = parseIntent(store.getItem(INTENT_KEY));
    store.removeItem(INTENT_KEY);
    return intent;
  } catch {
    return null; // storage is blocked: the address decides
  }
}

/** Leaves an intent for the next start of the page. False when it could not be kept. */
export function leaveIntent(store: IntentStore | null, intent: StartIntent): boolean {
  if (store === null) return false;
  try {
    store.setItem(INTENT_KEY, JSON.stringify(intent));
    return true;
  } catch {
    return false;
  }
}

export function planStart(search: string, intent: StartIntent | null): StartPlan {
  if (intent !== null) {
    if (intent.kind === "continue") return { kind: "continue", otherwise: "title" };
    if (intent.kind === "new") return { kind: "new", fixedFolder: false, mission: intent.mission ?? FIRST_MISSION };
    return intent;
  }
  const params = new URLSearchParams(search);
  const title = params.get("title");
  if (title === "1") return { kind: "title" };
  if (params.get("new") === "1") return { kind: "new", fixedFolder: true, mission: knownMission(params.get("mission")) ?? FIRST_MISSION };
  if (params.get("debug") === "1" || title === "0") return { kind: "continue", otherwise: "newCity" };
  return { kind: "title" };
}
