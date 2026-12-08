import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BellRinging,
  BookmarkSimple,
  CaretDown,
  ChartLineUp,
  Check,
  Database,
  Funnel,
  GearSix,
  House,
  List,
  MagnifyingGlass,
  ArrowClockwise,
  Copy,
  Star,
  Waves,
  WarningCircle,
  X
} from "@phosphor-icons/react";
import "./dashboard.css";
import { WaveLogo, MiniSolanaMark } from "./BrandMark.jsx";
import {
  fetchPoolOhlcv,
  fetchSolanaPoolDetails,
  isValidSolanaAddress,
  fetchPoolLiquidityEvents,
  formatTokenAmount,
  isLiquidityEventsSupported,
  fetchSolanaPools,
  fetchSolanaPoolsByAddresses,
  formatAge,
  formatPercent,
  formatPrice,
  formatUsd
} from "./services/geckoTerminal.js";
import {
  buildDataQuality,
  buildPoolConcentration,
  formatFreshness,
} from "./services/marketSignals.js";
import { assessPoolDataQuality, assessTvlStability, buildPoolQualityReport, getRankablePools } from "./services/poolQuality.js";
import { verifySolanaEvidence } from "./services/solanaVerification.js";
import { findRecentTvlBaseline, loadHistory, persistHistory, recordPoolSnapshot } from "./services/liquidityHistory.js";
import {readResearch,saveResearch,removeResearch} from "./services/savedResearch.js";
import SavedResearch from "./SavedResearch.jsx";
import PoolExitEstimator from "./PoolExitEstimator.jsx";
import GuidedPresets from "./GuidedPresets.jsx";
import { VERIFIED_LIQUIDITY_CASE_STUDY, VERIFIED_LIQUIDITY_CASE_STUDY_GAP_USD } from "./services/hackathonEvidence.js";
// Secondary pages are lazy-loaded (PR #7's split, lost in the PR #8 merge):
// the workspace shell and Overview load without pulling in the DEX,
// trades, signals, settings and trade-table code up front.
const DexOverviewPage = lazy(() => import("./SecondaryPages.jsx").then((module) => ({ default: module.DexOverviewPage })));
const MarketSignalsPage = lazy(() => import("./SecondaryPages.jsx").then((module) => ({ default: module.MarketSignalsPage })));
const SettingsPage = lazy(() => import("./SecondaryPages.jsx").then((module) => ({ default: module.SettingsPage })));
const MethodologyPage = lazy(() => import("./SecondaryPages.jsx").then((module) => ({ default: module.MethodologyPage })));
const TradeActivityPage = lazy(() => import("./SecondaryPages.jsx").then((module) => ({ default: module.TradeActivityPage })));
const TradeTable = lazy(() => import("./SecondaryPages.jsx").then((module) => ({ default: module.TradeTable })));
const DashboardCharts = lazy(() => import("./DashboardCharts.jsx"));
const LiquidityRadarPage = lazy(() => import("./LiquidityRadarPage.jsx"));

const NAV_GROUPS = [
  {
    label: "Workspace",
    items: [
      { id: "overview", label: "Overview", icon: House }
    ]
  },
  {
    label: "Explore",
    items: [
      { id: "explorer", label: "Pool Explorer", icon: MagnifyingGlass },
      { id: "radar", label: "DEX Overview", icon: Waves },
      { id: "trades", label: "Trade Activity", icon: ChartLineUp }
    ]
  },
  {
    label: "Intelligence",
    items: [
      { id: "liquidity", label: "Liquidity Events", icon: Waves },
      { id: "liquidity-radar", label: "Liquidity Radar", icon: ChartLineUp },
      { id: "watchtower", label: "Market Signals", icon: BellRinging },
      { id: "methodology", label: "Methodology", icon: Database }
    ]
  },
  {
    label: "Saved",
    items: [
      { id: "watchlist", label: "Watchlist", icon: BookmarkSimple },
      { id: "settings", label: "Settings", icon: GearSix }
    ]
  }
];

const NAV_ITEMS = NAV_GROUPS.flatMap((group) => group.items);
const PAGE_ROUTE_ALIASES = { "/app/events": "liquidity" };

function poolDetailTabFromSearch(search) {
  const tab = new URLSearchParams(search || "").get("tab");
  return ({ trades: "Trades", "liquidity-events": "Liquidity Events", verify: "Verify" })[tab] || "Overview";
}

const PAGE_COPY = {
  overview: ["Overview", "A live view of the Solana pools returned by GeckoTerminal"],
  explorer: ["Pool Explorer", "Search, filter and compare provider-reported Solana pools"],
  radar: ["DEX Overview", "Compare reported liquidity and 24-hour volume across loaded DEX pools"],
  trades: ["Trade Activity", "Review recent swap records for a selected Solana pool"],
  liquidity: ["Liquidity Events", "Review provider-reported liquidity additions and removals"],
  "liquidity-radar": ["Liquidity Radar", "Scan supported pools for large events and related sender patterns"],
  watchtower: ["Market Signals", "Review transparent thresholds and supporting pool metrics"],
  methodology: ["Methodology", "Review the data rules, thresholds and limitations behind PoolTrace"],
  watchlist: ["Watchlist", "Keep selected Solana pools close at hand"],
  settings: ["Settings", "Manage data refresh and review provider coverage"]
};

const PAGE_ROUTES = {
  overview: "/app",
  explorer: "/app/explorer",
  radar: "/app/dex",
  trades: "/app/trades",
  liquidity: "/app/liquidity-events",
  "liquidity-radar": "/app/radar",
  watchtower: "/app/signals",
  methodology: "/app/methodology",
  watchlist: "/app/watchlist",
  settings: "/app/settings"
};

function pageFromPath(pathname) {
  const normalizedPath = String(pathname || "/").replace(/\/+$/, "") || "/";
  if (/^\/app\/pools\/[^/]+$/.test(normalizedPath)) return "pool-detail";
  const match = Object.entries(PAGE_ROUTES).find(([, path]) => path === normalizedPath);
  return match?.[0] || PAGE_ROUTE_ALIASES[normalizedPath] || null;
}

const CHART_COLORS = ["#a855f7", "#27c9b4", "#3b82f6", "#e6a23c", "#e66b9a", "#7782a8"];

