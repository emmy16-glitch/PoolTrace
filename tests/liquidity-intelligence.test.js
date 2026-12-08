import test from "node:test";
import assert from "node:assert/strict";
import { resetGeckoTerminalCacheForTests } from "../src/services/geckoTerminal.js";
import {
  buildLiquidityIntelligence,
  discoverSupportedLiquidityPools,
  scanSupportedPoolLiquidityEvents
} from "../src/services/liquidityIntelligence.js";

function pool(address, dex, liquidityUsd) {
  return { address, dex, dexId: dex.toLowerCase().replaceAll(" ", "_"), pair: address, liquidityUsd };
}

function event(id, kind, timestamp, volumeUsd, sender = "Sender111111111111111111111111111111111") {
  return { id, kind, timestamp, volumeUsd, sender, txHash: "Tx" + id };
}

test("flags a material removal using event value against current reported TVL", () => {
  const firstPool = pool("PoolA111111111111111111111111111111111", "Meteora DAMM v2", 1_000_000);
  const secondPool = pool("PoolB111111111111111111111111111111111", "PumpSwap", 2_000_000);
  const removalTime = 1_800_000_000_000;
  const result = buildLiquidityIntelligence([
    {
      pool: firstPool,
      status: "success",
      events: [event("remove-a", "remove", removalTime, 120_000)]
    },
    {
      pool: secondPool,
      status: "success",
      events: [event("add-b", "add", removalTime + 60 * 60_000, 150_000)]
    }
  ], { now: removalTime + 2 * 60 * 60_000 });

  assert.equal(result.largeRemovals.length, 1);
  assert.equal(result.largeRemovals[0].severity, "high");
  assert.equal(result.largeRemovals[0].eventToCurrentTvlPct, 12);
  assert.equal(result.summary.removeVolumeUsd, 120_000);
  assert.equal(result.summary.addVolumeUsd, 150_000);
  assert.equal(result.summary.netSampleFlowUsd, 30_000);
});

test("reports a possible cross-pool pattern only for the same sender removing then adding", () => {
  const firstPool = pool("PoolA111111111111111111111111111111111", "Meteora DAMM v2", 1_000_000);
  const secondPool = pool("PoolB111111111111111111111111111111111", "PumpSwap", 2_000_000);
  const removalTime = 1_800_000_000_000;
  const sender = "SameSender1111111111111111111111111111111";
  const result = buildLiquidityIntelligence([
    {
      pool: firstPool,
      status: "success",
      events: [event("remove-a", "remove", removalTime, 120_000, sender)]
    },
    {
      pool: secondPool,
      status: "success",
      events: [event("add-b", "add", removalTime + 90 * 60_000, 110_000, sender)]
    }
  ], { now: removalTime + 2 * 60 * 60_000 });

  assert.equal(result.crossPoolSenders.length, 1);
  assert.equal(result.possibleReallocations.length, 1);
  assert.equal(result.possibleReallocations[0].elapsedMinutes, 90);
  assert.match(result.possibleReallocations[0].rule, /transaction sender/);
});

test("does not infer cross-pool movement from different senders, same-pool events, or events outside six hours", () => {
  const firstPool = pool("PoolA111111111111111111111111111111111", "Meteora DAMM v2", 1_000_000);
  const secondPool = pool("PoolB111111111111111111111111111111111", "PumpSwap", 2_000_000);
  const start = 1_800_000_000_000;
  const result = buildLiquidityIntelligence([
    {
      pool: firstPool,
      status: "success",
      events: [
        event("remove-same-pool", "remove", start, 50_000, "SenderA"),
        event("add-same-pool", "add", start + 5 * 60_000, 50_000, "SenderA"),
        event("remove-different", "remove", start + 10 * 60_000, 50_000, "SenderB")
      ]
    },
    {
      pool: secondPool,
      status: "success",
      events: [
        event("add-different", "add", start + 20 * 60_000, 50_000, "SenderC"),
        event("add-too-late", "add", start + 7 * 60 * 60_000, 50_000, "SenderB")
      ]
    }
  ], { now: start + 8 * 60 * 60_000 });

  assert.equal(result.possibleReallocations.length, 0);
});

