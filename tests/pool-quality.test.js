import test from "node:test";
import assert from "node:assert/strict";
import {
  assessPoolDataQuality,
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
