import test from "node:test";
import assert from "node:assert/strict";
import liquidityEventsHandler, { resetApiPlanCacheForTests } from "../api/solana/pools/[address]/liquidity-events.js";

const VALID_ADDRESS = "So11111111111111111111111111111111111111112";
const originalApiKey = process.env.COINGECKO_API_KEY;
const originalPlan = process.env.COINGECKO_API_PLAN;
const originalFetch = global.fetch;

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

function createRequest({ method = "GET", query = {} } = {}) {
  return { method, query };
}

function jsonResponse(status, payload, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get(name) { return headers[name] || null; } },
    async json() { return payload; }
  };
}

function isPing(url) {
  return url.pathname === "/api/v3/ping";
}

test.beforeEach(() => {
  process.env.COINGECKO_API_KEY = "test-server-key";
  delete process.env.COINGECKO_API_PLAN;
  resetApiPlanCacheForTests();
});

test.afterEach(() => {
  if (originalApiKey === undefined) delete process.env.COINGECKO_API_KEY;
  else process.env.COINGECKO_API_KEY = originalApiKey;
  if (originalPlan === undefined) delete process.env.COINGECKO_API_PLAN;
  else process.env.COINGECKO_API_PLAN = originalPlan;
  global.fetch = originalFetch;
  resetApiPlanCacheForTests();
});

test("rejects methods other than GET", async () => {
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ method: "POST" }), response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, "GET");
  assert.equal(response.body.error.code, "METHOD_NOT_ALLOWED");
});

test("requires a valid Solana pool address", async () => {
  let fetchCalled = false;
  global.fetch = async () => { fetchCalled = true; throw new Error("Should not fetch."); };
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: "not-a-solana-address" } }), response);
  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error.code, "INVALID_POOL_ADDRESS");
  assert.equal(fetchCalled, false);
});

test("returns a clear configuration error without exposing a key", async () => {
  delete process.env.COINGECKO_API_KEY;
  let fetchCalled = false;
  global.fetch = async () => { fetchCalled = true; throw new Error("The provider should not be called."); };
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
  assert.equal(response.statusCode, 503);
  assert.equal(response.body.error.code, "PROVIDER_NOT_CONFIGURED");
  assert.equal(fetchCalled, false);
  assert.equal(JSON.stringify(response.body).includes("test-server-key"), false);
});

test("validates event filters before contacting CoinGecko", async () => {
  const cases = [
    [{ kind: "swap" }, "INVALID_EVENT_KIND"],
    [{ per_page: "51" }, "INVALID_PAGE_SIZE"],
    [{ per_page: "1.5" }, "INVALID_PAGE_SIZE"],
    [{ volume_in_usd_greater_than: "0" }, "INVALID_MINIMUM_VOLUME"],
    [{ volume_in_usd_greater_than: "not-a-number" }, "INVALID_MINIMUM_VOLUME"]
  ];
  for (const [extra, code] of cases) {
    let fetchCalled = false;
    global.fetch = async () => { fetchCalled = true; throw new Error("Should not fetch."); };
    const response = createResponse();
    await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS, ...extra } }), response);
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error.code, code);
    assert.equal(fetchCalled, false);
  }
});

test("detects a paid key and forwards filters with the Pro authentication header", async () => {
  let requestUrl;
  let requestOptions;
  const providerPayload = {
    data: [{ id: "event-1", type: "liquidity_event", attributes: { kind: "add" } }],
    meta: { next_cursor: "next-page-token" }
  };

  global.fetch = async (url, options) => {
    const parsed = new URL(url);
    if (isPing(parsed)) return jsonResponse(200, { gecko_says: "(V3) To the Moon!" });
    requestUrl = parsed;
    requestOptions = options;
    return jsonResponse(200, providerPayload);
  };

  const response = createResponse();
  await liquidityEventsHandler(createRequest({
    query: {
      address: VALID_ADDRESS,
      kind: "add",
      per_page: "50",
      volume_in_usd_greater_than: "10000",
      cursor: "cursor-value/with+symbols"
    }
  }), response);

  assert.equal(response.statusCode, 200);
  assert.equal(requestUrl.origin, "https://pro-api.coingecko.com");
  assert.equal(requestUrl.pathname, "/api/v3/onchain/networks/solana/pools/" + VALID_ADDRESS + "/liquidity_events");
  assert.equal(requestUrl.searchParams.get("kind"), "add");
  assert.equal(requestUrl.searchParams.get("per_page"), "50");
  assert.equal(requestUrl.searchParams.get("volume_in_usd_greater_than"), "10000");
  assert.equal(requestUrl.searchParams.get("cursor"), "cursor-value/with+symbols");
  assert.equal(requestOptions.headers["x-cg-pro-api-key"], "test-server-key");
  assert.equal(requestOptions.headers.Accept, "application/json");
  assert.deepEqual(response.body, providerPayload);
  assert.match(response.headers["Cache-Control"], /s-maxage=300/);
  assert.equal(response.headers["X-Data-Cache"], "MISS");
  assert.equal(response.headers["X-RateLimit-Limit"], "30");
  assert.equal(response.headers["X-Data-Source"], "CoinGecko Pro Onchain API");
  assert.ok(response.headers["X-Data-Fetched-At"]);
});

