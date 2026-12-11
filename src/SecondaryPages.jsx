import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import {
  ArrowRight,
  CaretDown,
  ChartLineUp,
  Check,
  Database,
  Funnel,
  WarningCircle,
  Waves
} from "@phosphor-icons/react";
import { fetchPoolTrades, formatUsd } from "./services/geckoTerminal.js";
import {
  buildMarketSignals,
  MARKET_SIGNAL_THRESHOLDS,
  summarizeTradeActivity
} from "./services/marketSignals.js";
import { buildPoolQualityReport, getRankablePools } from "./services/poolQuality.js";

const DashboardCharts = lazy(() => import("./DashboardCharts.jsx"));
const CHART_COLORS = ["#a855f7", "#27c9b4", "#3b82f6", "#e6a23c", "#e66b9a", "#7782a8"];

function PanelHeading({ title, subtitle, action, onAction }) {
  return (
    <div className="panel-heading">
      <div>
        <h2>{title}</h2>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {action && (
        <button className="text-action" type="button" onClick={onAction}>
          {action}<ArrowRight size={14} />
        </button>
      )}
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


function MetricCard({ icon: Icon, label, value, note, tone = "cyan" }) {
  return (
    <article className={"metric-card metric-" + tone}>
      <span className="metric-icon" aria-hidden="true"><Icon size={21} weight="duotone" /></span>
      <div className="metric-copy">
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
        <small className="metric-note">{note}</small>
      </div>
    </article>
  );
}


function getDexSummary(pools) {
  const groups = new Map();
  pools.forEach((pool) => {
    const current = groups.get(pool.dex) || {
      name: pool.dex,
      liquidityUsd: 0,
      liquidityCount: 0,
      volumeUsd: 0,
      volumeCount: 0,
      poolCount: 0
    };
    if (Number.isFinite(pool.liquidityUsd)) {
      current.liquidityUsd += pool.liquidityUsd;
      current.liquidityCount += 1;
    }
    if (Number.isFinite(pool.volumeUsd)) {
      current.volumeUsd += pool.volumeUsd;
      current.volumeCount += 1;
    }
    current.poolCount += 1;
    groups.set(pool.dex, current);
  });

  const summary = [...groups.values()].sort((a, b) => {
    const aLiquidity = a.liquidityCount ? a.liquidityUsd : -1;
    const bLiquidity = b.liquidityCount ? b.liquidityUsd : -1;
    return bLiquidity - aLiquidity;
  });
  const totalLiquidity = summary.reduce((sum, dex) => sum + dex.liquidityUsd, 0);

  return summary.map((dex) => ({
    ...dex,
    share: totalLiquidity > 0 && dex.liquidityCount > 0
      ? (dex.liquidityUsd / totalLiquidity) * 100
      : null
  }));
}


function TradeTable({ pool, compact = false }) {
  const [trades, setTrades] = useState([]);
  const [status, setStatus] = useState("loading");
  const [requestError, setRequestError] = useState(null);
  const [fetchMeta, setFetchMeta] = useState(null);
  const [largeOnly, setLargeOnly] = useState(false);
  const [sideFilter, setSideFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [visibleCount, setVisibleCount] = useState(25);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!pool?.address) {
      setTrades([]);
      setFetchMeta(null);
      setRequestError(null);
      setStatus("empty");
      return undefined;
    }
    const controller = new AbortController();
    setStatus("loading");
    setRequestError(null);
    fetchPoolTrades(pool.address, { signal: controller.signal })
      .then((result) => {
        setTrades(result.trades);
        setFetchMeta({
          fetchedAt: result.fetchedAt,
          cached: result.cached,
          stale: result.stale,
          refreshError: result.refreshError
        });
        setRequestError(null);
        setStatus(result.trades.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error.name !== "AbortError") {
          setRequestError({
            message: error.message || "GeckoTerminal did not return recent trade records.",
            code: error.code || "TRADE_REQUEST_FAILED",
            status: Number.isFinite(error.status) ? error.status : null,
            retryAfter: error.retryAfter || null
          });
          setStatus("error");
        }
      });
    return () => controller.abort();
  }, [pool?.address, refreshKey]);

  useEffect(() => {
    let lastResumeRefresh = Date.now();
    const refreshWhenResumed = () => {
      if (document.visibilityState === "hidden") return;
      const now = Date.now();
      if (now - lastResumeRefresh < 30_000) return;
      lastResumeRefresh = now;
      setRefreshKey((value) => value + 1);
    };
    window.addEventListener("focus", refreshWhenResumed);
    window.addEventListener("pageshow", refreshWhenResumed);
    document.addEventListener("visibilitychange", refreshWhenResumed);
    return () => {
      window.removeEventListener("focus", refreshWhenResumed);
      window.removeEventListener("pageshow", refreshWhenResumed);
      document.removeEventListener("visibilitychange", refreshWhenResumed);
    };
  }, []);

  const summary = useMemo(() => summarizeTradeActivity(trades), [trades]);
  const filteredTrades = useMemo(() => trades
    .filter((trade) => {
      const side = String(trade.side || "").toLowerCase();
      const matchesSide = sideFilter === "all" || side === sideFilter;
      const matchesSize = !largeOnly ||
        (Number.isFinite(trade.volumeUsd) && trade.volumeUsd >= 10_000);
      return matchesSide && matchesSize;
    })
    .sort((a, b) => {
      if (sortBy === "largest") {
        const aVolume = Number.isFinite(a.volumeUsd) ? a.volumeUsd : -1;
        const bVolume = Number.isFinite(b.volumeUsd) ? b.volumeUsd : -1;
        return bVolume - aVolume;
      }
      const aTime = Number.isFinite(a.timestamp) ? a.timestamp : -1;
      const bTime = Number.isFinite(b.timestamp) ? b.timestamp : -1;
      return bTime - aTime;
    }), [trades, largeOnly, sideFilter, sortBy]);
  const visibleTrades = useMemo(
    () => filteredTrades.slice(0, visibleCount),
    [filteredTrades, visibleCount]
  );

  useEffect(() => {
    setVisibleCount(25);
  }, [pool?.address, largeOnly, sideFilter, sortBy]);

  const retryTradeRequest = () => setRefreshKey((value) => value + 1);
  const fetchedAtLabel = fetchMeta?.fetchedAt && Number.isFinite(Date.parse(fetchMeta.fetchedAt))
    ? new Date(fetchMeta.fetchedAt).toLocaleString()
    : null;

  if (status === "loading") return <EmptyState title="Loading pool trades" description="Fetching recent trade records from GeckoTerminal." />;
  if (status === "error") {
    const details = [
      requestError?.message || "GeckoTerminal did not return recent trade records.",
      requestError?.status ? "HTTP " + requestError.status : "",
      requestError?.code ? "Code: " + requestError.code : "",
      requestError?.retryAfter ? "Retry after " + requestError.retryAfter + " seconds." : ""
    ].filter(Boolean).join(" · ");
    return (
      <div className="trade-feed-state">
        <EmptyState
          title="Trade data temporarily unavailable"
          description={requestError?.message || "GeckoTerminal did not return recent trade records."}
          action="Retry trade request"
          onAction={retryTradeRequest}
          icon={WarningCircle}
        />
        <p className="trade-feed-error-meta" role="status">{details}</p>
        <p className="trade-feed-next-step">If this pool keeps failing, choose another pool above. Pool metrics and liquidity data are separate and remain available.</p>
      </div>
    );
  }
  if (!trades.length) {
    return (
      <div className="trade-feed-state">
        <EmptyState
          title="No recent trades returned"
          description="GeckoTerminal returned an empty trade list for this pool. This does not mean the pool has no liquidity or no lifetime activity."
          action="Refresh trades"
          onAction={retryTradeRequest}
        />
        {fetchMeta?.stale && <p className="trade-feed-warning" role="status">Showing the last successful response from {fetchedAtLabel || "an earlier request"}. The latest refresh failed: {fetchMeta.refreshError}</p>}
      </div>
    );
  }

  return (
    <div className="trade-table-wrap">
      {!compact && (
        <>
          <div className="trade-feed-meta" role="status">
            <span>
              {fetchMeta?.stale ? "Showing last successful provider response" : "Latest provider response"}
              {fetchedAtLabel ? " · " + fetchedAtLabel : ""}
              {fetchMeta?.cached && !fetchMeta?.stale ? " · cached briefly" : ""}
            </span>
            <button className="outline-button trade-refresh-button" type="button" onClick={retryTradeRequest}>
              Refresh trades
            </button>
          </div>
          {fetchMeta?.stale && (
            <p className="trade-feed-warning" role="status">
              GeckoTerminal could not refresh this feed. These are the last successful records, not live updates.
              {fetchMeta.refreshError ? " Latest refresh error: " + fetchMeta.refreshError : ""}
            </p>
          )}
          <div className="trade-summary-grid">
            <div><span>Returned records</span><strong>{summary.tradeCount.toLocaleString("en-US")}</strong><small>Provider response sample</small></div>
            <div><span>Known volume total</span><strong>{formatUsd(summary.totalVolumeUsd)}</strong><small>{summary.knownVolumeCount} records with USD volume</small></div>
            <div><span>Buy activity</span><strong>{summary.buyCount.toLocaleString("en-US")}</strong><small>{formatUsd(summary.buyVolumeUsd)} known volume</small></div>
            <div><span>Sell activity</span><strong>{summary.sellCount.toLocaleString("en-US")}</strong><small>{formatUsd(summary.sellVolumeUsd)} known volume</small></div>
            <div><span>Largest returned trade</span><strong>{formatUsd(summary.largestTradeUsd)}</strong><small>Largest known USD amount</small></div>
          </div>
          <p className="trade-summary-note">These totals describe only the trade records returned for this pool request. They are not complete 24H market totals or wallet-level trading histories.</p>
          <div className="trade-table-toolbar">
            <span>Showing {visibleTrades.length} of {trades.length} provider-returned trades · {filteredTrades.length} match current filters</span>
            <label className="trade-filter">Side
              <select value={sideFilter} onChange={(event) => setSideFilter(event.target.value)}>
                <option value="all">All sides</option>
                <option value="buy">Buys</option>
                <option value="sell">Sells</option>
              </select>
            </label>
            <label className="trade-filter">Sort
              <select value={sortBy} onChange={(event) => setSortBy(event.target.value)}>
                <option value="newest">Newest first</option>
                <option value="largest">Largest first</option>
              </select>
            </label>
            <label className="trade-filter"><input type="checkbox" checked={largeOnly} onChange={(event) => setLargeOnly(event.target.checked)} /> Trades of $10K or more</label>
          </div>
        </>
      )}
      <div className="trade-table" role="table" aria-label={"Recent trades for " + pool.pair}>
        <div className="trade-table-head" role="row"><span role="columnheader">Time</span><span role="columnheader">Side</span><span role="columnheader">Volume (USD)</span><span role="columnheader">Wallet</span><span role="columnheader">Transaction</span></div>
        {visibleTrades.map((trade) => (
          <div className="trade-table-row" role="row" key={trade.id}>
            <span className="muted-cell" role="cell" data-label="Time">{trade.time}</span>
            <span className={"trade-side " + (trade.side === "buy" ? "positive" : "negative")} role="cell" data-label="Side">{trade.side}</span>
            <strong role="cell" data-label="Volume (USD)">{formatUsd(trade.volumeUsd)}</strong>
            <span className="sender-cell" role="cell" data-label="Wallet" title={trade.wallet}>{trade.wallet ? trade.wallet.slice(0, 5) + "…" + trade.wallet.slice(-5) : "—"}</span>
            <span role="cell" data-label="Transaction">
              {trade.txHash
                ? <a className="trade-transaction-link" href={"https://solscan.io/tx/" + encodeURIComponent(trade.txHash)} target="_blank" rel="noreferrer" aria-label={"View transaction " + trade.txHash}>Open in Solscan ↗</a>
                : "—"}
            </span>
          </div>
        ))}
        {!visibleTrades.length && <EmptyState title="No trades match this filter" description="Adjust the side or size filters to see more returned records." />}
      </div>
      {visibleTrades.length < filteredTrades.length && (
        <div className="trade-load-more">
          <button className="outline-button" type="button" onClick={() => setVisibleCount((count) => Math.min(count + 25, filteredTrades.length))}>
            Load more trades ({filteredTrades.length - visibleTrades.length} remaining)
          </button>
        </div>
      )}
    </div>
  );
}


