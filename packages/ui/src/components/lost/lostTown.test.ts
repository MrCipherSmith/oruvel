// @vitest-environment happy-dom
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { firstFork } from "../../lostTown";
import { mockLostTown } from "../../mock/mockLostTown";
import { mountLostTown } from "../../mountLostTown";
import { setLanguage, takeMissingKeys } from "../../text/runtime";
import { EVENING, lampAtTime, playLastEvening, shadeAt } from "./lastEvening";

let root: HTMLElement;
let close: (() => void) | null = null;
let again = 0;
let title = 0;

const find = (id: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
  if (element === null) throw new Error(`no element with data-testid ${id}`);
  return element;
};
const press = (id: string): void => {
  void act(() => find(id).click());
};

async function show(town = mockLostTown()): Promise<void> {
  await act(async () => {
    close = await mountLostTown(root, { town, language: "ru", onAgain: () => again++, onTitle: () => title++ });
  });
}

beforeEach(() => {
  document.body.innerHTML = '<div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  again = 0;
  title = 0;
  takeMissingKeys();
});

afterEach(() => {
  act(() => close?.());
  close = null;
  setLanguage("ru");
});

describe("the last screen of a lost town", () => {
  it("starts the mission again or goes to the title, in both languages with every text there", async () => {
    await show();
    expect(root.querySelector("h1")?.textContent).toBe("Город опустел");
    press("lost-again");
    expect([again, title]).toEqual([1, 0]);
    press("lost-title");
    expect([again, title]).toEqual([1, 1]);
    act(() => setLanguage("en"));
    press("lost-why");
    expect(root.textContent).not.toMatch(/[\u0400-\u04FF]/);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("says that a victory stays, and only when there was one", async () => {
    await show();
    expect(find("lost-won").textContent).toContain("Победа");
    act(() => close?.());
    await show({ ...mockLostTown(), won: false });
    expect(root.querySelector('[data-testid="lost-won"]')).toBeNull();
  });

  it("the story opens beside the picture, marks one fork and closes with Escape", async () => {
    await show();
    expect(root.querySelector('[data-testid="lost-story"]')).toBeNull();
    press("lost-why");
    const story = find("lost-story");
    expect(story.querySelectorAll("li")).toHaveLength(mockLostTown().moments.length);
    expect(story.querySelectorAll('li[data-fork="yes"]')).toHaveLength(1);
    expect(story.querySelector('li[data-fork="yes"]')?.textContent).toContain("30 колец");
    act(() => {
      story.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(root.querySelector('[data-testid="lost-story"]')).toBeNull();
  });
});

describe("the last evening", () => {
  it("gets dark, lights the lamps, puts them out one by one, and gives the bank its light back", () => {
    expect([shadeAt(0), shadeAt(EVENING.dark), shadeAt(EVENING.bank), shadeAt(EVENING.end)]).toEqual([0, 1, 1, 0]);
    const lit = (seconds: number): number => Array.from({ length: 12 }, (_, i) => lampAtTime(i, 12, seconds)).filter((bright) => bright > 0.5).length;
    expect([0, 1, 3.8, 6, 8, EVENING.liftFrom].map(lit)).toEqual([0, 0, 12, 7, 1, 0]);
    // The one that is left is the last of the list.
    expect(lampAtTime(11, 12, 8)).toBe(1);
    // With one house its lamp stays.
    expect(lampAtTime(0, 1, 8)).toBe(1);
  });

  it("goes on at a press or a key, once, and shows the bank all the same", async () => {
    for (const goOn of [() => find("evening-skip").click(), () => find("last-evening").click(), () => window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }))]) {
      let bank = 0;
      const evening = playLastEvening(root, { lamps: 3, lampAt: () => null, onBank: () => bank++ });
      goOn();
      evening.goOn();
      await evening.over;
      expect([bank, root.childElementCount]).toEqual([1, 0]);
    }
    expect(takeMissingKeys()).toEqual([]);
  });
});

describe("the facts", () => {
  it("the first fork is the first month with something that would have helped", () => {
    const { moments } = mockLostTown();
    expect(firstFork(moments)).toBe(0);
    expect(firstFork(moments.slice(1))).toBe(1);
    expect(firstFork(moments.slice(6))).toBe(-1);
  });

  it("the months of the sample stand where the town's months say: it began in the fourth month of a year of ten", () => {
    const town = mockLostTown();
    for (const moment of town.moments) expect(Math.floor((moment.month + 3) / 10) + 1).toBe(moment.year);
    expect(town.moments.at(-1)?.month).toBe(town.residents.length - 1);
  });
});
