import test from "node:test";
import assert from "node:assert/strict";
import liquidityEventsHandler from "../api/solana/pools/[address]/liquidity-events.js";

const VALID_ADDRESS = "So11111111111111111111111111111111111111112";

function createResponse() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name] = value;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
}

function createRequest({ method = "GET", query = {} } = {}) {
  return { method, query };
}

function jsonResponse(status, payload, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get(name) {
        return headers[name] || null;
      }
    },
    async json() {
      return payload;
    }
  };
}

const originalApiKey = process.env.COINGECKO_API_KEY;
const originalFetch = global.fetch;

test.beforeEach(() => {
  process.env.COINGECKO_API_KEY = "test-server-key";
});

test.afterEach(() => {
  if (originalApiKey === undefined) delete process.env.COINGECKO_API_KEY;
  else process.env.COINGECKO_API_KEY = originalApiKey;
  global.fetch = originalFetch;
});

test("rejects methods other than GET", async () => {
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ method: "POST" }), response);

  assert.equal(response.statusCode, 405);
  assert.equal(response.headers.Allow, "GET");
  assert.equal(response.body.error.code, "METHOD_NOT_ALLOWED");
});

test("requires a valid Solana pool address", async () => {
  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: "not-a-solana-address" } }), response);

  assert.equal(response.statusCode, 400);
  assert.equal(response.body.error.code, "INVALID_POOL_ADDRESS");
});

test("returns a clear configuration error without exposing a key", async () => {
  delete process.env.COINGECKO_API_KEY;
  let fetchCalled = false;
  global.fetch = async () => {
    fetchCalled = true;
    throw new Error("The provider should not be called.");
  };

  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);

  assert.equal(response.statusCode, 503);
  assert.equal(response.body.error.code, "PROVIDER_NOT_CONFIGURED");
  assert.equal(fetchCalled, false);
  assert.equal(JSON.stringify(response.body).includes("test-server-key"), false);
});

test("validates kind, page size, and minimum USD volume", async () => {
  const cases = [
    [{ kind: "swap" }, "INVALID_EVENT_KIND"],
    [{ per_page: "51" }, "INVALID_PAGE_SIZE"],
    [{ per_page: "1.5" }, "INVALID_PAGE_SIZE"],
    [{ volume_in_usd_greater_than: "0" }, "INVALID_MINIMUM_VOLUME"],
    [{ volume_in_usd_greater_than: "not-a-number" }, "INVALID_MINIMUM_VOLUME"]
  ];

  for (const [extra, code] of cases) {
    const response = createResponse();
    await liquidityEventsHandler(
      createRequest({ query: { address: VALID_ADDRESS, ...extra } }),
      response
    );
    assert.equal(response.statusCode, 400);
    assert.equal(response.body.error.code, code);
  }
});

test("forwards filters and cursor to CoinGecko using a server-only API key", async () => {
  let requestUrl;
  let requestOptions;
  const providerPayload = {
    data: [{ id: "event-1", type: "liquidity_event", attributes: { kind: "add" } }],
    meta: { next_cursor: "next-page-token" }
  };

  global.fetch = async (url, options) => {
    requestUrl = new URL(url);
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
  assert.match(response.headers["Cache-Control"], /s-maxage=20/);
  assert.equal(response.headers["X-Data-Source"], "CoinGecko Pro API");
  assert.ok(response.headers["X-Data-Fetched-At"]);
});

test("returns an empty event array as a valid provider response", async () => {
  global.fetch = async () => jsonResponse(200, { data: [], meta: { next_cursor: null } });

  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);

  assert.equal(response.statusCode, 200);
  assert.deepEqual(response.body.data, []);
  assert.equal(response.body.meta.next_cursor, null);
});

test("maps a rejected cursor to a refreshable client error", async () => {
  global.fetch = async () => jsonResponse(400, {
    status: { error_message: "Invalid or expired cursor." }
  });

  const response = createResponse();
  await liquidityEventsHandler(createRequest({
    query: { address: VALID_ADDRESS, cursor: "expired-cursor" }
  }), response);

  assert.equal(response.statusCode, 422);
  assert.equal(response.body.error.code, "CURSOR_REJECTED");
});

test("does not leak upstream authentication details", async () => {
  global.fetch = async () => jsonResponse(401, {
    status: { error_message: "API Key Missing: secret provider detail" }
  });

  const response = createResponse();
  await liquidityEventsHandler(createRequest({ query: { address: VALID_ADDRESS } }), response);

  assert.equal(response.statusCode, 502);
  assert.equal(response.body.error.code, "PROVIDER_AUTH_FAILED");
  assert.equal(response.body.error.message.includes("secret provider detail"), false);
});