function DexOverviewPage({ pools }) {
  const rankablePools = useMemo(() => getRankablePools(pools), [pools]);
  const quality = useMemo(() => buildPoolQualityReport(pools), [pools]);
  const dexSummary = useMemo(() => getDexSummary(rankablePools), [rankablePools]);
  const totalLiquidity = dexSummary.reduce((sum, dex) => sum + dex.liquidityUsd, 0);
  const totalVolume = dexSummary.reduce((sum, dex) => sum + dex.volumeUsd, 0);
  const liquidityCount = dexSummary.reduce((sum, dex) => sum + dex.liquidityCount, 0);
  const volumeCount = dexSummary.reduce((sum, dex) => sum + dex.volumeCount, 0);
  const largestDex = dexSummary.find((dex) => dex.liquidityCount > 0);
  const hasPositiveLiquidity = liquidityCount > 0 && totalLiquidity > 0;

  if (!pools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="DEX breakdown unavailable" description="The breakdown will appear when live pool data is available." /></article></div>;
  }
  if (!rankablePools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="No rankable DEX data" description={quality.anomalousCount + " anomalous provider record(s) were excluded. Review Overview data quality before using a liquidity breakdown."} /></article></div>;
  }

  return (
    <div className="page-content">
      {quality.anomalousCount > 0 && <p className="signal-quality-note" role="status">{quality.anomalousCount} anomalous pool(s) excluded from DEX totals and charts.</p>}
      <section className="metric-grid">
        <MetricCard icon={Waves} label="Rankable pool liquidity" value={liquidityCount ? formatUsd(totalLiquidity) : "—"} note={liquidityCount + " of " + rankablePools.length + " rankable pools report TVL"} />
        <MetricCard icon={ChartLineUp} label="Rankable 24H volume" value={volumeCount ? formatUsd(totalVolume) : "—"} note={volumeCount + " of " + rankablePools.length + " rankable pools report volume"} tone="violet" />
        <MetricCard icon={Database} label="DEXes represented" value={dexSummary.length.toString()} note="Current API page" tone="green" />
        <MetricCard icon={Funnel} label="Largest DEX by reported TVL" value={largestDex?.name || "—"} note={largestDex ? formatUsd(largestDex.liquidityUsd) : "No reported TVL"} tone="blue" />
      </section>
      <div className="radar-layout live-dex-layout">
        <article className="dashboard-panel dex-share-panel">
          <PanelHeading title="Liquidity share by DEX" subtitle="Share of reported liquidity across pools currently loaded" />
          {hasPositiveLiquidity ? (
            <div className="live-dex-chart">
              <Suspense fallback={<div className="chart-loading" role="status">Loading DEX chart…</div>}>
                <DashboardCharts type="dex" data={dexSummary} colors={CHART_COLORS} />
              </Suspense>
              <div className="live-dex-center"><strong>{formatUsd(totalLiquidity)}</strong><span>Reported TVL</span></div>
            </div>
          ) : (
            <EmptyState title="Liquidity share unavailable" description="The loaded pools do not currently include positive, provider-reported TVL values." />
          )}
        </article>
        <article className="dashboard-panel dex-breakdown-panel">
          <PanelHeading title="DEX breakdown" subtitle="Provider values grouped by DEX; missing values are excluded" />
          <div className="dex-summary-grid">
            {dexSummary.map((dex, index) => (
              <div className="dex-summary-row" key={dex.name}>
                <span className="dex-summary-name"><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{dex.name}</span>
                <span className="dex-summary-track"><i style={{ width: (dex.share ?? 0) + "%", background: CHART_COLORS[index % CHART_COLORS.length] }} /></span>
                <strong>{dex.liquidityCount ? formatUsd(dex.liquidityUsd) : "—"}</strong>
                <small>
                  {dex.liquidityCount + "/" + dex.poolCount + " TVL · " + dex.volumeCount + "/" + dex.poolCount + " volume"}
                  {dex.share !== null ? " · " + dex.share.toFixed(1) + "%" : ""}
                </small>
              </div>
            ))}
          </div>
        </article>
      </div>
      <div className="source-note"><Database size={13} /> DEX totals cover only rankable pools in the current top-pools API response. Missing provider fields are excluded from totals and coverage counts are shown; this is not a network-wide Solana TVL.</div>
    </div>
  );
}

