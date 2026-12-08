import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  ArrowClockwise,
  ArrowDownRight,
  ArrowRight,
  CaretDown,
  ChartLineUp,
  Check,
  Database,
  WarningCircle,
  Waves
} from "@phosphor-icons/react";
import { formatUsd } from "./services/geckoTerminal.js";
import LiquidityStressPanel from "./LiquidityStressPanel.jsx";
import LiquidityHistoryPanel from "./LiquidityHistoryPanel.jsx";
import { getRankablePools } from "./services/poolQuality.js";
import {
  buildLiquidityIntelligence,
  buildLiquidityRadarCsv,
  discoverSupportedLiquidityPools,
  scanSupportedPoolLiquidityEvents
} from "./services/liquidityIntelligence.js";
import { isLiquidityEventsSupported } from "./services/geckoTerminal.js";
import { verifySolanaEvidence } from "./services/solanaVerification.js";
import { clearRadarScan, loadRadarScan, saveRadarScan } from "./services/radarScanStorage.js";

function shortAddress(address) {
  if (!address) return "—";
  return address.length > 12 ? address.slice(0, 5) + "…" + address.slice(-5) : address;
}

function eventComparisonLabel(row) {
  if (!Number.isFinite(row.eventToCurrentTvlPct)) {
    return row.comparisonSuppressedReason || "Current TVL comparison unavailable";
  }
  const ratio = row.eventToCurrentTvlPct.toFixed(2) + "% of current reported TVL";
  return row.eventToCurrentTvlPct > 100
    ? ratio + " — event value exceeds today's TVL; not a historical reserve share."
    : ratio;
}

function formatEventAge(timestamp) {
  if (!Number.isFinite(timestamp)) return "time unavailable";
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return "less than 1 min";
  if (elapsed < 3_600_000) return Math.floor(elapsed / 60_000) + " min";
  if (elapsed < 86_400_000) return Math.floor(elapsed / 3_600_000) + " hr";
  return Math.floor(elapsed / 86_400_000) + " days";
}

function PanelHeading({ title, subtitle, action, onAction }) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && <button className="text-action" type="button" onClick={onAction}>{action}<ArrowRight size={14} /></button>}
    </div>
  );
}

function EmptyState({ title, description, icon: Icon = Database, action, onAction }) {
  return (
    <div className="empty-state">
      <Icon size={25} aria-hidden="true" />
      <strong>{title}</strong>
      {description && <span>{description}</span>}
      {action && <button className="outline-button" type="button" onClick={onAction}>{action}</button>}
    </div>
  );
}

function SolanaTransactionVerification({ signature }) {
  const [status, setStatus] = useState("idle");
  const [transaction, setTransaction] = useState(null);
  const [error, setError] = useState("");

  const verify = async () => {
    setStatus("loading");
    setError("");
    try {
      const result = await verifySolanaEvidence({ signature });
      setTransaction(result.transaction);
      setStatus("ready");
    } catch (requestError) {
      setError(requestError.message || "The Solana RPC could not verify this transaction.");
      setStatus("error");
    }
  };

  if (!signature) return null;
  return (
    <span className="radar-rpc-verification">
      {status === "idle" && <button type="button" onClick={verify}>Verify RPC slot</button>}
      {status === "loading" && <small>Checking Solana RPC…</small>}
      {status === "ready" && (
        <small className={transaction?.found && transaction?.status === "confirmed" ? "is-verified" : "is-unavailable"}>
          {transaction?.found
            ? transaction.status === "confirmed"
              ? "RPC confirmed · slot " + (transaction.slot?.toLocaleString("en-US") || "—")
              : "Transaction found · " + transaction.status + " · slot " + (transaction.slot?.toLocaleString("en-US") || "—")
            : "Transaction not found by RPC at verification time"}
        </small>
      )}
      {status === "error" && (
        <small className="is-unavailable">{error} <button type="button" onClick={verify}>Retry</button></small>
      )}
    </span>
  );
}