function readStoredValue(key, fallback) {
  try {
    const stored = window.localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch {
    return fallback;
  }
}

function readWatchlist() {
  const saved = readStoredValue("pooltrace.watchlist", []);
  if (!Array.isArray(saved)) return [];
  return saved
    .filter(isValidSolanaAddress)
    .slice(0, 20);
}

function PairAvatar({ pair }) {
  const [base = "?", quote = "?"] = (pair || "?/?").split("/");
  return (
    <span className="pair-avatar" aria-hidden="true">
      <span className="token">{base.slice(0, 1)}</span>
      <span className="token">{quote.slice(0, 1)}</span>
    </span>
  );
}

function ChangePill({ value }) {
  if (value === null || value === undefined || value === "") {
    return <span className="change-pill is-neutral">—</span>;
  }
  const numeric = Number(value);
  const positive = Number.isFinite(numeric) && numeric >= 0;
  return (
    <span className={"change-pill " + (positive ? "is-positive" : "is-negative")}>
      {positive ? <ArrowUpRight size={13} weight="bold" /> : <ArrowDownRight size={13} weight="bold" />}
      {formatPercent(value)}
    </span>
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

function SourceStatus({ status, fetchedAt, onRefresh, hasData = false }) {
  const time = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  return (
    <div className={"source-status status-" + status} role="status" aria-live="polite">
      <span className="source-status-dot" aria-hidden="true" />
      <span>
        {status === "loading" && (hasData ? "Refreshing GeckoTerminal data" : "Connecting to GeckoTerminal")}
        {status === "ready" && "Fresh response from GeckoTerminal"}
        {status === "cached" && "Cached provider response · not a fresh upstream read"}
        {status === "stale" && "Provider unavailable · showing recent cached data"}
        {status === "empty" && "GeckoTerminal returned no pools"}
        {status === "error" && (hasData ? "Refresh failed · showing last successful data" : "Live data request failed")}
      </span>
      {time && <span className="source-status-time">Last successful response {time}</span>}
      {(status === "error" || status === "empty" || status === "stale") && (
        <button className="source-refresh" type="button" onClick={onRefresh}>
          <ArrowClockwise size={13} aria-hidden="true" /> {status === "error" || status === "stale" ? "Try again" : "Refresh"}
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

function PoolTable({
  pools,
  onOpenPool,
  watchlist = [],
  onToggleWatch,
  compareSelection = [],
  onToggleCompare,
  emptyTitle = "No pools to display",
  emptyDescription = "Try another search or remove some filters."
}) {
  if (!pools.length) {
    return <EmptyState title={emptyTitle} description={emptyDescription} icon={MagnifyingGlass} />;
  }

  const tableClasses = [
    "pool-table",
    onToggleWatch ? "has-watch" : "",
    onToggleCompare ? "has-compare" : ""
  ].filter(Boolean).join(" ");

  return (
    <div className="table-scroll">
      <div className={tableClasses} role="table" aria-label="Solana liquidity pools">
        <div className="pool-table-head" role="row">
          <span role="columnheader">Pool</span><span role="columnheader">DEX</span><span role="columnheader">Liquidity</span><span role="columnheader">24H Volume</span><span role="columnheader">Price</span><span role="columnheader">24H Change</span><span role="columnheader">Age</span>
          {onToggleWatch && <span role="columnheader" aria-label="Watchlist action" />}
          {onToggleCompare && <span role="columnheader">Compare</span>}
        </div>
        {pools.map((pool) => {
          const isSaved = watchlist.includes(pool.address);
          const isCompared = compareSelection.includes(pool.address);
          const compareLimitReached = !isCompared && compareSelection.length >= 3;
          return (
            <div className="pool-table-row" role="row" key={pool.address}>
              <div className="pool-identity-cell" role="cell">
                <button className="pool-cell pool-identity" type="button" onClick={() => onOpenPool(pool)} aria-label={"Open " + pool.pair + " pool details"}>
                  <PairAvatar pair={pool.pair} />
                  <span>
                    <strong>{pool.pair}</strong>
                    <small>{pool.dex} · {pool.address.slice(0, 5)}…{pool.address.slice(-5)}</small>
                    {assessPoolDataQuality(pool).hasWarnings && (
                      <small className="pool-quality-badge" title={assessPoolDataQuality(pool).flags.map((flag) => flag.title + ": " + flag.detail).join(" ")}>
                        {assessPoolDataQuality(pool).isAnomalous ? "Data anomaly · excluded from rankings" : "Data quality note"}
                      </small>
                    )}
                  </span>
                </button>
              </div>
              <span className="pool-cell dex-name" role="cell" data-label="DEX">{pool.dex}</span>
              <span className="pool-cell" role="cell" data-label="Liquidity">{formatUsd(pool.liquidityUsd)}</span>
              <span className="pool-cell" role="cell" data-label="24H volume">{formatUsd(pool.volumeUsd)}</span>
              <span className="pool-cell" role="cell" data-label="Price">{formatPrice(pool.priceUsd)}</span>
              <span className="pool-cell" role="cell" data-label="24H change"><ChangePill value={pool.priceChange24h} /></span>
              <span className="pool-cell age-value" role="cell" data-label="Pool age">{formatAge(pool.poolCreatedAt)}</span>
              {onToggleWatch && (
                <div className="pool-watch-cell" role="cell">
                  <button
                    className={"row-watch " + (isSaved ? "is-saved" : "")}
                    type="button"
                    aria-label={(isSaved ? "Remove " : "Add ") + pool.pair + " to watchlist"}
                    aria-pressed={isSaved}
                    title={!isSaved && watchlist.length >= 20 ? "Watchlist limit: 20 pools" : undefined}
                    disabled={!isSaved && watchlist.length >= 20}
                    onClick={() => onToggleWatch(pool.address)}
                  >
                    <Star size={17} weight={isSaved ? "fill" : "regular"} aria-hidden="true" />
                  </button>
                </div>
              )}
              {onToggleCompare && (
                <div className="pool-compare-cell" role="cell">
                  <button
                    className={"row-compare " + (isCompared ? "is-selected" : "")}
                    type="button"
                    aria-label={(isCompared ? "Remove " : "Add ") + pool.pair + " to comparison"}
                    aria-pressed={isCompared}
                    title={compareLimitReached ? "Compare up to three pools at a time" : undefined}
                    disabled={compareLimitReached}
                    onClick={() => onToggleCompare(pool.address)}
                  >
                    {isCompared ? <Check size={15} weight="bold" /> : <ChartLineUp size={15} />}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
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

function DataQualityPanel({ pools, fetchedAt, onOpenPool }) {
  const quality = useMemo(() => buildDataQuality(pools, fetchedAt), [pools, fetchedAt]);
  const freshnessLabel = formatFreshness(quality.ageMs);
  const anomalyCount = quality.poolQuality?.anomalousCount || 0;

  return (
    <details id="home-quality" className="dashboard-panel data-quality-panel">
      <summary className="data-quality-summary">
        <span className="data-quality-summary-title">Data quality & coverage</span>
        <span>{quality.poolCount} loaded pools</span>
        <span className={"freshness-chip freshness-" + quality.freshness}>
          {quality.freshness === "fresh" ? "Fresh" : quality.freshness === "aging" ? "Aging" : quality.freshness === "stale" ? "Stale" : "Unknown"} · {freshnessLabel}
        </span>
        <span className={anomalyCount ? "quality-count-warning" : "quality-count-ok"}>
          {anomalyCount} anomalous · {quality.poolQuality?.rankableCount ?? quality.poolCount} rankable
        </span>
        <span className="data-quality-expand">Details</span>
      </summary>
      <div className="data-quality-expanded">
        <div className="data-quality-meta">
          <span>{quality.duplicateAddresses} duplicate addresses</span>
          <span>{quality.poolQuality?.flaggedCount || 0} pools with data-quality flags</span>
        </div>
        {anomalyCount > 0 && (
          <div className="quality-warning-list" role="status">
            {quality.poolQuality.flaggedPools.filter((item) => item.isAnomalous).map((item) => (
              <button type="button" className="quality-pool-action" key={item.pool.address} onClick={()=>onOpenPool(item.pool)}><span><strong>{item.pool.pair || "Unlabelled pool"} · {item.pool.dex || "Unknown DEX"}</strong><small>{item.flags.map((flag) => flag.title).join(" · ")}</small><small>{item.pool.address}</small></span><ArrowRight size={17}/></button>
            ))}
          </div>
        )}
        <div className="coverage-grid">
          {quality.coverage.map((metric) => (
            <div className="coverage-row" key={metric.key}>
              <div className="coverage-label">
                <span>{metric.label}</span>
                <strong>{metric.count}/{metric.total} · {metric.percent}%</strong>
              </div>
              <div className="coverage-track" role="progressbar" aria-label={metric.label + " data coverage"} aria-valuemin={0} aria-valuemax={100} aria-valuenow={metric.percent}>
                <span style={{ width: metric.percent + "%" }} />
              </div>
            </div>
          ))}
        </div>
        <p className="data-quality-footnote">Coverage measures whether a provider field is present, not whether a pool is safe or tradable. Anomalous records remain inspectable but are excluded from headline rankings and market signals. Net trading flow is not reported by the provider for this dataset, so it is not shown as a coverage metric.</p>
      </div>
    </details>
  );
}
function OverviewPage({ pools, status, fetchedAt, onRefresh, onOpenPool, onNavigate, onSelectPreset, savedCount, reportCount }) {
  const location = useLocation();
  const activePreset = new URLSearchParams(location.search).get("preset");
  const rankablePools = useMemo(() => getRankablePools(pools), [pools]);
  const totals = useMemo(() => {
    const aggregate = (field) => {
      const values = rankablePools
        .map((pool) => pool[field])
        .filter((value) => Number.isFinite(value));
      return {
        value: values.length ? values.reduce((sum, value) => sum + value, 0) : null,
        count: values.length
      };
    };

    return {
      liquidity: aggregate("liquidityUsd"),
      volume: aggregate("volumeUsd"),
      transactions: aggregate("transactions24h")
    };
  }, [rankablePools]);
  const topPools = useMemo(() => rankablePools
    .filter((pool) => Number.isFinite(pool.volumeUsd))
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, 8), [rankablePools]);
  const dexSummary = useMemo(() => getDexSummary(rankablePools), [rankablePools]);
  const qualityReport = useMemo(() => buildPoolQualityReport(pools), [pools]);
  const concentration = useMemo(() => buildPoolConcentration(pools), [pools]);

  return (
    <div className="page-content overview-page">
      <SourceStatus status={status} fetchedAt={fetchedAt} onRefresh={onRefresh} hasData={pools.length > 0} />
      <GuidedPresets variant="workspace" pools={pools} status={status} fetchedAt={fetchedAt} onSelect={onSelectPreset} />
      {activePreset === "illusion" && (
        <article className="dashboard-panel guided-overview-result" aria-labelledby="illusion-preset-title">
          <div className="guided-result-heading"><div><span className="guided-result-kicker">GUIDED CASE 01 · ANOMALY QUARANTINE</span><h2 id="illusion-preset-title">The $456M illusion</h2><p>Compare the current loaded response with the dated case study that exposed a concentrated provider record.</p></div></div>
          <div className="guided-result-metrics">
            <div><span>Current raw loaded-set TVL</span><strong>{formatUsd(concentration.rawTotalLiquidityUsd)}</strong><small>{pools.length ? (status === "ready" ? "Live provider response" : "Last available provider response") : "Unavailable until pools load"}</small></div>
            <div><span>Current rankable loaded-set TVL</span><strong>{formatUsd(concentration.totalLiquidityUsd)}</strong><small>{concentration.rankablePoolCount} rankable pools · sample only</small></div>
            <div><span>Current anomalous records excluded</span><strong>{concentration.excludedAnomalousCount}</strong><small>High-severity data-quality flags</small></div>
          </div>
          <div className="guided-result-metrics">
            <div><span>Verified raw TVL · 7 Dec 2026</span><strong>{formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY.rawTvlUsd)}</strong><small>{VERIFIED_LIQUIDITY_CASE_STUDY.samplePoolCount}-pool GeckoTerminal response</small></div>
            <div><span>Verified rankable TVL</span><strong>{formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY.rankableTvlUsd)}</strong><small>{VERIFIED_LIQUIDITY_CASE_STUDY.rankablePoolCount} rankable pools</small></div>
            <div><span>Difference after quarantine</span><strong>{formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY_GAP_USD)}</strong><small>{VERIFIED_LIQUIDITY_CASE_STUDY.flaggedPoolSharePct.toFixed(1)}% raw share in one flagged record</small></div>
          </div>
          <p className="guided-result-explanation">One flagged {VERIFIED_LIQUIDITY_CASE_STUDY.flaggedPoolPair} provider record accounted for {VERIFIED_LIQUIDITY_CASE_STUDY.flaggedPoolSharePct.toFixed(1)}% of raw TVL in the {VERIFIED_LIQUIDITY_CASE_STUDY.samplePoolCount}-pool response on {VERIFIED_LIQUIDITY_CASE_STUDY.observedAt}. PoolTrace excluded {VERIFIED_LIQUIDITY_CASE_STUDY.anomalousExcludedCount} anomalous records, leaving {formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY.rankableTvlUsd)} across {VERIFIED_LIQUIDITY_CASE_STUDY.rankablePoolCount} rankable pools; these figures describe that loaded sample, not all Solana liquidity.</p>
          <p className="guided-result-footnote">Provider: {VERIFIED_LIQUIDITY_CASE_STUDY.provider}. Flags included {VERIFIED_LIQUIDITY_CASE_STUDY.checks.join(", ")}. A data anomaly is not proof of fraud or a safety verdict.</p>
          <div className="guided-result-actions">
            {pools.some((pool) => !assessPoolDataQuality(pool).rankable) && <button className="outline-button" type="button" onClick={() => onOpenPool(pools.find((pool) => !assessPoolDataQuality(pool).rankable))}>Inspect a currently flagged pool <ArrowRight size={14}/></button>}
            <button className="outline-button" type="button" onClick={() => { const panel=document.getElementById("home-quality"); if(panel){panel.open=true;panel.scrollIntoView({block:"start"});} }}>Review current data-quality flags <ArrowRight size={14}/></button>
          </div>
        </article>
      )}
      {activePreset === "top-volume" && (
        <article className="dashboard-panel guided-overview-result" aria-labelledby="top-volume-preset-title">
          <div className="guided-result-heading"><div><span className="guided-result-kicker">GUIDED CASE 04 · RANKABLE MARKET SAMPLE</span><h2 id="top-volume-preset-title">Top real pools by 24H volume</h2><p>Only pools that pass PoolTrace's high-severity anomaly checks appear here.</p></div></div>
          {!topPools.length ? <p className="guided-result-footnote">No rankable pools with provider-reported 24H volume are available in the current response. Refresh the provider data and try again.</p> : <div className="guided-result-list">
            {topPools.slice(0,5).map((pool,index)=><div className="guided-result-row" key={pool.address}><span>0{index+1}</span><div><strong>{pool.pair}</strong><small>{pool.dex} · {formatUsd(pool.liquidityUsd)} reported TVL</small></div><b>{formatUsd(pool.volumeUsd)}</b><button type="button" onClick={()=>onOpenPool(pool)}>Open pool</button></div>)}
          </div>}
          <p className="guided-result-footnote">Sorted by provider-reported 24H volume in the current loaded response. This is not a network-wide ranking or a safety score.</p>
        </article>
      )}
      <section className="investigation-home" aria-labelledby="investigation-title"><h2 id="investigation-title">What would you like to investigate?</h2><p>Find a pool, understand its liquidity, verify the evidence and save what matters.</p>
        <button type="button" className="investigation-search" onClick={()=>onNavigate("explorer")}><MagnifyingGlass size={21}/><span>Search token or pool address</span><ArrowRight size={17}/></button>
        <div className="investigation-grid">
          {[[Waves,"Track liquidity movements","See recent additions and withdrawals.","liquidity-radar"],[WarningCircle,"Investigate unusual activity",qualityReport.anomalousCount+" flagged pools in the loaded sample.","quality"],[ChartLineUp,"Test liquidity risk","Model hypothetical withdrawals and price impact.","stress"],[BookmarkSimple,"My saved research",savedCount+" pools · "+reportCount+" reports","watchlist"]].map(([Icon,title,copy,id])=><button className="investigation-action" type="button" key={id} onClick={()=>{if(id==="quality"){const panel=document.getElementById("home-quality");if(panel){panel.open=true;panel.scrollIntoView({block:"start"})}}else onNavigate(id)}}><Icon size={21}/><span><strong>{title}</strong><small>{copy}</small></span><ArrowRight size={17}/></button>)}
        </div>
      </section>
      {pools.length>0&&<div id="home-quality-wrap"><DataQualityPanel pools={pools} fetchedAt={fetchedAt} onOpenPool={onOpenPool}/></div>}
      <details className="progressive-panel market-summary-disclosure"><summary>Market summary <CaretDown size={16}/></summary>
      <section className="metric-grid" aria-label="Live Solana pool metrics">
        <MetricCard icon={Waves} label="Rankable reported liquidity" value={formatUsd(totals.liquidity.value)} note={totals.liquidity.count + " of " + rankablePools.length + " rankable pools report TVL"} tone="cyan" />
        <MetricCard icon={ChartLineUp} label="Rankable 24H volume" value={formatUsd(totals.volume.value)} note={totals.volume.count + " of " + rankablePools.length + " rankable pools report volume"} tone="violet" />
        <MetricCard icon={ArrowUpRight} label="24H transactions" value={totals.transactions.count ? totals.transactions.value.toLocaleString() : "—"} note={totals.transactions.count + " of " + rankablePools.length + " rankable pools report both counts"} tone="green" />
        <MetricCard icon={Database} label="Pools returned" value={pools.length.toLocaleString()} note={qualityReport.anomalousCount + " anomalous · " + rankablePools.length + " rankable"} tone="blue" />
      </section>
      {pools.length > 0 && (
        <div className="overview-integrity-strip">
          <div><span>Median rankable liquidity</span><strong>{formatUsd(concentration.medianLiquidityUsd)}</strong></div>
          <div><span>Largest rankable pool share</span><strong>{concentration.topPoolSharePct === null ? "—" : concentration.topPoolSharePct.toFixed(1) + "%"}</strong></div>
          <div className={concentration.rawConcentrationWarning || qualityReport.anomalousCount ? "integrity-warning" : ""}>
            <span>Data integrity</span>
            <strong>{qualityReport.anomalousCount ? qualityReport.anomalousCount + " anomalous pool(s) excluded" : "No high-severity anomalies detected"}</strong>
            {concentration.rawConcentrationWarning && concentration.rawTopPool && (
              <small>
                Raw provider TVL is {concentration.rawTopPoolSharePct.toFixed(1)}% concentrated in {concentration.rawTopPool.pair || "one pool"}
                {concentration.rawTopPoolAnomalous ? " — flagged and excluded from headline metrics." : " within this loaded set."}
              </small>
            )}
          </div>
        </div>
      )}
      </details>

      {!pools.length ? (
        <article className="dashboard-panel">
          <EmptyState
            title={status === "loading" ? "Loading live Solana pools" : status === "empty" ? "No pools returned" : "Live pool data is unavailable"}
            description={status === "error"
              ? "The provider did not return pool data. Nothing has been substituted with sample values."
              : status === "empty"
                ? "GeckoTerminal returned an empty pool list for this request. No sample values are shown."
                : "Pool metrics will appear when the data provider responds."}
            action={status === "error" || status === "empty" ? "Try again" : null}
            onAction={onRefresh}
          />
        </article>
      ) : !rankablePools.length ? (
        <article className="dashboard-panel">
          <EmptyState title="No rankable pools in this response" description="All returned pools were excluded from headline rankings because their provider metrics triggered high-severity data-quality checks. Review Data quality & coverage for the flagged records." icon={WarningCircle} />
        </article>
      ) : (
        <>
          <section className="overview-top-grid">
            <article className="dashboard-panel chart-panel">
              <PanelHeading title="Highest 24H volume" subtitle="Rankable pools with provider-reported volume in the current response" />
              {topPools.length ? (
                <Suspense fallback={<div className="chart-loading" role="status">Loading volume chart…</div>}>
                  <DashboardCharts type="volume" data={topPools} onOpenPool={onOpenPool} height={Math.max(300, topPools.length * 44 + 12)} />
                </Suspense>
              ) : (
                <EmptyState title="Volume history unavailable" description="No rankable pool currently has a provider-reported 24H volume value." />
              )}
            </article>

            <article className="dashboard-panel movements-panel">
              <PanelHeading title="Top pools by volume" subtitle="Anomalous records are excluded from this ranking" />
              {topPools.length ? (
                <div className="movement-list">
                  {topPools.slice(0, 5).map((pool) => (
                    <button className="movement-row" type="button" key={pool.address} onClick={() => onOpenPool(pool)}>
                      <span className="movement-token tone-violet">{pool.baseSymbol.slice(0, 1) || "?"}</span>
                      <span className="movement-pair"><strong>{pool.pair}</strong><small>{pool.dex}</small></span>
                      <strong className="movement-amount">{formatUsd(pool.volumeUsd)}</strong><ArrowRight size={15} aria-hidden="true"/>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState title="No ranked pools" description="Pools appear here when the provider reports 24H volume." />
              )}
            </article>
          </section>

          <article className="dashboard-panel dex-summary-panel">
            <PanelHeading title="Liquidity by DEX" subtitle="Calculated from rankable pools in the loaded set; not a network-wide total" />
            <div className="dex-summary-grid">
              {dexSummary.map((dex, index) => (
                <div className="dex-summary-row" key={dex.name}>
                  <span className="dex-summary-name"><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{dex.name}</span>
                  <span className="dex-summary-track"><i style={{ width: (dex.share ?? 0) + "%", background: CHART_COLORS[index % CHART_COLORS.length] }} /></span>
                  <strong>{dex.liquidityCount ? formatUsd(dex.liquidityUsd) : "—"}</strong>
                  <small>{dex.share === null
                    ? dex.poolCount + " rankable pools · TVL unavailable"
                    : dex.share.toFixed(1) + "% · " + dex.liquidityCount + " of " + dex.poolCount + " rankable pools report TVL"}</small>
                </div>
              ))}
            </div>
          </article>
        </>
      )}
      <div className="source-note"><Database size={13} /> Headline totals and rankings exclude high-severity anomalies. Coverage and raw concentration remain visible so suspicious provider records are not hidden.</div>
    </div>
  );
}

function PoolConcentrationPanel({ pools }) {
  const concentration = useMemo(() => buildPoolConcentration(pools), [pools]);

  if (!pools.length) return null;

  return (
    <article className="dashboard-panel concentration-panel">
      <PanelHeading
        title="Liquidity concentration"
        subtitle="Rankable provider-reported TVL, with excluded records retained in the raw concentration check."
      />
      {concentration.rawConcentrationWarning && concentration.rawTopPool && (
        <div className="concentration-warning" role="alert">
          <WarningCircle size={17} aria-hidden="true" />
          <span>
            <strong>Raw loaded-set liquidity is highly concentrated</strong>
            <small>{concentration.rawTopPool.pair || "Unlabelled pool"} on {concentration.rawTopPool.dex || "Unknown DEX"} accounts for {concentration.rawTopPoolSharePct.toFixed(1)}% of raw provider-reported TVL.</small>
            <small>{concentration.rawTopPool.address}{concentration.rawTopPoolAnomalous ? " · flagged as anomalous and excluded from ranking totals" : ""}</small>
          </span>
        </div>
      )}
      {concentration.concentrationWarning && (
        <div className="concentration-warning" role="status">
          <WarningCircle size={17} aria-hidden="true" />
          <span>
            <strong>Highly concentrated rankable liquidity</strong>
            <small>{concentration.topPool?.pair} on {concentration.topPool?.dex} accounts for {concentration.topPoolSharePct.toFixed(1)}% of rankable TVL. This is a data-concentration warning, not a safety verdict.</small>
            <small>{concentration.topPool?.address}</small>
          </span>
        </div>
      )}
      {!concentration.tvlPoolCount ? (
        <EmptyState title="Rankable concentration cannot be calculated" description="No rankable pool has a positive, provider-reported liquidity value. Anomalous records remain visible in the data-quality panel." />
      ) : (
        <>
          <div className="concentration-metrics">
            <div><span>Rankable loaded-set TVL</span><strong>{formatUsd(concentration.totalLiquidityUsd)}</strong><small>{concentration.tvlPoolCount} of {concentration.rankablePoolCount} rankable pools report positive TVL</small></div>
            <div><span>Median rankable TVL</span><strong>{formatUsd(concentration.medianLiquidityUsd)}</strong><small>Positive rankable TVL values only</small></div>
            <div><span>Largest rankable pool share</span><strong>{concentration.topPoolSharePct.toFixed(1)}%</strong></div>
            <div><span>Top five rankable share</span><strong>{concentration.topFiveSharePct.toFixed(1)}%</strong></div>
            <div><span>HHI · rankable set</span><strong>{concentration.hhi.toFixed(0)} / 10,000</strong></div>
          </div>
          <div className="concentration-list">
            {concentration.topPools.map((pool, index) => (
              <div className="concentration-row" key={pool.address}>
                <span className="concentration-rank">{index + 1}</span>
                <span className="concentration-pair"><strong>{pool.pair}</strong><small>{pool.dex} · {pool.address.slice(0, 5)}…{pool.address.slice(-5)}</small></span>
                <span className="concentration-track"><i style={{ width: pool.sharePct + "%" }} /></span>
                <strong>{pool.sharePct.toFixed(1)}%</strong>
                <small>{formatUsd(pool.liquidityUsd)}</small>
              </div>
            ))}
          </div>
        </>
      )}
      <p className="data-quality-footnote">Ranked concentration excludes high-severity anomalies. Raw concentration includes all provider records and can reveal a suspicious record dominating the loaded set. Neither calculation represents all Solana liquidity or a pool safety score.</p>
    </article>
  );
}

function ComparePoolsPanel({ pools, onClear, onOpenPool }) {
  if (!pools.length) return null;

  const rows = [
    { label: "DEX", value: (pool) => pool.dex || "—" },
    { label: "Reported liquidity", value: (pool) => formatUsd(pool.liquidityUsd) },
    { label: "24H volume", value: (pool) => formatUsd(pool.volumeUsd) },
    {
      label: "Volume / TVL",
      value: (pool) => Number.isFinite(pool.volumeUsd) && Number.isFinite(pool.liquidityUsd) && pool.liquidityUsd > 0
        ? (pool.volumeUsd / pool.liquidityUsd).toFixed(2) + "×"
        : "—"
    },
    { label: "Base-token price", value: (pool) => formatPrice(pool.priceUsd) },
    { label: "24H price change", value: (pool) => formatPercent(pool.priceChange24h) },
    { label: "24H transactions", value: (pool) => Number.isFinite(pool.transactions24h) ? pool.transactions24h.toLocaleString("en-US") : "—" },
    { label: "Market cap", value: (pool) => formatUsd(pool.marketCapUsd) },
    { label: "FDV", value: (pool) => formatUsd(pool.fdvUsd) },
    { label: "Pool age", value: (pool) => formatAge(pool.poolCreatedAt) }
  ];
  const gridStyle = {
    gridTemplateColumns: "minmax(128px, .8fr) repeat(" + pools.length + ", minmax(135px, 1fr))"
  };

  return (
    <article className="dashboard-panel compare-panel">
      <PanelHeading
        title="Cross-pool comparison"
        subtitle="Compare up to three pools using the same provider-reported fields."
        action="Clear comparison"
        onAction={onClear}
      />
      <div className="compare-table-scroll">
        <div className="compare-table" role="table" aria-label="Cross-pool comparison">
          <div className="compare-row compare-header" role="row" style={gridStyle}>
            <span role="columnheader">Metric</span>
            {pools.map((pool) => (
              <button className="compare-pool-button" type="button" key={pool.address} onClick={() => onOpenPool(pool)} role="columnheader">
                <strong>{pool.pair}</strong><small>{pool.dex} · Open details</small>
              </button>
            ))}
          </div>
          {rows.map((row) => (
            <div className="compare-row" role="row" key={row.label} style={gridStyle}>
              <strong role="rowheader">{row.label}</strong>
              {pools.map((pool) => <span role="cell" key={pool.address}>{row.value(pool)}</span>)}
            </div>
          ))}
        </div>
      </div>
      <p className="data-quality-footnote">Missing provider fields remain unavailable. Volume/TVL is a descriptive turnover ratio, not a yield or safety rating.</p>
    </article>
  );
}

function PoolExplorerPage({ pools, status, fetchedAt, onRefresh, watchlist, onToggleWatch, onOpenPool }) {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searchStatus, setSearchStatus] = useState("idle");
  const [dex, setDex] = useState("All");
  const [minimumLiquidity, setMinimumLiquidity] = useState("0");
  const [minimumVolume, setMinimumVolume] = useState("0");
  const [sortBy, setSortBy] = useState("volume");
  const [additionalPools, setAdditionalPools] = useState([]);
  const [currentSearchTerm, setCurrentSearchTerm] = useState("");
  const [discoveryPage, setDiscoveryPage] = useState(1);
  const [hasMore, setHasMore] = useState(pools.length > 0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [paginationError, setPaginationError] = useState("");
  const [paginationStale, setPaginationStale] = useState(false);
  const [compareAddresses, setCompareAddresses] = useState([]);
  const [filtersOpen,setFiltersOpen] = useState(false);
  const searchControllerRef = useRef(null);
  const loadMoreControllerRef = useRef(null);

  const sourcePools = useMemo(() => {
    const records = searchResults !== null ? searchResults : [...pools, ...additionalPools];
    const seen = new Set();
    return records.filter((pool) => {
      if (!pool?.address || seen.has(pool.address)) return false;
      seen.add(pool.address);
      return true;
    });
  }, [searchResults, pools, additionalPools]);
  const comparePools = useMemo(
    () => sourcePools.filter((pool) =>
      compareAddresses.includes(pool.address) && assessPoolDataQuality(pool).rankable
    ),
    [sourcePools, compareAddresses]
  );
  const dexOptions = useMemo(() => [...new Set(sourcePools.map((pool) => pool.dex))].sort(), [sourcePools]);
  const filteredResult = useMemo(() => {
    const minimumLiquidityValue = Number(minimumLiquidity);
    const minimumVolumeValue = Number(minimumVolume);
    const result = sourcePools.filter((pool) => {
      const matchesDex = dex === "All" || pool.dex === dex;
      const matchesLiquidity = minimumLiquidityValue === 0 ||
        (Number.isFinite(pool.liquidityUsd) && pool.liquidityUsd >= minimumLiquidityValue);
      const matchesVolume = minimumVolumeValue === 0 ||
        (Number.isFinite(pool.volumeUsd) && pool.volumeUsd >= minimumVolumeValue);
      return matchesDex && matchesLiquidity && matchesVolume;
    });

    const sortValue = (pool) => {
      if (sortBy === "liquidity") return pool.liquidityUsd;
      if (sortBy === "change") return Number.isFinite(pool.priceChange24h) ? Math.abs(pool.priceChange24h) : null;
      if (sortBy === "age") {
        const timestamp = pool.poolCreatedAt ? Date.parse(pool.poolCreatedAt) : NaN;
        return Number.isFinite(timestamp) ? timestamp : null;
      }
      return pool.volumeUsd;
    };

    const sorted = result.sort((a, b) => {
      const aValue = sortValue(a);
      const bValue = sortValue(b);
      const aValid = Number.isFinite(aValue);
      const bValid = Number.isFinite(bValue);
      if (!aValid && !bValid) return 0;
      if (!aValid) return 1;
      if (!bValid) return -1;
      return bValue - aValue;
    });

    return {
      all: sorted,
      rankable: sorted.filter((pool) => assessPoolDataQuality(pool).rankable),
      anomalous: sorted.filter((pool) => !assessPoolDataQuality(pool).rankable)
    };
  }, [sourcePools, dex, minimumLiquidity, minimumVolume, sortBy]);
  const filteredPools = filteredResult.rankable;
  const filteredAnomalousPools = filteredResult.anomalous;

  useEffect(() => {
    if (searchResults === null && discoveryPage === 1) {
      setHasMore(pools.length > 0);
    }
  }, [pools, searchResults, discoveryPage]);

  useEffect(() => () => {
    searchControllerRef.current?.abort();
    loadMoreControllerRef.current?.abort();
  }, []);

  const handleSearch = async (event) => {
    event.preventDefault();
    searchControllerRef.current?.abort();
    loadMoreControllerRef.current?.abort();
    setLoadingMore(false);
    setPaginationError("");
    setPaginationStale(false);
    const searchTerm = query.trim();
    setCompareAddresses([]);
    setAdditionalPools([]);
    setDiscoveryPage(1);

    if (!searchTerm) {
      setSearchResults(null);
      setCurrentSearchTerm("");
      setHasMore(pools.length > 0);
      setSearchStatus("idle");
      return;
    }

    const controller = new AbortController();
    searchControllerRef.current = controller;
    setSearchResults(null);
    setCurrentSearchTerm(searchTerm);
    setHasMore(false);
    setSearchStatus("loading");
    try {
      const result = await fetchSolanaPools({ query: searchTerm, page: 1, signal: controller.signal });
      if (!controller.signal.aborted) {
        setSearchResults(result.pools);
        setHasMore(result.pools.length > 0);
        setSearchStatus(result.stale ? "stale" : "ready");
      }
    } catch (error) {
      if (error.name !== "AbortError" && !controller.signal.aborted) setSearchStatus("error");
    } finally {
      if (searchControllerRef.current === controller) searchControllerRef.current = null;
    }
  };

  const loadMorePools = async () => {
    if (loadingMore || !hasMore || discoveryPage >= 10) return;
    const nextPage = discoveryPage + 1;
    const searchMode = searchResults !== null;
    const controller = new AbortController();
    loadMoreControllerRef.current = controller;
    setLoadingMore(true);
    setPaginationError("");

    try {
      const result = await fetchSolanaPools({
        query: searchMode ? currentSearchTerm : "",
        page: nextPage,
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      if (result.stale) setPaginationStale(true);

      const currentRecords = searchMode ? (searchResults || []) : [...pools, ...additionalPools];
      const knownAddresses = new Set(currentRecords.map((pool) => pool.address));
      const newPools = result.pools.filter((pool) => pool.address && !knownAddresses.has(pool.address));
      if (searchMode) {
        setSearchResults((current) => [...(current || []), ...newPools]);
      } else {
        setAdditionalPools((current) => [...current, ...newPools]);
      }
      setDiscoveryPage(nextPage);
      setHasMore(result.pools.length > 0 && newPools.length > 0);
      if (!result.pools.length) {
        setPaginationError("GeckoTerminal returned no further pool records for this query.");
      } else if (!newPools.length) {
        setPaginationError("This provider page contained only previously loaded pool addresses. Further paging has been paused to prevent duplicates.");
      }
    } catch (error) {
      if (error.name !== "AbortError" && !controller.signal.aborted) {
        setPaginationError(error.message || "The next pool page could not be loaded.");
      }
    } finally {
      if (loadMoreControllerRef.current === controller) loadMoreControllerRef.current = null;
      if (!controller.signal.aborted) setLoadingMore(false);
    }
  };

  const toggleCompare = (address) => {
    setCompareAddresses((current) => {
      if (current.includes(address)) return current.filter((item) => item !== address);
      if (current.length >= 3) return current;
      return [...current, address];
    });
  };

  const resetFilters = () => {
    searchControllerRef.current?.abort();
    loadMoreControllerRef.current?.abort();
    searchControllerRef.current = null;
    loadMoreControllerRef.current = null;
    setLoadingMore(false);
    setQuery("");
    setSearchResults(null);
    setCurrentSearchTerm("");
    setSearchStatus("idle");
    setDex("All");
    setMinimumLiquidity("0");
    setMinimumVolume("0");
    setSortBy("volume");
    setAdditionalPools([]);
    setDiscoveryPage(1);
    setHasMore(pools.length > 0);
    setPaginationError("");
    setPaginationStale(false);
    setCompareAddresses([]);
  };

  return (
    <div className="page-content">
      <SourceStatus status={status} fetchedAt={fetchedAt} onRefresh={onRefresh} hasData={sourcePools.length > 0} />
      {paginationStale && <p className="inline-error" role="status">At least one additional pool page is from recently cached provider data. Treat the loaded result set as stale until refreshed.</p>}
      <article className="dashboard-panel explorer-panel">
        <form className="explorer-toolbar" role="search" aria-label="Search Solana pools" onSubmit={handleSearch}>
          <label className="search-field">
            <MagnifyingGlass size={17} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Solana pools or token symbols" aria-label="Search pools" />
          </label>
          <button className="outline-button" type="submit" disabled={searchStatus === "loading"}>
            {searchStatus === "loading" ? "Searching…" : "Search"}
          </button>
          <button className="outline-button explorer-filter-toggle" type="button" aria-expanded={filtersOpen} aria-controls="explorer-filters" onClick={()=>setFiltersOpen(v=>!v)}><Funnel size={16}/> Filters{dex!=="All"||minimumLiquidity!=="0"||minimumVolume!=="0" ? " · Active" : ""}</button>
          <div className="explorer-quick-sort" role="group" aria-label="Pool ranking">{[["volume","Volume"],["liquidity","Liquidity"],["change","Movers"],["age","New"]].map(([value,label])=><button key={value} type="button" aria-pressed={sortBy===value} className={sortBy===value?"active":""} onClick={()=>setSortBy(value)}>{label}</button>)}</div>
          <div className="explorer-filter-group" id="explorer-filters" hidden={!filtersOpen}>
          <label className="filter-select"><span>DEX</span><select value={dex} onChange={(event) => setDex(event.target.value)}><option value="All">All DEXes</option>{dexOptions.map((name) => <option key={name}>{name}</option>)}</select><CaretDown size={13} aria-hidden="true" /></label>
          <label className="filter-select"><span>Min. liquidity</span><select value={minimumLiquidity} onChange={(event) => setMinimumLiquidity(event.target.value)}><option value="0">Any</option><option value="100000">$100K+</option><option value="1000000">$1M+</option><option value="10000000">$10M+</option><option value="100000000">$100M+</option></select><CaretDown size={13} aria-hidden="true" /></label>
          <label className="filter-select"><span>Min. volume</span><select value={minimumVolume} onChange={(event) => setMinimumVolume(event.target.value)}><option value="0">Any</option><option value="100000">$100K+</option><option value="1000000">$1M+</option><option value="10000000">$10M+</option></select><CaretDown size={13} aria-hidden="true" /></label>
          <label className="filter-select"><span>Sort by</span><select aria-label="Sort pools by" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="volume">24H volume</option><option value="liquidity">Liquidity</option><option value="change">Price change</option><option value="age">Newest pools</option></select><CaretDown size={13} aria-hidden="true" /></label>
          </div>
        </form>
        <div className="explorer-summary">
          <div className="explorer-summary-copy">
            <Funnel size={14} aria-hidden="true" />
            <span>{searchResults !== null ? "Search results" : "Top pools"}</span>
            <strong>{filteredPools.length} rankable shown</strong>
            {filteredAnomalousPools.length > 0 && <span className="quality-count-warning">{filteredAnomalousPools.length} anomalies excluded</span>}
            <span>Page {discoveryPage} of up to 10</span>
          </div>
          <button type="button" onClick={resetFilters}>Reset filters</button>
        </div>
        {searchStatus === "error" && <p className="inline-error" role="status">Pool search failed. Your loaded top-pool list is still available.</p>}
        {searchStatus === "stale" && <p className="inline-error" role="status">GeckoTerminal could not refresh this search. Showing recent cached results instead.</p>}
        {searchStatus === "loading" ? (
          <EmptyState title="Searching live pools" description="Waiting for GeckoTerminal search results." />
        ) : (
          <>
            <ComparePoolsPanel pools={comparePools} onClear={() => setCompareAddresses([])} onOpenPool={onOpenPool} />
            <PoolTable
              pools={filteredPools}
              onOpenPool={onOpenPool}
              watchlist={watchlist}
              onToggleWatch={onToggleWatch}
              compareSelection={compareAddresses}
              onToggleCompare={toggleCompare}
              emptyTitle={(searchStatus === "ready" || searchStatus === "stale") && searchResults?.length === 0 ? "No matching Solana pools" : "No rankable pools match these filters"}
              emptyDescription={(searchStatus === "ready" || searchStatus === "stale") && searchResults?.length === 0 ? "Try a different token symbol, pool address or name." : "Adjust the DEX, liquidity or volume filters. High-severity anomalies are shown separately below."}
            />
            {filteredAnomalousPools.length > 0 && (
              <details className="dashboard-panel explorer-anomaly-panel">
                <summary>Excluded data anomalies ({filteredAnomalousPools.length})</summary>
                <p>These provider records remain inspectable, but are excluded from ranking, comparison and concentration totals because their data-quality checks raised high-severity flags.</p>
                <PoolTable pools={filteredAnomalousPools} onOpenPool={onOpenPool} />
              </details>
            )}
            <details className="progressive-panel"><summary>Liquidity concentration &amp; coverage <CaretDown size={16}/></summary><PoolConcentrationPanel pools={filteredResult.all} /></details>
            {paginationError && <p className="inline-error" role="status">{paginationError}</p>}
            {hasMore && discoveryPage < 10 && (
              <div className="pool-load-more">
                <button className="outline-button" type="button" onClick={loadMorePools} disabled={loadingMore}>
                  {loadingMore ? "Loading next page…" : "Load more pools"}
                </button>
                <small>Loads the next provider page; duplicate pool addresses are discarded.</small>
              </div>
            )}
            {discoveryPage >= 10 && <p className="source-note">The 10-page discovery limit has been reached for this session.</p>}
          </>
        )}
      </article>
      <div className="source-note"><Database size={13} aria-hidden="true" /> Search and pagination use GeckoTerminal's Solana pool endpoints. Filters, concentration and comparisons apply only to records returned and loaded in this workspace.</div>
    </div>
  );
}

function shortAddress(address) {
  if (!address) return "—";
  return address.length > 12 ? address.slice(0, 5) + "…" + address.slice(-5) : address;
}

function formatRelativeAge(timestamp) {
  if (!Number.isFinite(timestamp)) return "time unavailable";
  const elapsed = Math.max(0, Date.now() - timestamp);
  if (elapsed < 60_000) return "less than 1 min";
  if (elapsed < 3_600_000) return Math.floor(elapsed / 60_000) + " min";
  if (elapsed < 86_400_000) return Math.floor(elapsed / 3_600_000) + " hr";
  return Math.floor(elapsed / 86_400_000) + " days";
}

function formatTvlUsd(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  if (value > 0 && value < 0.01) return "$" + value.toFixed(6);
  return formatUsd(value);
}

function LiquidityEventRow({ event, pool }) {
  const isAdd = event.kind === "add";
  const isRemove = event.kind === "remove";
  const kindLabel = isAdd ? "Liquidity added" : isRemove ? "Liquidity removed" : "Liquidity event";
  const baseSymbol = event.baseTokenAddress === pool.quoteTokenAddress
    ? pool.quoteSymbol || "Quote"
    : pool.baseSymbol || "Base";
  const quoteSymbol = event.quoteTokenAddress === pool.baseTokenAddress
    ? pool.baseSymbol || "Base"
    : pool.quoteSymbol || "Quote";

  return (
    <div className="liquidity-event-row">
      <div className="liquidity-event-kind">
        <span className={"liquidity-kind kind-" + event.kind}>
          {isAdd ? <ArrowUpRight size={14} /> : isRemove ? <ArrowDownRight size={14} /> : null}
          {kindLabel}
        </span>
        <small>{event.time}{event.blockNumber !== null ? " · Block " + event.blockNumber.toLocaleString() : ""}</small>
      </div>
      <div className="liquidity-event-value">
        <strong>{formatUsd(event.volumeUsd)}</strong>
        <small>Combined USD value</small>
      </div>
      <div className="liquidity-event-assets">
        <strong>{formatTokenAmount(event.baseTokenAmount)} {baseSymbol}</strong>
        <small>{formatTokenAmount(event.quoteTokenAmount)} {quoteSymbol}</small>
      </div>
      <div className="liquidity-event-wallet">
        <small>Initiated by</small>
        {event.sender ? (
          <a href={"https://solscan.io/account/" + encodeURIComponent(event.sender)} target="_blank" rel="noreferrer" title={event.sender}>
            {shortAddress(event.sender)}
          </a>
        ) : <span>—</span>}
      </div>
      <div className="liquidity-event-transaction">
        {event.txHash ? (
          <a href={"https://solscan.io/tx/" + encodeURIComponent(event.txHash)} target="_blank" rel="noreferrer">
            View transaction ↗
          </a>
        ) : <span>—</span>}
      </div>
    </div>
  );
}

function LiquidityEventsPanel({ pool }) {
  const [kind, setKind] = useState("all");
  const [minimumUsd, setMinimumUsd] = useState("0");
  const [dateRange, setDateRange] = useState("all");
  const [events, setEvents] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [paginationError, setPaginationError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const supported = isLiquidityEventsSupported(pool);
  const filteredEvents = useMemo(() => {
    const rangeMs = dateRange === "24h" ? 24 * 60 * 60 * 1000
      : dateRange === "7d" ? 7 * 24 * 60 * 60 * 1000
        : dateRange === "30d" ? 30 * 24 * 60 * 60 * 1000
          : null;
    if (rangeMs === null) return events;
    const cutoff = Date.now() - rangeMs;
    return events.filter((event) => Number.isFinite(event.timestamp) && event.timestamp >= cutoff);
  }, [events, dateRange]);
  const datedEvents = filteredEvents.filter((event) => Number.isFinite(event.timestamp));
  const newestEvent = events.filter((event) => Number.isFinite(event.timestamp)).reduce(
    (latest, event) => !latest || event.timestamp > latest.timestamp ? event : latest,
    null
  );
  const latestEventAgeMs = newestEvent ? Math.max(0, Date.now() - newestEvent.timestamp) : null;
  const timeZoneLabel = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local timezone";
  const eventRangeLabel = datedEvents.length
    ? new Date(Math.min(...datedEvents.map((event) => event.timestamp))).toLocaleDateString() +
      " – " +
      new Date(Math.max(...datedEvents.map((event) => event.timestamp))).toLocaleDateString()
    : "No timestamped events in this range";

  useEffect(() => {
    if (!supported) {
      setEvents([]);
      setNextCursor(null);
      setError(null);
      setStatus("unsupported");
      return undefined;
    }

    const controller = new AbortController();
    setEvents([]);
    setNextCursor(null);
    setError(null);
    setPaginationError("");
    setStatus("loading");

    fetchPoolLiquidityEvents(pool.address, {
      kind: kind === "all" ? undefined : kind,
      minimumUsd: Number(minimumUsd),
      perPage: 20,
      signal: controller.signal
    }).then((result) => {
      setEvents(result.events);
      setNextCursor(result.nextCursor);
      setFetchedAt(result.fetchedAt);
      setStatus(result.events.length ? "ready" : "empty");
    }).catch((requestError) => {
      if (requestError.name !== "AbortError") {
        setError(requestError);
        setStatus("error");
      }
    });

    return () => controller.abort();
  }, [pool.address, supported, kind, minimumUsd, refreshKey]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    setLoadingMore(true);
    setPaginationError("");
    try {
      const result = await fetchPoolLiquidityEvents(pool.address, {
        kind: kind === "all" ? undefined : kind,
        minimumUsd: Number(minimumUsd),
        cursor: nextCursor,
        perPage: 20
      });
      setEvents((current) => {
        const knownIds = new Set(current.map((event) => event.id));
        return [...current, ...result.events.filter((event) => !knownIds.has(event.id))];
      });
      setNextCursor(result.nextCursor);
      setFetchedAt(result.fetchedAt);
    } catch (requestError) {
      setPaginationError(requestError.message || "The next page could not be loaded.");
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <article className="dashboard-panel liquidity-events-panel">
      <div className="liquidity-events-heading">
        <div>
          <h3>{pool.pair} liquidity events</h3>
          <p>{pool.dex} · {events.length.toLocaleString("en-US")} records loaded{nextCursor ? " · more history available" : ""}</p>
          {datedEvents.length > 0 && (
            <small className="liquidity-time-range">
              Sample range: {new Date(Math.min(...datedEvents.map((event) => event.timestamp))).toLocaleString([], { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}
              {" — "}
              {new Date(Math.max(...datedEvents.map((event) => event.timestamp))).toLocaleString([], { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}
            </small>
          )}
          {newestEvent && <small className="liquidity-latest-age">Latest returned provider event: {formatRelativeAge(newestEvent.timestamp)} ago.</small>}
          {newestEvent && latestEventAgeMs > 6 * 60 * 60 * 1000 && (
            <p className="liquidity-event-lag-note" role="status">No newer event was returned in this provider response. The feed may be sparse or delayed; this is not a live event stream.</p>
          )}
        </div>
        {fetchedAt && <span className="liquidity-freshness">Fetched {new Date(fetchedAt).toLocaleString([], { year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZoneName: "short" })}</span>}
      </div>

      {!supported ? (
        <EmptyState
          title="Liquidity events aren't available for this DEX"
          description="The current CoinGecko Solana liquidity-events endpoint supports PumpSwap and Meteora DAMM v2. Swap trades are not substituted for liquidity-provider events."
          icon={Database}
        />
      ) : (
        <>
          <div className="liquidity-events-toolbar">
            <label className="filter-select">
              <span>Event type</span>
              <select value={kind} disabled={loadingMore} onChange={(event) => setKind(event.target.value)}>
                <option value="all">Adds and removes</option>
                <option value="add">Liquidity added</option>
                <option value="remove">Liquidity removed</option>
              </select>
              <CaretDown size={13} />
            </label>
            <label className="filter-select">
              <span>Minimum USD value</span>
              <select value={minimumUsd} disabled={loadingMore} onChange={(event) => setMinimumUsd(event.target.value)}>
                <option value="0">Any value</option>
                <option value="1000">$1,000+</option>
                <option value="10000">$10,000+</option>
                <option value="100000">$100,000+</option>
              </select>
              <CaretDown size={13} />
            </label>
            <label className="filter-select">
              <span>Time range</span>
              <select value={dateRange} onChange={(event) => setDateRange(event.target.value)}>
                <option value="all">All loaded events</option>
                <option value="24h">Past 24 hours</option>
                <option value="7d">Past 7 days</option>
                <option value="30d">Past 30 days</option>
              </select>
              <CaretDown size={13} />
            </label>
            <button className="outline-button" type="button" disabled={loadingMore} onClick={() => setRefreshKey((value) => value + 1)}>
              <ArrowClockwise size={14} /> Refresh events
            </button>
          </div>

          {status === "loading" && <EmptyState title="Loading liquidity events" description="Requesting provider-reported add/remove records from CoinGecko Pro." />}
          {status === "error" && (
            <EmptyState
              title={error?.code === "PROVIDER_NOT_CONFIGURED"
                ? "Liquidity event provider not configured"
                : error?.code === "PLAN_UPGRADE_REQUIRED"
                  ? "CoinGecko plan upgrade required"
                  : error?.code === "PROVIDER_AUTH_FAILED"
                    ? "CoinGecko API key rejected"
                    : "Liquidity events could not be loaded"}
              description={error?.code === "PROVIDER_NOT_CONFIGURED"
                ? "Add COINGECKO_API_KEY as a sensitive server-side Vercel environment variable. The key is never sent to the browser."
                : error?.message || "The provider did not return event data."}
              action="Try again"
              onAction={() => setRefreshKey((value) => value + 1)}
              icon={WarningCircle}
            />
          )}
          {status === "empty" && (
            <EmptyState
              title="No liquidity events returned"
              description="The provider returned a valid empty result for this pool and filter. This is not treated as an error."
              icon={Waves}
            />
          )}
          {status === "ready" && (
            <>
              <div className="liquidity-events-meta">
                <span>{filteredEvents.length} shown · {events.length} events loaded</span>
                <span>Loaded range: {eventRangeLabel}</span>
                <span>Timezone: {timeZoneLabel}</span>
                <span>{nextCursor ? "More provider history available" : "No next page reported"}</span>
              </div>
              {filteredEvents.length ? (
                <div className="liquidity-event-list">
                  {filteredEvents.map((event) => <LiquidityEventRow key={event.id} event={event} pool={pool} />)}
                </div>
              ) : (
                <EmptyState title="No events in this time range" description="The selected range is applied to records loaded so far. Load another provider page or choose a wider range." icon={Waves} />
              )}
              {paginationError && <p className="inline-error">{paginationError} Refresh the event list to restart pagination.</p>}
              {nextCursor && (
                <div className="liquidity-load-more">
                  <button className="outline-button" type="button" onClick={loadMore} disabled={loadingMore}>
                    {loadingMore ? "Loading…" : "Load more events"}
                    {!loadingMore && <ArrowDownRight size={14} />}
                  </button>
                </div>
              )}
            </>
          )}
        </>
      )}
      <div className="source-note"><Database size={13} /> CoinGecko Pro liquidity events · available history starts May 2026 · token amounts are positive; event type indicates add or remove.</div>
    </article>
  );
}


function SolanaAccountVerification({ poolAddress }) {
  const [status, setStatus] = useState("idle");
  const [account, setAccount] = useState(null);
  const [error, setError] = useState("");

  const verify = async () => {
    setStatus("loading");
    setError("");
    try {
      const result = await verifySolanaEvidence({ poolAddress });
      setAccount(result.poolAccount);
      setStatus("ready");
    } catch (requestError) {
      setError(requestError.message || "The Solana RPC could not verify this pool account.");
      setStatus("error");
    }
  };

  return (
    <article className="dashboard-panel solana-verification-panel">
      <PanelHeading
        title="Solana account verification"
        subtitle="Read-only mainnet RPC check, separate from provider-reported market data."
      />
      {status === "idle" && (
        <button className="outline-button" type="button" onClick={verify}>
          <Database size={14} /> Verify pool account on Solana
        </button>
      )}
      {status === "loading" && <p className="source-note">Checking account existence and owner on Solana mainnet…</p>}
      {status === "error" && (
        <div className="inline-error" role="status">
          {error}
          <button className="text-action" type="button" onClick={verify}>Retry</button>
        </div>
      )}
      {status === "ready" && account && (
        <div className="solana-verification-result">
          <span className={account.exists ? "verification-state is-verified" : "verification-state is-unavailable"}>
            {account.exists ? "Account exists on Solana mainnet" : "Account not found at verification time"}
          </span>
          <div><span>RPC context slot</span><strong>{account.slot?.toLocaleString("en-US") || "—"}</strong></div>
          <div><span>Account owner</span><strong className="verification-owner">{account.owner || "—"}</strong></div>
          <div><span>Lamports</span><strong>{account.lamports?.toLocaleString("en-US") ?? "—"}</strong></div>
          <div><span>Executable account</span><strong>{account.executable === null ? "—" : account.executable ? "Yes" : "No"}</strong></div>
          <a href={"https://solscan.io/account/" + encodeURIComponent(poolAddress)} target="_blank" rel="noreferrer">Inspect account on Solscan ↗</a>
          <button className="text-action" type="button" onClick={verify}>Refresh verification</button>
        </div>
      )}
      <p className="data-quality-footnote">An account-existence and owner check does not establish that a pool is safe, identify beneficial LP owners, or replace DEX-program validation.</p>
    </article>
  );
}

function PoolDetailPage({ pool, onBack, watchlist, onToggleWatch, onPoolTvlRechecked, history = [] }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(() => poolDetailTabFromSearch(location.search));
  const [tvlCheckStatus, setTvlCheckStatus] = useState("checking");
  const [tvlRecheckKey, setTvlRecheckKey] = useState(0);
  const tvlRecheckRef = useRef("");
  const [chartMetric, setChartMetric] = useState("Price");
  const [chartPeriod, setChartPeriod] = useState("24H");
  const [detail, setDetail] = useState(pool);
  const [candles, setCandles] = useState([]);
  const [chartStatus, setChartStatus] = useState("loading");
  const [chartRefreshKey, setChartRefreshKey] = useState(0);
  const [copyStatus, setCopyStatus] = useState("idle");
  const isSaved = watchlist.includes(pool.address);
  const historyBaseline = findRecentTvlBaseline(history, pool.address, pool.liquidityUsd);
  const previousDirectBaseline = pool.tvlStability?.confirmedTvlUsd ?? pool.tvlStability?.firstRecheckTvlUsd;
  const tvlBaseline = Number.isFinite(historyBaseline.tvlUsd)
    ? historyBaseline
    : Number.isFinite(previousDirectBaseline)
      ? { tvlUsd: previousDirectBaseline, source: "previous direct recheck" }
      : historyBaseline;
  const priorTvlWasFlagged = ["unstable_rechecked", "unstable", "changed_unconfirmed"].includes(pool.tvlStability?.status);

  useEffect(() => {
    setDetail(pool);
  }, [pool]);

  useEffect(() => {
    setActiveTab(poolDetailTabFromSearch(location.search));
    setCopyStatus("idle");
  }, [pool.address, location.search]);

  const selectTab = (tab) => {
    const params = new URLSearchParams(location.search);
    const tabId = { Trades: "trades", "Liquidity Events": "liquidity-events", Verify: "verify" }[tab];
    if (tabId) params.set("tab", tabId);
    else params.delete("tab");
    navigate({
      pathname: location.pathname,
      search: params.toString() ? "?" + params.toString() : "",
      hash: location.hash
    });
  };

  useEffect(() => {
    if (tvlRecheckRef.current === pool.address) return undefined;
    tvlRecheckRef.current = pool.address;
    const controller = new AbortController();
    setTvlCheckStatus("checking");

    const updatePool = (nextPool) => {
      if (controller.signal.aborted) return;
      setDetail(nextPool);
      onPoolTvlRechecked?.(nextPool);
    };

    (async () => {
      let firstPool;
      try {
        firstPool = await fetchSolanaPoolDetails(pool.address, {
          signal: controller.signal,
          forceRefresh: true
        });
      } catch (error) {
        if (!controller.signal.aborted) setTvlCheckStatus("unavailable");
        return;
      }
      if (controller.signal.aborted) return;

      const firstAssessment = assessTvlStability({
        baselineTvlUsd: tvlBaseline.tvlUsd,
        firstRecheckTvlUsd: firstPool.liquidityUsd,
        baselineSource: tvlBaseline.source,
        allowLowBaseline: priorTvlWasFlagged
      });
      if (firstAssessment.status !== "changed_unconfirmed" && !priorTvlWasFlagged) {
        updatePool(firstPool);
        setTvlCheckStatus(firstAssessment.status);
        return;
      }

      let confirmedPool = firstPool;
      let recheckError = null;
      try {
        await new Promise((resolve) => window.setTimeout(resolve, 650));
        if (controller.signal.aborted) return;
        confirmedPool = await fetchSolanaPoolDetails(pool.address, {
          signal: controller.signal,
          forceRefresh: true
        });
      } catch (error) {
        if (error?.name === "AbortError" || controller.signal.aborted) return;
        recheckError = error?.message || "The second direct provider read failed.";
      }

      if (controller.signal.aborted) return;
      const stability = assessTvlStability({
        baselineTvlUsd: tvlBaseline.tvlUsd,
        firstRecheckTvlUsd: firstPool.liquidityUsd,
        confirmedTvlUsd: recheckError ? null : confirmedPool.liquidityUsd,
        recheckError,
        baselineSource: tvlBaseline.source,
        allowLowBaseline: priorTvlWasFlagged,
        checkedAt: new Date().toISOString()
      });
      if (stability.status === "stable") {
        updatePool(confirmedPool);
      } else {
        updatePool({ ...confirmedPool, tvlStability: stability });
      }
      setTvlCheckStatus(stability.status);
    })();

    return () => controller.abort();
  }, [pool.address, tvlRecheckKey]);

  useEffect(() => {
    const controller = new AbortController();
    const options = chartPeriod === "24H"
      ? { timeframe: "hour", aggregate: 1, limit: 24 }
      : chartPeriod === "7D"
        ? { timeframe: "hour", aggregate: 4, limit: 42 }
        : { timeframe: "day", aggregate: 1, limit: 30 };
    setChartStatus("loading");
    fetchPoolOhlcv(pool.address, { ...options, signal: controller.signal })
      .then((result) => {
        setCandles(result);
        setChartStatus(result.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setChartStatus("error");
      });
    return () => controller.abort();
  }, [pool.address, chartPeriod, chartRefreshKey]);

  const chartData = useMemo(() => candles.filter((candle) =>
    chartMetric === "Price" ? candle.close !== null : candle.volumeUsd !== null
  ), [candles, chartMetric]);

  const copyPoolAddress = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard access is unavailable.");
      await navigator.clipboard.writeText(detail.address);
      setCopyStatus("success");
    } catch {
      setCopyStatus("error");
    }
  };

  useEffect(() => {
    if (copyStatus === "idle") return undefined;
    const timer = window.setTimeout(() => setCopyStatus("idle"), 2400);
    return () => window.clearTimeout(timer);
  }, [copyStatus]);

  return (
    <div className="page-content pool-detail-page">
      <div className="pool-detail-heading">
        <div className="pool-detail-title">
          <button className="back-button" type="button" onClick={onBack} aria-label="Back to pool explorer"><ArrowLeft size={18} /></button>
          <PairAvatar pair={detail.pair} />
          <div><h2>{detail.pair}</h2><span className="detail-dex"><i />{detail.dex} · Solana</span></div>
        </div>
        <div className="pool-price-block"><span>Base token price</span><strong>{formatPrice(detail.priceUsd)}</strong><ChangePill value={detail.priceChange24h} /></div>
        <div className="detail-actions">
          <button className={"outline-button " + (isSaved ? "saved-button" : "")} type="button" onClick={() => onToggleWatch(pool.address)}>{isSaved ? <Check size={15} /> : <Star size={15} />} {isSaved ? "Saved to watchlist" : "Save to watchlist"}</button>
          <button className="outline-button" type="button" onClick={copyPoolAddress}>
            <Copy size={15} aria-hidden="true" /> {copyStatus === "success" ? "Address copied" : "Copy address"}
          </button>
          {copyStatus !== "idle" && <span className={"copy-feedback" + (copyStatus === "error" ? " is-error" : "")} role="status">{copyStatus === "success" ? "Pool address copied." : "Clipboard access is unavailable."}</span>}
        </div>
      </div>

      {tvlCheckStatus === "checking" && <p className="tvl-check-note" role="status">Rechecking provider-reported TVL directly before using this pool in rankings.</p>}
      {detail.tvlStability && ["unstable_rechecked", "unstable", "changed_unconfirmed"].includes(detail.tvlStability.status) && (
        <div className="tvl-stability-warning" role="alert">
          <strong>TVL unstable — direct recheck recorded</strong>
          <span>{detail.tvlStability.baselineSource === "recent stable history" ? "Recent stable history baseline" : detail.tvlStability.baselineSource === "recent history baseline" ? "Recent history baseline" : detail.tvlStability.baselineSource === "previous direct recheck" ? "Previous direct recheck" : "Loaded list snapshot"}: {formatTvlUsd(detail.tvlStability.baselineTvlUsd)} · first direct read: {formatTvlUsd(detail.tvlStability.firstRecheckTvlUsd)}{detail.tvlStability.confirmedTvlUsd !== undefined ? " · second direct read: " + formatTvlUsd(detail.tvlStability.confirmedTvlUsd) : ""}</span>
          <small>{Math.abs(detail.tvlStability.changePct).toFixed(1)}% change from the loaded snapshot. {detail.tvlStability.status === "unstable_rechecked" ? "The second direct read confirmed the latest value within the 20% tolerance." : detail.tvlStability.status === "unstable" ? "The second direct read disagreed by more than 20%." : "The second direct read could not confirm the changed value."} This record is excluded from rankings until a later stable observation.</small>
          <button className="outline-button" type="button" onClick={() => { tvlRecheckRef.current = ""; setTvlRecheckKey((value) => value + 1); }}>Recheck TVL now</button>
        </div>
      )}
      {tvlCheckStatus === "unavailable" && <p className="tvl-check-note" role="status">A fresh TVL recheck was unavailable. The displayed value remains provider-reported and has not been independently confirmed.</p>}
      {assessPoolDataQuality(detail).hasWarnings && (
        <div className={assessPoolDataQuality(detail).isAnomalous ? "pool-detail-quality-warning is-anomalous" : "pool-detail-quality-warning"} role={assessPoolDataQuality(detail).isAnomalous ? "alert" : "status"}>
          <WarningCircle size={17} aria-hidden="true" />
          <span>
            <strong>{assessPoolDataQuality(detail).isAnomalous ? "High-severity data anomaly · excluded from rankings and signals" : "Provider data-quality note"}</strong>
            <small>{assessPoolDataQuality(detail).flags.map((flag) => flag.title + ": " + flag.detail).join(" ")}</small>
          </span>
        </div>
      )}
      <nav className="detail-tabs" aria-label="Pool detail sections">
        {["Overview", "Trades", "Liquidity Events", "Verify"].map((tab) => (
          <button key={tab} className={activeTab === tab ? "active" : ""} type="button" aria-pressed={activeTab === tab} onClick={() => selectTab(tab)}>{tab}</button>
        ))}
      </nav>

      {activeTab === "Overview" ? (
        <div className="detail-content-grid">
          <article className="dashboard-panel detail-chart-panel">
            <div className="detail-chart-toolbar">
              <div><h3>{chartMetric === "Price" ? "Historical price" : "Historical trading volume"}</h3><p>OHLCV history returned by GeckoTerminal · USD</p></div>
              <div className="chart-control-group">
                <div className="segmented-control" role="group" aria-label="Chart metric">
                  {["Price", "Volume"].map((metric) => <button key={metric} className={chartMetric === metric ? "active" : ""} type="button" aria-pressed={chartMetric === metric} onClick={() => setChartMetric(metric)}>{metric}</button>)}
                </div>
                <div className="segmented-control compact-segments" role="group" aria-label="Chart period">
                  {["24H", "7D", "30D"].map((period) => <button key={period} className={chartPeriod === period ? "active" : ""} type="button" aria-pressed={chartPeriod === period} onClick={() => setChartPeriod(period)}>{period}</button>)}
                </div>
              </div>
            </div>
            <div className="chart-area detail-chart live-detail-chart">
              {chartStatus === "loading" ? <EmptyState title="Loading historical data" description="Fetching real OHLCV candles." /> :
                chartStatus === "error" ? <EmptyState title="Historical data unavailable" description="The provider could not return OHLCV data for this pool." action="Try again" onAction={() => setChartRefreshKey((value) => value + 1)} icon={WarningCircle} /> :
                  chartStatus === "empty" ? <EmptyState title="No candles returned" description="This pool has no historical candles for the selected period." /> :
                    <Suspense fallback={<div className="chart-loading" role="status">Loading historical chart…</div>}>
                      <DashboardCharts type="history" data={chartData} metric={chartMetric} />
                    </Suspense>
              }
            </div>
          </article>
          <div className="detail-side-stack">
            <article className="dashboard-panel detail-stats-panel">
              <PanelHeading title="Live pool statistics" />
              <div className="detail-stat-list">
                <div><span>Liquidity (TVL)</span><strong>{formatUsd(detail.liquidityUsd)}</strong></div>
                <div><span>24H volume</span><strong>{formatUsd(detail.volumeUsd)}</strong></div>
                <div><span>24H transactions</span><strong>{detail.transactions24h?.toLocaleString() ?? "—"}</strong></div>
                <div><span>Pool age</span><strong>{formatAge(detail.poolCreatedAt)}</strong></div>
                <div><span>Pool address</span><strong className="address-value">{detail.address}</strong></div>
              </div>
            </article>
            <PoolExitEstimator pool={detail} />

          </div>
        </div>
      ) : activeTab === "Trades" ? (
        <article className="dashboard-panel tab-content-panel">
          <PanelHeading title="Recent trades" subtitle={detail.pair + " · provider-reported trades from the past 24 hours"} />
          <Suspense fallback={<EmptyState title="Loading trade records" description="Preparing the selected pool trade feed." />}><TradeTable pool={detail} /></Suspense>
        </article>
      ) : activeTab === "Liquidity Events" ? (
        <LiquidityEventsPanel pool={detail} />
      ) : <SolanaAccountVerification poolAddress={detail.address} />}
      {activeTab === "Overview" && <div className="source-note"><Database size={13} /> Historical price and volume are provider OHLCV data. Historical TVL is not supplied by this chart endpoint.</div>}
    </div>
  );
}

function LiquidityEventsPage({ pools, onOpenPool }) {
  const supportedPools = useMemo(() => getRankablePools(pools).filter(isLiquidityEventsSupported), [pools]);
  const excludedAnomalousCount = useMemo(() => pools.filter((pool) => isLiquidityEventsSupported(pool) && !assessPoolDataQuality(pool).rankable).length, [pools]);
  const [selectedAddress, setSelectedAddress] = useState("");

  useEffect(() => {
    if (!supportedPools.length) {
      setSelectedAddress("");
      return;
    }
    if (!supportedPools.some((pool) => pool.address === selectedAddress)) {
      setSelectedAddress(supportedPools[0].address);
    }
  }, [supportedPools, selectedAddress]);

  const selectedPool = supportedPools.find((pool) => pool.address === selectedAddress) || null;

  if (!pools.length) {
    return (
      <div className="page-content">
        <article className="dashboard-panel">
          <EmptyState title="No live pools to inspect" description="Load the live Solana pool list before requesting liquidity events." />
        </article>
      </div>
    );
  }

  if (!supportedPools.length) {
    return (
      <div className="page-content">
        <article className="dashboard-panel">
          <EmptyState
            title="No supported pools in the loaded list"
            description="The current CoinGecko liquidity-events endpoint supports PumpSwap and Meteora DAMM v2 pools. No pools from those DEXes are present in the current top-pools response."
            icon={Waves}
          />
        </article>
      </div>
    );
  }

  return (
    <div className="page-content liquidity-page">
      <div className="page-toolbar liquidity-page-toolbar">
        <div className="toolbar-copy">
          <strong>Pool liquidity activity</strong>
          <span>{supportedPools.length} rankable supported pools in the loaded list · {excludedAnomalousCount} anomalous excluded</span>
        </div>
        <label className="filter-select">
          <span>Pool</span>
          <select value={selectedAddress} onChange={(event) => setSelectedAddress(event.target.value)}>
            {supportedPools.map((pool) => (
              <option key={pool.address} value={pool.address}>{pool.pair} · {pool.dex}</option>
            ))}
          </select>
          <CaretDown size={13} />
        </label>
        {selectedPool && (
          <button className="outline-button" type="button" onClick={() => onOpenPool(selectedPool)}>
            Open pool <ArrowRight size={14} />
          </button>
        )}
      </div>
      {selectedPool && <LiquidityEventsPanel key={selectedPool.address} pool={selectedPool} />}
    </div>
  );
}

function WatchlistPage({ watchlist, onToggleWatch, onOpenPool, refreshToken, reports, onRemoveReport }) {
  const [savedPools, setSavedPools] = useState([]);
  const [status, setStatus] = useState("loading");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!watchlist.length) {
      setSavedPools([]);
      setStatus("empty");
      return undefined;
    }
    const controller = new AbortController();
    setStatus("loading");
    fetchSolanaPoolsByAddresses(watchlist, { signal: controller.signal })
      .then((result) => {
        setSavedPools(result.pools);
        setStatus(result.stale && result.pools.length ? "stale" : result.pools.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setStatus("error");
      });
    return () => controller.abort();
  }, [watchlist.join(","), refreshToken, refreshKey]);

  const unresolvedCount = Math.max(watchlist.length - savedPools.length, 0);

  return (
    <div className="page-content">
      <article className="dashboard-panel watchlist-panel">
        <PanelHeading title="Saved pools" subtitle={watchlist.length + " saved pool addresses"} />
        {!watchlist.length ? (
          <EmptyState title="Your watchlist is empty" description="Save pools from Pool Explorer using the star icon." icon={BookmarkSimple} />
        ) : status === "loading" ? (
          <EmptyState title="Refreshing saved pools" description="Fetching current pool values from GeckoTerminal." />
        ) : status === "error" ? (
          <EmptyState
            title="Could not refresh your watchlist"
            description="Your saved pool addresses are still stored in this browser. Try the request again."
            action="Try again"
            onAction={() => setRefreshKey((value) => value + 1)}
            icon={WarningCircle}
          />
        ) : status === "empty" ? (
          <EmptyState
            title="No saved pools were returned"
            description="Your saved addresses remain stored in this browser, but GeckoTerminal did not return current pool records for them."
            action="Try again"
            onAction={() => setRefreshKey((value) => value + 1)}
            icon={WarningCircle}
          />
        ) : (
          <>
            {status === "stale" && (
              <p className="inline-error" role="status">GeckoTerminal could not refresh the saved pools. The table is showing recent cached records.</p>
            )}
            {unresolvedCount > 0 && (
              <p className="inline-error" role="status">
                GeckoTerminal returned {savedPools.length} of {watchlist.length} saved pools. The remaining addresses are still saved and were not deleted.
              </p>
            )}
            <PoolTable pools={savedPools} onOpenPool={onOpenPool} watchlist={watchlist} onToggleWatch={onToggleWatch} />
          </>
        )}
      </article>
      <SavedResearch reports={reports} onRemove={onRemoveReport} onOpenPool={onOpenPool}/>
      <div className="source-note"><Database size={13} /> Watchlist addresses and research reports are stored in this browser. Pool values refresh from GeckoTerminal; saved reports remain historical.</div>
    </div>
  );
}

export default function Dashboard() {
  const location = useLocation();
  const navigate = useNavigate();
  const routePage = pageFromPath(location.pathname);
  const activePage = routePage || "overview";
  const routePoolAddress = useMemo(() => {
    const match = location.pathname.match(/^\/app\/pools\/([^/]+)\/?$/);
    if (!match) return null;
    try { return decodeURIComponent(match[1]); } catch { return null; }
  }, [location.pathname]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedPool, setSelectedPool] = useState(null);
  const [detailError,setDetailError]=useState(false);
  const [detailErrorMessage,setDetailErrorMessage]=useState("");
  const [detailRetryKey,setDetailRetryKey]=useState(0);
  const [watchlistNotice, setWatchlistNotice] = useState("");
  const [watchlist, setWatchlist] = useState(() => readWatchlist());
  const [reports,setReports]=useState(()=>{try{return readResearch(window.localStorage)}catch{return []}});
  const saveReport=async scan=>{const result=await saveResearch(window.localStorage,scan);setReports(result.reports);return result.alreadySaved;};
  const removeReport=sha=>setReports(removeResearch(window.localStorage,sha));
  useEffect(()=>{if(!watchlistNotice)return;const timer=setTimeout(()=>setWatchlistNotice(""),4500);return()=>clearTimeout(timer)},[watchlistNotice]);
  const [autoRefresh, setAutoRefresh] = useState(() => readStoredValue("pooltrace.autoRefresh", true));
  const [pools, setPools] = useState([]);
  const [dataStatus, setDataStatus] = useState("loading");
  const [fetchedAt, setFetchedAt] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [history,setHistory] = useState(() => { try { return loadHistory(window.localStorage); } catch { return []; } });
  const [historyStorageAvailable,setHistoryStorageAvailable] = useState(true);
  const refreshInFlightRef = useRef(false);
  const refreshControllerRef = useRef(null);
  useEffect(() => { try { setHistoryStorageAvailable(persistHistory(window.localStorage,history)); } catch { setHistoryStorageAvailable(false); } },[history]);

  useEffect(() => {
    try {
      window.localStorage.setItem("pooltrace.watchlist", JSON.stringify(watchlist));
    } catch {
      // Keep the current session usable when browser storage is unavailable.
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      window.localStorage.setItem("pooltrace.autoRefresh", JSON.stringify(autoRefresh));
    } catch {
      // Automatic refresh still works for this session.
    }
  }, [autoRefresh]);

  useEffect(() => {
    if (refreshInFlightRef.current) return undefined;
    const controller = new AbortController();
    refreshControllerRef.current = controller;
    refreshInFlightRef.current = true;
    setDataStatus("loading");
    fetchSolanaPools({ signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setPools((current) => result.pools.map((pool) => {
          const previous = current.find((item) => item.address === pool.address);
          return previous?.tvlStability ? { ...pool, tvlStability: previous.tvlStability } : pool;
        }));
        if (!result.stale && result.providerFetchedAt) setHistory(previous => recordPoolSnapshot(previous, result.pools, result.providerFetchedAt));
        setFetchedAt(result.fetchedAt);
        setDataStatus(result.stale ? "stale" : result.cached ? "cached" : result.pools.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error?.name !== "AbortError" && !controller.signal.aborted) setDataStatus("error");
      })
      .finally(() => {
        if (refreshControllerRef.current === controller) {
          refreshControllerRef.current = null;
          refreshInFlightRef.current = false;
        }
      });
    return () => {
      controller.abort();
      if (refreshControllerRef.current === controller) {
        refreshControllerRef.current = null;
        refreshInFlightRef.current = false;
      }
    };
  }, [refreshKey]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !refreshInFlightRef.current) {
        setRefreshKey((key) => key + 1);
      }
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh]);

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setMobileNavOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [mobileNavOpen]);

  const currentSelectedPool = routePoolAddress
    ? pools.find((pool) => pool.address === routePoolAddress) ||
      (selectedPool?.address === routePoolAddress ? selectedPool : null)
    : null;

  // A deep-linked pool is not necessarily in the loaded top-20 list (Radar
  // pools come from DEX pagination), so fetch it by address on direct load
  // or refresh. A single transient provider failure used to latch the
  // "Pool details unavailable" error permanently, with no retry: the effect
  // never re-ran because its inputs had not changed.
  useEffect(() => {
    setDetailError(false);
    setDetailErrorMessage("");
    setSelectedPool((previous) => (previous && previous.address !== routePoolAddress ? null : previous));
  }, [routePoolAddress]);

  useEffect(() => {
    if (!routePoolAddress || currentSelectedPool) return undefined;
    setDetailError(false);
    setDetailErrorMessage("");
    const controller = new AbortController();
    const isTransient = (error) => !Number.isFinite(error?.status) || error.status === 429 || error.status >= 500;
    const wait = (milliseconds) => new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, milliseconds);
      controller.signal.addEventListener("abort", () => {
        clearTimeout(timer);
        const aborted = new Error("The request was aborted.");
        aborted.name = "AbortError";
        reject(aborted);
      }, { once: true });
    });
    (async () => {
      let lastError = null;
      for (let attempt = 0; attempt <= 1; attempt += 1) {
        if (controller.signal.aborted) return;
        try {
          const pool = await fetchSolanaPoolDetails(routePoolAddress, { signal: controller.signal });
          if (!controller.signal.aborted) setSelectedPool(pool);
          return;
        } catch (error) {
          if (error?.name === "AbortError" || controller.signal.aborted) return;
          lastError = error;
          // Fallback: the multi-pool endpoint sometimes returns a pool the
          // single-pool endpoint rejects, and vice versa.
          try {
            const multi = await fetchSolanaPoolsByAddresses([routePoolAddress], { signal: controller.signal });
            const pool = multi.pools?.[0];
            if (pool) {
              if (!controller.signal.aborted) setSelectedPool(pool);
              return;
            }
          } catch (fallbackError) {
            if (fallbackError?.name === "AbortError" || controller.signal.aborted) return;
            lastError = fallbackError;
          }
          if (attempt === 0 && isTransient(lastError)) {
            try { await wait(800); } catch { return; }
          }
        }
      }
      if (!controller.signal.aborted) {
        setDetailErrorMessage(lastError?.message || "The provider did not return this pool.");
        setDetailError(true);
      }
    })();
    return () => controller.abort();
  }, [routePoolAddress, currentSelectedPool, detailRetryKey]);

  useEffect(() => {
    if (!routePage) navigate("/app", { replace: true });
  }, [routePage, navigate]);

  const title = activePage === "pool-detail" ? (currentSelectedPool?.pair || "Pool Detail") : PAGE_COPY[activePage][0];
  const subtitle = activePage === "pool-detail" ? (currentSelectedPool ? currentSelectedPool.dex + " · live pool metrics and provider OHLCV history" : "Loading provider pool details") : PAGE_COPY[activePage][1];
  const activeNav = activePage === "pool-detail" ? "explorer" : activePage;
  const activeNavGroup = NAV_GROUPS.find((group) => group.items.some((item) => item.id === activeNav));
  const breadcrumbLabel = activePage === "overview"
    ? "OVERVIEW"
    : activePage === "pool-detail"
      ? "POOL EXPLORER"
      : activeNavGroup?.label.toUpperCase() || "WORKSPACE";

  const navigateTo = (page) => {
    navigate(page==="stress"?"/app/radar#stress-tools":PAGE_ROUTES[page] || "/app");
    setMobileNavOpen(false);
  };

  const openPool = (pool) => {
    setSelectedPool(pool.pair ? pool : null);
    navigate("/app/pools/" + encodeURIComponent(pool.address));
    setMobileNavOpen(false);
  };

  const handlePoolTvlRechecked = (updatedPool) => {
    setPools((current) => current.map((item) =>
      item.address === updatedPool.address
        ? { ...item, ...updatedPool, tvlStability: updatedPool.tvlStability || null }
        : item
    ));
    setSelectedPool((current) =>
      current?.address === updatedPool.address
        ? { ...current, ...updatedPool, tvlStability: updatedPool.tvlStability || null }
        : current
    );
  };

  const toggleWatch = (address) => {
    if (!isValidSolanaAddress(address)) {
      setWatchlistNotice("This pool address is not a valid Solana address.");
      return;
    }
    const isSaved = watchlist.includes(address);
    if (!isSaved && watchlist.length >= 20) {
      setWatchlistNotice("Your watchlist is full. Remove a pool before adding another.");
      return;
    }
    const next=isSaved?watchlist.filter(item=>item!==address):[...watchlist,address];
    setWatchlist(next);
    try{window.localStorage.setItem("pooltrace.watchlist",JSON.stringify(next));setWatchlistNotice(isSaved?"Pool removed from your watchlist.":"Saved to your watchlist.");}catch{setWatchlistNotice(isSaved?"Removed for this session only.":"Saved for this session only — browser storage unavailable.");}
  };

  const refreshPools = () => setRefreshKey((key) => key + 1);
  const primaryNav = [{id:"overview",label:"Home",icon:House},{id:"explorer",label:"Explore",icon:MagnifyingGlass},{id:"liquidity-radar",label:"Activity",icon:Waves},{id:"watchlist",label:"Saved",icon:BookmarkSimple}];
  const primaryActive = ["radar","trades"].includes(activeNav)?"explorer":["liquidity","watchtower","methodology"].includes(activeNav)?"liquidity-radar":activeNav;
  useEffect(() => {
    setMobileNavOpen(false);
    if (!location.hash) window.scrollTo({ top: 0, behavior: "instant" });
  }, [location.pathname]);
  useEffect(()=>{if(!mobileNavOpen)return;const handler=e=>{if(e.key==="Escape")setMobileNavOpen(false)};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler)},[mobileNavOpen]);

  return (
    <div className="dashboard-shell">
      <a className="skip-link workspace-skip-link" href="#workspace-content" onClick={(event) => { event.preventDefault(); window.scrollTo(0, 0); document.getElementById("workspace-content")?.focus({ preventScroll: true }); }}>Skip to workspace content</a>
      {mobileNavOpen && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside id="workspace-navigation" className={"dashboard-sidebar " + (mobileNavOpen ? "sidebar-open" : "")}>
        <button className="dashboard-brand" type="button" onClick={() => navigate("/")}>
          <WaveLogo className="dashboard-wave-logo" />
          <span>PoolTrace</span>
        </button>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          {NAV_GROUPS.map((group) => (
            <div className="sidebar-nav-group" key={group.label}>
              <span className="sidebar-nav-label">{group.label}</span>
              <div className="sidebar-nav-items">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button key={item.id} type="button" className={"sidebar-link " + (activeNav === item.id ? "active" : "")} aria-current={activeNav === item.id ? "page" : undefined} onClick={() => navigateTo(item.id)}>
                      <Icon size={18} weight={activeNav === item.id ? "fill" : "regular"} aria-hidden="true" />
                      <span className="sidebar-link-label">
                        {item.label}
                        {item.id === "watchlist" && watchlist.length > 0 && <small className="sidebar-nav-count">{watchlist.length}</small>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className={"sidebar-network network-"+dataStatus}><span className="network-status-dot" /><span><strong>{dataStatus === "ready" ? "FRESH DATA" : dataStatus === "cached" || dataStatus === "stale" ? "CACHED DATA" : dataStatus === "error" ? "DATA OFFLINE" : "CONNECTING"}</strong><small>GeckoTerminal · Solana</small></span></div>
          <button className="sidebar-back-link" type="button" onClick={() => navigate("/")}>Back to landing page <ArrowRight size={14} /></button>
        </div>
      </aside>

      <main className="dashboard-main" id="workspace-content" tabIndex={-1}>
        {watchlistNotice && (
          <div className="workspace-toast" role="status">
            <span>{watchlistNotice}</span>{watchlistNotice.startsWith("Saved to")&&<button type="button" className="toast-view" onClick={()=>{setWatchlistNotice("");navigateTo("watchlist")}}>View saved</button>}
            <button type="button" aria-label="Dismiss notification" onClick={() => setWatchlistNotice("")}><X size={14} /></button>
          </div>
        )}
        <header className="workspace-header">
          <div className="workspace-heading-wrap">
            <button className="mobile-sidebar-toggle" type="button" aria-label="Open workspace navigation" aria-controls="workspace-navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}><List size={21} aria-hidden="true" /></button>
            <div className="workspace-heading"><span className="workspace-overline">WORKSPACE <span aria-hidden="true">/</span> {breadcrumbLabel}</span><h1>{title}</h1><p>{subtitle}</p></div>
          </div>
          <div className="workspace-controls">
            <a className="workspace-data-credit" href="https://docs.coingecko.com/reference/introduction" target="_blank" rel="noreferrer">Built with CoinGecko API ↗</a>
            <div className="chain-select"><MiniSolanaMark className="chain-solana-mark" />Solana</div>
            <button className="header-refresh" type="button" onClick={refreshPools} aria-label="Refresh live pool data"><ArrowClockwise size={16} /> Refresh</button>
          </div>
        </header>

        {activePage === "overview" && <OverviewPage pools={pools} status={dataStatus} fetchedAt={fetchedAt} onRefresh={refreshPools} onOpenPool={openPool} onNavigate={navigateTo} onSelectPreset={(preset)=>{const route=preset==="drain"||preset==="whale"?"/app/radar":"/app";navigate(route+"?preset="+encodeURIComponent(preset));setMobileNavOpen(false);}} savedCount={watchlist.length} reportCount={reports.length} />}
        {activePage === "explorer" && <PoolExplorerPage pools={pools} status={dataStatus} fetchedAt={fetchedAt} onRefresh={refreshPools} watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} />}
        {activePage === "pool-detail" && (currentSelectedPool
          ? <PoolDetailPage pool={currentSelectedPool} onBack={() => navigateTo("explorer")} watchlist={watchlist} onToggleWatch={toggleWatch} onPoolTvlRechecked={handlePoolTvlRechecked} history={history} />
          : detailError
            ? <article className="dashboard-panel"><EmptyState title="Pool details unavailable" description={detailErrorMessage + " Your saved evidence remains available."} action="Try again" onAction={() => { setDetailError(false); setDetailRetryKey((value) => value + 1); }} icon={WarningCircle} /><div className="detail-error-actions"><button className="outline-button" type="button" onClick={() => navigateTo("explorer")}>Back to Explore</button></div></article>
            : <article className="dashboard-panel"><EmptyState title="Loading pool details" description="Fetching the requested Solana pool from the provider." /></article>
        )}
        {activePage === "radar" && <Suspense fallback={<article className="dashboard-panel"><EmptyState title="Loading DEX overview" description="Preparing the loaded DEX breakdown." /></article>}><DexOverviewPage pools={pools} /></Suspense>}
        {activePage === "trades" && <Suspense fallback={<article className="dashboard-panel"><EmptyState title="Loading trade activity" description="Preparing the selected pool trade feed." /></article>}><TradeActivityPage pools={pools} /></Suspense>}
        {activePage === "liquidity" && <LiquidityEventsPage pools={pools} onOpenPool={openPool} />}
        {activePage === "liquidity-radar" && (
          <Suspense fallback={<article className="dashboard-panel"><EmptyState title="Loading Liquidity Radar" description="Preparing cross-pool evidence tools." /></article>}>
            <LiquidityRadarPage pools={pools} onOpenPool={openPool} dataStatus={dataStatus} fetchedAt={fetchedAt} history={history} storageAvailable={historyStorageAvailable} onClearHistory={()=>setHistory([])} onSaveResearch={saveReport} onViewSaved={()=>navigateTo("watchlist")} />
          </Suspense>
        )}
        {activePage === "watchtower" && <Suspense fallback={<article className="dashboard-panel"><EmptyState title="Loading market signals" description="Preparing provider-backed signal rules." /></article>}><MarketSignalsPage pools={pools} onOpenPool={openPool} /></Suspense>}
        {activePage === "watchlist" && <WatchlistPage watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} refreshToken={fetchedAt} reports={reports} onRemoveReport={removeReport} />}
        {activePage === "settings" && <Suspense fallback={<article className="dashboard-panel"><EmptyState title="Loading settings" description="Preparing workspace settings." /></article>}><SettingsPage autoRefresh={autoRefresh} onToggleAutoRefresh={() => setAutoRefresh((value) => !value)} watchlistCount={watchlist.length} onClearWatchlist={() => setWatchlist([])} fetchedAt={fetchedAt} /></Suspense>}
        {activePage === "methodology" && <Suspense fallback={<article className="dashboard-panel"><EmptyState title="Loading methodology" description="Preparing the documented data rules." /></article>}><MethodologyPage /></Suspense>}
      </main>
      <nav className="mobile-primary-nav" aria-label="Quick navigation">
        {primaryNav.map(({id,label,icon:Icon})=><button type="button" key={id} className={primaryActive===id?"active":""} aria-current={primaryActive===id?"page":undefined} onClick={()=>navigateTo(id)}><Icon size={22} weight={primaryActive===id?"fill":"regular"} aria-hidden="true"/><span>{label}</span></button>)}
      </nav>
    </div>
  );
}
