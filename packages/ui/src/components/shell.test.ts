// @vitest-environment happy-dom
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { connectBridge } from "../actions";
import { createMockBridge, type MockBridge } from "../mock/mockBridge";
import { shippedCalendar } from "../mock/mockCalendar";
import { mountUi, type UiHandle } from "../mount";
import type { TextParams } from "../text/format";
import { setCatalogueOverride, setLanguage, takeMissingKeys } from "../text/runtime";
import { PanelBoundary } from "./PanelBoundary";
import { SHORT_FOR_MS } from "./TimeControl";

const THIN = "\u202F";
const calendar = shippedCalendar();

let root: HTMLElement;
let bridge: MockBridge;
let ui: UiHandle | null = null;

const find = (selector: string): HTMLElement => {
  const element = root.querySelector<HTMLElement>(selector);
  if (element === null) throw new Error(`nothing matches ${selector}`);
  return element;
};
const text = (selector: string): string => find(selector).textContent ?? "";
const click = (selector: string): void => {
  act(() => {
    find(selector).click();
  });
};
const mount = (): void => {
  act(() => {
    ui = mountUi(root, bridge);
  });
};

beforeEach(() => {
  document.body.innerHTML = '<canvas id="view"></canvas><div id="ui-root"></div>';
  root = document.getElementById("ui-root") as HTMLElement;
  bridge = createMockBridge(calendar);
  setLanguage("ru");
  setCatalogueOverride(null);
  takeMissingKeys();
});

afterEach(() => {
  act(() => {
    ui?.unmount();
  });
  ui = null;
  connectBridge(null);
});

