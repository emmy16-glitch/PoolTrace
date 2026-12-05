import test from "node:test";
import assert from "node:assert/strict";
import { fetchSolanaPools } from "../src/services/geckoTerminal.js";

const originalFetch = global.fetch;
const originalNow = Date.now;

function jsonResponse(status, payload, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get(name) { return headers[name] || null; } },
    async json() { return payload; }
  };
}

test.afterEach(() => {
  global.fetch = originalFetch;
  Date.now = originalNow;
});

test("retries a rate-limited GeckoTerminal request and succeeds on the next attempt", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return jsonResponse(429, {}, { "Retry-After": "0" });
    return jsonResponse(200, { data: [], included: [] });
  };

  const result = await fetchSolanaPools({ page: 991 });
  assert.equal(calls, 2);
  assert.equal(result.stale, false);
  assert.deepEqual(result.pools, []);
});

test("serves recently cached pool data as explicitly stale during transient outages", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return jsonResponse(200, { data: [], included: [] });
    throw new Error("Temporary network failure");
  };

  const first = await fetchSolanaPools({ page: 992 });
  assert.equal(first.stale, false);

  const baseNow = originalNow();
  Date.now = () => baseNow + 60_000;
  const second = await fetchSolanaPools({ page: 992 });

  assert.equal(second.stale, true);
  assert.equal(second.cached, true);
  assert.match(second.refreshError, /Temporary network failure/);
  assert.equal(second.fetchedAt, first.fetchedAt);
  assert.equal(calls, 4);
});

test("does not hide a non-transient client error behind stale cached data", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return jsonResponse(200, { data: [], included: [] });
    return jsonResponse(404, { error: "Not found" });
  };

  await fetchSolanaPools({ page: 993 });
  const baseNow = originalNow();
  Date.now = () => baseNow + 60_000;

  await assert.rejects(
    () => fetchSolanaPools({ page: 993 }),
    (error) => error.status === 404
  );
  assert.equal(calls, 2);
});


test("does not retry a rate limit before a long Retry-After interval", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return jsonResponse(429, {}, { "Retry-After": "30" });
  };

  await assert.rejects(
    () => fetchSolanaPools({ page: 994 }),
    (error) => error.status === 429
  );
  assert.equal(calls, 1);
});

test("does not serve cached trades as if they were current", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    if (calls === 1) return jsonResponse(200, { data: [] });
    return jsonResponse(503, {}, { "Retry-After": "0" });
  };

  const address = "So11111111111111111111111111111111111111112";
  const { fetchPoolTrades } = await import("../src/services/geckoTerminal.js");
  await fetchPoolTrades(address);
  const baseNow = originalNow();
  Date.now = () => baseNow + 60_000;

  await assert.rejects(
    () => fetchPoolTrades(address),
    (error) => error.status === 503
  );
  assert.equal(calls, 4);
});
