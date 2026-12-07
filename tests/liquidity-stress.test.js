import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { estimateLiquidityStress, makeScanReceipt, hashReceiptPayload } from "../src/services/liquidityStress.js";
test("balanced constant product proxy and proportional withdrawal", () => {
  const r = estimateLiquidityStress({liquidityUsd: 200000, orderUsd: 1000, withdrawalPct: 50});
  assert.equal(r.remainingLiquidityUsd, 100000);
  assert.ok(Math.abs(r.baselineImpactPct - 100/101) < 1e-10);
  assert.ok(Math.abs(r.stressedImpactPct - 100/51) < 1e-10);
  assert.ok(r.stressedImpactPct > r.baselineImpactPct);
  assert.ok(Math.abs(r.onePercentOrderUsd - 50000/99) < 1e-9);
});
test("zero withdrawal leaves modeled impact unchanged", () => {
  const r = estimateLiquidityStress({liquidityUsd: 200000, orderUsd: 1000});
  assert.equal(r.stressedImpactPct, r.baselineImpactPct);
});
test("invalid or missing inputs never yield a result", () => {
  for (const bad of [null, 0, -1, Infinity, NaN, "100"]) {
    assert.equal(estimateLiquidityStress({liquidityUsd: bad, orderUsd: 10}), null);
    assert.equal(estimateLiquidityStress({liquidityUsd: 100, orderUsd: bad}), null);
  }
  for (const w of [-1,100,Infinity,NaN,"50"]) assert.equal(estimateLiquidityStress({liquidityUsd:100,orderUsd:1,withdrawalPct:w}),null);
});
test("receipt retains coverage and references, omits untrusted failed events and unrelated fields", async () => {
  const receipt = makeScanReceipt({selectedPoolCount:2,scannedPoolCount:1,scans:[
    {status:"success",pool:{address:"pool",liquidityUsd:100},events:[{kind:"remove",txHash:"tx",secret:"not included"}]},
    {status:"error",pool:{address:"failed"},events:[{kind:"add"}],error:{code:"LIMIT"}}
  ]});
  assert.equal(receipt.coverage.successful,1);
  assert.equal(receipt.scans[0].events[0].txHash,"tx");
  assert.equal(receipt.scans[0].events[0].secret,undefined);
  assert.deepEqual(receipt.scans[1].events,[]);
  const payload=JSON.stringify(receipt);
  const hash=await hashReceiptPayload(payload,webcrypto);
  assert.match(hash,/^[0-9a-f]{64}$/);
  assert.equal(await hashReceiptPayload(payload,webcrypto),hash);
  assert.notEqual(await hashReceiptPayload(payload+" ",webcrypto),hash);
  assert.equal(makeScanReceipt({scans:[]}),null);
});
