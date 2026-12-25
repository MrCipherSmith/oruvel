// @vitest-environment happy-dom
// The plate of the overview: folded and open, its layers with their legend, a press on the map
// in shares of it, and Escape's way of taking a layer off.
import { h, render } from "preact";
import { act } from "preact/test-utils";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { closeTopLayer } from "../actions";
import { connectOverview, type LayerSample, type OverviewFrame, type OverviewSample } from "../overview";
import { setLanguage, takeMissingKeys } from "../text/runtime";
import { LayerOffer } from "./LayerMarks";
import { Overview } from "./Overview";

const fire: LayerSample = {
  id: "fire", nameKey: "ui.layer.fire", aboutKey: "ui.layer.fire.about",
  steps: [
    { labelKey: "ui.layer.fire.reach", colour: "#ffffff", on: "ground", share: 1 },
    { labelKey: "ui.layer.fire.high", colour: "#cc0000", on: "building", share: 0.9, bars: 2 },
  ],
};
const start: OverviewSample = {
  open: true, layer: null, offer: null,
  groups: [{ id: "homes", nameKey: "ui.layers.group.homes", layers: [{ id: "water", nameKey: "ui.layer.water" }] }, { id: "works", nameKey: "ui.layers.group.works", layers: [{ id: "fire", nameKey: "ui.layer.fire" }] }],
  caps: { fold: "⇧M", next: "L" },
  layers: [{ id: "water", nameKey: "ui.layer.water", cap: "⇧1" }, { id: "fire", nameKey: "ui.layer.fire", cap: "⇧2" }],
};

let root: HTMLElement;
let calls: string[];
let sample: OverviewSample;
let tell: (patch: Partial<OverviewSample>) => void;
let frame: (next: OverviewFrame) => void;

const query = (id: string): HTMLElement | null => root.querySelector<HTMLElement>(`[data-testid="${id}"]`);
const find = (id: string): HTMLElement => query(id) ?? expect.unreachable(`no element ${id}`);
const click = (id: string): void => act(() => find(id).click()) as unknown as void;

beforeEach(() => {
  setLanguage("ru");
  root = document.createElement("div");
  document.body.append(root);
  calls = [];
  sample = start;
  act(() => {
    connectOverview({
      subscribe(listener) {
        tell = (patch) => {
          sample = { ...sample, ...patch };
          act(() => listener(sample));
        };
        listener(sample);
        return () => undefined;
      },
      watchFrame(listener) {
        frame = (next) => void act(() => listener(next));
        return () => undefined;
      },
      attach: (canvas) => void calls.push(canvas === null ? "detach" : "attach"),
      setOpen: (open) => tell({ open }),
      toggleLayer: (id) => tell({ layer: sample.layer === null && id === "fire" ? fire : null }),
      clearLayer: () => tell({ layer: null }),
      moveTo: (x, y) => void calls.push(`move ${x.toFixed(2)} ${y.toFixed(2)}`),
    });
    render(h(Overview, {}), root);
  });
});

afterEach(() => {
  act(() => {
    render(null, root);
    connectOverview(null);
  });
  root.remove();
});

describe("the overview's plate", () => {
  it("folds to a button and opens again, giving its canvas back meanwhile", () => {
    expect(calls).toEqual(["attach"]);
    click("overview-fold");
    expect(calls).toEqual(["attach", "detach"]);
    expect(query("overview")).toBeNull();
    expect(find("overview-open").getAttribute("aria-label")).toBe("Обзор долины и слои карты (⇧M)");
    click("overview-open");
    expect(calls).toEqual(["attach", "detach", "attach"]);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("shows a layer with its sentence and a word for every step, names it when folded, and Escape takes it off", () => {
    expect(query("layer-legend")).toBeNull();
    expect(closeTopLayer()).toBe(false);
    click("layer-fire");
    expect(find("layer-fire").getAttribute("aria-pressed")).toBe("true");
    expect([...find("layer-legend").querySelectorAll("li")].map((step) => step.textContent)).toEqual(["Сюда доходит дозорный", "Может загореться или горит"]);
    click("overview-fold");
    expect(find("overview-open").textContent).toBe("Слой: Пожар");
    act(() => void expect(closeTopLayer()).toBe(true));
    expect(find("overview-open").textContent).toBe("");
    expect(closeTopLayer()).toBe(false);
    expect(takeMissingKeys()).toEqual([]);
  });

  it("lists every layer in the place of the map, and a choice brings the map back with its legend", () => {
    click("layer-all");
    expect(query("overview-map")).toBeNull();
    expect([...find("layer-list").querySelectorAll("button")].map((button) => button.textContent)).toEqual(["Вода", "Пожар"]);
    // Escape closes the list before it takes a layer off.
    act(() => void expect(closeTopLayer()).toBe(true));
    expect(query("layer-list")).toBeNull();
    click("layer-all");
    click("layer-pick-fire");
    expect(query("layer-list")).toBeNull();
    expect(find("layer-legend").dataset["layer"]).toBe("fire");
    expect(find("layer-legend").querySelectorAll('li[data-bars="2"]').length).toBe(1);
    expect(calls).toEqual(["attach", "detach", "attach", "detach", "attach"]);
    // Folded with the list open, the plate opens with the map.
    click("layer-all");
    click("overview-fold");
    click("overview-open");
    expect(query("overview-map")).not.toBeNull();
    expect(takeMissingKeys()).toEqual([]);
  });

  it("offers a layer beside the thing it fits, lit while it is shown", () => {
    const place = document.createElement("div");
    act(() => render(h(LayerOffer, {}), place));
    expect(place.textContent).toBe("");
    tell({ offer: { id: "fire", nameKey: "ui.layer.fire" } });
    const button = place.querySelector("button") ?? expect.unreachable("no offer");
    expect(button.textContent).toBe("Показать слой «Пожар»");
    act(() => button.click());
    expect(place.querySelector("button")?.getAttribute("aria-pressed")).toBe("true");
    expect(place.textContent).toBe("Убрать слой «Пожар»");
    act(() => render(null, place));
    expect(takeMissingKeys()).toEqual([]);
  });

  it("tells a press and a drag in shares of the map, held within it, and lays the frame over it", () => {
    const map = find("overview-map");
    map.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 100 }) as DOMRect;
    const send = (type: string, x: number, y: number, button = 0): void =>
      void act(() => void map.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 1, button, clientX: x, clientY: y })));
    calls = [];
    send("pointermove", 200, 100, -1);
    send("pointerdown", 150, 75, 2);
    expect(calls).toEqual([]);
    send("pointerdown", 200, 100);
    send("pointermove", 250, 75, -1);
    send("pointermove", 900, 0, -1);
    send("pointerup", 900, 0);
    send("pointermove", 200, 100, -1);
    expect(calls).toEqual(["move 0.50 0.50", "move 0.75 0.25", "move 1.00 0.00"]);
    frame({ left: 0.25, top: 0.1, width: 0.5, height: 0.4 });
    expect(find("overview-frame").style.inlineSize || find("overview-frame").getAttribute("style")).toContain("50.00%");
  });
});
