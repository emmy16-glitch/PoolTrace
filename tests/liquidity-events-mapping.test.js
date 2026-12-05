import test from "node:test";
import assert from "node:assert/strict";
import {
  formatTokenAmount,
  isLiquidityEventsSupported
} from "../src/services/geckoTerminal.js";

test("recognizes PumpSwap pools by provider DEX identifier", () => {
  assert.equal(isLiquidityEventsSupported({ dexId: "pump_swap", dex: "PumpSwap" }), true);
  assert.equal(isLiquidityEventsSupported({ dexId: "pumpswap", dex: "Pump Swap" }), true);
});

test("recognizes Meteora DAMM v2 but not generic Meteora pools", () => {
  assert.equal(isLiquidityEventsSupported({ dexId: "meteora_damm_v2", dex: "Meteora DAMM V2" }), true);
  assert.equal(isLiquidityEventsSupported({ dexId: "meteora", dex: "Meteora" }), false);
  assert.equal(isLiquidityEventsSupported({ dexId: "meteora_dlmm", dex: "Meteora DLMM" }), false);
});

test("does not claim support for other Solana DEXes", () => {
  assert.equal(isLiquidityEventsSupported({ dexId: "raydium", dex: "Raydium" }), false);
  assert.equal(isLiquidityEventsSupported({ dexId: "orca", dex: "Orca" }), false);
  assert.equal(isLiquidityEventsSupported(null), false);
});

test("formats real token amounts without rounding tiny amounts to zero", () => {
  assert.equal(formatTokenAmount("1250.12345678"), "1,250.123457");
  assert.equal(formatTokenAmount("0.000000012345"), "1.2345e-8");
  assert.equal(formatTokenAmount(null), "—");
});
