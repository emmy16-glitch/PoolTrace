import test from "node:test";
import assert from "node:assert/strict";
import {recordPoolSnapshot,sanitizeHistory,buildHistoryAlerts,estimateLpScenario,loadHistory,persistHistory,findRecentTvlBaseline} from "../src/services/liquidityHistory.js";
const address="So11111111111111111111111111111111111111112",now=Date.parse("2026-12-07T12:00:00Z");
const pool={address,pair:"TEST",liquidityUsd:100000};
const stamp=t=>new Date(t).toISOString();
test("only fresh provider times, rejects duplicate/out-of-order samples and missing TVL",()=>{
  const first=recordPoolSnapshot([], [pool],stamp(now-600000),{now});
  assert.equal(first.length,1);
  assert.equal(recordPoolSnapshot(first,[pool],stamp(now-600000),{now}).length,1);
  assert.equal(recordPoolSnapshot(first,[pool],null,{now}).length,1);
  assert.equal(recordPoolSnapshot(first,[pool],stamp(now-700000),{now}).length,1);
  const second=recordPoolSnapshot(first,[{...pool,liquidityUsd:70000}],stamp(now-1000),{now});
  assert.equal(second.length,2);
  assert.equal(recordPoolSnapshot(second,[{...pool,liquidityUsd:null}],stamp(now),{now}).length,2);
  assert.equal(recordPoolSnapshot([], [pool],stamp(now-700000),{now}).length,0);
});
test("threshold crossings use the same address, never count missing samples and deduplicate continued deterioration",()=>{
  const records=[100000,90000,70000,60000].map((tvl,i)=>({address,pair:"TEST",tvl,at:now-(4-i)*600000}));
  const alerts=buildHistoryAlerts(records,{threshold:20,windowHours:24,now});
  assert.equal(alerts.length,1);assert.equal(alerts[0].dropPct,30);
  assert.equal(buildHistoryAlerts(records,{threshold:20,windowHours:0.1,now}).length,0);
  assert.equal(sanitizeHistory([...records,{...records[0],at:now-31*86400000}],now).length,4);
});
test("LP scenario matches constant-product model and handles invalid values",()=>{
  const r=estimateLpScenario({depositUsd:1000,priceChangePct:100,feeUsd:50});
  assert.equal(r.holdUsd,1500);assert.ok(Math.abs(r.lpWithoutFeesUsd-1414.21356237)<1e-6);
  assert.ok(Math.abs(r.impermanentLossPct+5.71909584)<1e-6);
  assert.ok(Math.abs(r.breakEvenFeesUsd-85.78643763)<1e-6);
  assert.equal(estimateLpScenario({depositUsd:1000,priceChangePct:-100}),null);
  assert.equal(estimateLpScenario({depositUsd:1000,priceChangePct:0}).impermanentLossPct,0);
});
test("history storage fails without crashing",()=>{const storage={getItem(){throw Error("denied")},setItem(){throw Error("denied")}};assert.deepEqual(loadHistory(storage,now),[]);assert.equal(persistHistory(storage,[]),false);});


test("uses a recent material baseline until two consecutive snapshots confirm a stable new TVL", () => {
  const low = 0.000001;
  const rows = [
    { address, pair: "TEST", tvl: 186_500, at: now - 20 * 60_000 },
    { address, pair: "TEST", tvl: low, at: now - 10 * 60_000 }
  ];
  const baseline = findRecentTvlBaseline(rows, address, low, { now });
  assert.equal(baseline.tvlUsd, 186_500);
  assert.equal(baseline.source, "recent history baseline");

  const stableRows = [...rows, { address, pair: "TEST", tvl: low, at: now - 5 * 60_000 }];
  const stable = findRecentTvlBaseline(stableRows, address, low, { now });
  assert.equal(stable.tvlUsd, low);
  assert.equal(stable.source, "recent stable history");
});
