import React, { useEffect, useMemo, useState } from "react";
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
  Copy,
  Database,
  Funnel,
  GearSix,
  House,
  List,
  MagnifyingGlass,
  ArrowClockwise,
  ShareNetwork,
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
  fetchSolanaPools,
  fetchSolanaPoolsByAddresses,
  formatAge,
  formatPercent,
  formatPrice,
  formatUsd
} from "./services/geckoTerminal.js";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: House },
  { id: "explorer", label: "Pool Explorer", icon: MagnifyingGlass },
  { id: "radar", label: "DEX Overview", icon: Waves },
  { id: "trades", label: "Trade Activity", icon: ChartLineUp },
  { id: "watchtower", label: "Market Signals", icon: BellRinging },
  { id: "watchlist", label: "Watchlist", icon: BookmarkSimple },
  { id: "settings", label: "Settings", icon: GearSix }
];

const PAGE_COPY = {
  overview: ["Overview", "Live Solana pool activity from GeckoTerminal"],
  explorer: ["Pool Explorer", "Search and compare live Solana liquidity pools"],
  radar: ["DEX Overview", "Compare liquidity and volume across DEXes in the loaded pool data"],
  trades: ["Trade Activity", "Inspect recent trades for a selected Solana pool"],
  watchtower: ["Market Signals", "Transparent signals calculated from live pool metrics"],
  watchlist: ["Watchlist", "Your saved pools, refreshed from the data provider"],
  settings: ["Settings", "Data source and workspace preferences"]
};

const CHART_COLORS = ["#a855f7", "#27c9b4", "#3b82f6", "#e6a23c", "#e66b9a", "#7782a8"];

