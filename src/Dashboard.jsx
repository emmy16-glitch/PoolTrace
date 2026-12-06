import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from "recharts";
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
  fetchPoolTrades,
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
  buildMarketSignals,
  buildPoolConcentration,
  formatFreshness,
  MARKET_SIGNAL_THRESHOLDS,
  summarizeTradeActivity
} from "./services/marketSignals.js";
import { assessPoolDataQuality, buildPoolQualityReport, getRankablePools } from "./services/poolQuality.js";
import { verifySolanaEvidence } from "./services/solanaVerification.js";
import {
  buildLiquidityIntelligence,
  buildLiquidityRadarCsv,
  scanSupportedPoolLiquidityEvents
} from "./services/liquidityIntelligence.js";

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
      { id: "watchtower", label: "Market Signals", icon: BellRinging }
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

const PAGE_COPY = {
  overview: ["Overview", "A live view of the Solana pools returned by GeckoTerminal"],
  explorer: ["Pool Explorer", "Search, filter and compare provider-reported Solana pools"],
  radar: ["DEX Overview", "Compare reported liquidity and 24-hour volume across loaded DEX pools"],
  trades: ["Trade Activity", "Review recent swap records for a selected Solana pool"],
  liquidity: ["Liquidity Events", "Review provider-reported liquidity additions and removals"],
  "liquidity-radar": ["Liquidity Radar", "Scan supported pools for large events and related sender patterns"],
  watchtower: ["Market Signals", "Review transparent thresholds and supporting pool metrics"],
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
  watchlist: "/app/watchlist",
  settings: "/app/settings"
};