test("keeps missing TVL and USD values out of size-based alerts", () => {
  const noTvlPool = pool("PoolNoTvl111111111111111111111111111111", "PumpSwap", null);
  const knownTvlPool = pool("PoolKnownTvl11111111111111111111111111111", "Meteora DAMM v2", 500_000);
  const start = 1_800_000_000_000;
  const result = buildLiquidityIntelligence([
    {
      pool: noTvlPool,
      status: "success",
      events: [event("unknown-tvl", "remove", start, 100_000)]
    },
    {
      pool: knownTvlPool,
      status: "success",
      events: [event("unknown-volume", "remove", start + 1, null)]
    }
  ], { now: start + 1000 });

  assert.equal(result.events.length, 2);
  assert.equal(result.largeRemovals.length, 0);
  assert.equal(result.summary.removeVolumeUsd, 100_000);
});

test("scans only the ten highest-liquidity supported pools with bounded concurrency", async () => {
  const originalFetch = global.fetch;
  let active = 0;
  let maximumActive = 0;
  const requestedAddresses = [];
  global.fetch = async (url) => {
    const address = new URL(url, "https://pooltrace.test").pathname.split("/pools/")[1].split("/")[0];
    requestedAddresses.push(address);
    active += 1;
    maximumActive = Math.max(maximumActive, active);
    await new Promise((resolve) => setTimeout(resolve, 2));
    active -= 1;
    return {
      ok: true,
      headers: { get: () => null },
      async json() { return { data: [], meta: { next_cursor: null } }; }
    };
  };

  try {
    const supported = Array.from({ length: 12 }, (_, index) =>
      pool("Supported" + index + "1111111111111111111111111111", "PumpSwap", (12 - index) * 1000)
    );
    const unsupported = pool("Unsupported111111111111111111111111111", "Raydium", 99_000_000);
    const result = await scanSupportedPoolLiquidityEvents(
      [...supported, unsupported],
      { limit: 10, concurrency: 2, perPage: 50 }
    );

    assert.equal(result.supportedPoolCount, 12);
    assert.equal(result.selectedPoolCount, 10);
    assert.equal(result.scannedPoolCount, 10);
    assert.equal(requestedAddresses.length, 10);
    assert.ok(maximumActive <= 2);
    assert.ok(maximumActive >= 2);
    assert.ok(!requestedAddresses.includes(unsupported.address));
    assert.ok(requestedAddresses.includes(supported[0].address));
    assert.ok(!requestedAddresses.includes(supported[11].address));
  } finally {
    global.fetch = originalFetch;
  }
});


test("stops a broad event scan after a global provider configuration failure", async () => {
  const originalFetch = global.fetch;
  let requestCount = 0;
  global.fetch = async () => {
    requestCount += 1;
    return {
      ok: false,
      status: 503,
      headers: { get: () => null },
      async json() {
        return { error: {
          code: "PROVIDER_NOT_CONFIGURED",
          message: "Liquidity events are not configured.",
          retryAfter: "60"
        } };
      }
    };
  };

  try {
    const supported = Array.from({ length: 10 }, (_, index) =>
      pool("NoKeyPool" + index + "1111111111111111111111111", "PumpSwap", (10 - index) * 1000)
    );
    await assert.rejects(
      () => scanSupportedPoolLiquidityEvents(supported, { limit: 10, concurrency: 2 }),
      (error) => error.code === "PROVIDER_NOT_CONFIGURED" &&
        error.retryAfter === "60" &&
        /not configured/i.test(error.message)
    );
    assert.equal(requestCount, 2);
  } finally {
    global.fetch = originalFetch;
  }
});

