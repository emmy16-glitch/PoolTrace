import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const configUrl = new URL("../vercel.json", import.meta.url);

test("Vercel serves direct and nested app routes through the SPA entry", async () => {
  const config = JSON.parse(await readFile(configUrl, "utf8"));
  const appRewrites = (config.rewrites || []).filter((rule) =>
    rule.source === "/app" ||
    rule.source === "/app/" ||
    rule.source === "/app/:path*/" ||
    rule.source === "/app/:path*"
  );

  assert.deepEqual(appRewrites, [
    { source: "/app", destination: "/index.html" },
    { source: "/app/", destination: "/index.html" },
    { source: "/app/:path*/", destination: "/index.html" },
    { source: "/app/:path*", destination: "/index.html" }
  ]);
});

test("SPA rewrites do not intercept serverless API routes", async () => {
  const config = JSON.parse(await readFile(configUrl, "utf8"));
  const rewrites = config.rewrites || [];

  assert.deepEqual(rewrites.filter(rule => rule.source.startsWith("/api")), [{source:"/api/gecko/:path*",destination:"/api/gecko-proxy?path=:path*"}]);
  const allowedSources = new Set(["/app", "/app/", "/app/:path*/", "/app/:path*", "/api/gecko/:path*"]);
  assert.equal(rewrites.every(rule => allowedSources.has(rule.source)), true);
  assert.equal(config.git?.deploymentEnabled?.["work/pooltrace-hardening"], false);
});
