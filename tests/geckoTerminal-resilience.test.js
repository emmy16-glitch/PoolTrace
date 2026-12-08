import test from "node:test";
import assert from "node:assert/strict";
import { fetchSolanaDexes, fetchSolanaPools, fetchSolanaPoolsByDex, fetchSolanaPoolDetails, formatPrice, formatTokenAmount } from "../src/services/geckoTerminal.js";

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


test("discovers Solana DEX identifiers and fetches per-DEX pages through the same-origin API", async () => {
  const requested = [];
  global.fetch = async (url) => {
    const parsed = new URL(url, "https://pooltrace.test");
    requested.push(parsed);
    if (parsed.pathname.endsWith("/dexes")) {
      return jsonResponse(200, {
        data: [
          { id: "pumpswap", attributes: { name: "PumpSwap" } },
          { id: "meteora-damm-v2", attributes: { name: "Meteora DAMM v2" } }
        ]
      });
    }
    return jsonResponse(200, { data: [], included: [] });
  };

  const dexes = await fetchSolanaDexes();
  assert.deepEqual(dexes.dexes.map((dex) => dex.id), ["pumpswap", "meteora-damm-v2"]);
  const pools = await fetchSolanaPoolsByDex("meteora-damm-v2", { page: 3, sort: "h24_tx_count_desc" });
  assert.deepEqual(pools.pools, []);
  assert.equal(requested[0].pathname, "/api/gecko/networks/solana/dexes");
  assert.equal(requested[1].pathname, "/api/gecko/networks/solana/dexes/meteora-damm-v2/pools");
  assert.equal(requested[1].searchParams.get("page"), "3");
  assert.equal(requested[1].searchParams.get("sort"), "h24_tx_count_desc");
});

test("forces a direct pool detail recheck past both browser and edge caches", async () => {
  let requestedUrl = null;
  let fetchOptions = null;
  global.fetch = async (url, options) => {
    requestedUrl = new URL(url, "https://pooltrace.test");
    fetchOptions = options;
    return jsonResponse(200, { data: [{
      id: "solana_So11111111111111111111111111111111111111112",
      attributes: { address: "So11111111111111111111111111111111111111112", reserve_in_usd: "125000" },
      relationships: {}
    }], included: [] }, { "X-Data-Cache": "REFRESH", "X-Data-Fetched-At": new Date().toISOString() });
  };
  const result = await fetchSolanaPoolDetails("So11111111111111111111111111111111111111112", { forceRefresh: true });
  assert.equal(requestedUrl.searchParams.get("fresh"), "1");
  assert.equal(fetchOptions.cache, "no-store");
  assert.equal(fetchOptions.headers["Cache-Control"], "no-cache");
  assert.equal(result.liquidityUsd, 125000);
});

test("rejects invalid DEX identifiers before making a request", async () => {
  let calls = 0;
  global.fetch = async () => { calls += 1; return jsonResponse(200, { data: [] }); };
  await assert.rejects(() => fetchSolanaPoolsByDex("../pools"));
  assert.equal(calls, 0);
});

test("preserves original proxy timestamp through client cache",async()=>{const stamp=new Date(Date.now()-30000).toISOString();global.fetch=async()=>jsonResponse(200,{data:[],included:[]},{"X-Data-Fetched-At":stamp});const first=await fetchSolanaPools({page:899});const second=await fetchSolanaPools({page:899});assert.equal(first.providerFetchedAt,stamp);assert.equal(second.fetchedAt,stamp);assert.equal(second.providerFetchedAt,stamp);});

test("maps the provider-reported quote-token USD price for read-only exit estimates", async () => {
  global.fetch = async () => jsonResponse(200, {
    data: [{
      id: "solana_quoteprice",
      attributes: {
        address: "So11111111111111111111111111111111111111112",
        reserve_in_usd: "200000",
        base_token_price_usd: "100",
        quote_token_price_usd: "1"
      },
      relationships: {
        base_token: { data: { id: "solana_base" } },
        quote_token: { data: { id: "solana_quote" } },
        dex: { data: { id: "pumpswap" } }
      }
    }],
    included: [
      { id: "solana_base", attributes: { symbol: "BASE", address: "So11111111111111111111111111111111111111112" } },
      { id: "solana_quote", attributes: { symbol: "USDC", address: "So11111111111111111111111111111111111111112" } },
      { id: "pumpswap", attributes: { name: "PumpSwap" } }
    ]
  });
  const result = await fetchSolanaPools({ page: 996 });
  assert.equal(result.pools[0].quoteTokenPriceUsd, 1);
  assert.equal(result.pools[0].quoteSymbol, "USDC");
});


test("preserves structured provider rate-limit details for discovery callers", async () => {
  let calls = 0;
  global.fetch = async () => {
    calls += 1;
    return jsonResponse(503, {
      error: {
        code: "PROVIDER_RATE_LIMITED",
        message: "GeckoTerminal is rate limiting requests. Wait before retrying.",
        retryAfter: "30"
      }
    }, { "Retry-After": "30" });
  };

  await assert.rejects(
    () => fetchSolanaPoolsByDex("pumpswap", { page: 9 }),
    (error) => error.status === 503 &&
      error.code === "PROVIDER_RATE_LIMITED" &&
      error.retryAfter === "30" &&
      /Wait before retrying/.test(error.message)
  );
  assert.equal(calls, 1);
});

test("formats provider pool-name and DEX fallbacks when included resources are absent", async () => {
  global.fetch = async () => jsonResponse(200, {
    data: [{
      id: "solana_fallback",
      attributes: {
        address: "So11111111111111111111111111111111111111112",
        name: "TEST/SOL 2.5%"
      },
      relationships: {
        base_token: { data: { id: "solana_base" } },
        quote_token: { data: { id: "solana_quote" } },
        dex: { data: { id: "meteora-damm-v2" } }
      }
    }],
    included: []
  });

  const result = await fetchSolanaPools({ page: 998 });
  assert.equal(result.pools[0].pair, "TEST/SOL");
  assert.equal(result.pools[0].dex, "Meteora Damm V2");
});


test("formats small token amounts and prices without unnecessary scientific notation", () => {
  assert.equal(formatTokenAmount(5.481e-9), "0.000000005481");
  assert.equal(formatTokenAmount(270.861083), "270.8611");
  assert.equal(formatPrice(5.7e-11), "$0.000000000057");
  assert.equal(formatPrice(0.000025), "$0.000025");
});
