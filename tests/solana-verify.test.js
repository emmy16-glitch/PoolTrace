import test from "node:test";
import assert from "node:assert/strict";
import verifyHandler, { resetSolanaVerifyStateForTests } from "../api/solana/verify.js";

const VALID_POOL = "So11111111111111111111111111111111111111112";
const VALID_SIGNATURE = "5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2bF3m5gG1YxJ7KQ1h5b2Q4V6Xz7Y8Z9aBcDeFgHiJkLmNoPq";
const originalFetch = global.fetch;

function response() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; }
  };
}

function request(query = {}, method = "GET") {
  return { method, query, headers: { "x-forwarded-for": "198.51.100.7" } };
}

function rpcResponse(result) {
  return {
    ok: true,
    status: 200,
    headers: { get: () => null },
    async json() { return { jsonrpc: "2.0", result }; }
  };
}

test.beforeEach(() => resetSolanaVerifyStateForTests());
test.afterEach(() => {
  global.fetch = originalFetch;
  resetSolanaVerifyStateForTests();
});


test("rejects methods other than GET", async () => {
  global.fetch = async () => { throw new Error("RPC must not be called."); };
  const result = response();
  await verifyHandler(request({ pool: VALID_POOL }, "POST"), result);
  assert.equal(result.statusCode, 405);
  assert.equal(result.headers.Allow, "GET");
  assert.equal(result.body.error.code, "METHOD_NOT_ALLOWED");
});

test("enforces a bounded per-client RPC request budget", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return rpcResponse({ context: { slot: 200 }, value: null });
  };

  for (let index = 0; index < 20; index += 1) {
    const result = response();
    await verifyHandler(request({ pool: VALID_POOL }), result);
    assert.equal(result.statusCode, 200);
  }

  const limited = response();
  await verifyHandler(request({ pool: VALID_POOL }), limited);
  assert.equal(limited.statusCode, 429);
  assert.equal(limited.body.error.code, "CLIENT_RATE_LIMITED");
  assert.equal(limited.headers["X-RateLimit-Limit"], "20");
  assert.ok(limited.headers["Retry-After"]);
  assert.equal(calls, 1);
});

test("accepts array-valued forwarded IP headers without crashing", async () => {
  global.fetch = async () => rpcResponse({ context: { slot: 200 }, value: null });
  const req = request({ pool: VALID_POOL });
  req.headers["x-forwarded-for"] = ["198.51.100.7"];
  const result = response();
  await verifyHandler(req, result);
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.data.poolAccount.slot, 200);
});

test("requires at least one valid pool address or transaction signature", async () => {
  global.fetch = async () => { throw new Error("RPC must not be called."); };
  const missing = response();
  await verifyHandler(request(), missing);
  assert.equal(missing.statusCode, 400);
  assert.equal(missing.body.error.code, "MISSING_EVIDENCE");

  const invalid = response();
  await verifyHandler(request({ pool: "not-a-solana-address" }), invalid);
  assert.equal(invalid.statusCode, 400);
  assert.equal(invalid.body.error.code, "INVALID_POOL_ADDRESS");
});

test("returns read-only pool account owner and transaction slot evidence", async () => {
  const methods = [];
  global.fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    methods.push(body.method);
    if (body.method === "getAccountInfo") {
      return rpcResponse({
        context: { slot: 321 },
        value: { owner: "TokenProgram111111111111111111111111111111", lamports: 123456, executable: false, data: ["", "base64"] }
      });
    }
    return rpcResponse({
      slot: 654,
      blockTime: 1_800_000_000,
      meta: { err: null }
    });
  };

  const result = response();
  await verifyHandler(request({ pool: VALID_POOL, signature: VALID_SIGNATURE }), result);
  assert.equal(result.statusCode, 200);
  assert.equal(result.body.data.poolAccount.exists, true);
  assert.equal(result.body.data.poolAccount.owner, "TokenProgram111111111111111111111111111111");
  assert.equal(result.body.data.poolAccount.slot, 321);
  assert.equal(result.body.data.transaction.found, true);
  assert.equal(result.body.data.transaction.slot, 654);
  assert.equal(result.body.data.transaction.status, "confirmed");
  assert.deepEqual(methods.sort(), ["getAccountInfo", "getTransaction"]);
});

test("reports missing accounts and unconfirmed transactions without inventing evidence", async () => {
  global.fetch = async (_url, options) => {
    const method = JSON.parse(options.body).method;
    return rpcResponse(method === "getAccountInfo"
      ? { context: { slot: 100 }, value: null }
      : null);
  };
  const result = response();
  await verifyHandler(request({ pool: VALID_POOL, signature: VALID_SIGNATURE }), result);
  assert.equal(result.body.data.poolAccount.exists, false);
  assert.equal(result.body.data.poolAccount.owner, null);
  assert.equal(result.body.data.transaction.found, false);
  assert.equal(result.body.data.transaction.status, "not_found");
});

test("returns retry metadata when the Solana RPC rate limits verification", async () => {
  global.fetch = async () => ({
    ok: false,
    status: 429,
    headers: { get: (name) => name === "Retry-After" ? "45" : null }
  });
  const result = response();
  await verifyHandler(request({ pool: VALID_POOL }), result);
  assert.equal(result.statusCode, 503);
  assert.equal(result.body.error.code, "RPC_RATE_LIMITED");
  assert.equal(result.headers["Retry-After"], "45");
});

test("reports Solana RPC timeouts separately from provider errors", async () => {
  global.fetch = async () => {
    const error = new Error("request timed out");
    error.name = "TimeoutError";
    throw error;
  };
  const result = response();
  await verifyHandler(request({ pool: VALID_POOL }), result);
  assert.equal(result.statusCode, 504);
  assert.equal(result.body.error.code, "RPC_TIMEOUT");
});

test("caches repeated RPC evidence requests", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return rpcResponse({ context: { slot: 200 }, value: null });
  };
  const first = response();
  await verifyHandler(request({ pool: VALID_POOL }), first);
  const second = response();
  await verifyHandler(request({ pool: VALID_POOL }), second);
  assert.equal(first.statusCode, 200);
  assert.equal(second.headers["X-Data-Cache"], "HIT");
  assert.equal(calls, 1);
});