function GuidedRadarPreset({ preset, intelligence, onOpenPool, formatEventTime, onRunScan }) {
  if (preset === "drain") {
    const removals = intelligence.events
      .filter((row) => row.event.kind === "remove" && (
        row.pool.dexId === "pumpswap" || String(row.pool.dex || "").toLowerCase().includes("pumpswap")
      ))
      .sort((a, b) => (b.event.volumeUsd ?? -1) - (a.event.volumeUsd ?? -1))
      .slice(0, 5);
    const qualifying = new Set(intelligence.largeRemovals.map((row) => row.id));
    return (
      <article className="dashboard-panel guided-radar-result" aria-labelledby="pump-drain-title">
        <div className="guided-result-heading">
          <div><span className="guided-result-kicker">GUIDED CASE 02 · PUMPSWAP</span><h2 id="pump-drain-title">PumpSwap drain</h2><p>Largest provider-reported PumpSwap liquidity removals in this scan, ranked by reported event value.</p></div>
          <button className="outline-button" type="button" onClick={onRunScan}>Run fresh scan <ArrowClockwise size={14}/></button>
        </div>
        {!removals.length ? (
          <EmptyState title="No PumpSwap removals returned in this scan" description="No PumpSwap removal record was present in the successful event responses. No substitute or sample event is shown." icon={Waves} action="Run scan again" onAction={onRunScan}/>
        ) : (
          <div className="guided-result-list">
            {removals.map((row, index) => (
              <div className="guided-result-row" key={row.pool.address + "-" + row.id}>
                <span>0{index + 1}</span>
                <div><strong>{row.pool.pair} · {row.pool.dex}</strong><small>{formatEventTime(row.event.timestamp)} · {qualifying.has(row.id) ? "Met Radar large-removal threshold" : "Below Radar large-removal threshold"}</small><small>{eventComparisonLabel(row)}</small></div>
                <b>{formatUsd(row.event.volumeUsd)}</b>
                <div className="guided-radar-row-actions">{row.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(row.event.txHash)} target="_blank" rel="noreferrer">Solscan ↗</a>}<button type="button" onClick={() => onOpenPool(row.pool)}>Open pool</button></div>
              </div>
            ))}
          </div>
        )}
        <p className="guided-result-footnote">Event value is provider-reported. Any percentage compares the event with current reported TVL, not TVL at the event block. A removal is not proof of malicious activity.</p>
      </article>
    );
  }

  if (preset === "whale") {
    const sequence = intelligence.possibleReallocations[0] || null;
    const nextPattern = !sequence ? intelligence.crossPoolSenders[0] || null : null;
    const nextEvents = nextPattern
      ? intelligence.events.filter((row) => row.event.sender === nextPattern.sender)
        .sort((a, b) => b.event.timestamp - a.event.timestamp).slice(0, 4)
      : [];
    return (
      <article className="dashboard-panel guided-radar-result" aria-labelledby="whale-preset-title">
        <div className="guided-result-heading">
          <div><span className="guided-result-kicker">GUIDED CASE 03 · CROSS-POOL SENDER PATTERN</span><h2 id="whale-preset-title">Whale moves pool to pool</h2><p>Look for the same transaction sender appearing in a removal followed by an addition in a different pool.</p></div>
          <button className="outline-button" type="button" onClick={onRunScan}>Run fresh scan <ArrowClockwise size={14}/></button>
        </div>
        {sequence ? (
          <div className="guided-whale-sequence">
            <span className="radar-severity severity-neutral">Observed remove → add sequence</span>
            <div className="radar-flow-sequence">
              <div><small>REMOVE</small><strong>{sequence.removal.pool.pair}</strong><span>{formatUsd(sequence.removal.event.volumeUsd)}</span></div>
              <ArrowRight size={18}/>
              <div><small>ADD</small><strong>{sequence.addition.pool.pair}</strong><span>{formatUsd(sequence.addition.event.volumeUsd)}</span></div>
            </div>
            <div className="guided-radar-row-actions">
              <a href={"https://solscan.io/account/" + encodeURIComponent(sequence.sender)} target="_blank" rel="noreferrer">Sender {shortAddress(sequence.sender)} ↗</a>
              {sequence.removal.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(sequence.removal.event.txHash)} target="_blank" rel="noreferrer">Removal tx ↗</a>}
              {sequence.addition.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(sequence.addition.event.txHash)} target="_blank" rel="noreferrer">Addition tx ↗</a>}
            </div>
            <p className="guided-result-footnote">The same transaction-sender address appears on both records within {sequence.elapsedMinutes} minutes. This does not prove beneficial ownership or that the same funds moved between pools.</p>
          </div>
        ) : nextPattern ? (
          <div className="guided-whale-sequence">
            <span className="radar-severity severity-neutral">No remove → add sequence found</span>
            <p className="guided-result-explanation">The next-best cross-pool observation is one transaction sender appearing in {nextPattern.pools.length} pools across {nextPattern.eventCount} sampled events. This is related sender activity only; it is not evidence of a liquidity reallocation.</p>
            <div className="guided-radar-row-actions"><a href={"https://solscan.io/account/" + encodeURIComponent(nextPattern.sender)} target="_blank" rel="noreferrer">Sender {shortAddress(nextPattern.sender)} ↗</a>{nextPattern.pools.map((pool) => <button type="button" key={pool.address} onClick={() => onOpenPool(pool)}>{pool.pair}</button>)}</div>
            <div className="guided-result-list">{nextEvents.map((row) => <div className="guided-result-row" key={row.pool.address + "-" + row.id}><span>{row.event.kind === "remove" ? "−" : "+"}</span><div><strong>{row.event.kind.toUpperCase()} · {row.pool.pair}</strong><small>{formatEventTime(row.event.timestamp)}</small></div><b>{formatUsd(row.event.volumeUsd)}</b>{row.event.txHash ? <a href={"https://solscan.io/tx/" + encodeURIComponent(row.event.txHash)} target="_blank" rel="noreferrer">Solscan ↗</a> : <small>Transaction unavailable</small>}</div>)}</div>
          </div>
        ) : (
          <EmptyState title="No same-sender cross-pool pattern found" description="This scan returned neither a remove-then-add sequence nor a sender observed across multiple pools. The result is unavailable for this sample; no pattern is inferred." icon={Waves} action="Run scan again" onAction={onRunScan}/>
        )}
        <p className="guided-result-footnote">“Whale” is a scenario label, not a wallet-size classification. A transaction sender may be a router or intermediary, not the beneficial LP owner.</p>
      </article>
    );
  }

  return null;
}

