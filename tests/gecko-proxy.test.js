import test from "node:test";
import assert from "node:assert/strict";
import geckoProxyHandler, { resetGeckoProxyStateForTests } from "../api/gecko-proxy.js";

const VALID_ADDRESS = "So11111111111111111111111111111111111111112";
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

function request(path, query = {}, method = "GET") {
  return {
    method,
    query: { path, ...query },
    headers: { "x-forwarded-for": "203.0.113.10" }
  };
}

function jsonResponse(status, payload, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: { get(name) { return headers[name] || null; } },
    async json() { return payload; }
  };
}

test.beforeEach(() => {
  resetGeckoProxyStateForTests();
});

test.afterEach(() => {
  global.fetch = originalFetch;
  resetGeckoProxyStateForTests();
});

test("rejects methods other than GET", async () => {
  const response = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools"], {}, "POST"), response);
  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, "GET");
});

test("rejects unsupported provider endpoints without making an upstream request", async () => {
  let called = false;
  global.fetch = async () => { called = true; throw new Error("Must not fetch."); };
  const response = createResponse();
  await geckoProxyHandler(request(["networks", "ethereum", "pools"]), response);
  assert.equal(response.statusCode, 404);
  assert.equal(response.body.error.code, "UNSUPPORTED_ENDPOINT");
  assert.equal(called, false);
});

test("validates pool addresses and page bounds before contacting the provider", async () => {
  let called = false;
  global.fetch = async () => { called = true; throw new Error("Must not fetch."); };
  const invalidAddress = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools", "not-a-pool"]), invalidAddress);
  assert.equal(invalidAddress.statusCode, 400);
  assert.equal(invalidAddress.body.error.code, "INVALID_POOL_ADDRESS");

  const invalidPage = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools"], { page: "11" }), invalidPage);
  assert.equal(invalidPage.statusCode, 400);
  assert.equal(invalidPage.body.error.code, "INVALID_POOL_QUERY");
  assert.equal(called, false);
});

test("proxies an allowed Solana pool-list request and caches the provider response", async () => {
  let calls = 0;
  let requestedUrl;
  global.fetch = async (url) => {
    calls += 1;
    requestedUrl = new URL(url);
    return jsonResponse(200, { data: [{ id: "solana_pool" }] });
  };

  const first = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools"], { page: "1" }), first);
  assert.equal(first.statusCode, 200);
  assert.equal(first.headers["X-Data-Source"], "GeckoTerminal API v2");
  assert.equal(first.headers["X-Data-Cache"], "MISS");
  assert.equal(requestedUrl.origin, "https://api.geckoterminal.com");
  assert.equal(requestedUrl.pathname, "/api/v2/networks/solana/pools");
  assert.equal(requestedUrl.searchParams.get("include"), "base_token,quote_token,dex");

  const second = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools"], { page: "1" }), second);
  assert.equal(second.headers["X-Data-Cache"], "HIT");
  assert.equal(calls, 1);
});

test("proxies recent trade records for a supported Solana pool", async () => {
  const address = "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE";
  let requestedUrl;
  const payload = {
    data: [{
      id: "solana_trade_fixture",
      type: "trade",
      attributes: {
        kind: "buy",
        volume_in_usd: "125.50",
        tx_hash: "trade-transaction",
        tx_from_address: "9emXYGUF7cYtX2uyuZavDhhxZ65wHcYZgRv5AHVAHGSp"
      }
    }]
  };
  global.fetch = async (url) => {
    requestedUrl = new URL(url);
    return jsonResponse(200, payload, { "X-Data-Fetched-At": "2026-12-11T11:48:18Z" });
  };

  const response = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools", address, "trades"]), response);

  assert.equal(response.statusCode, 200);
  assert.equal(requestedUrl.origin, "https://api.geckoterminal.com");
  assert.equal(requestedUrl.pathname, "/api/v2/networks/solana/pools/" + address + "/trades");
  assert.deepEqual(response.body, payload);
  assert.equal(response.headers["X-Data-Source"], "GeckoTerminal API v2");
});

test("proxies a bounded search query and forces the Solana network", async () => {
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = new URL(url);
    return jsonResponse(200, { data: [] });
  };
  const response = createResponse();
  await geckoProxyHandler(request(["search", "pools"], { query: "SOL/USDC", network: "ethereum" }), response);
  assert.equal(response.statusCode, 200);
  assert.equal(requestedUrl.searchParams.get("query"), "SOL/USDC");
  assert.equal(requestedUrl.searchParams.get("network"), "solana");
});

test("applies a per-client request budget and returns retry metadata", async () => {
  global.fetch = async () => jsonResponse(200, { data: [] });
  for (let index = 0; index < 120; index += 1) {
    const response = createResponse();
    await geckoProxyHandler(request(["networks", "solana", "pools"], { page: String(index % 10 + 1) }), response);
    assert.notEqual(response.statusCode, 429);
  }
  const limited = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "pools"], { page: "1" }), limited);
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.body.error.code, "CLIENT_RATE_LIMITED");
  assert.ok(limited.headers["Retry-After"]);
});


test("exposes the Solana DEX list and paginated pools for one DEX", async () => {
  const requested = [];
  global.fetch = async (url) => {
    requested.push(new URL(url));
    return jsonResponse(200, { data: [] });
  };

  const dexList = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "dexes"], { page: "1" }), dexList);
  assert.equal(dexList.statusCode, 200);
  assert.equal(requested[0].pathname, "/api/v2/networks/solana/dexes");

  const dexPools = createResponse();
  await geckoProxyHandler(request(["networks", "solana", "dexes", "meteora-damm-v2", "pools"], { page: "4" }), dexPools);
  assert.equal(dexPools.statusCode, 200);
  assert.equal(requested[1].pathname, "/api/v2/networks/solana/dexes/meteora-damm-v2/pools");
  assert.equal(requested[1].searchParams.get("page"), "4");
  assert.equal(requested[1].searchParams.get("sort"), "h24_volume_usd_desc");
});

test("accepts a slash-delimited rewrite path without exposing arbitrary upstream URLs", async () => {
  let calls=0;
  global.fetch=async url=>{calls++;assert.equal(new URL(url).pathname,"/api/v2/networks/solana/pools");return jsonResponse(200,{data:[]});};
  const ok=createResponse();await geckoProxyHandler(request("networks/solana/pools"),ok);assert.equal(ok.statusCode,200);
  const blocked=createResponse();await geckoProxyHandler(request("https://example.com/private"),blocked);assert.equal(blocked.statusCode,404);assert.equal(calls,1);
});