test("exports an auditable CSV with source, pool, event and Solscan evidence", async () => {
  const { buildLiquidityRadarCsv } = await import("../src/services/liquidityIntelligence.js");
  const timestamp = 1_800_000_000_000;
  const targetPool = pool("PoolA111111111111111111111111111111111", "PumpSwap", 1_000_000);
  targetPool.pair = "SOL, USDC";
  const sender = 'Sender"Quoted111111111111111111111111111111';
  const csv = buildLiquidityRadarCsv([{
    pool: targetPool,
    status: "success",
    events: [{
      ...event("event-1", "remove", timestamp, 100_000, sender),
      blockNumber: 12345
    }]
  }], { completedAt: new Date(timestamp + 1000).toISOString() });

  assert.match(csv, /"source","scan_completed_at","pool_pair"/);
  assert.match(csv, /"CoinGecko API"/);
  assert.match(csv, /"SOL, USDC"/);
  assert.match(csv, /"Sender""Quoted/);
  assert.ok(csv.includes('"10.0000"'));
  assert.ok(csv.includes("https://solscan.io/account/"));
  assert.ok(csv.includes("https://solscan.io/tx/"));
});

test("CSV export contains a header even when no provider events were returned", async () => {
  const { buildLiquidityRadarCsv } = await import("../src/services/liquidityIntelligence.js");
  const csv = buildLiquidityRadarCsv([]);
  assert.match(csv, /^"source","scan_completed_at"/);
  assert.equal(csv.split("\r\n").filter(Boolean).length, 1);
});


test("suppresses event-to-current-TVL ratios for near-zero liquidity and extreme ratios", () => {
  const tinyPool = pool("TinyPool11111111111111111111111111111", "PumpSwap", 0.000002);
  const normalPool = pool("NormalPool111111111111111111111111111", "Meteora DAMM v2", 20_000);
  const timestamp = 1_800_000_000_000;
  const result = buildLiquidityIntelligence([
    { pool: tinyPool, status: "success", events: [event("huge-event", "remove", timestamp, 34_520_000)] },
    { pool: normalPool, status: "success", events: [event("large-event", "remove", timestamp + 1, 300_000)] }
  ], { now: timestamp + 10_000 });

  const tinyEvent = result.events.find((item) => item.id === "huge-event");
  const normalEvent = result.events.find((item) => item.id === "large-event");
  assert.ok(tinyEvent);
  assert.ok(normalEvent);
  assert.equal(tinyEvent.eventToCurrentTvlPct, null);
  assert.match(tinyEvent.comparisonSuppressedReason, /below the \$10,000 comparison floor/);
  assert.equal(normalEvent.eventToCurrentTvlPct, null);
  assert.match(normalEvent.comparisonSuppressedReason, /1,000% sanity limit/);
  assert.equal(result.largeRemovals.length, 0);
});

test("neutralizes spreadsheet formulas in untrusted CSV text fields", async () => {
  const { buildLiquidityRadarCsv } = await import("../src/services/liquidityIntelligence.js");
  const targetPool = pool("PoolA111111111111111111111111111111111", "PumpSwap", 1_000_000);
  targetPool.pair = "=HYPERLINK(\"https://evil.example\",\"click\")";
  const csv = buildLiquidityRadarCsv([{
    pool: targetPool,
    status: "success",
    events: [event("event-2", "add", 1_800_000_000_000, 100, "@SUM(A1:A2)")]
  }]);
  assert.ok(csv.includes("\"'=HYPERLINK"));
  assert.ok(csv.includes("\"'@SUM"));
});



test("continues DEX pagination when a page repeats pools already discovered", async () => {
  const originalFetch = global.fetch;
  resetGeckoTerminalCacheForTests();
  const requested = [];
  const firstAddress = "So11111111111111111111111111111111111111112";
  const secondAddress = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
  global.fetch = async (url) => {
    const parsed = new URL(url, "https://pooltrace.test");
    requested.push(parsed);
    const parts = parsed.pathname.split("/");
    const dexId = parts[6];
    const page = Number(parsed.searchParams.get("page"));
    const address = dexId !== "pumpswap"
      ? null
      : page === 3
        ? secondAddress
        : firstAddress;
    return {
      ok: true,
      headers: { get: () => null },
      async json() {
        return {
          data: address ? [{
            id: "solana_" + address,
            attributes: { address, name: "TEST/SOL", reserve_in_usd: "50000", volume_usd: { h24: "100000" } },
            relationships: { dex: { data: { id: dexId } } }
          }] : [],
          included: []
        };
      }
    };
  };

  try {
    const result = await discoverSupportedLiquidityPools({ pagesPerDex: 3 });
    assert.equal(result.candidatePoolCount, 2);
    assert.equal(result.pagesScanned, 4);
    assert.ok(requested.some((url) => url.pathname.includes("/dexes/pumpswap/pools") && url.searchParams.get("page") === "3"));
  } finally {
    global.fetch = originalFetch;
    resetGeckoTerminalCacheForTests();
  }
});

test("discovers supported pools from paginated PumpSwap and Meteora DEX feeds", async () => {
  const originalFetch = global.fetch;
  resetGeckoTerminalCacheForTests();
  const requested = [];
  const pumpAddress = "So11111111111111111111111111111111111111112";
  const meteoraAddress = "11111111111111111111111111111111";
  global.fetch = async (url) => {
    const parsed = new URL(url, "https://pooltrace.test");
    requested.push(parsed);
    const parts = parsed.pathname.split("/");
    const dexId = parts[6];
    const isFirstPage = parsed.searchParams.get("page") === "1";
    const address = dexId === "pumpswap" ? pumpAddress : meteoraAddress;
    return {
      ok: true,
      headers: { get: () => null },
      async json() {
        return {
          data: isFirstPage ? [{
            id: "solana_" + address,
            attributes: { address, name: "TEST/SOL", reserve_in_usd: "50000", volume_usd: { h24: "100000" } },
            relationships: { dex: { data: { id: dexId } } }
          }] : [],
          included: []
        };
      }
    };
  };

  try {
    const result = await discoverSupportedLiquidityPools({ pagesPerDex: 2 });
    assert.equal(result.candidatePoolCount, 2);
    assert.equal(result.rankablePoolCount, 2);
    assert.equal(result.anomalousPoolCount, 0);
    assert.equal(result.pagesScanned, 4);
    assert.deepEqual(new Set(requested.map((url) => url.pathname.split("/")[6])), new Set(["pumpswap", "meteora-damm-v2"]));
    assert.ok(requested.some((url) => url.searchParams.get("page") === "2"));
  } finally {
    global.fetch = originalFetch;
    resetGeckoTerminalCacheForTests();
  }
});

test("pauses a DEX after a provider rate limit instead of retrying another sort", async () => {
  const originalFetch = global.fetch;
  resetGeckoTerminalCacheForTests();
  const requested = [];
  global.fetch = async (url) => {
    const parsed = new URL(url, "https://pooltrace.test");
    requested.push(parsed);
    const dexId = parsed.pathname.split("/")[6];
    const page = Number(parsed.searchParams.get("page"));
    const sort = parsed.searchParams.get("sort");
    if (dexId === "pumpswap" && page === 1 && sort === "h24_volume_usd_desc") {
      return {
        ok: false,
        status: 503,
        headers: { get: (name) => name === "Retry-After" ? "30" : null },
        async json() {
          return { error: {
            code: "PROVIDER_RATE_LIMITED",
            message: "GeckoTerminal is rate limiting requests. Wait before retrying.",
            retryAfter: "30"
          } };
        }
      };
    }
    return {
      ok: true,
      headers: { get: () => null },
      async json() { return { data: [], included: [] }; }
    };
  };

  try {
    const result = await discoverSupportedLiquidityPools({ pagesPerDex: 3 });
    assert.equal(result.candidatePoolCount, 0);
    assert.equal(result.failedPages.length, 1);
    assert.equal(result.failedPages[0].code, "PROVIDER_RATE_LIMITED");
    assert.equal(result.failedPages[0].rateLimited, true);
    assert.equal(result.failedPages[0].retryAfter, "30");
    assert.equal(result.fallbackPages.length, 0);
    assert.equal(result.pagesChecked, 2);
    assert.equal(result.unattemptedPages, 2);
    assert.equal(result.dexes.find((dex) => dex.dexId === "pumpswap").stopReason, "provider_rate_limited");
    assert.equal(requested.some((url) => url.searchParams.get("sort") === "h24_tx_count_desc"), false);
    assert.equal(requested.some((url) => url.pathname.includes("/dexes/pumpswap/pools") && url.searchParams.get("page") === "2"), false);
  } finally {
    global.fetch = originalFetch;
    resetGeckoTerminalCacheForTests();
  }
});

test("stops a DEX after two failed discovery pages in a row", async () => {
  const originalFetch = global.fetch;
  resetGeckoTerminalCacheForTests();
  const requested = [];
  global.fetch = async (url) => {
    const parsed = new URL(url, "https://pooltrace.test");
    requested.push(parsed);
    const parts = parsed.pathname.split("/");
    const dexId = parts[6];
    if (dexId === "pumpswap") {
      return { ok: false, status: 500, headers: { get: () => null }, async json() { return {}; } };
    }
    return {
      ok: true,
      headers: { get: () => null },
      async json() { return { data: [], included: [] }; }
    };
  };

  try {
    const result = await discoverSupportedLiquidityPools({ pagesPerDex: 5 });
    assert.equal(result.candidatePoolCount, 0);
    assert.equal(result.failedPages.filter((page) => page.dexId === "pumpswap").length, 2);
    assert.equal(requested.some((url) => url.pathname.includes("/dexes/pumpswap/pools") && url.searchParams.get("page") === "3"), false);
  } finally {
    global.fetch = originalFetch;
    resetGeckoTerminalCacheForTests();
  }
});

test("falls back to transaction-count sorting after a transient volume-page failure", async () => {
  const originalFetch = global.fetch;
  resetGeckoTerminalCacheForTests();
  const requested = [];
  const poolAddress = "So11111111111111111111111111111111111111112";
  global.fetch = async (url) => {
    const parsed = new URL(url, "https://pooltrace.test");
    requested.push(parsed);
    const dexId = parsed.pathname.split("/")[6];
    const page = Number(parsed.searchParams.get("page"));
    const sort = parsed.searchParams.get("sort");
    if (dexId === "pumpswap" && sort === "h24_volume_usd_desc") {
      return { ok: false, status: 503, headers: { get: () => null }, async json() { return {}; } };
    }
    const address = dexId === "pumpswap" && page === 1 ? poolAddress : null;
    return {
      ok: true,
      headers: { get: () => null },
      async json() {
        return {
          data: address ? [{
            id: "solana_" + address,
            attributes: { address, name: "TEST/SOL", reserve_in_usd: "50000", volume_usd: { h24: "100000" } },
            relationships: { dex: { data: { id: dexId } } }
          }] : [],
          included: []
        };
      }
    };
  };
  try {
    const result = await discoverSupportedLiquidityPools({ pagesPerDex: 1 });
    assert.equal(result.candidatePoolCount, 1);
    assert.equal(result.pagesChecked, 2);
    assert.equal(result.failedPages.length, 0);
    assert.deepEqual(result.fallbackPages.map((page) => [page.dexId, page.page, page.sort]), [
      ["pumpswap", 1, "h24_tx_count_desc"]
    ]);
    assert.ok(requested.some((url) => url.pathname.endsWith("/dexes/pumpswap/pools") && url.searchParams.get("sort") === "h24_tx_count_desc"));
  } finally {
    global.fetch = originalFetch;
    resetGeckoTerminalCacheForTests();
  }
});


test("explains removals whose event value exceeds current reported TVL", () => {
  const targetPool = pool("PoolLargeRatio111111111111111111111111", "PumpSwap", 50_000);
  const timestamp = 1_800_000_000_000;
  const result = buildLiquidityIntelligence([{
    pool: targetPool,
    status: "success",
    events: [event("over-current-tvl", "remove", timestamp, 96_380)]
  }], { now: timestamp + 1_000 });
  assert.equal(result.events[0].eventToCurrentTvlPct, 192.76);
  assert.match(result.events[0].comparisonNote, /not the percentage of historical reserves/);
});

test("detects tiny same-sender follow-up adds without calling them reversals", () => {
  const targetPool = pool("PoolFollowUp11111111111111111111111111111", "PumpSwap", 250_000);
  const timestamp = 1_800_000_000_000;
  const sender = "SameSenderFollowUp11111111111111111111111";
  const result = buildLiquidityIntelligence([{
    pool: targetPool,
    status: "success",
    events: [
      event("large-removal", "remove", timestamp, 100_000, sender),
      event("small-add", "add", timestamp + 1_000, 1.2, sender)
    ]
  }], { now: timestamp + 2_000 });
  assert.equal(result.smallFollowUpAdds.length, 1);
  assert.equal(result.smallFollowUpAdds[0].elapsedSeconds, 1);
  assert.equal(result.smallFollowUpAdds[0].samePool, true);
  assert.match(result.smallFollowUpAdds[0].note, /does not prove reversal/);
});