test("detects a Demo key and explains that liquidity events require Analyst or higher", async () => {
  let liquidityRequestCalled = false;
  global.fetch = async (url) => {
    const parsed = new URL(url);
    if (parsed.origin === "https://pro-api.coingecko.com") return jsonResponse(401, {});
    if (parsed.origin === "https://api.coingecko.com" && isPing(parsed)) return jsonResponse(200, {});
    liquidityRequestCalled = true;
    throw new Error("Demo keys must not call the paid liquidity-events endpoint.");
  };

  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error.code, "PLAN_UPGRADE_REQUIRED");
  assert.match(response.body.error.message, /Demo key/);
  assert.equal(liquidityRequestCalled, false);
});

test("rejects an invalid key without exposing provider authentication details", async () => {
  global.fetch = async () => jsonResponse(401, {
    status: { error_message: "API Key Missing: secret provider detail" }
  });
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error.code, "PROVIDER_AUTH_FAILED");
  assert.equal(response.body.error.message.includes("secret provider detail"), false);
});

test("maps an insufficient paid plan to a clear upgrade message", async () => {
  global.fetch = async (url) => {
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(403, { status: { error_message: "Plan is insufficient." } });
  };
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
  assert.equal(response.statusCode, 403);
  assert.equal(response.body.error.code, "PLAN_UPGRADE_REQUIRED");
});

test("returns an empty event array as a valid provider response", async () => {
  global.fetch = async (url) => {
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(200, { data: [], meta: { next_cursor: null } });
  };
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.data, []);
  assert.equal(response.body.meta.next_cursor, null);
});

test("maps a rejected cursor to a refreshable client error", async () => {
  global.fetch = async (url) => {
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(400, { status: { error_message: "Invalid or expired cursor." } });
  };
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS, cursor: "expired-cursor" } }), response);
  assert.equal(response.statusCode, 422);
  assert.equal(response.body.error.code, "CURSOR_REJECTED");
});

test("returns retry metadata for provider rate limits", async () => {
  global.fetch = async (url) => {
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(429, {}, { "Retry-After": "30" });
  };
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
  assert.equal(response.statusCode, 503);
  assert.equal(response.body.error.code, "PROVIDER_RATE_LIMITED");
  assert.equal(response.body.error.retryAfter, "30");
});


test("coalesces and caches identical successful event requests", async () => {
  let calls = 0;
  global.fetch = async (url) => {
    calls += 1;
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(200, { data: [{ id: "cached-event" }], meta: { next_cursor: null } });
  };

  const first = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), first);
  const second = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), second);

  assert.equal(first.statusCode, 200);
  assert.equal(second.statusCode, 200);
  assert.equal(second.headers["X-Data-Cache"], "HIT");
  assert.equal(calls, 2);
});

test("enforces a per-client request budget before using the paid provider key", async () => {
  let calls = 0;
  global.fetch = async (url) => {
    calls += 1;
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(200, { data: [], meta: { next_cursor: null } });
  };

  for (let index = 0; index < 30; index += 1) {
    const response = createResponse();
    await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);
    assert.equal(response.statusCode, 200);
  }

  const limited = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), limited);
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.body.error.code, "CLIENT_RATE_LIMITED");
  assert.ok(limited.headers["Retry-After"]);
  assert.equal(calls, 2);
});


test("caps distinct pool scans per client within a five-minute window", async () => {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const encodePublicKey = (lastByte) => {
    let value = BigInt(lastByte);
    let encoded = "";
    while (value > 0n) {
      const remainder = Number(value % 58n);
      encoded = alphabet[remainder] + encoded;
      value /= 58n;
    }
    return "1".repeat(31) + encoded;
  };

  global.fetch = async (url) => {
    if (isPing(new URL(url))) return jsonResponse(200, {});
    return jsonResponse(200, { data: [], meta: { next_cursor: null } });
  };

  for (let index = 1; index <= 20; index += 1) {
    const response = createResponse();
    await liquidityEventsHandler(createRequest({ query: { address: encodePublicKey(index) } }), response);
    assert.equal(response.statusCode, 200);
  }

  const blocked = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: encodePublicKey(21) } }), blocked);
  assert.equal(blocked.statusCode, 429);
  assert.equal(blocked.body.error.code, "SCAN_BUDGET_EXCEEDED");
  assert.ok(blocked.headers["Retry-After"]);

  const repeatedPool = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: encodePublicKey(1), cursor: "next-page" } }), repeatedPool);
  assert.notEqual(repeatedPool.body?.error?.code, "SCAN_BUDGET_EXCEEDED");
});
