import test from "node:test";
import assert from "node:assert/strict";
import {
  assessPoolDataQuality,
  assessTvlStability,
  buildPoolQualityReport,
  getRankablePools
} from "../src/services/poolQuality.js";

function pool(overrides = {}) {
  return {
    address: "So11111111111111111111111111111111111111112",
    pair: "SOL/USDC",
    baseSymbol: "SOL",
    quoteSymbol: "USDC",
    baseTokenAddress: "So11111111111111111111111111111111111111112",
    quoteTokenAddress: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
    liquidityUsd: 1_000_000,
    volumeUsd: 800_000,
    priceUsd: 100,
    priceChange24h: 4,
    ...overrides
  };
}

test("keeps ordinary provider pool records rankable", () => {
  const quality = assessPoolDataQuality(pool());
  assert.equal(quality.isAnomalous, false);
  assert.equal(quality.rankable, true);
  assert.equal(quality.flagCount, 0);
});

test("flags lookalike non-ASCII symbols and repeated pair symbols", () => {
  const quality = assessPoolDataQuality(pool({
    baseSymbol: "UЅDT",
    quoteSymbol: "USDT"
  }));
  assert.equal(quality.isAnomalous, true);
  assert.ok(quality.flags.some((flag) => flag.code === "non_ascii_token_symbol"));
  assert.ok(quality.flags.some((flag) => flag.code === "duplicate_pair_symbol"));
});

test("flags near-zero liquidity paired with material volume and extreme price moves", () => {
  const quality = assessPoolDataQuality(pool({
    liquidityUsd: 0.000002,
    volumeUsd: 34_520_000,
    priceChange24h: 33_000_000
  }));
  assert.equal(quality.rankable, false);
  assert.ok(quality.flags.some((flag) => flag.code === "near_zero_liquidity_volume_mismatch"));
  assert.ok(quality.flags.some((flag) => flag.code === "extreme_price_change"));
});

test("summarizes flagged and rankable records without mutating source pools", () => {
  const clean = pool();
  const bad = pool({
    address: "BadPool111111111111111111111111111111111",
    baseSymbol: "UЅDT",
    quoteSymbol: "USDT",
    liquidityUsd: 0.000002,
    volumeUsd: 10_000_000
  });
  const report = buildPoolQualityReport([clean, bad]);
  assert.equal(report.reviewedCount, 2);
  assert.equal(report.flaggedCount, 1);
  assert.equal(report.anomalousCount, 1);
  assert.equal(report.rankableCount, 1);
  assert.deepEqual(getRankablePools([clean, bad]).map((item) => item.address), [clean.address]);
  assert.equal(bad.qualityFlags, undefined);
});


test("excludes zero-liquidity pools from rankings, including material-volume mismatches", () => {
  const quality = assessPoolDataQuality(pool({
    liquidityUsd: 0,
    volumeUsd: 250_000
  }));
  assert.equal(quality.rankable, false);
  assert.ok(quality.flags.some((flag) => flag.code === "zero_reported_liquidity"));
  assert.ok(quality.flags.some((flag) => flag.code === "near_zero_liquidity_volume_mismatch"));
});

test("excludes a pool whose provider-reported base-token price is exactly zero", () => {
  const quality = assessPoolDataQuality(pool({ priceUsd: 0 }));
  assert.equal(quality.rankable, false);
  assert.ok(quality.flags.some((flag) => flag.code === "zero_base_token_price"));
});


test("material TVL changes are rechecked and excluded from rankings until a stable observation", () => {
  const confirmed = assessTvlStability({
    baselineTvlUsd: 186_500,
    firstRecheckTvlUsd: 0.000001,
    confirmedTvlUsd: 0.000001,
    checkedAt: "2026-12-08T18:18:00.000Z"
  });
  assert.equal(confirmed.status, "unstable_rechecked");
  assert.ok(confirmed.changePct < -99.99);
  assert.equal(confirmed.recheckDifferencePct, 0);

  const quality = assessPoolDataQuality(pool({ tvlStability: confirmed, liquidityUsd: 0.000001, volumeUsd: 50_000 }));
  assert.equal(quality.rankable, false);
  assert.ok(quality.flags.some((flag) => flag.code === "tvl_changed_on_recheck"));

  const disagreeing = assessTvlStability({
    baselineTvlUsd: 186_500,
    firstRecheckTvlUsd: 90_000,
    confirmedTvlUsd: 20_000
  });
  assert.equal(disagreeing.status, "unstable");
  const failed = assessTvlStability({
    baselineTvlUsd: 186_500,
    firstRecheckTvlUsd: 0.000001,
    recheckError: "Second read timed out"
  });
  assert.equal(failed.status, "changed_unconfirmed");
  assert.equal(assessTvlStability({ baselineTvlUsd: 9_999, firstRecheckTvlUsd: 1 }).status, "not_comparable");
});


test("a previously flagged low-TVL pool can be cleared only after two consistent direct reads", () => {
  const cleared = assessTvlStability({
    baselineTvlUsd: 0.000001,
    firstRecheckTvlUsd: 0.000001,
    confirmedTvlUsd: 0.000001,
    allowLowBaseline: true,
    baselineSource: "recent stable history"
  });
  assert.equal(cleared.status, "stable");
  const changedAgain = assessTvlStability({
    baselineTvlUsd: 0.000001,
    firstRecheckTvlUsd: 0.000001,
    confirmedTvlUsd: 0.00001,
    allowLowBaseline: true
  });
  assert.equal(changedAgain.status, "unstable");
});
