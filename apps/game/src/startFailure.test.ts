import { t } from "@rc/ui";
import { describe, expect, it } from "vitest";

import { drawsIn3d, startFailureNotice } from "./startFailure";

const giving = (answer: () => unknown): Pick<HTMLCanvasElement, "getContext"> => ({ getContext: answer as HTMLCanvasElement["getContext"] });

describe("the card of a town that did not open", () => {
  it("sees that the browser gives no WebGL2", () => {
    expect(drawsIn3d(giving(() => null))).toBe(false);
    expect(drawsIn3d(giving(() => { throw new Error("blocked"); }))).toBe(false);
  });

  it("gives the context it tried back", () => {
    let lost = 0;
    expect(drawsIn3d(giving(() => ({ getExtension: () => ({ loseContext: () => lost++ }) })))).toBe(true);
    expect(lost).toBe(1);
  });

  it("asks for a reload only where a reload can help", () => {
    expect(startFailureNotice(true)).toEqual({ text: t("ui.page.failed") });
    expect(startFailureNotice(false)).toEqual({ text: t("ui.page.no3d"), detail: t("ui.page.no3d.next") });
  });
});
