import { textCatalogues } from "@rc/content";
import { describe, expect, it } from "vitest";

import { createFormatter, missingText } from "./format";

const THIN = "\u202F";

describe("text formatter", () => {
  const ru = createFormatter("ru", textCatalogues.ru);
  const en = createFormatter("en", textCatalogues.en);

  it("picks the Russian plural form for 1, 2, 5 and 21 residents", () => {
    expect(ru.plural("ui.status.residents", 1)).toBe("1 житель");
    expect(ru.plural("ui.status.residents", 2)).toBe("2 жителя");
    expect(ru.plural("ui.status.residents", 5)).toBe("5 жителей");
    expect(ru.plural("ui.status.residents", 21)).toBe("21 житель");
  });

  it("covers the other Russian cases: teens, tens, zero and fractions", () => {
    expect(ru.plural("ui.status.residents", 0)).toBe("0 жителей");
    expect(ru.plural("ui.status.residents", 11)).toBe("11 жителей");
    expect(ru.plural("ui.status.residents", 12)).toBe("12 жителей");
    expect(ru.plural("ui.status.residents", 22)).toBe("22 жителя");
    expect(ru.plural("ui.status.residents", 111)).toBe("111 жителей");
    expect(ru.plural("ui.status.residents", 1.5)).toBe("1,5 жителя".replace("1,5", ru.number(1.5)));
    expect(ru.plural("ui.status.vacancy", 3)).toBe("3 свободных места");
  });

  it("picks English forms from the same keys", () => {
    expect(en.plural("ui.status.residents", 1)).toBe("1 resident");
    expect(en.plural("ui.status.residents", 21)).toBe("21 residents");
  });

  it("formats numbers the Russian way: thin-space thousands, a real minus, a decimal comma", () => {
    expect(ru.number(1240)).toBe(`1${THIN}240`);
    expect(ru.number(1234567)).toBe(`1${THIN}234${THIN}567`);
    expect(ru.number(-2000)).toBe(`\u22122${THIN}000`);
    expect(ru.number(3.6, { fractionDigits: 1 })).toBe("3,6");
    expect(ru.number(85, { signed: true })).toBe("+85");
    expect(ru.number(0, { signed: true })).toBe("0");
    expect(en.number(1240)).toBe("1,240");
  });

  it("fills {name} parameters with text, formatted numbers and other keys", () => {
    expect(ru.t("ui.goals.progress", { value: 1240, target: 2000 })).toBe(`1${THIN}240 из 2${THIN}000`);
    expect(ru.t("goal.knot.label", { knot: { key: "knot.full_larders.name" } })).toBe("Узел: Полные кладовые");
    expect(ru.t("ui.ring.forecast.short", { strength: "Щедрый" })).toBe("Прогноз: Щедрый");
  });

  it("reports a missing key or parameter and still returns something visible", () => {
    const seen: string[] = [];
    const strict = createFormatter("ru", textCatalogues.ru, (key) => seen.push(key));
    expect(strict.t("ui.no.such.key")).toBe(missingText("ui.no.such.key"));
    expect(strict.t("ui.goals.progress", { value: 1 })).toBe("1 из {target}");
    expect(strict.t("toString")).toBe(missingText("toString"));
    expect(seen).toEqual(["ui.no.such.key", "ui.goals.progress {target}", "toString"]);
  });
});
