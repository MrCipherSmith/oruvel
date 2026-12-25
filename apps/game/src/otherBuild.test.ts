import { describe, expect, it } from "vitest";

import { isOtherBuild } from "./otherBuild";

const COMMIT = "4d2234bfe1ddef56f7efd888c38ec5c984db1b8a";

describe("isOtherBuild", () => {
  it("compares the site's commit with the first characters a build is named by", () => {
    expect(isOtherBuild(`${COMMIT}\n`, "4d2234bfe1")).toBe(false);
    expect(isOtherBuild(COMMIT, "3e0dbd4df7")).toBe(true);
    expect(isOtherBuild(COMMIT, "local")).toBe(true);
  });

  it("learns nothing from an answer that is no commit: an error page, an empty file", () => {
    for (const served of ["", "Not found", "<!doctype html>", COMMIT.slice(0, 10)]) expect(isOtherBuild(served, "3e0dbd4df7")).toBe(false);
  });
});
