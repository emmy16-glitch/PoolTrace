import test from "node:test";
import assert from "node:assert/strict";
import { buildDataQuality, buildMarketSignals } from "../src/services/marketSignals.js";

function pool(overrides = {}) {
  return {
    address: "So11111111111111111111111111111111111111112",
    pair: "TEST/SOL",
    dex: "Test DEX",
    liquidityUsd: 1_000_000,
    volumeUsd: 800_000,
    priceUsd: 1,
    priceChange24h: 12,
    netBuyVolumeUsd: 300_000,
    buys24h: 180,
    sells24h: 40,
    transactions24h: 220,
    ...overrides
  };
}

test("creates evidence-backed price, turnover, net-flow and transaction-count signals", () => {
  const signals = buildMarketSignals([pool()]);
  assert.deepEqual(new Set(signals.map((signal) => signal.category)), new Set(["price", "turnover", "flow", "activity"]));
  assert.ok(signals.every((signal) => signal.evidence && signal.rule && signal.pool.address));
  assert.ok(signals.find((signal) => signal.category === "flow").evidence.includes("300,000"));
  assert.ok(signals.find((signal) => signal.category === "turnover").evidence.includes("800,000"));
});

test("does not create signals from missing metrics or treat them as zero", () => {
  const signals = buildMarketSignals([pool({
    liquidityUsd: null,
    volumeUsd: null,
    priceChange24h: null,
    netBuyVolumeUsd: null,
    buys24h: null,
    sells24h: null
  })]);
  assert.deepEqual(signals, []);
});

test("does not treat net trading flow as LP liquidity", () => {
  const signals = buildMarketSignals([pool({
    liquidityUsd: 100_000,
    volumeUsd: 200_000,
    netBuyVolumeUsd: 250_000,
    priceChange24h: 0,
    buys24h: 50,
    sells24h: 50
  })]);
  assert.ok(signals.some((signal) => signal.category === "flow"));
  assert.equal(signals.some((signal) => /liquidity added|liquidity removed/i.test(signal.title)), false);
});

test("requires a minimum transaction count before reporting transaction skew", () => {
  const signals = buildMarketSignals([pool({
    priceChange24h: 0,
    volumeUsd: 10_000,
    liquidityUsd: 100_000,
    netBuyVolumeUsd: 0,
    buys24h: 18,
    sells24h: 2
  })]);
  assert.equal(signals.some((signal) => signal.category === "activity"), false);
});

test("reports field coverage and duplicate addresses without inventing values", () => {
  const first = pool();
  const second = pool({ address: first.address, liquidityUsd: null, volumeUsd: null, transactions24h: null });
  const quality = buildDataQuality([first, second], new Date().toISOString());
  assert.equal(quality.poolCount, 2);
  assert.equal(quality.duplicateAddresses, 1);
  assert.equal(quality.coverage.find((metric) => metric.key === "liquidityUsd").count, 1);
  assert.equal(quality.coverage.find((metric) => metric.key === "volumeUsd").percent, 50);
  assert.equal(quality.freshness, "fresh");
});


test("suppresses extreme provider anomalies instead of promoting them to market signals", () => {
  const anomalous = pool({
    baseSymbol: "UЅDT",
    quoteSymbol: "USDT",
    baseTokenAddress: "TokenMintA",
    quoteTokenAddress: "TokenMintB",
    liquidityUsd: 0.000002,
    volumeUsd: 34_520_000,
    priceChange24h: 33_000_000
  });
  const signals = buildMarketSignals([anomalous]);
  assert.deepEqual(signals, []);
  const quality = buildDataQuality([anomalous], new Date().toISOString());
  assert.equal(quality.poolQuality.anomalousCount, 1);
  assert.equal(quality.poolQuality.rankableCount, 0);
  assert.ok(quality.poolQuality.flaggedPools[0].flags.some((flag) => flag.code === "non_ascii_token_symbol"));
  assert.ok(quality.poolQuality.flaggedPools[0].flags.some((flag) => flag.code === "near_zero_liquidity_volume_mismatch"));
  assert.ok(quality.poolQuality.flaggedPools[0].flags.some((flag) => flag.code === "extreme_price_change"));
});

test("assigns bounded impact scores and avoids labelling every ordinary signal high", () => {
  const signals = buildMarketSignals([
    pool(),
    pool({ address: "AnotherPool1111111111111111111111111111", priceChange24h: 15, volumeUsd: 600_000 })
  ]);
  assert.ok(signals.every((signal) => signal.impactScore >= 0 && signal.impactScore <= 100));
  assert.ok(signals.every((signal) => ["low", "medium", "high"].includes(signal.severity)));
  assert.ok(signals.some((signal) => signal.severity !== "high"));
});

test("does not show net trading flow as a coverage metric when the provider does not report it", () => {
  const quality = buildDataQuality([pool()], new Date().toISOString());
  assert.equal(quality.coverage.some((metric) => metric.key === "netBuyVolumeUsd"), false);
  assert.ok(quality.coverage.every((metric) => metric.count > 0));
});


test("applies the documented high-severity thresholds to price and turnover signals", () => {
  const moderatePrice = buildMarketSignals([pool({
    priceChange24h: 15,
    liquidityUsd: 100_000,
    volumeUsd: 100_000,
    netBuyVolumeUsd: 0,
    buys24h: 50,
    sells24h: 50
  })]).find((signal) => signal.category === "price");
  const highPrice = buildMarketSignals([pool({
    priceChange24h: 20,
    liquidityUsd: 100_000,
    volumeUsd: 100_000,
    netBuyVolumeUsd: 0,
    buys24h: 50,
    sells24h: 50
  })]).find((signal) => signal.category === "price");
  const highTurnover = buildMarketSignals([pool({
    priceChange24h: 0,
    liquidityUsd: 100_000,
    volumeUsd: 250_000,
    netBuyVolumeUsd: 0,
    buys24h: 50,
    sells24h: 50
  })]).find((signal) => signal.category === "turnover");

  assert.equal(moderatePrice.severity, "medium");
  assert.equal(highPrice.severity, "high");
  assert.equal(highTurnover.severity, "high");
});