function TradeActivityPage({ pools }) {
  const [selectedAddress, setSelectedAddress] = useState("");
  const rankablePools = useMemo(() => getRankablePools(pools), [pools]);
  const preferredPool = useMemo(() => {
    const healthy = rankablePools
      .filter((pool) => Number.isFinite(pool.liquidityUsd) && pool.liquidityUsd >= 10_000)
      .sort((a, b) => b.liquidityUsd - a.liquidityUsd);
    return healthy[0] || [...rankablePools].sort((a, b) =>
      (Number.isFinite(b.liquidityUsd) ? b.liquidityUsd : -1) -
      (Number.isFinite(a.liquidityUsd) ? a.liquidityUsd : -1)
    )[0] || null;
  }, [rankablePools]);
  const selectedPool = rankablePools.find((pool) => pool.address === selectedAddress) || null;

  useEffect(() => {
    if (!preferredPool) {
      setSelectedAddress("");
      return;
    }
    if (!rankablePools.some((pool) => pool.address === selectedAddress)) {
      setSelectedAddress(preferredPool.address);
    }
  }, [rankablePools, selectedAddress, preferredPool]);

  if (!pools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="Trade activity unavailable" description="Load live Solana pools before selecting a pool's trade feed." /></article></div>;
  }
  if (!rankablePools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="No rankable pool is available for trade activity" description="All pools in the current response triggered high-severity data-quality checks and are excluded from the default trade feed." icon={WarningCircle} /></article></div>;
  }

  return (
    <div className="page-content">
      <div className="page-toolbar trade-page-toolbar">
        <div className="toolbar-copy"><strong>Pool trade feed</strong><span>Default selection is the highest-liquidity rankable pool. Anomalous pools are excluded.</span></div>
        <label className="filter-select"><span>Pool</span><select value={selectedAddress} onChange={(event) => setSelectedAddress(event.target.value)}>{rankablePools.map((pool) => <option key={pool.address} value={pool.address}>{pool.pair} · {pool.dex} · {pool.address.slice(0, 5)}…{pool.address.slice(-5)}</option>)}</select><CaretDown size={13} /></label>
      </div>
      {selectedPool ? (
        <article className="dashboard-panel event-table-panel">
          <PanelHeading title={selectedPool.pair} subtitle={selectedPool.dex + " · provider-reported trades from the past 24 hours"} />
          <TradeTable pool={selectedPool} />
        </article>
      ) : <article className="dashboard-panel"><EmptyState title="Select a pool" description="Choose a rankable pool to request its recent trades." /></article>}
      <div className="source-note"><Database size={13} /> This feed contains swaps/trades, not liquidity-provider add/remove events. Provider records with high-severity anomalies are not selectable here.</div>
    </div>
  );
}

