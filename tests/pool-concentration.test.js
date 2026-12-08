import test from "node:test";
import assert from "node:assert/strict";
import { buildPoolConcentration } from "../src/services/marketSignals.js";

test("calculates concentration from positive provider TVL only", () => {
  const result = buildPoolConcentration([
    { address: "pool-a", liquidityUsd: 750 },
    { address: "pool-b", liquidityUsd: 250 },
    { address: "pool-c", liquidityUsd: null },
    { address: "pool-d", liquidityUsd: -10 }
  ]);

  assert.equal(result.poolCount, 4);
  assert.equal(result.tvlPoolCount, 2);
  assert.equal(result.totalLiquidityUsd, 1000);
  assert.equal(result.medianLiquidityUsd, 500);
  assert.equal(result.topPoolSharePct, 75);
  assert.equal(result.topFiveSharePct, 100);
  assert.equal(result.hhi, 6250);
  assert.equal(result.concentrationWarning, false);
  assert.equal(result.topPool.address, "pool-a");
  assert.deepEqual(result.topPools.map((pool) => [pool.address, pool.sharePct]), [
    ["pool-a", 75],
    ["pool-b", 25]
  ]);
});

test("keeps concentration unavailable when no positive TVL is reported", () => {
  const result = buildPoolConcentration([
    { address: "pool-a", liquidityUsd: null },
    { address: "pool-b", liquidityUsd: 0 }
  ]);
  assert.equal(result.poolCount, 2);
  assert.equal(result.rankablePoolCount, 1);
  assert.equal(result.excludedAnomalousCount, 1);
  assert.equal(result.tvlPoolCount, 0);
  assert.equal(result.totalLiquidityUsd, null);
  assert.equal(result.rawTotalLiquidityUsd, null);
  assert.equal(result.medianLiquidityUsd, null);
  assert.equal(result.topPoolSharePct, null);
  assert.equal(result.rawTopPoolSharePct, null);
  assert.equal(result.topFiveSharePct, null);
  assert.equal(result.hhi, null);
  assert.equal(result.concentrationWarning, false);
  assert.equal(result.rawConcentrationWarning, false);
  assert.equal(result.rawTopPool, null);
  assert.equal(result.rawTopPoolAnomalous, false);
  assert.equal(result.topPool, null);
  assert.deepEqual(result.topPools, []);
});


test("warns when one loaded pool dominates reported liquidity", () => {
  const result = buildPoolConcentration([
    { address: "pool-dominant", liquidityUsd: 981 },
    { address: "pool-other", liquidityUsd: 19 }
  ]);
  assert.equal(result.topPoolSharePct, 98.1);
  assert.equal(result.concentrationWarning, true);
  assert.equal(result.topPool.address, "pool-dominant");
});


test("excludes anomalous pools from ranked TVL but preserves the raw concentration warning", async () => {
  const { assessPoolDataQuality } = await import("../src/services/poolQuality.js");
  const suspicious = {
    address: "suspicious-pool",
    baseSymbol: "UЅDT",
    quoteSymbol: "USDT",
    liquidityUsd: 1_590_000_000,
    volumeUsd: 34_520_000
  };
  const ordinary = { address: "ordinary-pool", liquidityUsd: 30_000_000 };
  const result = buildPoolConcentration([suspicious, ordinary]);
  assert.equal(assessPoolDataQuality(suspicious).isAnomalous, true);
  assert.equal(result.totalLiquidityUsd, 30_000_000);
  assert.equal(result.topPool.address, "ordinary-pool");
  assert.equal(result.excludedAnomalousCount, 1);
  assert.equal(result.rawTopPool.address, "suspicious-pool");
  assert.equal(result.rawTopPoolAnomalous, true);
  assert.equal(result.rawConcentrationWarning, true);
  assert.ok(result.rawTopPoolSharePct > 98);
});
