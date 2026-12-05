import test from "node:test";
import assert from "node:assert/strict";
import { summarizeTradeActivity } from "../src/services/marketSignals.js";

test("summarizes buy and sell activity without treating missing volume as zero", () => {
  const summary = summarizeTradeActivity([
    { side: "buy", volumeUsd: 125 },
    { side: "sell", volumeUsd: 300 },
    { side: "BUY", volumeUsd: null },
    { side: "unknown", volumeUsd: 25 },
    { side: "sell", volumeUsd: Number.NaN }
  ]);

  assert.deepEqual(summary, {
    tradeCount: 5,
    buyCount: 2,
    sellCount: 2,
    knownVolumeCount: 3,
    totalVolumeUsd: 450,
    buyVolumeUsd: 125,
    sellVolumeUsd: 300,
    largestTradeUsd: 300
  });
});

test("returns unavailable volume totals for an empty or invalid input", () => {
  assert.deepEqual(summarizeTradeActivity(null), {
    tradeCount: 0,
    buyCount: 0,
    sellCount: 0,
    knownVolumeCount: 0,
    totalVolumeUsd: null,
    buyVolumeUsd: null,
    sellVolumeUsd: null,
    largestTradeUsd: null
  });
});
