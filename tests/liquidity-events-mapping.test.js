import test from "node:test";
import assert from "node:assert/strict";
import {
  fetchPoolLiquidityEvents,
  fetchSolanaPools,
  formatTokenAmount,
  isLiquidityEventsSupported
} from "../src/services/geckoTerminal.js";

test("recognizes PumpSwap pools by provider DEX identifier", () => {
  assert.equal(isLiquidityEventsSupported({ dexId: "pump_swap", dex: "PumpSwap" }), true);
  assert.equal(isLiquidityEventsSupported({ dexId: "pumpswap", dex: "Pump Swap" }), true);
});

test("recognizes Meteora DAMM v2 but not generic Meteora pools", () => {
  assert.equal(isLiquidityEventsSupported({ dexId: "meteora-damm-v2", dex: "Meteora DAMM V2" }), true);
  assert.equal(isLiquidityEventsSupported({ dexId: "meteora", dex: "Meteora" }), false);
  assert.equal(isLiquidityEventsSupported({ dexId: "meteora_dlmm", dex: "Meteora DLMM" }), false);
});

test("does not claim support for other Solana DEXes", () => {
  assert.equal(isLiquidityEventsSupported({ dexId: "raydium", dex: "Raydium" }), false);
  assert.equal(isLiquidityEventsSupported({ dexId: "orca", dex: "Orca" }), false);
  assert.equal(isLiquidityEventsSupported(null), false);
});


test("keeps transaction totals unavailable when either provider count is missing", async () => {
  const originalFetch = global.fetch;
  const tokenResources = [
    { id: "solana_base", type: "token", attributes: { address: "base-address", symbol: "BASE" } },
    { id: "solana_quote", type: "token", attributes: { address: "quote-address", symbol: "QUOTE" } },
    { id: "raydium", type: "dex", attributes: { name: "Raydium" } }
  ];
  const poolResource = (address, transactions) => ({
    id: "solana_" + address,
    type: "pool",
    attributes: {
      address,
      name: "BASE / QUOTE",
      transactions: { h24: transactions }
    },
    relationships: {
      base_token: { data: { id: "solana_base", type: "token" } },
      quote_token: { data: { id: "solana_quote", type: "token" } },
      dex: { data: { id: "raydium", type: "dex" } }
    }
  });

  global.fetch = async () => ({
    ok: true,
    status: 200,
    headers: { get: () => null },
    async json() {
      return {
        data: [
          poolResource("PoolWithMissingSells", { buys: 8 }),
          poolResource("PoolWithCompleteCounts", { buys: 8, sells: 5 }),
          poolResource("PoolWithNoCounts", {})
        ],
        included: tokenResources
      };
    }
  });

  try {
    const result = await fetchSolanaPools({ page: 91 });
    assert.equal(result.pools[0].transactions24h, null);
    assert.equal(result.pools[1].transactions24h, 13);
    assert.equal(result.pools[2].transactions24h, null);
  } finally {
    global.fetch = originalFetch;
  }
});

test("formats real token amounts without rounding tiny amounts to zero", () => {
  assert.equal(formatTokenAmount("1250.12345678"), "1,250.123457");
  assert.equal(formatTokenAmount("0.000000012345"), "0.000000012345");
  assert.equal(formatTokenAmount(null), "—");
});


test("maps provider liquidity event fields and preserves its pagination cursor", async () => {
  const originalFetch = global.fetch;
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = new URL(url, "https://pooltrace.test");
    return {
      ok: true,
      status: 200,
      headers: {
        get(name) {
          if (name === "X-Data-Source") return "CoinGecko Pro API";
          if (name === "X-Data-Fetched-At") return "2026-12-05T10:35:00Z";
          return null;
        }
      },
      async json() {
        return {
          data: [{
            id: "event-123",
            type: "liquidity_event",
            attributes: {
              block_number: 389001001,
              tx_hash: "transaction-hash",
              tx_from_address: "wallet-address",
              block_timestamp: "2026-12-05T10:32:18Z",
              kind: "remove",
              base_token_address: "base-token",
              base_token_amount: "125.5",
              quote_token_address: "quote-token",
              quote_token_amount: "250",
              base_token_price_in_usd: "2",
              quote_token_price_in_usd: "1",
              volume_in_usd: "501"
            }
          }],
          meta: { next_cursor: "next-cursor-exact" }
        };
      }
    };
  };

  try {
    const result = await fetchPoolLiquidityEvents("pool-address", {
      kind: "remove",
      minimumUsd: 100,
      cursor: "cursor/from+provider",
      perPage: 50
    });

    assert.equal(requestedUrl.pathname, "/api/solana/pools/pool-address/liquidity-events");
    assert.equal(requestedUrl.searchParams.get("kind"), "remove");
    assert.equal(requestedUrl.searchParams.get("volume_in_usd_greater_than"), "100");
    assert.equal(requestedUrl.searchParams.get("cursor"), "cursor/from+provider");
    assert.equal(requestedUrl.searchParams.get("per_page"), "50");
    assert.equal(result.events[0].kind, "remove");
    assert.equal(result.events[0].volumeUsd, 501);
    assert.equal(result.events[0].baseTokenAmount, "125.5");
    assert.equal(result.events[0].sender, "wallet-address");
    assert.equal(result.nextCursor, "next-cursor-exact");
    assert.equal(result.source, "CoinGecko Pro API");
    assert.equal(result.fetchedAt, "2026-12-05T10:35:00Z");
  } finally {
    global.fetch = originalFetch;
  }
});