function readStoredValue(key, fallback) {
  try {
    const stored = window.localStorage.getItem(key);
    return stored === null ? fallback : JSON.parse(stored);
  } catch {
    return fallback;
  }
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
      <span className="metric-icon"><Icon size={21} weight="duotone" /></span>
      <div className="metric-copy">
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
      </div>
      <span className="metric-change">{note}</span>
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

function SourceStatus({ status, fetchedAt, onRefresh }) {
  const time = fetchedAt
    ? new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : null;

  return (
    <div className={"source-status status-" + status} role="status">
      <span className="source-status-dot" />
      <span>
        {status === "loading" && "Connecting to GeckoTerminal"}
        {status === "ready" && "Live data from GeckoTerminal"}
        {status === "error" && "Live data request failed"}
      </span>
      {time && <span className="source-status-time">Updated {time}</span>}
      {status === "error" && (
        <button className="source-refresh" type="button" onClick={onRefresh}>
          <ArrowClockwise size={13} /> Retry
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
      <Icon size={25} />
      <strong>{title}</strong>
      {description && <span>{description}</span>}
      {action && <button className="outline-button" type="button" onClick={onAction}>{action}</button>}
    </div>
  );
}

function PoolTable({ pools, onOpenPool, watchlist = [], onToggleWatch }) {
  if (!pools.length) {
    return <EmptyState title="No pools to display" description="Try another search or remove some filters." icon={MagnifyingGlass} />;
  }

  return (
    <div className="table-scroll">
      <div className={"pool-table " + (onToggleWatch ? "has-watch" : "")}>
        <div className="pool-table-head">
          <span>Pool</span><span>DEX</span><span>Liquidity</span><span>24H Volume</span><span>Price</span><span>24H Change</span><span>Age</span>
          {onToggleWatch && <span aria-hidden="true" />}
        </div>
        {pools.map((pool) => (
          <div className="pool-table-row" key={pool.address}>
            <button className="pool-cell pool-identity" type="button" onClick={() => onOpenPool(pool)}>
              <PairAvatar pair={pool.pair} />
              <span><strong>{pool.pair}</strong><small>{pool.address.slice(0, 5)}…{pool.address.slice(-5)}</small></span>
            </button>
            <span className="pool-cell dex-name">{pool.dex}</span>
            <span className="pool-cell">{formatUsd(pool.liquidityUsd)}</span>
            <span className="pool-cell">{formatUsd(pool.volumeUsd)}</span>
            <span className="pool-cell">{formatPrice(pool.priceUsd)}</span>
            <span className="pool-cell"><ChangePill value={pool.priceChange24h} /></span>
            <span className="pool-cell age-value">{formatAge(pool.poolCreatedAt)}</span>
            {onToggleWatch && (
              <button
                className={"row-watch " + (watchlist.includes(pool.address) ? "is-saved" : "")}
                type="button"
                aria-label={(watchlist.includes(pool.address) ? "Remove " : "Add ") + pool.pair + " to watchlist"}
                onClick={() => onToggleWatch(pool.address)}
              >
                <Star size={15} weight={watchlist.includes(pool.address) ? "fill" : "regular"} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function getDexSummary(pools) {
  const groups = new Map();
  pools.forEach((pool) => {
    const current = groups.get(pool.dex) || { name: pool.dex, liquidityUsd: 0, volumeUsd: 0, poolCount: 0 };
    current.liquidityUsd += pool.liquidityUsd || 0;
    current.volumeUsd += pool.volumeUsd || 0;
    current.poolCount += 1;
    groups.set(pool.dex, current);
  });
  const summary = [...groups.values()].sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  const totalLiquidity = summary.reduce((sum, dex) => sum + dex.liquidityUsd, 0);
  return summary.map((dex) => ({
    ...dex,
    share: totalLiquidity > 0 ? (dex.liquidityUsd / totalLiquidity) * 100 : 0
  }));
}

function OverviewPage({ pools, status, fetchedAt, onRefresh, onOpenPool }) {
  const totals = useMemo(() => pools.reduce((sum, pool) => ({
    liquidity: sum.liquidity + (pool.liquidityUsd || 0),
    volume: sum.volume + (pool.volumeUsd || 0),
    transactions: sum.transactions + (pool.transactions24h || 0)
  }), { liquidity: 0, volume: 0, transactions: 0 }), [pools]);
  const topPools = useMemo(() => [...pools].sort((a, b) => (b.volumeUsd || 0) - (a.volumeUsd || 0)).slice(0, 8), [pools]);
  const dexSummary = useMemo(() => getDexSummary(pools), [pools]);

  return (
    <div className="page-content overview-page">
      <SourceStatus status={status} fetchedAt={fetchedAt} onRefresh={onRefresh} />
      <section className="metric-grid" aria-label="Live Solana pool metrics">
        <MetricCard icon={Waves} label="Liquidity in loaded pools" value={status === "loading" && !pools.length ? "—" : formatUsd(totals.liquidity)} note={pools.length + " pools"} tone="cyan" />
        <MetricCard icon={ChartLineUp} label="24H volume in loaded pools" value={status === "loading" && !pools.length ? "—" : formatUsd(totals.volume)} note="Rolling 24 hours" tone="violet" />
        <MetricCard icon={ArrowUpRight} label="24H transactions" value={status === "loading" && !pools.length ? "—" : totals.transactions.toLocaleString()} note="Reported by provider" tone="green" />
        <MetricCard icon={Database} label="Pools returned" value={status === "loading" && !pools.length ? "—" : pools.length.toLocaleString()} note="Current API page" tone="blue" />
      </section>

      {!pools.length ? (
        <article className="dashboard-panel">
          <EmptyState
            title={status === "loading" ? "Loading live Solana pools" : "Live pool data is unavailable"}
            description={status === "error" ? "The provider did not return pool data. Nothing has been substituted with sample values." : "Pool metrics will appear when the data provider responds."}
            action={status === "error" ? "Try again" : null}
            onAction={onRefresh}
          />
        </article>
      ) : (
        <>
          <section className="overview-top-grid">
            <article className="dashboard-panel chart-panel">
              <PanelHeading title="Highest 24H volume" subtitle="Pools returned by the live provider" />
              <div className="live-chart-area">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={topPools} layout="vertical" margin={{ top: 8, right: 18, left: 12, bottom: 8 }}>
                    <CartesianGrid stroke="#252744" strokeDasharray="3 4" horizontal={false} />
                    <XAxis type="number" tick={{ fill: "#8990ac", fontSize: 10 }} tickFormatter={formatUsd} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="pair" width={86} tick={{ fill: "#c9cce0", fontSize: 10 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="volumeUsd" name="24H volume" fill="#a855f7" radius={[0, 5, 5, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </article>

            <article className="dashboard-panel movements-panel">
              <PanelHeading title="Top pools" subtitle="Open a pool to inspect its data" />
              <div className="movement-list">
                {topPools.slice(0, 5).map((pool) => (
                  <button className="movement-row" type="button" key={pool.address} onClick={() => onOpenPool(pool)}>
                    <span className="movement-token tone-violet">{pool.baseSymbol.slice(0, 1) || "?"}</span>
                    <span className="movement-pair"><strong>{pool.pair}</strong><small>{pool.dex}</small></span>
                    <strong className="movement-amount">{formatUsd(pool.volumeUsd)}</strong>
                  </button>
                ))}
              </div>
            </article>
          </section>

          <article className="dashboard-panel dex-summary-panel">
            <PanelHeading title="Liquidity by DEX" subtitle="Calculated from the same loaded pool set; not a network-wide total" />
            <div className="dex-summary-grid">
              {dexSummary.map((dex, index) => (
                <div className="dex-summary-row" key={dex.name}>
                  <span className="dex-summary-name"><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{dex.name}</span>
                  <span className="dex-summary-track"><i style={{ width: dex.share + "%", background: CHART_COLORS[index % CHART_COLORS.length] }} /></span>
                  <strong>{formatUsd(dex.liquidityUsd)}</strong>
                  <small>{dex.share.toFixed(1)}% · {dex.poolCount} pools</small>
                </div>
              ))}
            </div>
          </article>
        </>
      )}
      <div className="source-note"><Database size={13} /> Values are aggregated only from the pools returned on the current GeckoTerminal API page.</div>
    </div>
  );
}

function PoolExplorerPage({ pools, watchlist, onToggleWatch, onOpenPool }) {
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searchStatus, setSearchStatus] = useState("idle");
  const [dex, setDex] = useState("All");
  const [minimumLiquidity, setMinimumLiquidity] = useState("0");
  const [minimumVolume, setMinimumVolume] = useState("0");

  const sourcePools = searchResults || pools;
  const dexOptions = useMemo(() => [...new Set(pools.map((pool) => pool.dex))].sort(), [pools]);
  const filteredPools = useMemo(() => sourcePools.filter((pool) => {
    const matchesDex = dex === "All" || pool.dex === dex;
    const matchesLiquidity = (pool.liquidityUsd || 0) >= Number(minimumLiquidity);
    const matchesVolume = (pool.volumeUsd || 0) >= Number(minimumVolume);
    return matchesDex && matchesLiquidity && matchesVolume;
  }), [sourcePools, dex, minimumLiquidity, minimumVolume]);

  const handleSearch = async (event) => {
    event.preventDefault();
    const searchTerm = query.trim();
    if (!searchTerm) {
      setSearchResults(null);
      setSearchStatus("idle");
      return;
    }

    const controller = new AbortController();
    setSearchStatus("loading");
    try {
      const result = await fetchSolanaPools({ query: searchTerm, signal: controller.signal });
      setSearchResults(result.pools);
      setSearchStatus("ready");
    } catch (error) {
      if (error.name !== "AbortError") setSearchStatus("error");
    }
  };

  const resetFilters = () => {
    setQuery("");
    setSearchResults(null);
    setSearchStatus("idle");
    setDex("All");
    setMinimumLiquidity("0");
    setMinimumVolume("0");
  };

  return (
    <div className="page-content">
      <article className="dashboard-panel explorer-panel">
        <form className="explorer-toolbar" onSubmit={handleSearch}>
          <label className="search-field">
            <MagnifyingGlass size={17} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search Solana pools or token symbols" aria-label="Search pools" />
          </label>
          <button className="outline-button" type="submit" disabled={searchStatus === "loading"}>
            {searchStatus === "loading" ? "Searching…" : "Search"}
          </button>
          <label className="filter-select"><span>DEX</span><select value={dex} onChange={(event) => setDex(event.target.value)}><option value="All">All DEXes</option>{dexOptions.map((name) => <option key={name}>{name}</option>)}</select><CaretDown size={13} /></label>
          <label className="filter-select"><span>Min. liquidity</span><select value={minimumLiquidity} onChange={(event) => setMinimumLiquidity(event.target.value)}><option value="0">Any</option><option value="100000">$100K+</option><option value="1000000">$1M+</option><option value="10000000">$10M+</option><option value="100000000">$100M+</option></select><CaretDown size={13} /></label>
          <label className="filter-select"><span>Min. volume</span><select value={minimumVolume} onChange={(event) => setMinimumVolume(event.target.value)}><option value="0">Any</option><option value="100000">$100K+</option><option value="1000000">$1M+</option><option value="10000000">$10M+</option></select><CaretDown size={13} /></label>
        </form>
        <div className="explorer-summary">
          <span><Funnel size={14} /> {searchResults ? "Search results" : "Top pools"} · <strong>{filteredPools.length}</strong> shown</span>
          <button type="button" onClick={resetFilters}>Reset</button>
        </div>
        {searchStatus === "error" && <p className="inline-error">Pool search failed. The loaded top-pool list is still available.</p>}
        {searchStatus === "ready" && searchResults?.length === 0 && <EmptyState title="No matching Solana pools" description="Try a different token symbol or pool name." icon={MagnifyingGlass} />}
        {searchStatus === "loading" ? <EmptyState title="Searching live pools" description="Waiting for GeckoTerminal search results." /> : (
          <PoolTable pools={filteredPools} onOpenPool={onOpenPool} watchlist={watchlist} onToggleWatch={onToggleWatch} />
        )}
      </article>
      <div className="source-note"><Database size={13} /> Search uses GeckoTerminal's Solana pool search endpoint. Filters apply to the returned results.</div>
    </div>
  );
}

function TradeTable({ pool, compact = false }) {
  const [trades, setTrades] = useState([]);
  const [status, setStatus] = useState("loading");
  const [largeOnly, setLargeOnly] = useState(false);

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
  }, [pool?.address]);

  const visibleTrades = useMemo(
    () => trades.filter((trade) => !largeOnly || (trade.volumeUsd || 0) >= 10_000),
    [trades, largeOnly]
  );

  if (status === "loading") return <EmptyState title="Loading pool trades" description="Fetching recent trade records from GeckoTerminal." />;
  if (status === "error") return <EmptyState title="Trade data unavailable" description="The provider did not return trades for this pool." />;
  if (!trades.length) return <EmptyState title="No recent trades returned" description="There are no trade records in the provider response for this pool." />;

  return (
    <div className="trade-table-wrap">
      {!compact && (
        <div className="trade-table-toolbar">
          <span>{trades.length} recent trades returned</span>
          <label className="trade-filter"><input type="checkbox" checked={largeOnly} onChange={(event) => setLargeOnly(event.target.checked)} /> Trades of $10K or more</label>
        </div>
      )}
      <div className="trade-table">
        <div className="trade-table-head"><span>Time</span><span>Side</span><span>Volume (USD)</span><span>Wallet</span><span>Transaction</span></div>
        {visibleTrades.map((trade) => (
          <div className="trade-table-row" key={trade.id}>
            <span className="muted-cell">{trade.time}</span>
            <span className={"trade-side " + (trade.side === "buy" ? "positive" : "negative")}>{trade.side}</span>
            <strong>{formatUsd(trade.volumeUsd)}</strong>
            <span className="sender-cell" title={trade.wallet}>{trade.wallet ? trade.wallet.slice(0, 5) + "…" + trade.wallet.slice(-5) : "—"}</span>
            {trade.txHash ? <a href={"https://solscan.io/tx/" + trade.txHash} target="_blank" rel="noreferrer">View transaction ↗</a> : <span>—</span>}
          </div>
        ))}
        {!visibleTrades.length && <EmptyState title="No trades match this filter" description="Turn off the large-trade filter to see the full returned list." />}
      </div>
    </div>
  );
}

function PoolDetailPage({ pool, onBack, watchlist, onToggleWatch }) {
  const [activeTab, setActiveTab] = useState("Overview");
  const [chartMetric, setChartMetric] = useState("Price");
  const [chartPeriod, setChartPeriod] = useState("24H");
  const [detail, setDetail] = useState(pool);
  const [candles, setCandles] = useState([]);
  const [chartStatus, setChartStatus] = useState("loading");
  const [detailStatus, setDetailStatus] = useState("loading");
  const isSaved = watchlist.includes(pool.address);

  useEffect(() => {
    const controller = new AbortController();
    setDetailStatus("loading");
    fetchSolanaPoolDetails(pool.address, { signal: controller.signal })
      .then((result) => {
        setDetail(result);
        setDetailStatus("ready");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setDetailStatus("error");
      });
    return () => controller.abort();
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
  }, [pool.address, chartPeriod]);

  const chartData = useMemo(() => candles.filter((candle) =>
    chartMetric === "Price" ? candle.close !== null : candle.volumeUsd !== null
  ), [candles, chartMetric]);

  return (
    <div className="page-content pool-detail-page">
      <div className="pool-detail-heading">
        <div className="pool-detail-title">
          <button className="back-button" type="button" onClick={onBack} aria-label="Back to pool explorer"><ArrowLeft size={18} /></button>
          <PairAvatar pair={detail.pair} />
          <div><h2>{detail.pair}</h2><span className="detail-dex"><i />{detail.dex} · Solana</span></div>
          <button className={"star-button " + (isSaved ? "is-saved" : "")} type="button" onClick={() => onToggleWatch(pool.address)} aria-label={isSaved ? "Remove from watchlist" : "Add to watchlist"}><Star size={18} weight={isSaved ? "fill" : "regular"} /></button>
        </div>
        <div className="pool-price-block"><span>Base token price</span><strong>{formatPrice(detail.priceUsd)}</strong><ChangePill value={detail.priceChange24h} /></div>
        <div className="detail-actions">
          <button className={"outline-button " + (isSaved ? "saved-button" : "")} type="button" onClick={() => onToggleWatch(pool.address)}>{isSaved ? <Check size={15} /> : <Star size={15} />} {isSaved ? "Saved" : "Save pool"}</button>
          <button className="outline-button" type="button" onClick={() => navigator.clipboard?.writeText(window.location.href)}><ShareNetwork size={15} /> Copy page link</button>
        </div>
      </div>

      <nav className="detail-tabs" aria-label="Pool detail sections">
        {["Overview", "Trades"].map((tab) => (
          <button key={tab} className={activeTab === tab ? "active" : ""} type="button" onClick={() => setActiveTab(tab)}>{tab}</button>
        ))}
      </nav>

      {activeTab === "Overview" ? (
        <div className="detail-content-grid">
          <article className="dashboard-panel detail-chart-panel">
            <div className="detail-chart-toolbar">
              <div><h3>{chartMetric === "Price" ? "Historical price" : "Historical trading volume"}</h3><p>OHLCV history returned by GeckoTerminal · USD</p></div>
              <div className="chart-control-group">
                <div className="segmented-control">
                  {["Price", "Volume"].map((metric) => <button key={metric} className={chartMetric === metric ? "active" : ""} type="button" onClick={() => setChartMetric(metric)}>{metric}</button>)}
                </div>
                <div className="segmented-control compact-segments">
                  {["24H", "7D", "30D"].map((period) => <button key={period} className={chartPeriod === period ? "active" : ""} type="button" onClick={() => setChartPeriod(period)}>{period}</button>)}
                </div>
              </div>
            </div>
            <div className="chart-area detail-chart live-detail-chart">
              {chartStatus === "loading" ? <EmptyState title="Loading historical data" description="Fetching real OHLCV candles." /> :
                chartStatus === "error" ? <EmptyState title="Historical data unavailable" description="The provider could not return OHLCV data for this pool." /> :
                  chartStatus === "empty" ? <EmptyState title="No candles returned" description="This pool has no historical candles for the selected period." /> :
                    <ResponsiveContainer width="100%" height="100%">
                      {chartMetric === "Price" ? (
                        <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                          <defs><linearGradient id="poolPriceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a855f7" stopOpacity={0.34} /><stop offset="100%" stopColor="#a855f7" stopOpacity={0.02} /></linearGradient></defs>
                          <CartesianGrid stroke="#252744" strokeDasharray="3 4" vertical={false} />
                          <XAxis dataKey="time" tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={28} />
                          <YAxis tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatPrice} width={78} domain={["auto", "auto"]} />
                          <Tooltip content={<ChartTooltip valueType="price" />} />
                          <Area type="monotone" dataKey="close" name="Close" stroke="#bd83ff" strokeWidth={2} fill="url(#poolPriceFill)" dot={false} />
                        </AreaChart>
                      ) : (
                        <BarChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 4 }}>
                          <CartesianGrid stroke="#252744" strokeDasharray="3 4" vertical={false} />
                          <XAxis dataKey="time" tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} minTickGap={28} />
                          <YAxis tick={{ fill: "#8990ac", fontSize: 9 }} tickLine={false} axisLine={false} tickFormatter={formatUsd} width={78} />
                          <Tooltip content={<ChartTooltip />} />
                          <Bar dataKey="volumeUsd" name="Volume" fill="#27c9b4" radius={[3, 3, 0, 0]} />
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
              {detailStatus === "error" && <p className="inline-error">Pool details could not be refreshed. Showing the pool data from the explorer result.</p>}
            </article>
          </div>
        </div>
      ) : (
        <article className="dashboard-panel tab-content-panel">
          <PanelHeading title="Recent trades" subtitle={detail.pair + " · provider-reported trades from the past 24 hours"} />
          <TradeTable pool={detail} />
        </article>
      )}
      <div className="source-note"><Database size={13} /> Historical price and volume are provider OHLCV data. Historical TVL is not supplied by this chart endpoint.</div>
    </div>
  );
}

function DexOverviewPage({ pools }) {
  const dexSummary = useMemo(() => getDexSummary(pools), [pools]);
  const totalLiquidity = dexSummary.reduce((sum, dex) => sum + dex.liquidityUsd, 0);
  const totalVolume = dexSummary.reduce((sum, dex) => sum + dex.volumeUsd, 0);

  if (!pools.length) {
    return <div className="page-content"><article className="dashboard-panel"><EmptyState title="DEX breakdown unavailable" description="The breakdown will appear when live pool data is available." /></article></div>;
  }

  return (
    <div className="page-content">
      <section className="metric-grid">
        <MetricCard icon={Waves} label="Loaded pool liquidity" value={formatUsd(totalLiquidity)} note={pools.length + " pools"} />
        <MetricCard icon={ChartLineUp} label="Loaded 24H volume" value={formatUsd(totalVolume)} note="Rolling 24 hours" tone="violet" />
        <MetricCard icon={Database} label="DEXes represented" value={dexSummary.length.toString()} note="Current API page" tone="green" />
        <MetricCard icon={Funnel} label="Largest DEX by TVL" value={dexSummary[0]?.name || "—"} note={formatUsd(dexSummary[0]?.liquidityUsd)} tone="blue" />
      </section>
      <div className="radar-layout live-dex-layout">
        <article className="dashboard-panel dex-share-panel">
          <PanelHeading title="Liquidity share by DEX" subtitle="Share of liquidity across pools currently loaded" />
          <div className="live-dex-chart">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={dexSummary} dataKey="liquidityUsd" nameKey="name" innerRadius="58%" outerRadius="84%" paddingAngle={2} stroke="none">
                  {dexSummary.map((dex, index) => <Cell key={dex.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(value) => formatUsd(value)} />
              </PieChart>
            </ResponsiveContainer>
            <div className="live-dex-center"><strong>{formatUsd(totalLiquidity)}</strong><span>Loaded TVL</span></div>
          </div>
        </article>
        <article className="dashboard-panel dex-breakdown-panel">
          <PanelHeading title="DEX breakdown" subtitle="Actual provider values grouped by DEX" />
          <div className="dex-summary-grid">
            {dexSummary.map((dex, index) => (
              <div className="dex-summary-row" key={dex.name}>
                <span className="dex-summary-name"><i style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />{dex.name}</span>
                <span className="dex-summary-track"><i style={{ width: dex.share + "%", background: CHART_COLORS[index % CHART_COLORS.length] }} /></span>
                <strong>{formatUsd(dex.liquidityUsd)}</strong>
                <small>{dex.share.toFixed(1)}% · {dex.poolCount} pools · {formatUsd(dex.volumeUsd)} volume</small>
              </div>
            ))}
          </div>
        </article>
      </div>
      <div className="source-note"><Database size={13} /> DEX totals cover only the current top-pools API response, not all pools on Solana.</div>
    </div>
  );
}

function TradeActivityPage({ pools }) {
  const [selectedAddress, setSelectedAddress] = useState("");
  const selectedPool = pools.find((pool) => pool.address === selectedAddress) || null;

  useEffect(() => {
    if (!selectedAddress && pools.length) setSelectedAddress(pools[0].address);
    if (selectedAddress && !pools.some((pool) => pool.address === selectedAddress)) {
      setSelectedAddress(pools[0]?.address || "");
    }
  }, [pools, selectedAddress]);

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

function MarketSignalsPage({ pools }) {
  const signals = useMemo(() => {
    const results = [];
    pools.forEach((pool) => {
      const change = pool.priceChange24h;
      const volumeRatio = pool.liquidityUsd > 0 ? pool.volumeUsd / pool.liquidityUsd : null;
      if (change !== null && Math.abs(change) >= 10) {
        results.push({
          id: pool.address + "-price",
          pool,
          title: "Large 24H price movement",
          detail: "Base-token price changed " + formatPercent(change) + " over 24 hours.",
          rule: "Absolute 24H price change ≥ 10%"
        });
      }
      if (volumeRatio !== null && volumeRatio >= 0.5) {
        results.push({
          id: pool.address + "-volume",
          pool,
          title: "High trading volume relative to TVL",
          detail: "24H volume is " + volumeRatio.toFixed(2) + "× the reported pool liquidity.",
          rule: "24H volume / TVL ≥ 0.50×"
        });
      }
      if (pool.netBuyVolumeUsd !== null && Math.abs(pool.netBuyVolumeUsd) >= 250_000) {
        results.push({
          id: pool.address + "-net-buy",
          pool,
          title: pool.netBuyVolumeUsd >= 0 ? "Strong net buy volume" : "Strong net sell volume",
          detail: formatUsd(Math.abs(pool.netBuyVolumeUsd)) + " net " + (pool.netBuyVolumeUsd >= 0 ? "buy" : "sell") + " volume reported over 24 hours.",
          rule: "Absolute 24H net buy volume ≥ $250K"
        });
      }
    });
    return results.sort((a, b) => (b.pool.volumeUsd || 0) - (a.pool.volumeUsd || 0));
  }, [pools]);

  return (
    <div className="page-content">
      <article className="dashboard-panel signals-panel">
        <PanelHeading title="Current market signals" subtitle="Signals are calculated from the latest loaded pool metrics; they are not security or exploit detections." />
        {!pools.length ? (
          <EmptyState title="No live data to evaluate" description="Signals will appear only after the provider returns pool metrics." />
        ) : !signals.length ? (
          <EmptyState title="No signals matched the current rules" description="The loaded pools did not cross any of the thresholds listed below." icon={Check} />
        ) : (
          <div className="signal-list">
            {signals.map((signal) => (
              <div className="signal-row" key={signal.id}>
                <span className="signal-mark"><WarningCircle size={17} /></span>
                <span className="signal-copy"><strong>{signal.title}</strong><small>{signal.pool.pair} · {signal.pool.dex}</small><span>{signal.detail}</span></span>
                <button className="text-action" type="button" onClick={() => window.dispatchEvent(new CustomEvent("pooltrace:open-pool", { detail: signal.pool }))}>View pool <ArrowRight size={14} /></button>
              </div>
            ))}
          </div>
        )}
      </article>
      <article className="dashboard-panel signal-rules-panel">
        <PanelHeading title="Signal rules" subtitle="These are transparent thresholds, not an opaque risk score." />
        <ul className="signal-rules">
          <li>Absolute 24H price change of at least 10%.</li>
          <li>24H trading volume divided by reported TVL of at least 0.50×.</li>
          <li>Absolute 24H net buy volume of at least $250,000, when the provider supplies that field.</li>
        </ul>
      </article>
    </div>
  );
}

function WatchlistPage({ watchlist, onToggleWatch, onOpenPool }) {
  const [savedPools, setSavedPools] = useState([]);
  const [status, setStatus] = useState("loading");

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
        setStatus(result.pools.length ? "ready" : "empty");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setStatus("error");
      });
    return () => controller.abort();
  }, [watchlist.join(",")]);

  return (
    <div className="page-content">
      <article className="dashboard-panel watchlist-panel">
        <PanelHeading title="Saved pools" subtitle={watchlist.length + " saved pool addresses"} />
        {!watchlist.length ? <EmptyState title="Your watchlist is empty" description="Save pools from Pool Explorer using the star icon." icon={BookmarkSimple} /> :
          status === "loading" ? <EmptyState title="Refreshing saved pools" description="Fetching current pool values from GeckoTerminal." /> :
            status === "error" ? <EmptyState title="Could not refresh your watchlist" description="Your saved pool addresses are still stored in this browser. Try again later." /> :
              <PoolTable pools={savedPools} onOpenPool={onOpenPool} watchlist={watchlist} onToggleWatch={onToggleWatch} />}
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
        <PanelHeading title="Data provider" subtitle="Source and scope of the current workspace." />
        <div className="detail-stat-list">
          <div><span>Provider</span><strong>GeckoTerminal API v2</strong></div>
          <div><span>Network</span><strong>Solana</strong></div>
          <div><span>Pool list</span><strong>Top pools by 24H volume</strong></div>
          <div><span>Last successful refresh</span><strong>{fetchedAt ? new Date(fetchedAt).toLocaleString() : "Not yet available"}</strong></div>
          <div><span>Saved pools</span><strong>{watchlistCount}</strong></div>
          <div><span>Public API limit</span><strong>Approximately 10 requests/minute</strong></div>
        </div>
        <p className="settings-footnote">Pool and trade data are supplied by GeckoTerminal. PoolTrace does not currently provide on-chain LP add/remove event indexing or historical TVL snapshots.</p>
        <a className="text-action settings-doc-link" href="https://api.geckoterminal.com/docs/index.html" target="_blank" rel="noreferrer">GeckoTerminal API documentation ↗</a>
      </article>
      <article className="dashboard-panel settings-panel">
        <PanelHeading title="Watchlist management" subtitle="Remove all saved pool addresses from this browser." />
        <div className="settings-danger-row">
          <span><strong>Clear watchlist</strong><small>This only removes saved addresses from this browser. It does not affect pools or wallets on-chain.</small></span>
          <button className="outline-button danger-button" type="button" onClick={onClearWatchlist} disabled={!watchlistCount}>Clear saved pools</button>
        </div>
      </article>
    </div>
  );
}

export default function Dashboard() {
  const [activePage, setActivePage] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedPool, setSelectedPool] = useState(null);
  const [watchlist, setWatchlist] = useState(() => readStoredValue("pooltrace.watchlist", []));
  const [autoRefresh, setAutoRefresh] = useState(() => readStoredValue("pooltrace.autoRefresh", true));
  const [pools, setPools] = useState([]);
  const [dataStatus, setDataStatus] = useState("loading");
  const [fetchedAt, setFetchedAt] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    window.localStorage.setItem("pooltrace.watchlist", JSON.stringify(watchlist));
  }, [watchlist]);

  useEffect(() => {
    window.localStorage.setItem("pooltrace.autoRefresh", JSON.stringify(autoRefresh));
  }, [autoRefresh]);

  useEffect(() => {
    const controller = new AbortController();
    setDataStatus((current) => pools.length ? "ready" : "loading");
    fetchSolanaPools({ signal: controller.signal })
      .then((result) => {
        setPools(result.pools);
        setFetchedAt(result.fetchedAt);
        setDataStatus("ready");
      })
      .catch((error) => {
        if (error.name !== "AbortError") setDataStatus("error");
      });
    return () => controller.abort();
  }, [refreshKey]);

  useEffect(() => {
    if (!autoRefresh) return undefined;
    const timer = window.setInterval(() => setRefreshKey((key) => key + 1), 60_000);
    return () => window.clearInterval(timer);
  }, [autoRefresh]);

  useEffect(() => {
    const handleOpenPool = (event) => {
      setSelectedPool(event.detail);
      setActivePage("pool-detail");
      setMobileNavOpen(false);
    };
    window.addEventListener("pooltrace:open-pool", handleOpenPool);
    return () => window.removeEventListener("pooltrace:open-pool", handleOpenPool);
  }, []);

  const title = activePage === "pool-detail" ? "Pool Detail" : PAGE_COPY[activePage][0];
  const subtitle = activePage === "pool-detail" ? "Live pool metrics and provider OHLCV history" : PAGE_COPY[activePage][1];
  const activeNav = activePage === "pool-detail" ? "explorer" : activePage;

  const navigateTo = (page) => {
    setActivePage(page);
    setMobileNavOpen(false);
  };

  const openPool = (pool) => {
    setSelectedPool(pool);
    setActivePage("pool-detail");
    setMobileNavOpen(false);
  };

  const toggleWatch = (address) => {
    setWatchlist((current) => current.includes(address)
      ? current.filter((item) => item !== address)
      : [...current, address]);
  };

  const refreshPools = () => setRefreshKey((key) => key + 1);

  return (
    <div className="dashboard-shell">
      {mobileNavOpen && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={"dashboard-sidebar " + (mobileNavOpen ? "sidebar-open" : "")}>
        <button className="dashboard-brand" type="button" onClick={() => window.location.assign("/")}>
          <WaveLogo className="dashboard-wave-logo" />
          <span>PoolTrace</span>
        </button>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <button key={item.id} type="button" className={"sidebar-link " + (activeNav === item.id ? "active" : "")} onClick={() => navigateTo(item.id)}>
                <Icon size={18} weight={activeNav === item.id ? "fill" : "regular"} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-network"><span className="network-status-dot" /><span><strong>{dataStatus === "ready" ? "LIVE DATA" : dataStatus === "error" ? "DATA OFFLINE" : "CONNECTING"}</strong><small>GeckoTerminal · Solana</small></span></div>
          <button className="sidebar-back-link" type="button" onClick={() => window.location.assign("/")}>Back to landing page <ArrowRight size={14} /></button>
        </div>
      </aside>

      <main className="dashboard-main">
        <header className="workspace-header">
          <div className="workspace-heading-wrap">
            <button className="mobile-sidebar-toggle" type="button" aria-label="Open workspace navigation" onClick={() => setMobileNavOpen(true)}><List size={21} /></button>
            <div className="workspace-heading"><h1>{title}</h1><p>{subtitle}</p></div>
          </div>
          <div className="workspace-controls">
            <div className="chain-select"><MiniSolanaMark className="chain-solana-mark" />Solana</div>
            <button className="header-refresh" type="button" onClick={refreshPools} aria-label="Refresh live pool data"><ArrowClockwise size={16} /> Refresh</button>
          </div>
        </header>

        {activePage === "overview" && <OverviewPage pools={pools} status={dataStatus} fetchedAt={fetchedAt} onRefresh={refreshPools} onOpenPool={openPool} />}
        {activePage === "explorer" && <PoolExplorerPage pools={pools} watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} />}
        {activePage === "pool-detail" && selectedPool && <PoolDetailPage pool={selectedPool} onBack={() => navigateTo("explorer")} watchlist={watchlist} onToggleWatch={toggleWatch} />}
        {activePage === "radar" && <DexOverviewPage pools={pools} />}
        {activePage === "trades" && <TradeActivityPage pools={pools} />}
        {activePage === "watchtower" && <MarketSignalsPage pools={pools} />}
        {activePage === "watchlist" && <WatchlistPage watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} />}
        {activePage === "settings" && <SettingsPage autoRefresh={autoRefresh} onToggleAutoRefresh={() => setAutoRefresh((value) => !value)} watchlistCount={watchlist.length} onClearWatchlist={() => setWatchlist([])} fetchedAt={fetchedAt} />}
      </main>
    </div>
  );
}
