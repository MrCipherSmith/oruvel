// The window gets the game's files with the site's own headers, and nothing outside them.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, expect, it } from "vitest";

import { gameFiles } from "./gameFiles";

let top = "";
let serve: ReturnType<typeof gameFiles>;
beforeAll(() => {
  top = mkdtempSync(join(tmpdir(), "web-"));
  const root = join(top, "web");
  mkdirSync(join(root, "kit"), { recursive: true });
  writeFileSync(join(root, "_headers"), "/*\n  Content-Security-Policy: default-src 'self'\n");
  writeFileSync(join(root, "index.html"), "<p>game</p>");
  writeFileSync(join(root, "kit/house.glb"), "glb");
  writeFileSync(join(top, "secret.txt"), "secret");
  serve = gameFiles(root);
});
afterAll(() => rmSync(top, { recursive: true, force: true }));

it("serves the page at the bare address, with the content security policy", async () => {
  const answer = await serve({ url: "app://game/?debug=1" });
  expect(await answer.text()).toBe("<p>game</p>");
  expect(answer.headers.get("content-type")).toBe("text/html; charset=utf-8");
  expect(answer.headers.get("content-security-policy")).toBe("default-src 'self'");
});

it("serves a file of the game", async () => {
  expect((await serve({ url: "app://game/kit/house.glb" })).headers.get("content-type")).toBe("model/gltf-binary");
});

it("answers 404 for what is not there, lies outside or belongs to another host", async () => {
  for (const url of ["app://game/nothing.js", "app://game/kit", "app://game/..%2fsecret.txt", "app://game/%2e%2e/secret.txt", "app://game/%E0%A4%A", "app://other/index.html", "nonsense"]) {
    expect((await serve({ url })).status, url).toBe(404);
  }
});
