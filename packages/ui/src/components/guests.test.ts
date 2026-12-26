// @vitest-environment happy-dom
// The window of the guests from far lands and its plate (D_far_guests): nothing opens by itself, what a choice
// brings is told before the press, one press is the choice, resting costs nothing, and the way back.
import type { Command } from "@rc/sim-core";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { connectBridge } from "../actions";
import { connectGuidance, type GuidanceBridge, type GuidanceSample, type HeraldLine } from "../guidance";
import type { GuestsSample } from "../guests";
import { createMockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import { heraldBookTopic } from "../refbook";
import { setLanguage, takeMissingKeys } from "../text/runtime";

const barley = { key: "book.n.measures", count: 20 } as const;
const HERE: GuestsSample = {
  stage: "standing", daysLeft: 24, open: false, people: "dorruvan", nameKey: "guest.dorruvan.name", face: null, bodyKey: "guest.dorruvan.body.1", body: { units: barley },
  choices: [
    { nameKey: "guest.dorruvan.first", bringsKey: "guest.brings.tree", brings: { units: barley, place: { key: "guest.place.garden" } }, hintKey: "guest.place.hint", refusedKey: null },
    { nameKey: "guest.dorruvan.second", bringsKey: "guest.brings.sell", brings: { units: barley, amount: 80 }, hintKey: null, refusedKey: null },
  ],
};
const CARD: HeraldLine = {
  id: 1, topic: "guests.here", severity: "notice", textKey: "herald.guests.dorruvan.1", manyKey: null, count: 1, adviceKey: "herald.guests.advice",
  adviceParams: { days: { key: "guide.span.days", count: 24 } }, hasPlace: true, year: 4, monthKey: "calendar.month.firstwater", day: 8, news: 1,
};

let root: HTMLElement;
let ui: UiHandle | null = null;
let sent: Command[];
let sample: GuidanceSample;
let listener: ((sample: GuidanceSample) => void) | null = null;

const maybe = (name: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${name}"]`);
const find = (name: string): HTMLElement => {
  const element = maybe(name);
  if (element === null) throw new Error(`nothing is marked ${name}`);
  return element;
};
const doing = (work: () => void): void => {
  void act(work);
};
const click = (name: string): void => doing(() => find(name).click());
const words = (name: string): string => (find(name).textContent ?? "").replace(/\s+/g, " ").trim();
const push = (guests: GuestsSample | null, cards: readonly HeraldLine[] = []): void => {
  sample = { ...sample, guests, herald: { card: cards[0] ?? null, log: cards, unread: 0, gravest: null } };
  doing(() => listener?.(sample));
};
const mount = (mark: "tall" | "low" | null): void => {
  if (mark !== null) document.documentElement.setAttribute("data-rc-window", mark);
  const bridge = createMockBridge(shippedCalendar());
  const enqueue = bridge.enqueueCommand.bind(bridge);
  bridge.enqueueCommand = (command) => {
    sent.push(command);
    return enqueue(command);
  };
  ui = mountUi(root, bridge);
  const guidance: Partial<GuidanceBridge> = {
    subscribe(next) {
      listener = next;
      next(sample);
      return () => {
        listener = null;
      };
    },
    houseNeeds: () => null,
    holdCard: () => undefined,
    dismissCard: () => undefined,
    setGuestsOpen: (open) => push(sample.guests == null ? null : { ...sample.guests, open }, sample.herald.log),
  };
  doing(() => connectGuidance(guidance as GuidanceBridge));
};

beforeEach(() => {
  sent = [];
  sample = { herald: { card: null, log: [], unread: 0, gravest: null }, guide: null, letter: null, placeLabel: null };
  root = document.createElement("div");
  document.body.append(root);
  setLanguage("en");
  takeMissingKeys();
});

afterEach(() => {
  expect(takeMissingKeys()).toEqual([]);
  doing(() => ui?.unmount());
  ui = null;
  connectBridge(null);
  root.remove();
  document.documentElement.removeAttribute("data-rc-window");
});

describe.each(["tall", "low", null] as const)("the guests in a window that is %s", (mark) => {
  it("a plate while they stand; it leads to the window, which never opens by itself", () => {
    mount(mark);
    push({ ...HERE, stage: "coming" });
    expect(maybe("guests-plate")).toBeNull();
    push(HERE);
    expect([words("guests-plate"), maybe("guests")]).toEqual(["24", null]);
    click("guests-plate");
    expect(find("guests").dataset["people"]).toBe("dorruvan");
    expect([words("guests").includes("The Dorruvan"), ui?.modalOpen()]).toEqual([true, true]);
    push({ ...HERE, stage: "leaving" });
    expect([maybe("guests-plate"), maybe("guests")]).toEqual([null, null]);
  });

  it("each choice says what it brings; one press gives the one command, and then the window says what came of it", () => {
    mount(mark);
    push({ ...HERE, open: true });
    expect(words("guests-choice-0")).toContain("20 measures");
    expect(words("guests-choice-0")).toContain("beside your newest garden bed");
    expect(words("guests-choice-1")).toContain("80");
    click("guests-choice-1");
    expect(sent).toEqual([{ kind: "answerGuests", choice: 1 }]);
    push({ ...HERE, open: true, bodyKey: "guest.dorruvan.second.after.1", body: {}, choices: [] });
    expect([maybe("guests-choice-0"), maybe("guests-rest"), find("guests").dataset["state"]]).toEqual([null, null, "answered"]);
    click("guests-thanks");
    expect(maybe("guests")).toBeNull();
    expect(sent).toHaveLength(1);
  });

  it("letting them rest and Escape close it without a command, and one may come back", () => {
    mount(mark);
    push({ ...HERE, open: true });
    click("guests-rest");
    expect([maybe("guests"), sent.length]).toEqual([null, 0]);
    click("guests-plate");
    doing(() => expect(ui?.closeTopLayer()).toBe(true));
    expect([maybe("guests"), sent.length]).toEqual([null, 0]);
  });

  it("what cannot be had says why and takes no press", () => {
    mount(mark);
    push({ ...HERE, open: true, choices: HERE.choices.map((choice) => ({ ...choice, refusedKey: "reject.guests.stores" })) });
    expect((find("guests-choice-0") as HTMLButtonElement).disabled).toBe(true);
    expect(words("guests-choice-0")).toContain("do not hold that much barley");
    click("guests-choice-0");
    expect(sent).toEqual([]);
  });
});

it("their card leads to the window as long as they are here, and to the Almanac's page", () => {
  mount(null);
  push(HERE, [CARD]);
  const link = root.querySelector<HTMLElement>('[data-testid$="-guests"]');
  doing(() => link?.click());
  expect(maybe("guests")).not.toBeNull();
  expect(["guests.here", "guests.answered", "guests.left"].map(heraldBookTopic)).toEqual(["guests", "guests", "guests"]);
});