describe("interface shell", () => {
  it("shows the mock sample in Russian, with every text found in the catalogue", () => {
    mount();
    expect(root.lang).toBe("ru");
    expect(text('[data-value="funds"]')).toBe(`1${THIN}240`);
    expect(text('[data-value="population"]')).toBe("312");
    // Residents are said once, among the goals (D_residents_once).
    expect(root.querySelectorAll('[data-value="population"]')).toHaveLength(1);
    expect(root.querySelector('[data-value="vacancy"]')).toBeNull();
    expect(text('[data-value="mood"]')).toBe("Довольство");
    expect(root.textContent).toContain("День 14 · Росток");
    expect(root.textContent).toContain("Зеленя · год 6");
    expect(root.textContent).toContain("+85 за месяц");
    // The pressed button says the speed; there is no second word about it (D_time_said_once).
    expect(root.querySelector('[data-value="effective-speed"]')).toBeNull();
    expect(find('[data-value="population"]').closest("button")?.title).toBe("Жители: 312 из 400. Ещё нет\n312 жителей\n18 свободных мест");
    // The signs have no words, so each cell says its name to a screen reader.
    expect(["funds", "population", "mood"].map((name) => find(`[data-value="${name}"]`).closest("button")?.getAttribute("aria-label"))).toEqual([
      `Казна, колец: 1${THIN}240. +85 за месяц`, "Жители: 312 из 400. Ещё нет. свободно: 18", "Настроение: Довольство. Ступень 4 из 5",
    ]);
    expect(find("svg[role=img]").closest("button")?.title).toBe(
      "День 14, месяц Росток, год 6\nДо смены сезона 59 дней\nПрогноз разлива: Щедрый, уверенность 70\u00a0%",
    );
    expect(takeMissingKeys()).toEqual([]);
  });

  it("switches language without a restart: the same elements, new text", () => {
    mount();
    const fundsNode = find('[data-value="funds"]');
    const cluster = find("section");
    expect(cluster.getAttribute("aria-label")).toBe("Состояние города");
    act(() => {
      ui?.setLanguage("en");
    });
    expect(root.lang).toBe("en");
    expect(find("section")).toBe(cluster);
    expect(find('[data-value="funds"]')).toBe(fundsNode);
    expect(cluster.getAttribute("aria-label")).toBe("Town status");
    expect(text('[data-value="funds"]')).toBe("1,240");
    expect(text('[data-value="mood"]')).toBe("Content");
    expect(root.textContent).toContain("Day 14 · Sprout");
    expect(root.textContent).not.toMatch(/[\u0400-\u04FF]/);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("follows new samples: values change in place", () => {
    mount();
    const fundsNode = find('[data-value="funds"]');
    act(() => {
      const goals = bridge.current().goals.map((goal) => (goal.kind === "population" ? { ...goal, value: 321 } : goal));
      bridge.set({ goals, funds: 980, fundsMonthlyChange: -260, population: 321, vacancy: 0, dayOfYear: 0, year: 7 });
    });
    expect(find('[data-value="funds"]')).toBe(fundsNode);
    expect(text('[data-value="funds"]')).toBe("980");
    expect(find("[data-trend]").getAttribute("data-trend")).toBe("falling");
    expect(root.textContent).toContain("\u2212260 за месяц");
    expect(text('[data-value="population"]')).toBe("321");
    expect(root.textContent).toContain("День 1 · Первовод");
    expect(root.textContent).toContain("Половодье · год 7");
  });

  it("drives pause and speed through the bridge, and speaks of the speed only while the machine stays behind it", () => {
    mount();
    expect(find('[data-time="2"]').getAttribute("aria-pressed")).toBe("true");
    click('[data-time="pause"]');
    expect(bridge.current().paused).toBe(true);
    expect(find('[data-time="pause"]').getAttribute("aria-pressed")).toBe("true");
    expect(find('[data-time="2"]').getAttribute("aria-pressed")).toBe("false");
    expect(find('[data-time="2"]').getAttribute("data-kept")).toBe("yes");
    expect(root.querySelector('[data-value="effective-speed"]')).toBeNull();
    click('[data-time="4"]');
    expect(bridge.current()).toMatchObject({ paused: false, speed: 4 });
    expect(find('[data-time="4"]').getAttribute("aria-pressed")).toBe("true");
    vi.useFakeTimers();
    try {
      const after = (effectiveSpeed: number, ms: number): string | null => {
        act(() => { bridge.set({ effectiveSpeed }); });
        act(() => { vi.advanceTimersByTime(ms); });
        return root.querySelector('[data-value="effective-speed"]')?.textContent ?? null;
      };
      expect(after(2.6, SHORT_FOR_MS - 1)).toBeNull();
      expect(after(4, SHORT_FOR_MS)).toBeNull();
      expect(after(2.6, SHORT_FOR_MS)).toBe("Успевает 2,6×");
      expect(after(4, SHORT_FOR_MS)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
    click('[data-time="pause"]');
    click('[data-time="pause"]');
    expect(bridge.current().paused).toBe(false);
  });

  it("shows goals whose values equal the sample at every sample", () => {
    mount();
    expect(text('[data-goal="population"]')).toBe("312/ 400");
    expect(find('[data-goal="population"]').getAttribute("aria-label")).toBe("Жители: 312 из 400. Ещё нет. свободно: 18");
    expect(find('[data-goal="population"]').getAttribute("data-met")).toBe("no");
    expect(text('[data-goal="food"]')).toBe("340/ 300");
    expect(find('[data-goal="food"]').title).toBe("Еда в запасе: 340 из 300. Достигнуто");
    expect(find('[data-goal="food"]').getAttribute("data-met")).toBe("yes");
    expect(text('[data-goal="knot"]')).toBe("Ещё нет");
    expect(find('[data-goal="knot"]').title).toBe("Узел: Полные кладовые: Ещё нет");
    for (const population of [313, 399, 400, 1250]) {
      const goals = bridge.current().goals.map((goal) =>
        goal.id === "population" ? { ...goal, value: population, met: population >= goal.target } : goal,
      );
      act(() => {
        bridge.set({ population, goals });
      });
      expect(text('[data-goal="population"]')).toBe(`${String(population).replace("1250", `1${THIN}250`)}/ 400`);
      expect(find('[data-goal="population"]').getAttribute("data-met")).toBe(population >= 400 ? "yes" : "no");
    }
    act(() => {
      bridge.set({ goals: [] });
    });
    expect(root.querySelector("[data-goal]")).toBeNull();
  });

  it("has no town sheet in a town that the Council pays for: a press on the purse or a goal opens its words alone", () => {
    mount();
    click('[data-goal="food"]');
    act(() => {
      find('[data-value="funds"]').closest("button")?.click();
      ui?.toggleCouncil();
    });
    expect(root.querySelector('[data-testid="town-strip"], [data-testid="council"], [data-testid^="council-link"]')).toBeNull();
  });

  it("sets the interface scale as the root font size and removes it on unmount", () => {
    mount();
    expect(document.documentElement.style.fontSize).toBe("100%");
    act(() => {
      ui?.setScale(130);
    });
    expect(document.documentElement.style.fontSize).toBe("130%");
    act(() => {
      ui?.unmount();
    });
    ui = null;
    expect(document.documentElement.style.fontSize).toBe("");
    expect(root.childElementCount).toBe(0);
  });

  it("keeps the game going when one panel fails: fallback in its place, the others work", () => {
    mount();
    const broken = new Proxy({}, {
      get() {
        throw new Error("broken goal data");
      },
    }) as TextParams;
    act(() => {
      bridge.set({ goals: [{ id: "bad", labelKey: "goal.knot.label", labelParams: broken, value: 0, target: 1, met: false }] });
    });
    expect(text("[data-panel-failed]")).toBe("Эта панель не открылась. Игра продолжается.Открыть снова");
    expect(find("[data-panel-failed]").getAttribute("data-panel-failed")).toBe("goals");
    expect(bridge.panelErrors).toEqual(["goals"]);
    expect(text('[data-value="funds"]')).toBe(`1${THIN}240`);
    click('[data-time="pause"]');
    expect(bridge.current().paused).toBe(true);
    act(() => {
      ui?.setLanguage("en");
    });
    expect(text("[data-panel-failed]")).toBe("This panel could not open. The game goes on.Open again");
  });
});

describe("panel error boundary", () => {
  it("shows the localised fallback for the failing panel only, and recovers on retry", () => {
    let fail = true;
    const Bomb = () => {
      if (fail) throw new Error("boom");
      return h("p", { id: "bomb" }, null);
    };
    connectBridge(bridge);
    act(() => {
      render(
        h("div", null, h(PanelBoundary, { panel: "first" }, h(Bomb, null)), h(PanelBoundary, { panel: "second" }, h("p", { id: "fine" }, null))),
        root,
      );
    });
    expect(root.querySelector("#fine")).not.toBeNull();
    expect(root.querySelector("#bomb")).toBeNull();
    expect(find('[role="alert"]').textContent).toContain("Эта панель не открылась");
    expect(bridge.panelErrors).toEqual(["first"]);
    fail = false;
    click('[role="alert"] button');
    expect(root.querySelector('[role="alert"]')).toBeNull();
    expect(root.querySelector("#bomb")).not.toBeNull();
    act(() => {
      render(null, root);
    });
  });
});
