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
  assert.equal(result.topPoolSharePct, 75);
  assert.equal(result.topFiveSharePct, 100);
  assert.equal(result.hhi, 6250);
  assert.deepEqual(result.topPools.map((pool) => [pool.address, pool.sharePct]), [
    ["pool-a", 75],
    ["pool-b", 25]
  ]);
});

test("keeps concentration unavailable when no positive TVL is reported", () => {
  assert.deepEqual(buildPoolConcentration([
    { address: "pool-a", liquidityUsd: null },
    { address: "pool-b", liquidityUsd: 0 }
  ]), {
    poolCount: 2,
    tvlPoolCount: 0,
    totalLiquidityUsd: null,
    topPoolSharePct: null,
    topFiveSharePct: null,
    hhi: null,
    topPools: []
  });
});