function pageFromPath(pathname) {
  if (/^\/app\/pools\/[^/]+\/?$/.test(pathname)) return "pool-detail";
  const match = Object.entries(PAGE_ROUTES).find(([, path]) => path === pathname || (path === "/app" && pathname === "/app/"));
  return match?.[0] || null;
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
        {status === "ready" && "Live data from GeckoTerminal"}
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

function ChartTooltip({ active, payload, label, valueType = "usd" }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{label}</span>
      {payload.map((item) => (
        <strong key={item.dataKey} style={{ color: item.color || "#d8c2ff" }}>
          {item.name}: {valueType === "usd" ? formatUsd(item.value) : formatPrice(item.value)}
        </strong>
      ))}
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

function DataQualityPanel({ pools, fetchedAt }) {
  const quality = useMemo(() => buildDataQuality(pools, fetchedAt), [pools, fetchedAt]);
  const freshnessLabel = formatFreshness(quality.ageMs);
  const anomalyCount = quality.poolQuality?.anomalousCount || 0;

  return (
    <details className="dashboard-panel data-quality-panel">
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
            {quality.poolQuality.flaggedPools.filter((item) => item.isAnomalous).slice(0, 5).map((item) => (
              <div key={item.pool.address}>
                <strong>{item.pool.pair || "Unlabelled pool"} · {item.pool.dex || "Unknown DEX"}</strong>
                <span>{item.flags.map((flag) => flag.title).join(" · ")}</span>
                <small>{item.pool.address}</small>
              </div>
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
        <p className="data-quality-footnote">Coverage measures whether a provider field is present, not whether a pool is safe or tradable. Anomalous records remain inspectable but are excluded from headline rankings and market signals.</p>
      </div>
    </details>
  );
}
function OverviewPage({ pools, status, fetchedAt, onRefresh, onOpenPool }) {
  const totals = useMemo(() => {
    const aggregate = (field) => {
      const values = pools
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
  }, [pools]);
  const rankablePools = useMemo(() => getRankablePools(pools), [pools]);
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
      <section className="metric-grid" aria-label="Live Solana pool metrics">
        <MetricCard icon={Waves} label="Reported pool liquidity" value={formatUsd(totals.liquidity.value)} note={totals.liquidity.count + " of " + pools.length + " pools report TVL"} tone="cyan" />
        <MetricCard icon={ChartLineUp} label="Reported 24H volume" value={formatUsd(totals.volume.value)} note={totals.volume.count + " of " + pools.length + " pools report volume"} tone="violet" />
        <MetricCard icon={ArrowUpRight} label="24H transactions" value={totals.transactions.count ? totals.transactions.value.toLocaleString() : "—"} note={totals.transactions.count + " of " + pools.length + " pools report both counts"} tone="green" />
        <MetricCard icon={Database} label="Pools returned" value={pools.length.toLocaleString()} note="Current API page" tone="blue" />
      </section>
      {pools.length > 0 && (
        <div className="overview-integrity-strip">
          <div><span>Median reported liquidity</span><strong>{formatUsd(concentration.medianLiquidityUsd)}</strong></div>
          <div><span>Largest pool share · loaded set</span><strong>{concentration.topPoolSharePct === null ? "—" : concentration.topPoolSharePct.toFixed(1) + "%"}</strong></div>
          <div className={concentration.concentrationWarning ? "integrity-warning" : ""}>
            <span>Data integrity</span>
            <strong>{qualityReport.anomalousCount ? qualityReport.anomalousCount + " anomalous pool(s) excluded" : "No high-severity anomalies detected"}</strong>
          </div>
        </div>
      )}
      {pools.length > 0 && <DataQualityPanel pools={pools} fetchedAt={fetchedAt} />}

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
      ) : (
        <>
          <section className="overview-top-grid">
            <article className="dashboard-panel chart-panel">
              <PanelHeading title="Highest 24H volume" subtitle="Pools with provider-reported volume in the current response" />
              {topPools.length ? (
                <div className="live-chart-area live-volume-chart-area" style={{ height: Math.max(300, topPools.length * 44 + 12) }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={topPools} layout="vertical" margin={{ top: 8, right: 14, left: 4, bottom: 8 }}>
                      <CartesianGrid stroke="#252744" strokeDasharray="3 4" horizontal={false} />
                      <XAxis type="number" tick={{ fill: "#8990ac", fontSize: 10 }} tickFormatter={formatUsd} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="pair" tick={{ fill: "#c9cce0", fontSize: 11 }} axisLine={false} tickLine={false} interval={0} width={112} />
                      <Tooltip content={<ChartTooltip />} />
                      <Bar isAnimationActive={false} dataKey="volumeUsd" name="24H volume" fill="#a855f7" radius={[0, 5, 5, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState title="Volume history unavailable" description="No loaded pool currently has a provider-reported 24H volume value." />
              )}
            </article>

            <article className="dashboard-panel movements-panel">
              <PanelHeading title="Top pools by volume" subtitle="Open a pool to inspect its data" />
              {topPools.length ? (
                <div className="movement-list">
                  {topPools.slice(0, 5).map((pool) => (
                    <button className="movement-row" type="button" key={pool.address} onClick={() => onOpenPool(pool)}>
                      <span className="movement-token tone-violet">{pool.baseSymbol.slice(0, 1) || "?"}</span>
                      <span className="movement-pair"><strong>{pool.pair}</strong><small>{pool.dex}</small></span>
                      <strong className="movement-amount">{formatUsd(pool.volumeUsd)}</strong>
                    </button>
                  ))}
                </div>
              ) : (
                <EmptyState title="No ranked pools" description="Pools appear here when the provider reports 24H volume." />
              )}
            </article>
          </section>

          <article className="dashboard-panel dex-summary-panel">
            <PanelHeading title="Liquidity by DEX" subtitle="Calculated from the same loaded pool set; not a network-wide total" />
            <div className="dex-summary-grid">
              {dexSummary.map((dex, index) => (
                <div className="dex-summary-row" key={dex.name}>
                  <span className="dex-summary-name"><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{dex.name}</span>
                  <span className="dex-summary-track"><i style={{ width: (dex.share ?? 0) + "%", background: CHART_COLORS[index % CHART_COLORS.length] }} /></span>
                  <strong>{dex.liquidityCount ? formatUsd(dex.liquidityUsd) : "—"}</strong>
                  <small>{dex.share === null
                    ? dex.poolCount + " pools · TVL unavailable"
                    : dex.share.toFixed(1) + "% · " + dex.liquidityCount + " of " + dex.poolCount + " pools report TVL"}</small>
                </div>
              ))}
            </div>
          </article>
        </>
      )}
      <div className="source-note"><Database size={13} /> Totals include only provider-reported values. Missing fields are excluded, not treated as zero; each metric shows its reporting coverage.</div>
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
        subtitle="Distribution of provider-reported TVL across the pool records currently loaded here."
      />
      {!concentration.tvlPoolCount ? (
        <EmptyState title="Concentration cannot be calculated" description="No loaded pool has a positive, provider-reported liquidity value." />
      ) : (
        <>
          {concentration.concentrationWarning && (
            <div className="concentration-warning" role="alert">
              <WarningCircle size={17} aria-hidden="true" />
              <span>
                <strong>Highly concentrated reported liquidity</strong>
                <small>{concentration.topPool?.pair} on {concentration.topPool?.dex} accounts for {concentration.topPoolSharePct.toFixed(1)}% of this loaded set. This is a data-concentration warning, not a safety verdict.</small>
                <small>{concentration.topPool?.address}</small>
              </span>
            </div>
          )}
          <div className="concentration-metrics">
            <div><span>Loaded-set TVL</span><strong>{formatUsd(concentration.totalLiquidityUsd)}</strong><small>{concentration.tvlPoolCount} of {concentration.poolCount} loaded pools report positive TVL</small></div>
            <div><span>Median reported TVL</span><strong>{formatUsd(concentration.medianLiquidityUsd)}</strong><small>Positive reported TVL values only</small></div>
            <div><span>Largest pool share</span><strong>{concentration.topPoolSharePct.toFixed(1)}%</strong></div>
            <div><span>Top five pool share</span><strong>{concentration.topFiveSharePct.toFixed(1)}%</strong></div>
            <div><span>HHI · loaded set</span><strong>{concentration.hhi.toFixed(0)} / 10,000</strong></div>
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
      <p className="data-quality-footnote">This is a concentration calculation for the loaded result set only, not all Solana liquidity. It is not a pool safety or exploit-risk score.</p>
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
    { label: "Net trading flow", value: (pool) => formatUsd(pool.netBuyVolumeUsd) },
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
    () => sourcePools.filter((pool) => compareAddresses.includes(pool.address)),
    [sourcePools, compareAddresses]
  );
  const dexOptions = useMemo(() => [...new Set(sourcePools.map((pool) => pool.dex))].sort(), [sourcePools]);
  const filteredPools = useMemo(() => {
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

    return result.sort((a, b) => {
      const aValue = sortValue(a);
      const bValue = sortValue(b);
      const aValid = Number.isFinite(aValue);
      const bValid = Number.isFinite(bValue);
      if (!aValid && !bValid) return 0;
      if (!aValid) return 1;
      if (!bValid) return -1;
      return bValue - aValue;
    });
  }, [sourcePools, dex, minimumLiquidity, minimumVolume, sortBy]);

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
          <label className="filter-select"><span>DEX</span><select value={dex} onChange={(event) => setDex(event.target.value)}><option value="All">All DEXes</option>{dexOptions.map((name) => <option key={name}>{name}</option>)}</select><CaretDown size={13} aria-hidden="true" /></label>
          <label className="filter-select"><span>Min. liquidity</span><select value={minimumLiquidity} onChange={(event) => setMinimumLiquidity(event.target.value)}><option value="0">Any</option><option value="100000">$100K+</option><option value="1000000">$1M+</option><option value="10000000">$10M+</option><option value="100000000">$100M+</option></select><CaretDown size={13} aria-hidden="true" /></label>
          <label className="filter-select"><span>Min. volume</span><select value={minimumVolume} onChange={(event) => setMinimumVolume(event.target.value)}><option value="0">Any</option><option value="100000">$100K+</option><option value="1000000">$1M+</option><option value="10000000">$10M+</option></select><CaretDown size={13} aria-hidden="true" /></label>
          <label className="filter-select"><span>Sort by</span><select aria-label="Sort pools by" value={sortBy} onChange={(event) => setSortBy(event.target.value)}><option value="volume">24H volume</option><option value="liquidity">Liquidity</option><option value="change">Price change</option><option value="age">Newest pools</option></select><CaretDown size={13} aria-hidden="true" /></label>
        </form>
        <div className="explorer-summary">
          <div className="explorer-summary-copy">
            <Funnel size={14} aria-hidden="true" />
            <span>{searchResults !== null ? "Search results" : "Top pools"}</span>
            <strong>{filteredPools.length} shown</strong>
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
              emptyTitle={(searchStatus === "ready" || searchStatus === "stale") && searchResults?.length === 0 ? "No matching Solana pools" : "No pools match these filters"}
              emptyDescription={(searchStatus === "ready" || searchStatus === "stale") && searchResults?.length === 0 ? "Try a different token symbol, pool address or name." : "Adjust the DEX, liquidity or volume filters and try again."}
            />
            <PoolConcentrationPanel pools={filteredPools} />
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

function TradeTable({ pool, compact = false }) {
  const [trades, setTrades] = useState([]);
  const [status, setStatus] = useState("loading");
  const [largeOnly, setLargeOnly] = useState(false);
  const [sideFilter, setSideFilter] = useState("all");
  const [sortBy, setSortBy] = useState("newest");
  const [visibleCount, setVisibleCount] = useState(25);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!pool?.address) {
      setTrades([]);
      setStatus("empty");
      return undefined;
    }
    const controller = new AbortController();
    setStatus("loading");
    fetchPoolTrades(pool.address, { signal: controller.signal })
      .then((result) => {
        setTrades(result);
        setStatus(result.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setStatus("error");
      });
    return () => controller.abort();
  }, [pool?.address, refreshKey]);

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

  if (status === "loading") return <EmptyState title="Loading pool trades" description="Fetching recent trade records from GeckoTerminal." />;
  if (status === "error") {
    return <EmptyState title="Trade data unavailable" description="The provider could not return trades for this pool. Your other pool data is unchanged." action="Try again" onAction={() => setRefreshKey((value) => value + 1)} icon={WarningCircle} />;
  }
  if (!trades.length) return <EmptyState title="No recent trades returned" description="There are no trade records in the provider response for this pool." />;

  return (
    <div className="trade-table-wrap">
      {!compact && (
        <>
          <div className="trade-summary-grid">
            <div><span>Returned records</span><strong>{summary.tradeCount.toLocaleString("en-US")}</strong><small>Provider response sample</small></div>
            <div><span>Known volume total</span><strong>{formatUsd(summary.totalVolumeUsd)}</strong><small>{summary.knownVolumeCount} records with USD volume</small></div>
            <div><span>Buy activity</span><strong>{summary.buyCount.toLocaleString("en-US")}</strong><small>{formatUsd(summary.buyVolumeUsd)} known volume</small></div>
            <div><span>Sell activity</span><strong>{summary.sellCount.toLocaleString("en-US")}</strong><small>{formatUsd(summary.sellVolumeUsd)} known volume</small></div>
            <div><span>Largest returned trade</span><strong>{formatUsd(summary.largestTradeUsd)}</strong><small>Largest known USD amount</small></div>
          </div>
          <p className="trade-summary-note">These totals describe only the trade records returned for this pool request. They are not complete 24H market totals or wallet-level trading histories.</p>
          <div className="trade-table-toolbar">
            <span>Showing {visibleTrades.length} of {filteredTrades.length} matching trades · {trades.length} records returned by provider</span>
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

function shortAddress(address) {
  if (!address) return "—";
  return address.length > 12 ? address.slice(0, 5) + "…" + address.slice(-5) : address;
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
  const [events, setEvents] = useState([]);
  const [nextCursor, setNextCursor] = useState(null);
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState(null);
  const [paginationError, setPaginationError] = useState("");
  const [loadingMore, setLoadingMore] = useState(false);
  const [fetchedAt, setFetchedAt] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const supported = isLiquidityEventsSupported(pool);
  const datedEvents = events.filter((event) => Number.isFinite(event.timestamp));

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
              Sample range: {new Date(Math.min(...datedEvents.map((event) => event.timestamp))).toLocaleString([], { dateStyle: "medium", timeStyle: "short", timeZoneName: "short" })}
              {" — "}
              {new Date(Math.max(...datedEvents.map((event) => event.timestamp))).toLocaleString([], { dateStyle: "medium", timeStyle: "short", timeZoneName: "short" })}
            </small>
          )}
        </div>
        {fetchedAt && <span className="liquidity-freshness">Fetched {new Date(fetchedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short", timeZoneName: "short" })}</span>}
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
              <div className="liquidity-event-list">
                {events.map((event) => <LiquidityEventRow key={event.id} event={event} pool={pool} />)}
              </div>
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

function PoolDetailPage({ pool, onBack, watchlist, onToggleWatch }) {
  const [activeTab, setActiveTab] = useState("Overview");
  const [chartMetric, setChartMetric] = useState("Price");
  const [chartPeriod, setChartPeriod] = useState("24H");
  const [detail, setDetail] = useState(pool);
  const [candles, setCandles] = useState([]);
  const [chartStatus, setChartStatus] = useState("loading");
  const [chartRefreshKey, setChartRefreshKey] = useState(0);
  const [copyStatus, setCopyStatus] = useState("idle");
  const isSaved = watchlist.includes(pool.address);

  useEffect(() => {
    setDetail(pool);
  }, [pool]);

  useEffect(() => {
    setActiveTab("Overview");
    setCopyStatus("idle");
  }, [pool.address]);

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
          <button className={"outline-button " + (isSaved ? "saved-button" : "")} type="button" onClick={() => onToggleWatch(pool.address)}>{isSaved ? <Check size={15} /> : <Star size={15} />} {isSaved ? "Saved" : "Save pool"}</button>
          <button className="outline-button" type="button" onClick={copyPoolAddress}>
            <Copy size={15} aria-hidden="true" /> {copyStatus === "success" ? "Address copied" : "Copy address"}
          </button>
          {copyStatus !== "idle" && <span className={"copy-feedback" + (copyStatus === "error" ? " is-error" : "")} role="status">{copyStatus === "success" ? "Pool address copied." : "Clipboard access is unavailable."}</span>}
        </div>
      </div>

      <nav className="detail-tabs" aria-label="Pool detail sections">
        {["Overview", "Trades", "Liquidity Events"].map((tab) => (
          <button key={tab} className={activeTab === tab ? "active" : ""} type="button" aria-pressed={activeTab === tab} onClick={() => setActiveTab(tab)}>{tab}</button>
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
                    <ResponsiveContainer width="100%" height="100%">
                      {chartMetric === "Price" ? (
                        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                          <defs><linearGradient id="poolPriceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a855f7" stopOpacity={0.34} /><stop offset="100%" stopColor="#a855f7" stopOpacity={0.02} /></linearGradient></defs>
                          <CartesianGrid stroke="#252744" strokeDasharray="3 4" vertical={false} />
                          <XAxis dataKey="time" tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={28} />
                          <YAxis tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatPrice} width={78} domain={["auto", "auto"]} />
                          <Tooltip content={<ChartTooltip valueType="price" />} />
                          <Area type="monotone" dataKey="close" name="Close" stroke="#bd83ff" strokeWidth={2} fill="url(#poolPriceFill)" dot={false} isAnimationActive={false} />
                        </AreaChart>
                      ) : (
                        <BarChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid stroke="#252744" strokeDasharray="3 4" vertical={false} />
                          <XAxis dataKey="time" tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={28} />
                          <YAxis tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatUsd} width={78} />
                          <Tooltip content={<ChartTooltip />} />
                          <Bar dataKey="volumeUsd" name="Volume" fill="#27c9b4" radius={[3, 3, 0, 0]} isAnimationActive={false} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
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
                <div><span>Net buy volume</span><strong>{formatUsd(detail.netBuyVolumeUsd)}</strong></div>
                <div><span>Pool age</span><strong>{formatAge(detail.poolCreatedAt)}</strong></div>
                <div><span>Pool address</span><strong className="address-value">{detail.address}</strong></div>
              </div>
            </article>
            <SolanaAccountVerification poolAddress={detail.address} />
          </div>
        </div>
      ) : activeTab === "Trades" ? (
        <article className="dashboard-panel tab-content-panel">
          <PanelHeading title="Recent trades" subtitle={detail.pair + " · provider-reported trades from the past 24 hours"} />
          <TradeTable pool={detail} />
        </article>
      ) : (
        <LiquidityEventsPanel pool={detail} />
      )}
      {activeTab === "Overview" && <div className="source-note"><Database size={13} /> Historical price and volume are provider OHLCV data. Historical TVL is not supplied by this chart endpoint.</div>}
    </div>
  );
}

function DexOverviewPage({ pools }) {
  const dexSummary = useMemo(() => getDexSummary(pools), [pools]);
  const totalLiquidity = dexSummary.reduce((sum, dex) => sum + dex.liquidityUsd, 0);
  const totalVolume = dexSummary.reduce((sum, dex) => sum + dex.volumeUsd, 0);
  const liquidityCount = dexSummary.reduce((sum, dex) => sum + dex.liquidityCount, 0);
  const volumeCount = dexSummary.reduce((sum, dex) => sum + dex.volumeCount, 0);
  const largestDex = dexSummary.find((dex) => dex.liquidityCount > 0);
  const hasPositiveLiquidity = liquidityCount > 0 && totalLiquidity > 0;

  if (!pools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="DEX breakdown unavailable" description="The breakdown will appear when live pool data is available." /></article></div>;
  }

  return (
    <div className="page-content">
      <section className="metric-grid">
        <MetricCard icon={Waves} label="Reported pool liquidity" value={liquidityCount ? formatUsd(totalLiquidity) : "—"} note={liquidityCount + " of " + pools.length + " pools report TVL"} />
        <MetricCard icon={ChartLineUp} label="Reported 24H volume" value={volumeCount ? formatUsd(totalVolume) : "—"} note={volumeCount + " of " + pools.length + " pools report volume"} tone="violet" />
        <MetricCard icon={Database} label="DEXes represented" value={dexSummary.length.toString()} note="Current API page" tone="green" />
        <MetricCard icon={Funnel} label="Largest DEX by reported TVL" value={largestDex?.name || "—"} note={largestDex ? formatUsd(largestDex.liquidityUsd) : "No reported TVL"} tone="blue" />
      </section>
      <div className="radar-layout live-dex-layout">
        <article className="dashboard-panel dex-share-panel">
          <PanelHeading title="Liquidity share by DEX" subtitle="Share of reported liquidity across pools currently loaded" />
          {hasPositiveLiquidity ? (
            <div className="live-dex-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={dexSummary.filter((dex) => dex.liquidityCount > 0)} dataKey="liquidityUsd" nameKey="name" innerRadius="58%" outerRadius="84%" paddingAngle={2} stroke="none" isAnimationActive={false}>
                    {dexSummary.filter((dex) => dex.liquidityCount > 0).map((dex, index) => <Cell key={dex.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(value) => formatUsd(value)} />
                </PieChart>
              </ResponsiveContainer>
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
      <div className="source-note"><Database size={13} /> DEX totals cover only the current top-pools API response. Missing provider fields are excluded from totals and coverage counts are shown; this is not a network-wide Solana TVL.</div>
    </div>
  );
}

function TradeActivityPage({ pools }) {
  const [selectedAddress, setSelectedAddress] = useState("");
  const preferredPool = useMemo(() => {
    const healthy = getRankablePools(pools)
      .filter((pool) => Number.isFinite(pool.liquidityUsd) && pool.liquidityUsd >= 10_000)
      .sort((a, b) => b.liquidityUsd - a.liquidityUsd);
    return healthy[0] || getRankablePools(pools).sort((a, b) =>
      (Number.isFinite(b.liquidityUsd) ? b.liquidityUsd : -1) -
      (Number.isFinite(a.liquidityUsd) ? a.liquidityUsd : -1)
    )[0] || null;
  }, [pools]);
  const selectedPool = pools.find((pool) => pool.address === selectedAddress) || null;

  useEffect(() => {
    if (!selectedAddress && preferredPool) setSelectedAddress(preferredPool.address);
    if (selectedAddress && !pools.some((pool) => pool.address === selectedAddress)) {
      setSelectedAddress(preferredPool?.address || "");
    }
  }, [pools, selectedAddress, preferredPool]);

  if (!pools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="Trade activity unavailable" description="Load live Solana pools before selecting a pool's trade feed." /></article></div>;
  }

  return (
    <div className="page-content">
      <div className="page-toolbar trade-page-toolbar">
        <div className="toolbar-copy"><strong>Pool trade feed</strong><span>Trades are scoped to one selected pool.</span></div>
        <label className="filter-select"><span>Pool</span><select value={selectedAddress} onChange={(event) => setSelectedAddress(event.target.value)}>{pools.map((pool) => <option key={pool.address} value={pool.address}>{pool.pair} · {pool.dex}</option>)}</select><CaretDown size={13} /></label>
      </div>
      {selectedPool ? (
        <article className="dashboard-panel event-table-panel">
          <PanelHeading title={selectedPool.pair} subtitle={selectedPool.dex + " · provider-reported trades from the past 24 hours"} />
          <TradeTable pool={selectedPool} />
        </article>
      ) : <article className="dashboard-panel"><EmptyState title="Select a pool" description="Choose a pool to request its recent trades." /></article>}
      <div className="source-note"><Database size={13} /> This feed contains swaps/trades, not liquidity-provider add/remove events.</div>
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
          <li>Each observation receives a bounded 0–100 impact-priority score for ordering. It is not a probability, security score or risk rating.</li>
          <li>Signals are skipped when the required provider metrics are missing or invalid.</li>
        </ul>
      </article>
    </div>
  );
}

function LiquidityEventsPage({ pools, onOpenPool }) {
  const supportedPools = useMemo(() => pools.filter(isLiquidityEventsSupported), [pools]);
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
          <span>{supportedPools.length} supported pools in the current loaded list</span>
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

function LiquidityRadarPage({ pools, onOpenPool }) {
  const [scanData, setScanData] = useState(null);
  const [status, setStatus] = useState("idle");
  const [error, setError] = useState(null);
  const [eventFilter, setEventFilter] = useState("all");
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

  useEffect(() => () => controllerRef.current?.abort(), []);

  const runScan = async () => {
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    setStatus("loading");
    setError(null);
    setEventFilter("all");

    try {
      const result = await scanSupportedPoolLiquidityEvents(pools, {
        signal: controller.signal
      });
      if (controller.signal.aborted) return;
      setScanData(result);
      const failures = result.scans.filter((scan) => scan.status === "error");
      if (!result.scannedPoolCount && failures.length) {
        setError(failures[0].error);
        setStatus("error");
      } else {
        setStatus("ready");
      }
    } catch (scanError) {
      if (scanError?.name !== "AbortError" && !controller.signal.aborted) {
        setError({
          code: scanError?.code || "LIQUIDITY_RADAR_SCAN_FAILED",
          message: scanError?.message || "The liquidity scan could not be completed."
        });
        setStatus("error");
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = null;
    }
  };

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
        : "Liquidity scan could not be completed";

  return (
    <div className="page-content liquidity-radar-page">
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
            <strong>{supportedPools.length}</strong>
            <span>rankable supported pools in the currently loaded dataset</span>
            {excludedAnomalousPools > 0 && <small className="radar-excluded-note">{excludedAnomalousPools} anomalous pool(s) excluded</small>}
          </div>
          <button
            className="primary-button"
            type="button"
            onClick={runScan}
            disabled={!supportedPools.length || status === "loading"}
          >
            <ArrowClockwise size={16} />
            {status === "loading" ? "Scanning pools…" : scanData ? "Run scan again" : "Scan liquidity activity"}
          </button>
        </div>
        <div className="radar-scope-note">
          Scans up to 10 supported pools, ranked by current reported TVL, with up to 50 recent events per pool.
          It does not represent every Solana pool or a complete historical event ledger.
        </div>
      </article>

      {!pools.length ? (
        <article className="dashboard-panel">
          <EmptyState title="Waiting for live Solana pools" description="PoolTrace needs a live GeckoTerminal pool list before it can select supported pools for an event scan." />
        </article>
      ) : !supportedPools.length ? (
        <article className="dashboard-panel">
          <EmptyState
            title="No supported pools in the current dataset"
            description="CoinGecko's current Solana liquidity-events endpoint supports PumpSwap and Meteora DAMM v2. Load more pools in Pool Explorer or try again when supported pools are available."
            icon={Waves}
          />
        </article>
      ) : status === "idle" ? (
        <article className="dashboard-panel">
          <EmptyState
            title="Run your first cross-pool scan"
            description={"PoolTrace found " + supportedPools.length + " supported pools. Run a scan to retrieve the latest provider-reported add/remove events and build an evidence timeline."}
            action="Scan liquidity activity"
            onAction={runScan}
            icon={ChartLineUp}
          />
        </article>
      ) : status === "loading" ? (
        <article className="dashboard-panel">
          <EmptyState
            title="Scanning supported Solana pools"
            description={"Requesting up to 50 recent CoinGecko liquidity events per pool, with two requests in flight at a time. " + supportedPools.length + " supported pools are available."}
            icon={Waves}
          />
        </article>
      ) : status === "error" ? (
        <article className="dashboard-panel">
          <EmptyState
            title={errorTitle}
            description={error?.message || "The provider did not return usable liquidity-event data."}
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
          </div>

          {intelligence.failedPoolCount > 0 && (
            <p className="inline-error" role="status">
              {intelligence.failedPoolCount} pool request(s) failed. Successful pool results remain visible; inspect the per-pool status below.
            </p>
          )}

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
                      <span>{row.eventToCurrentTvlPct.toFixed(2)}% of current reported TVL · {formatEventTime(row.event.timestamp)}</span>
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
                        ? <a href={"https://solscan.io/tx/" + encodeURIComponent(row.event.txHash)} target="_blank" rel="noreferrer">Transaction ↗</a>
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
              <li>These observations are not security audits, exploit detections, or instructions to trade.</li>
            </ul>
          </article>
        </>
      )}

      <div className="source-note">
        <Database size={13} aria-hidden="true" />
        Data by CoinGecko API · Solana liquidity-event records · Transactions and sender addresses independently open in Solscan
      </div>
    </div>
  );
}

function WatchlistPage({ watchlist, onToggleWatch, onOpenPool, refreshToken }) {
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
      <div className="source-note"><Database size={13} /> Watchlist addresses are stored in this browser; displayed pool values are fetched again from GeckoTerminal.</div>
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
  const [watchlistNotice, setWatchlistNotice] = useState("");
  const [watchlist, setWatchlist] = useState(() => readWatchlist());
  const [autoRefresh, setAutoRefresh] = useState(() => readStoredValue("pooltrace.autoRefresh", true));
  const [pools, setPools] = useState([]);
  const [dataStatus, setDataStatus] = useState("loading");
  const [fetchedAt, setFetchedAt] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const refreshInFlightRef = useRef(false);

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
    refreshInFlightRef.current = true;
    setDataStatus("loading");
    fetchSolanaPools({ signal: controller.signal })
      .then((result) => {
        setPools(result.pools);
        setFetchedAt(result.fetchedAt);
        setDataStatus(result.stale ? "stale" : result.pools.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setDataStatus("error");
      })
      .finally(() => {
        refreshInFlightRef.current = false;
      });
    return () => {
      controller.abort();
      refreshInFlightRef.current = false;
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

  useEffect(() => {
    if (!routePoolAddress || currentSelectedPool) return undefined;
    const controller = new AbortController();
    fetchSolanaPoolDetails(routePoolAddress, { signal: controller.signal })
      .then((pool) => {
        if (!controller.signal.aborted) setSelectedPool(pool);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [routePoolAddress, currentSelectedPool]);

  useEffect(() => {
    if (!routePage) navigate("/app", { replace: true });
  }, [routePage, navigate]);

  const title = activePage === "pool-detail" ? (currentSelectedPool?.pair || "Pool Detail") : PAGE_COPY[activePage][0];
  const subtitle = activePage === "pool-detail" ? (currentSelectedPool ? currentSelectedPool.dex + " · live pool metrics and provider OHLCV history" : "Loading provider pool details") : PAGE_COPY[activePage][1];
  const activeNav = activePage === "pool-detail" ? "explorer" : activePage;

  const navigateTo = (page) => {
    navigate(PAGE_ROUTES[page] || "/app");
    setMobileNavOpen(false);
  };

  const openPool = (pool) => {
    setSelectedPool(pool);
    navigate("/app/pools/" + encodeURIComponent(pool.address));
    setMobileNavOpen(false);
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
    setWatchlist((current) => isSaved
      ? current.filter((item) => item !== address)
      : [...current, address]);
    setWatchlistNotice(isSaved ? "Pool removed from your watchlist." : "Pool added to your watchlist.");
  };

  const refreshPools = () => setRefreshKey((key) => key + 1);

  return (
    <div className="dashboard-shell">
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
          <div className="sidebar-network"><span className="network-status-dot" /><span><strong>{dataStatus === "ready" ? "LIVE DATA" : dataStatus === "stale" ? "CACHED DATA" : dataStatus === "error" ? "DATA OFFLINE" : "CONNECTING"}</strong><small>GeckoTerminal · Solana</small></span></div>
          <button className="sidebar-back-link" type="button" onClick={() => navigate("/")}>Back to landing page <ArrowRight size={14} /></button>
        </div>
      </aside>

      <a className="skip-link workspace-skip-link" href="#workspace-content">Skip to workspace content</a>
      <main className="dashboard-main" id="workspace-content">
        {watchlistNotice && (
          <div className="workspace-toast" role="status">
            <span>{watchlistNotice}</span>
            <button type="button" aria-label="Dismiss notification" onClick={() => setWatchlistNotice("")}><X size={14} /></button>
          </div>
        )}
        <header className="workspace-header">
          <div className="workspace-heading-wrap">
            <button className="mobile-sidebar-toggle" type="button" aria-label="Open workspace navigation" aria-controls="workspace-navigation" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}><List size={21} aria-hidden="true" /></button>
            <div className="workspace-heading"><span className="workspace-overline">POOLTRACE / SOLANA WORKSPACE</span><h1>{title}</h1><p>{subtitle}</p></div>
          </div>
          <div className="workspace-controls">
            <a className="workspace-data-credit" href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">Built with CoinGecko API ↗</a>
            <div className="chain-select"><MiniSolanaMark className="chain-solana-mark" />Solana</div>
            <button className="header-refresh" type="button" onClick={refreshPools} aria-label="Refresh live pool data"><ArrowClockwise size={16} /> Refresh</button>
          </div>
        </header>

        {activePage === "overview" && <OverviewPage pools={pools} status={dataStatus} fetchedAt={fetchedAt} onRefresh={refreshPools} onOpenPool={openPool} />}
        {activePage === "explorer" && <PoolExplorerPage pools={pools} status={dataStatus} fetchedAt={fetchedAt} onRefresh={refreshPools} watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} />}
        {activePage === "pool-detail" && (currentSelectedPool
          ? <PoolDetailPage pool={currentSelectedPool} onBack={() => navigateTo("explorer")} watchlist={watchlist} onToggleWatch={toggleWatch} />
          : <article className="dashboard-panel"><EmptyState title="Loading pool details" description="Fetching the requested Solana pool from the provider." /></article>
        )}
        {activePage === "radar" && <DexOverviewPage pools={pools} />}
        {activePage === "trades" && <TradeActivityPage pools={pools} />}
        {activePage === "liquidity" && <LiquidityEventsPage pools={pools} onOpenPool={openPool} />}
        {activePage === "liquidity-radar" && <LiquidityRadarPage pools={pools} onOpenPool={openPool} />}
        {activePage === "watchtower" && <MarketSignalsPage pools={pools} onOpenPool={openPool} />}
        {activePage === "watchlist" && <WatchlistPage watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} refreshToken={fetchedAt} />}
        {activePage === "settings" && <SettingsPage autoRefresh={autoRefresh} onToggleAutoRefresh={() => setAutoRefresh((value) => !value)} watchlistCount={watchlist.length} onClearWatchlist={() => setWatchlist([])} fetchedAt={fetchedAt} />}
      </main>
    </div>
  );
}
