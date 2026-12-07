import React, { useState } from "react";
import { formatUsd } from "./services/geckoTerminal.js";
import { getRankablePools } from "./services/poolQuality.js";
import { estimateLiquidityStress, makeScanReceipt, hashReceiptPayload } from "./services/liquidityStress.js";
import "./liquidity-stress.css";

export default function LiquidityStressPanel({ pools, dataStatus, fetchedAt, scanData }) {
  const [address, setAddress] = useState("");
  const [order, setOrder] = useState("1000");
  const [withdrawal, setWithdrawal] = useState("50");
  const [receiptStatus, setReceiptStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const candidates = getRankablePools(pools).filter(p => p.address && Number.isFinite(p.liquidityUsd) && p.liquidityUsd > 0)
    .sort((a,b) => b.liquidityUsd - a.liquidityUsd);
  const selected = candidates.find(p => p.address === address) || candidates[0];
  const result = selected && order.trim() && withdrawal.trim() ? estimateLiquidityStress({
    liquidityUsd: selected.liquidityUsd, orderUsd: Number(order), withdrawalPct: Number(withdrawal)
  }) : null;
  const exportReceipt = async () => {
    setBusy(true);
    setReceiptStatus("");
    try {
      const payload = makeScanReceipt(scanData);
      if (!payload) throw new Error("A successful scan is required.");
      const payloadJson = JSON.stringify(payload);
      const sha256 = await hashReceiptPayload(payloadJson);
      const blob = new Blob([JSON.stringify({ algorithm: "SHA-256", sha256, payloadJson }, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "pooltrace-radar-receipt.json";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setReceiptStatus("Receipt exported. SHA-256: " + sha256);
    } catch (e) {
      setReceiptStatus(e.message || "Receipt export failed.");
    } finally { setBusy(false); }
  };
  return (
    <article className="dashboard-panel stress-panel">
      <div className="panel-heading"><div><h2>Liquidity stress lab</h2>
        <p>Model how a hypothetical proportional withdrawal changes execution depth.</p></div></div>
      <p className="stress-note">Scenario only: assumes a balanced constant-product pool, unchanged spot price, no fees and no routing. Concentrated or dynamic liquidity can behave very differently. Not an executable quote, safety score or trade recommendation.</p>
      {!selected ? <p className="stress-note">No rankable pool with positive reported liquidity is available.</p> : <>
        <p className="stress-note">Provider snapshot: {dataStatus === "ready" ? "current response" : "not confirmed current (" + (dataStatus || "unknown") + ")"} · {fetchedAt ? new Date(fetchedAt).toLocaleString() : "time unavailable"}</p>
        <div className="stress-fields">
          <label>Pool<select value={selected.address} onChange={e => setAddress(e.target.value)}>
            {candidates.map(p => <option key={p.address} value={p.address}>{p.pair} · {p.dex} · {formatUsd(p.liquidityUsd)}</option>)}
          </select></label>
          <label>Hypothetical order (USD)<input type="number" min="0.01" max="1000000000" step="any" value={order} onChange={e => setOrder(e.target.value)} /></label>
          <label>Liquidity withdrawn (%)<input type="number" min="0" max="99" step="any" value={withdrawal} onChange={e => setWithdrawal(e.target.value)} /></label>
        </div>
        {result ? <div className="stress-results" aria-live="polite">
          <div><span>Baseline modeled impact</span><strong>{result.baselineImpactPct.toFixed(2)}%</strong></div>
          <div><span>Stressed modeled impact</span><strong>{result.stressedImpactPct.toFixed(2)}%</strong></div>
          <div><span>Remaining reported TVL scenario</span><strong>{formatUsd(result.remainingLiquidityUsd)}</strong></div>
          <div><span>Modeled order size at 1% impact</span><strong>{formatUsd(result.onePercentOrderUsd)}</strong></div>
        </div> : <p role="status">Enter a positive order up to $1 billion and a withdrawal from 0 to 99%.</p>}
      </>}
      <div className="stress-receipt">
        <h3>Reproducible evidence receipt</h3>
        <p>Download the completed scan, scope and transaction references with a SHA-256 content digest. This detects changes against a trusted digest; it is not an on-chain attestation or proof of provider accuracy.</p>
        <button className="outline-button" type="button" disabled={busy || !scanData?.scans?.some(s => s.status === "success")} onClick={exportReceipt}>{busy ? "Preparing receipt…" : "Export evidence receipt"}</button>
        {receiptStatus && <p className="stress-digest" role="status">{receiptStatus}</p>}
      </div>
    </article>
  );
}