function MarketSignalsPage({ pools, onOpenPool }) {
  const signals = useMemo(() => buildMarketSignals(pools), [pools]);
  const quality = useMemo(() => buildPoolQualityReport(pools), [pools]);

  return (
    <div className="page-content">
      <article className="dashboard-panel signals-panel">
        <PanelHeading
          title="Current market signals"
          subtitle="Evidence-backed observations from provider metrics. These are not trading instructions, security audits or exploit detections."
        />
        {quality.anomalousCount > 0 && (
          <div className="signal-quality-note" role="status">
            {quality.anomalousCount} anomalous pool(s) excluded from signal scoring. Review the Data quality & coverage section on Overview for the flagged records.
          </div>
        )}
        {!pools.length ? (
          <EmptyState title="No live data to evaluate" description="Signals appear only after the provider returns pool metrics." />
        ) : !signals.length ? (
          <EmptyState title="No signals matched the current rules" description="No rankable pool crossed the current thresholds. Missing and anomalous metrics are not promoted into alerts." icon={Check} />
        ) : (
          <div className="signal-list">
            {signals.map((signal) => (
              <div className={"signal-row signal-" + signal.severity} key={signal.id}>
                <span className="signal-mark"><WarningCircle size={17} /></span>
                <span className="signal-copy">
                  <strong>{signal.title}</strong>
                  <small>{signal.pool.pair} · {signal.pool.dex}</small>
                  <span>{signal.detail}</span>
                  <small className="signal-evidence">Evidence: {signal.evidence}</small>
                  <small className="signal-rule">Rule: {signal.rule}</small>
                </span>
                <span className={"signal-severity severity-pill severity-pill-" + signal.severity}>{signal.severity} · {signal.impactScore}/100</span>
                <button className="text-action" type="button" onClick={() => onOpenPool(signal.pool)}>View pool <ArrowRight size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </article>
      <article className="dashboard-panel signal-rules-panel">
        <PanelHeading title="Signal rules" subtitle="Thresholds are visible and deterministic; missing metrics never count as zero." />
        <ul className="signal-rules">
          <li>Absolute 24H price change of at least {MARKET_SIGNAL_THRESHOLDS.priceMovePct}% (high severity at {MARKET_SIGNAL_THRESHOLDS.elevatedPriceMovePct}% or more).</li>
          <li>24H trading volume divided by reported TVL of at least {MARKET_SIGNAL_THRESHOLDS.volumeToLiquidity.toFixed(2)}× (high severity at {MARKET_SIGNAL_THRESHOLDS.elevatedVolumeToLiquidity.toFixed(2)}× or more).</li>
          <li>Absolute net trading flow of at least ${MARKET_SIGNAL_THRESHOLDS.absoluteNetFlowUsd.toLocaleString("en-US")} and at least {(MARKET_SIGNAL_THRESHOLDS.netFlowShare * 100).toFixed(0)}% of reported 24H volume. Net trading flow is not LP liquidity flow.</li>
          <li>Buy or sell transaction-count share of at least {(MARKET_SIGNAL_THRESHOLDS.transactionShare * 100).toFixed(0)}%, with {MARKET_SIGNAL_THRESHOLDS.minimumTransactions} or more reported transactions. Count share does not measure trade size.</li>
          <li>Turnover signals require at least $10,000 of reported TVL and are suppressed above 1,000×. High-severity data anomalies are excluded.</li>
          <li>Price and turnover severity use the explicit thresholds above. Net-flow and transaction-count severity use the impact-priority band: high ≥80, medium ≥55, low below 55.</li>
          <li>Each observation receives a bounded 0–100 impact-priority score for ordering. It is not a probability, security score or risk rating.</li>
          <li>Signals are skipped when the required provider metrics are missing or invalid.</li>
        </ul>
      </article>
    </div>
  );
}


function SettingsPage({ autoRefresh, onToggleAutoRefresh, watchlistCount, onClearWatchlist, fetchedAt }) {
  return (
    <div className="page-content settings-page">
      <article className="dashboard-panel settings-panel">
        <PanelHeading title="Data refresh" subtitle="Control how this browser updates the live pool list." />
        <div className="settings-options">
          <label className="setting-row">
            <span><strong>Automatic pool refresh</strong><small>Refresh the Solana top-pool list every 60 seconds. GeckoTerminal's public API is rate limited, so detail and search requests are not polled automatically.</small></span>
            <button type="button" role="switch" aria-checked={autoRefresh} className={"toggle-switch " + (autoRefresh ? "on" : "")} onClick={onToggleAutoRefresh}><i /></button>
          </label>
        </div>
      </article>
      <article className="dashboard-panel settings-panel">
        <PanelHeading title="Data providers" subtitle="Sources, access requirements and coverage of the current workspace." />
        <div className="detail-stat-list">
          <div><span>Pool and trade data</span><strong>GeckoTerminal API v2</strong></div>
          <div><span>Liquidity-event data</span><strong>CoinGecko Onchain API</strong></div>
          <div><span>Liquidity-event plan</span><strong>Auto-detected · Analyst+ required</strong></div>
          <div><span>Supported event DEXes</span><strong>PumpSwap · Meteora DAMM v2</strong></div>
          <div><span>Available event history</span><strong>From May 2026</strong></div>
          <div><span>Liquidity API key</span><strong>Server-side only</strong></div>
          <div><span>Last pool-list refresh</span><strong>{fetchedAt ? new Date(fetchedAt).toLocaleString() : "Not yet available"}</strong></div>
          <div><span>Saved pools</span><strong>{watchlistCount}</strong></div>
        </div>
        <p className="settings-footnote">PoolTrace keeps provider credentials on the server. Liquidity-event history requires an eligible CoinGecko paid plan; if access is unavailable, pool discovery, charts and trade records can continue independently. Historical TVL snapshots are not currently provided.</p>
        <a className="text-action settings-doc-link" href="https://api.geckoterminal.com/docs/index.html" target="_blank" rel="noreferrer">GeckoTerminal API documentation ↗</a>
        <a className="text-action settings-doc-link" href="https://status.coingecko.com/info_notices/406437" target="_blank" rel="noreferrer">CoinGecko liquidity-events announcement ↗</a>
      </article>
      <article className="dashboard-panel settings-panel">
        <PanelHeading title="Watchlist management" subtitle="Remove all saved pool addresses from this browser." />
        <div className="settings-danger-row">
          <span><strong>Clear watchlist</strong><small>Up to 20 pool addresses are saved in this browser. Clearing them does not affect pools or wallets on-chain.</small></span>
          <button className="outline-button danger-button" type="button" onClick={onClearWatchlist} disabled={!watchlistCount}>Clear saved pools</button>
        </div>
      </article>
    </div>
  );
}



export {
  DexOverviewPage,
  MarketSignalsPage,
  SettingsPage,
  TradeActivityPage,
  TradeTable
};
