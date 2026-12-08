import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
const rewriteSources = config.rewrites.map((rule) => rule.source);

test("Vercel serves the Overview route with and without a trailing slash", () => {
  assert.ok(rewriteSources.includes("/app"));
  assert.ok(rewriteSources.includes("/app/"));
});

test("Vercel serves nested workspace routes with and without a trailing slash", () => {
  assert.ok(rewriteSources.includes("/app/:path*"));
  assert.ok(rewriteSources.includes("/app/:path*/"));
});

test("GeckoTerminal proxy rewrite remains explicitly scoped", () => {
  assert.ok(config.rewrites.some((rule) =>
    rule.source === "/api/gecko/:path*" &&
    rule.destination === "/api/gecko-proxy?path=:path*"
  ));
});