function readRestoredScan() {
  try {
    if (typeof window === "undefined") return null;
    return loadRadarScan(window.sessionStorage);
  } catch {
    return null;
  }
}

function LiquidityRadarPage({ pools, onOpenPool, dataStatus, fetchedAt, history, storageAvailable, onClearHistory, onSaveResearch, onViewSaved }) {
  const location = useLocation();
  const activePreset = new URLSearchParams(location.search).get("preset");
  const autoRunPresetRef = useRef("");
  const [restoredScan, setRestoredScan] = useState(() => readRestoredScan());
  const [scanData, setScanData] = useState(() => restoredScan?.scanData || null);
  const [saveState,setSaveState]=useState("idle");
  const [saveError,setSaveError]=useState("");
  const saveResult=async()=>{setSaveState("saving");setSaveError("");try{await onSaveResearch(scanData);setSaveState("saved")}catch(e){setSaveState("error");setSaveError(e.message||"Could not save research.")}};
  const [status, setStatus] = useState(() => restoredScan ? "ready" : "idle");
  const [error, setError] = useState(null);
  const [eventFilter, setEventFilter] = useState("all");
  const [section,setSection]=useState(()=>({"#stress-tools":"stress","#research-tools":"history"}[window.location.hash]||"scan"));
  const controllerRef = useRef(null);

  const supportedPoolRecords = useMemo(
    () => pools.filter(isLiquidityEventsSupported),
    [pools]
  );
  const supportedPools = useMemo(
    () => getRankablePools(supportedPoolRecords),
    [supportedPoolRecords]
  );
  const excludedAnomalousPools = supportedPoolRecords.length - supportedPools.length;
  const intelligence = useMemo(
    () => buildLiquidityIntelligence(scanData?.scans || []),
    [scanData]
  );
  const visibleEvents = useMemo(
    () => intelligence.events.filter((row) =>
      eventFilter === "all" || row.event.kind === eventFilter
    ),
    [intelligence.events, eventFilter]
  );
  const newestEvent = useMemo(() => intelligence.events.reduce(
    (latest, row) => !latest || row.event.timestamp > latest.event.timestamp ? row : latest,
    null
  ), [intelligence.events]);
  const newestEventAgeMs = newestEvent ? Math.max(0, Date.now() - newestEvent.event.timestamp) : null;

  useEffect(() => () => controllerRef.current?.abort(), []);
  useEffect(()=>{const sync=()=>setSection({"#stress-tools":"stress","#research-tools":"history","#lp-tools":"planner"}[window.location.hash]||"scan");window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)},[]);
  // A refresh of /app/radar restores the last scan from this session
  // instead of resetting to "Run your first cross-pool scan".
  useEffect(() => {
    if (status !== "ready" || !scanData) return;
    try { saveRadarScan(window.sessionStorage, scanData); } catch { /* scan stays in memory only */ }
  }, [status, scanData]);

  const runScan = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setRestoredScan(null);
    try { clearRadarScan(window.sessionStorage); } catch { /* a stale scan simply expires */ }
    setStatus("loading");
    setSaveState("idle");
    setSaveError("");
    setError(null);
    setEventFilter("all");

    try {
      const discovery = await discoverSupportedLiquidityPools({ signal: controller.signal });
      if (controller.signal.aborted) return;
      if (!discovery.pools.length && discovery.failedPages.length) {
        const failure = discovery.failedPages[0];
        const discoveryError = new Error(failure.message);
        discoveryError.code = failure.code;
        discoveryError.retryAfter = failure.retryAfter;
        throw discoveryError;
      }
      const result = await scanSupportedPoolLiquidityEvents(discovery.pools, {
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      setScanData({ ...result, discovery });
      const failures = result.scans.filter((scan) => scan.status === "error");
      if (!result.scannedPoolCount && (failures.length || !discovery.pools.length)) {
        setError(failures[0]?.error || {
          code: "NO_SUPPORTED_POOLS_DISCOVERED",
          message: "No supported PumpSwap or Meteora DAMM v2 pools were returned by the paginated DEX discovery."
        });
        setStatus("error");
      } else {
        setStatus("ready");
      }
    } catch (scanError) {
      if (scanError?.name !== "AbortError" && !controller.signal.aborted) {
        setError({
          code: scanError?.code || "LIQUIDITY_RADAR_SCAN_FAILED",
          message: scanError?.message || "The liquidity scan could not be completed.",
          retryAfter: scanError?.retryAfter || null
        });
        setStatus("error");
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };


  useEffect(() => {
    if ((activePreset !== "drain" && activePreset !== "whale") || status !== "idle") return;
    if (autoRunPresetRef.current === activePreset) return;
    autoRunPresetRef.current = activePreset;
    runScan();
  }, [activePreset, status]);

  const formatEventTime = (timestamp) => timestamp
    ? new Date(timestamp).toLocaleString([], {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        timeZoneName: "short"
      })
    : "Time unavailable";

  const exportEvidenceCsv = () => {
    if (!scanData || !intelligence.events.length) return;
    const csv = buildLiquidityRadarCsv(scanData.scans, {
      completedAt: scanData.completedAt
    });
    const blob = new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" });
    const url = window.URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "pooltrace-liquidity-evidence-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => window.URL.revokeObjectURL(url), 1000);
  };

  const errorTitle = error?.code === "PROVIDER_NOT_CONFIGURED"
    ? "CoinGecko event data is not configured"
    : error?.code === "PLAN_UPGRADE_REQUIRED"
      ? "Analyst plan access is required"
      : error?.code === "PROVIDER_AUTH_FAILED"
        ? "CoinGecko rejected the configured API key"
        : ["PROVIDER_RATE_LIMITED", "CLIENT_RATE_LIMITED", "SCAN_BUDGET_EXCEEDED"].includes(error?.code)
          ? "Liquidity-event request limit reached"
          : error?.code === "PROVIDER_UNAVAILABLE"
            ? "A liquidity data provider is temporarily unavailable"
            : error?.code === "INVALID_PROVIDER_RESPONSE"
              ? "A liquidity data provider returned an invalid response"
              : "Liquidity scan could not be completed";

  return (
    <div className="page-content liquidity-radar-page">
      <nav className="radar-jump-links section-switch" aria-label="Radar sections">{[["scan","Activity"],["stress","Stress test"],["history","History"],["planner","LP planner"]].map(([id,label])=><button type="button" key={id} className={section===id?"active":""} aria-pressed={section===id} onClick={()=>setSection(id)}>{label}</button>)}</nav>
      <div className="radar-tab-body" hidden={section!=="scan"}>
      <article className="dashboard-panel liquidity-radar-hero">
        <div className="liquidity-radar-hero-copy">
          <span className="eyebrow-label">CROSS-POOL INTELLIGENCE</span>
          <h2>Follow liquidity, not noise.</h2>
          <p>
            Scan provider-reported liquidity additions and removals across supported Solana pools.
            Surface large events and same-sender remove-then-add patterns with the underlying transactions.
          </p>
        </div>
        <div className="liquidity-radar-controls">
          <div className="radar-coverage-copy">
            <strong>{scanData?.supportedPoolCount ?? supportedPools.length}</strong>
            <span>{scanData ? "rankable supported pools found by DEX-specific pagination" : "rankable supported pools in the initial loaded sample; scan expands discovery"}</span>
            {(scanData?.excludedAnomalousPoolCount ?? excludedAnomalousPools) > 0 && <small className="radar-excluded-note">{scanData?.excludedAnomalousPoolCount ?? excludedAnomalousPools} anomalous pool(s) excluded</small>}
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={runScan}
            disabled={!pools.length || status === "loading"}
          >
            <ArrowClockwise size={16} />
            {status === "loading" ? "Scanning pools…" : scanData ? "Run scan again" : "Scan liquidity activity"}
          </button>
        </div>
        <div className="radar-scope-note">
          Each scan paginates the PumpSwap and Meteora DAMM v2 DEX pool feeds (up to 5 pages each), then scans up to 10 rankable pools by reported TVL with up to 50 recent events per pool.
          It does not represent every Solana pool or a complete historical event ledger.
        </div>
      </article>



      {!pools.length ? (
        <article className="dashboard-panel">
          <EmptyState title="Waiting for live Solana pools" description="PoolTrace needs a live GeckoTerminal pool list before it can select supported pools for an event scan." />
        </article>
      ) : status === "idle" ? (
        <article className="dashboard-panel">
          <EmptyState
            title="Run your first cross-pool scan"
            description={"Run a DEX-specific discovery across PumpSwap and Meteora DAMM v2 pool pages, then retrieve the latest provider-reported add/remove events for up to 10 rankable pools. " + supportedPools.length + " supported pools are already visible in the initial loaded sample."}
            action="Scan liquidity activity"
            onAction={runScan}
            icon={ChartLineUp}
          />
        </article>
      ) : status === "loading" ? (
        <article className="dashboard-panel">
          <EmptyState
            title="Scanning supported Solana pools"
            description={"Paginating supported DEX pool feeds, filtering anomalous records, then requesting up to 50 recent CoinGecko liquidity events per selected pool. Two event requests run at a time."}
            icon={Waves}
          />
        </article>
      ) : status === "error" ? (
        <article className="dashboard-panel">
          <EmptyState
            title={errorTitle}
            description={[
              error?.message || "The provider did not return usable liquidity-event data.",
              error?.retryAfter ? "Retry after " + error.retryAfter + "." : ""
            ].filter(Boolean).join(" ")}
            action="Try scan again"
            onAction={runScan}
            icon={WarningCircle}
          />
        </article>
      ) : (
        <>
          <div className="radar-scan-status" role="status" aria-live="polite">
            <span className="source-status-dot" />
            <span>
              Scan complete · {scanData.scannedPoolCount} of {scanData.selectedPoolCount} selected pools returned successfully
            </span>
            <span>{scanData.supportedPoolCount} supported pools found · up to {scanData.limit} scanned</span>
            <span>{new Date(scanData.completedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
            {restoredScan && <span>Restored from this browser session — run a scan again for fresh provider data</span>}
            {newestEvent && <span>Newest returned provider event: {formatEventAge(newestEvent.event.timestamp)} ago</span>}
            {newestEvent && newestEventAgeMs > 6 * 60 * 60 * 1000 && <span className="radar-event-age-warning">No newer event was returned; this feed may be sparse or delayed.</span>}
          </div>

          <div className="research-save-bar"><div><strong>Keep this investigation</strong><small>Save a historical evidence report in this browser.</small></div><button type="button" className="primary-button" disabled={saveState==="saving"||saveState==="saved"} onClick={saveResult}>{saveState==="saved"?"Saved to research":saveState==="saving"?"Saving…":"Save research"}</button>{saveState==="saved"&&<button type="button" className="outline-button" onClick={onViewSaved}>View saved research <ArrowRight size={14}/></button>}{saveError&&<p role="alert">{saveError}</p>}</div>
          {intelligence.failedPoolCount > 0 && (
            <p className="inline-error" role="status">
              {intelligence.failedPoolCount} pool request(s) failed. Successful pool results remain visible; inspect the per-pool status below.
              {" "}{scanData.scans.find((scan) => scan.status === "error")?.error?.message || ""}
              {scanData.scans.find((scan) => scan.status === "error")?.error?.retryAfter
                ? " Retry after " + scanData.scans.find((scan) => scan.status === "error").error.retryAfter + "."
                : ""}
            </p>
          )}

          {activePreset && <GuidedRadarPreset preset={activePreset} intelligence={intelligence} onOpenPool={onOpenPool} formatEventTime={formatEventTime} onRunScan={runScan} />}

          <div className="radar-metric-grid">
            <article className="radar-metric-card">
              <span>Pools scanned</span>
              <strong>{intelligence.scannedPoolCount}/{scanData.selectedPoolCount}</strong>
              <small>{intelligence.failedPoolCount} failed · {intelligence.emptyPoolCount} returned no events</small>
            </article>
            <article className="radar-metric-card">
              <span>Events in sample</span>
              <strong>{intelligence.summary.eventCount.toLocaleString("en-US")}</strong>
              <small>{intelligence.last24HoursEventCount} within the last 24 hours</small>
            </article>
            <article className="radar-metric-card">
              <span>Liquidity added · sample</span>
              <strong>{formatUsd(intelligence.summary.addVolumeUsd)}</strong>
              <small>{intelligence.summary.addCount} add events</small>
            </article>
            <article className="radar-metric-card">
              <span>Liquidity removed · sample</span>
              <strong>{formatUsd(intelligence.summary.removeVolumeUsd)}</strong>
              <small>{intelligence.summary.removeCount} remove events</small>
            </article>
            <article className="radar-metric-card">
              <span>Net event flow · sample</span>
              <strong className={
                intelligence.summary.netSampleFlowUsd === null
                  ? ""
                  : intelligence.summary.netSampleFlowUsd >= 0 ? "is-positive" : "is-negative"
              }>
                {formatUsd(intelligence.summary.netSampleFlowUsd)}
              </strong>
              <small>Added value minus removed value</small>
            </article>
          </div>

          <div className="radar-insight-grid">
            <article className="dashboard-panel radar-insight-panel">
              <PanelHeading
                title="Large liquidity removals"
                subtitle="Event value compared with the pool's current reported TVL; not a historical TVL measurement."
              />
              {!intelligence.largeRemovals.length ? (
                <EmptyState title="No qualifying removal events in this sample" description="No returned removal met both the $10,000 event-value and 5% current-TVL comparison thresholds." icon={Check} />
              ) : (
                <div className="radar-insight-list">
                  {intelligence.largeRemovals.map((row) => (
                    <article className={"radar-insight-card severity-" + row.severity} key={row.id}>
                      <div className="radar-insight-card-top">
                        <span className={"radar-severity severity-" + row.severity}>{row.severity} observation</span>
                        <strong>{formatUsd(row.event.volumeUsd)}</strong>
                      </div>
                      <strong className="radar-insight-pool">{row.pool.pair} · {row.pool.dex}</strong>
                      <span>{eventComparisonLabel(row)} · {formatEventTime(row.event.timestamp)}</span>
                      <small>{row.rule}. This is a monitoring trigger, not proof of malicious activity.</small>
                      <div className="radar-insight-actions">
                        {row.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(row.event.txHash)} target="_blank" rel="noreferrer">Verify transaction ↗</a>}
                        <button type="button" onClick={() => onOpenPool(row.pool)}>Open pool</button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </article>

            <article className="dashboard-panel radar-insight-panel">
              <PanelHeading
                title="Possible cross-pool reallocation"
                subtitle="Same transaction sender removes in one pool, then adds in another within six hours."
              />
              {!intelligence.possibleReallocations.length ? (
                <EmptyState title="No matching sender pattern in this sample" description="A pattern is shown only when the same transaction-sender address appears on a removal followed by an addition in a different pool." icon={Waves} />
              ) : (
                <div className="radar-insight-list">
                  {intelligence.possibleReallocations.map((pattern) => (
                    <article className="radar-insight-card severity-neutral" key={pattern.sender + pattern.removal.id + pattern.addition.id}>
                      <div className="radar-insight-card-top">
                        <span className="radar-severity severity-neutral">Observed sequence</span>
                        <strong>{pattern.elapsedMinutes} min apart</strong>
                      </div>
                      <div className="radar-flow-sequence">
                        <div><small>REMOVE</small><strong>{pattern.removal.pool.pair}</strong><span>{formatUsd(pattern.removal.event.volumeUsd)}</span></div>
                        <ArrowRight size={16} />
                        <div><small>ADD</small><strong>{pattern.addition.pool.pair}</strong><span>{formatUsd(pattern.addition.event.volumeUsd)}</span></div>
                      </div>
                      <a className="radar-sender-link" href={"https://solscan.io/account/" + encodeURIComponent(pattern.sender)} target="_blank" rel="noreferrer">
                        Sender {shortAddress(pattern.sender)} ↗
                      </a>
                      <small>Same transaction sender is evidence of related activity, not proof of beneficial LP ownership or direct movement of the same funds.</small>
                      <div className="radar-insight-actions">
                        {pattern.removal.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(pattern.removal.event.txHash)} target="_blank" rel="noreferrer">Removal tx ↗</a>}
                        {pattern.addition.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(pattern.addition.event.txHash)} target="_blank" rel="noreferrer">Addition tx ↗</a>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </article>

            <article className="dashboard-panel radar-insight-panel">
              <PanelHeading
                title="Small follow-up adds"
                subtitle="Tiny adds by the same transaction sender shortly after a large removal."
              />
              {!intelligence.smallFollowUpAdds.length ? (
                <EmptyState title="No small follow-up adds in this sample" description="No add met the small-value, same-sender and short-window rule. No pattern is inferred." icon={Check} />
              ) : (
                <div className="radar-insight-list">
                  {intelligence.smallFollowUpAdds.map((pattern) => (
                    <article className="radar-insight-card severity-neutral" key={pattern.removal.id + pattern.addition.id}>
                      <div className="radar-insight-card-top">
                        <span className="radar-severity severity-neutral">Small follow-up add</span>
                        <strong>{formatUsd(pattern.addition.event.volumeUsd)}</strong>
                      </div>
                      <strong className="radar-insight-pool">{pattern.addition.pool.pair} · {pattern.addition.pool.dex}</strong>
                      <span>{pattern.elapsedSeconds}s after a {formatUsd(pattern.removal.event.volumeUsd)} removal · {pattern.samePool ? "same pool" : "different pool"}</span>
                      <small>{pattern.note}</small>
                      <div className="radar-insight-actions">
                        <a href={"https://solscan.io/account/" + encodeURIComponent(pattern.sender)} target="_blank" rel="noreferrer">Sender {shortAddress(pattern.sender)} ↗</a>
                        {pattern.removal.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(pattern.removal.event.txHash)} target="_blank" rel="noreferrer">Removal tx ↗</a>}
                        {pattern.addition.event.txHash && <a href={"https://solscan.io/tx/" + encodeURIComponent(pattern.addition.event.txHash)} target="_blank" rel="noreferrer">Add tx ↗</a>}
                      </div>
                    </article>
                  ))}
                </div>
              )}
              <p className="data-quality-footnote">These records are not assumed to reverse or restore the preceding removal. The sender may be an intermediary, and the two events may be unrelated.</p>
            </article>
          </div>

          <article className="dashboard-panel radar-events-panel">
            <PanelHeading
              title="Liquidity event evidence"
              subtitle="Recent provider records from the selected pool sample, with direct Solana transaction references."
            />
            <div className="radar-event-toolbar">
              <span>{visibleEvents.length} events shown</span>
              <div className="radar-event-actions">
                <label className="filter-select">
                <span>Event type</span>
                <select value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}>
                  <option value="all">Adds and removes</option>
                  <option value="add">Adds only</option>
                  <option value="remove">Removes only</option>
                </select>
                  <CaretDown size={13} />
                </label>
                <button
                  className="radar-export-button"
                  type="button"
                  onClick={exportEvidenceCsv}
                  disabled={!intelligence.events.length}
                >
                  Export evidence CSV
                </button>
              </div>
            </div>
            {!visibleEvents.length ? (
              <EmptyState title="No events in this filter" description="The successful provider responses contained no matching liquidity events." icon={Waves} />
            ) : (
              <div className="radar-event-list">
                {visibleEvents.map((row) => (
                  <div className="radar-event-row" key={row.pool.address + "-" + row.id}>
                    <div className="radar-event-pool">
                      <span className={"liquidity-kind kind-" + row.event.kind}>
                        {row.event.kind === "add" ? "Liquidity added" : "Liquidity removed"}
                      </span>
                      <strong>{row.pool.pair}</strong>
                      <small>{row.pool.dex} · {formatEventTime(row.event.timestamp)}</small>
                    </div>
                    <div className="radar-event-value">
                      <strong>{formatUsd(row.event.volumeUsd)}</strong>
                      <small>{row.eventToCurrentTvlPct === null ? (row.comparisonSuppressedReason || "Current TVL ratio unavailable") : row.eventToCurrentTvlPct.toFixed(2) + "% of current reported TVL"}</small>
                    </div>
                    <div className="radar-event-evidence">
                      {row.event.sender
                        ? <a href={"https://solscan.io/account/" + encodeURIComponent(row.event.sender)} target="_blank" rel="noreferrer">{shortAddress(row.event.sender)}</a>
                        : <span>Sender unavailable</span>}
                      {row.event.txHash
                        ? <>
                            <a href={"https://solscan.io/tx/" + encodeURIComponent(row.event.txHash)} target="_blank" rel="noreferrer">Transaction ↗</a>
                            <SolanaTransactionVerification signature={row.event.txHash} />
                          </>
                        : <span>Transaction unavailable</span>}
                    </div>
                    <button className="radar-open-pool" type="button" onClick={() => onOpenPool(row.pool)}>Open pool</button>
                  </div>
                ))}
              </div>
            )}
            {intelligence.moreHistoryAvailable > 0 && (
              <p className="source-note">
                {intelligence.moreHistoryAvailable} pool(s) have additional provider history beyond the latest page. The current scan intentionally reads only the first page per pool.
              </p>
            )}
          </article>

          <article className="dashboard-panel radar-coverage-panel">
            <PanelHeading title="Scan coverage and limitations" subtitle="The evidence behind this scan, including what was not available." />
            {scanData.discovery && (
              <div className="radar-discovery-summary">
                <span>{scanData.discovery.pagesChecked ?? scanData.discovery.pagesScanned} DEX pages checked</span>
                <span>{scanData.discovery.candidatePoolCount} supported pool candidates discovered</span>
                <span>{scanData.discovery.anomalousPoolCount} anomalous records excluded</span>
                <span>{scanData.discovery.stalePageCount} cached/stale pages</span>
                {scanData.discovery.failedPages.length > 0 && <span className="radar-excluded-note">{scanData.discovery.failedPages.length} discovery page(s) failed</span>}
                {scanData.discovery.unattemptedPages > 0 && <span className="radar-excluded-note">{scanData.discovery.unattemptedPages} remaining DEX page(s) were not attempted after provider failures or rate limits</span>}
              </div>
            )}
            {scanData.discovery?.fallbackPages?.length > 0 && (
              <ul className="radar-fallback-pages" aria-label="Discovery fallback pages">
                {scanData.discovery.fallbackPages.map((page) => (
                  <li key={page.dexId + "-" + page.page}>
                    {page.dexId} · page {page.page} used {page.sort} after the primary ordering failed.
                  </li>
                ))}
              </ul>
            )}
            {scanData.discovery?.failedPages?.length > 0 && (
              <ul className="radar-failed-pages" role="status">
                {scanData.discovery.failedPages.map((failedPage) => (
                  <li key={failedPage.dexId + "-" + failedPage.page}>
                    {failedPage.dexId} · page {failedPage.page} failed: {failedPage.message}
                    {" "}{failedPage.rateLimited
                      ? "Discovery for this DEX was paused to respect the provider's retry window."
                      : "The next page was attempted where possible; two consecutive failures stop that DEX."}
                  </li>
                ))}
              </ul>
            )}
            <div className="radar-pool-status-list">
              {scanData.scans.map((scan) => (
                <div className="radar-pool-status-row" key={scan.pool.address}>
                  <span className={"radar-pool-status-dot " + (scan.status === "success" ? "is-success" : "is-error")} />
                  <span><strong>{scan.pool.pair}</strong><small>{scan.pool.dex} · {scan.pool.address}</small></span>
                  <span>{scan.status === "success" ? scan.events.length + " events" : scan.error?.code || "Request failed"}</span>
                  {scan.status === "success" && <button type="button" onClick={() => onOpenPool(scan.pool)}>Open pool</button>}
                </div>
              ))}
            </div>
            <ul className="radar-limitations">
              <li>Only PumpSwap and Meteora DAMM v2 pools are currently eligible for this CoinGecko liquidity-events endpoint.</li>
              <li>Each scanned pool contributes at most the latest 50 provider events; a next cursor means older records were not included.</li>
              <li>Event-to-TVL percentages compare a historical event value with current reported TVL, not TVL at the event block.</li>
              <li>A transaction sender may be a router or another intermediary. Matching sender addresses do not prove common LP ownership.</li>
              <li>These observations are not security audits, exploit detections, or instructions to trade. Use the on-demand Solana RPC check to verify transaction existence and slot independently; it does not prove the provider event classification.</li>
            </ul>
          </article>
        </>
      )}

      <div className="source-note">
        <Database size={13} aria-hidden="true" />
        Built with CoinGecko API · Solana liquidity-event records · Transactions and sender addresses independently open in Solscan
      </div>
      </div>
      <div className="radar-tab-body" hidden={section!=="stress"}><LiquidityStressPanel pools={pools} dataStatus={dataStatus} fetchedAt={fetchedAt} scanData={status === "ready" ? scanData : null} /></div>
      <div className="radar-tab-body" hidden={section!=="history"&&section!=="planner"}><LiquidityHistoryPanel section={section} history={history} storageAvailable={storageAvailable} onClearHistory={onClearHistory} /></div>
    </div>
  );
}


export default LiquidityRadarPage;
