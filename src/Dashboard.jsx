import React, { useEffect, useMemo, useState } from "react";
import { fetchSolanaPools } from "./services/geckoTerminal.js";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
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
  ShareNetwork,
  ShieldCheck,
  Sparkle,
  Star,
  Waves,
  WarningCircle,
  X
} from "@phosphor-icons/react";
import { ReactFlow, Background, Controls, Handle, Position } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import "./dashboard.css";
import { WaveLogo, MiniSolanaMark } from "./BrandMark.jsx";

const POOLS = [
  { pair: "SOL/USDC", dex: "Meteora", liquidity: "$421.3M", volume: "$1.98B", flow: "+$18.4M", age: "1.2y", risk: "Low", price: "$182.42", change: "+4.8%", token: "SOL" },
  { pair: "WIF/SOL", dex: "Raydium", liquidity: "$83.7M", volume: "$542.1M", flow: "+$7.21M", age: "196d", risk: "Low", price: "$3.27", change: "+8.7%", token: "WIF" },
  { pair: "BONK/SOL", dex: "PumpSwap", liquidity: "$62.4M", volume: "$391.7M", flow: "-$5.96M", age: "98d", risk: "Medium", price: "$0.000024", change: "-2.4%", token: "BONK" },
  { pair: "POPCAT/SOL", dex: "Meteora", liquidity: "$48.9M", volume: "$268.4M", flow: "+$4.29M", age: "143d", risk: "Low", price: "$0.62", change: "+5.1%", token: "POPCAT" },
  { pair: "JUP/SOL", dex: "Orca", liquidity: "$47.5M", volume: "$212.6M", flow: "+$3.18M", age: "2.1y", risk: "Low", price: "$0.91", change: "+2.2%", token: "JUP" },
  { pair: "PYTH/SOL", dex: "Orca", liquidity: "$39.8M", volume: "$184.2M", flow: "-$2.12M", age: "1.4y", risk: "Medium", price: "$0.31", change: "-1.8%", token: "PYTH" },
  { pair: "JTO/SOL", dex: "Raydium", liquidity: "$36.2M", volume: "$155.8M", flow: "+$2.84M", age: "1.1y", risk: "Medium", price: "$2.48", change: "+3.6%", token: "JTO" }
];

const TREND_DATA = [
  { time: "00:00", tvl: 1.19, flow: 8 },
  { time: "02:00", tvl: 1.21, flow: 14 },
  { time: "04:00", tvl: 1.20, flow: -4 },
  { time: "06:00", tvl: 1.25, flow: 18 },
  { time: "08:00", tvl: 1.28, flow: 21 },
  { time: "10:00", tvl: 1.27, flow: -7 },
  { time: "12:00", tvl: 1.32, flow: 27 },
  { time: "14:00", tvl: 1.35, flow: 34 },
  { time: "16:00", tvl: 1.33, flow: -5 },
  { time: "18:00", tvl: 1.37, flow: 41 },
  { time: "20:00", tvl: 1.39, flow: -3 },
  { time: "22:00", tvl: 1.42, flow: 52 }
];
const PERIOD_TREND_DATA = {
  "24H": TREND_DATA,
  "7D": TREND_DATA.map((point, index) => ({
    ...point,
    time: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index % 7],
    tvl: Number((point.tvl + [0, .02, .01, .04, .03, .06, .08, .07, .1, .12, .13, .16][index]).toFixed(2))
  })),
  "30D": TREND_DATA.map((point, index) => ({
    ...point,
    time: "Day " + (index * 2 + 1),
    tvl: Number((point.tvl + [0, .04, .03, .07, .08, .09, .12, .14, .16, .18, .2, .22][index]).toFixed(2))
  }))
};


const PRICE_DATA = [
  { time: "00:00", open: 2.82, high: 2.90, low: 2.78, close: 2.88, price: 2.88, liquidity: 54, volume: 18 },
  { time: "02:00", open: 2.88, high: 2.96, low: 2.84, close: 2.91, price: 2.91, liquidity: 56, volume: 24 },
  { time: "04:00", open: 2.91, high: 2.94, low: 2.85, close: 2.88, price: 2.88, liquidity: 55, volume: 17 },
  { time: "06:00", open: 2.88, high: 3.04, low: 2.86, close: 3.02, price: 3.02, liquidity: 59, volume: 31 },
  { time: "08:00", open: 3.02, high: 3.15, low: 2.98, close: 3.12, price: 3.12, liquidity: 61, volume: 29 },
  { time: "10:00", open: 3.12, high: 3.16, low: 3.04, close: 3.08, price: 3.08, liquidity: 60, volume: 23 },
  { time: "12:00", open: 3.08, high: 3.22, low: 3.06, close: 3.19, price: 3.19, liquidity: 65, volume: 35 },
  { time: "14:00", open: 3.19, high: 3.29, low: 3.15, close: 3.25, price: 3.25, liquidity: 68, volume: 39 },
  { time: "16:00", open: 3.25, high: 3.27, low: 3.16, close: 3.21, price: 3.21, liquidity: 67, volume: 27 },
  { time: "18:00", open: 3.21, high: 3.36, low: 3.18, close: 3.33, price: 3.33, liquidity: 71, volume: 42 },
  { time: "20:00", open: 3.33, high: 3.43, low: 3.28, close: 3.39, price: 3.39, liquidity: 74, volume: 46 },
  { time: "22:00", open: 3.39, high: 3.42, low: 3.24, close: 3.27, price: 3.27, liquidity: 76, volume: 38 }
];

const MOVEMENTS = [
  { pair: "WIF / SOL", dex: "Meteora", amount: "+$12.4M", positive: true, tone: "violet" },
  { pair: "BONK / SOL", dex: "Raydium", amount: "+$8.91M", positive: true, tone: "orange" },
  { pair: "POPCAT / SOL", dex: "PumpSwap", amount: "-$6.27M", positive: false, tone: "pink" },
  { pair: "JUP / SOL", dex: "Orca", amount: "+$4.83M", positive: true, tone: "blue" },
  { pair: "PYTH / SOL", dex: "Meteora", amount: "-$3.12M", positive: false, tone: "green" }
];

const EVENTS = [
  { time: "2m ago", pair: "WIF / SOL", dex: "Meteora", type: "Add Liquidity", amount: "+$1,240,000", sender: "4FzY...kP3w", positive: true },
  { time: "7m ago", pair: "BONK / SOL", dex: "Raydium", type: "Remove Liquidity", amount: "-$650,000", sender: "9Trm...vQ2d", positive: false },
  { time: "11m ago", pair: "POPCAT / SOL", dex: "PumpSwap", type: "Add Liquidity", amount: "+$420,000", sender: "8yKc...28mT", positive: true },
  { time: "18m ago", pair: "JUP / SOL", dex: "Orca", type: "Remove Liquidity", amount: "-$1,120,000", sender: "6NtW...pL8q", positive: false },
  { time: "26m ago", pair: "PYTH / SOL", dex: "Meteora", type: "Add Liquidity", amount: "+$760,000", sender: "3HV...dF7n", positive: true }
];

const ALERTS = [
  { title: "Large LP removal", pair: "JTO / SOL", detail: "$12.4M removed · 11.8% of pool TVL", severity: "High", time: "5m ago" },
  { title: "Abnormal inflow", pair: "MEME / SOL", detail: "$9.7M added · 63.4% above baseline", severity: "Medium", time: "14m ago" },
  { title: "Liquidity concentration", pair: "WIF / SOL", detail: "Top 3 LPs now hold 42% of liquidity", severity: "Medium", time: "28m ago" }
];

const DEX_DATA = [
  { name: "Meteora", share: 38.7, value: "$549.5M", color: "#35d5c4" },
  { name: "Raydium", share: 24.1, value: "$342.2M", color: "#8b5cf6" },
  { name: "Orca", share: 14.2, value: "$201.6M", color: "#22b8f0" },
  { name: "PumpSwap", share: 12.6, value: "$178.9M", color: "#a855f7" },
  { name: "Others", share: 10.4, value: "$147.7M", color: "#59647e" }
];

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: House },
  { id: "explorer", label: "Pool Explorer", icon: MagnifyingGlass },
  { id: "radar", label: "Liquidity Radar", icon: Waves },
  { id: "events", label: "Event Intelligence", icon: ChartLineUp },
  { id: "watchtower", label: "Watchtower", icon: BellRinging },
  { id: "watchlist", label: "Watchlist", icon: BookmarkSimple },
  { id: "settings", label: "Settings", icon: GearSix }
];

const PAGE_COPY = {
  overview: ["Overview", "Solana liquidity overview"],
  explorer: ["Pool Explorer", "Discover and analyze Solana liquidity pools"],
  radar: ["Liquidity Radar", "Visualize liquidity flows and pool relationships across Solana DEXes"],
  events: ["Event Intelligence", "Track liquidity adds/removals and detect unusual activity"],
  watchtower: ["Watchtower", "Monitor significant liquidity changes and risk signals"],
  watchlist: ["Watchlist", "Keep your most important Solana pools close"],
  settings: ["Settings", "Manage your PoolTrace workspace preferences"]
};

const networkNodes = [
  { id: "sol", type: "radarNode", position: { x: 290, y: 176 }, data: { label: "SOL", detail: "Network hub", kind: "sol" } },
  { id: "meteora", type: "radarNode", position: { x: 492, y: 62 }, data: { label: "Meteora", detail: "38.7% · $549.5M", kind: "meteora" } },
  { id: "raydium", type: "radarNode", position: { x: 48, y: 62 }, data: { label: "Raydium", detail: "24.1% · $342.2M", kind: "raydium" } },
  { id: "pumpswap", type: "radarNode", position: { x: 48, y: 310 }, data: { label: "PumpSwap", detail: "12.6% · $178.9M", kind: "pumpswap" } },
  { id: "orca", type: "radarNode", position: { x: 492, y: 310 }, data: { label: "Orca", detail: "14.2% · $201.6M", kind: "orca" } }
];

const networkEdges = [
  { id: "e1", source: "sol", target: "meteora", style: { stroke: "#a855f7", strokeWidth: 2.2 } },
  { id: "e2", source: "sol", target: "raydium", style: { stroke: "#8061ff", strokeWidth: 2.2 } },
  { id: "e3", source: "sol", target: "pumpswap", style: { stroke: "#14cfc1", strokeWidth: 2.2 } },
  { id: "e4", source: "sol", target: "orca", style: { stroke: "#14cfc1", strokeWidth: 2.2 } }
];

function RadarNode({ data }) {
  const isSol = data.kind === "sol";
  const symbol = {
    meteora: "M",
    raydium: "R",
    pumpswap: "P",
    orca: "O"
  }[data.kind] || data.label.slice(0, 1);

  return (
    <div className={"radar-graph-node node-" + data.kind}>
      <Handle type="target" position={Position.Top} />
      <span className="radar-node-symbol">
        {isSol ? <MiniSolanaMark className="radar-solana-mark" /> : <span>{symbol}</span>}
      </span>
      <span className="radar-node-copy">
        <strong>{data.label}</strong>
        <small>{data.detail}</small>
      </span>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}

const nodeTypes = { radarNode: RadarNode };

function PairAvatar({ pair }) {
  const [base = "S", quote = "S"] = pair.split("/");
  return (
    <span className="pair-avatar" aria-hidden="true">
      <span className={"token token-" + base.toLowerCase().replace(/[^a-z]/g, "")}>{base.slice(0, 1)}</span>
      <span className={"token token-" + quote.toLowerCase().replace(/[^a-z]/g, "")}>{quote.slice(0, 1)}</span>
    </span>
  );
}

function ChangePill({ value, positive = true }) {
  return (
    <span className={"change-pill " + (positive ? "is-positive" : "is-negative")}>
      {positive ? <ArrowUpRight size={13} weight="bold" /> : <ArrowDownRight size={13} weight="bold" />}
      {value}
    </span>
  );
}

function RiskPill({ risk }) {
  if (risk === "Unrated") return <span className="risk-pill risk-unrated">Not rated</span>;
  return <span className={"risk-pill risk-" + risk.toLowerCase()}><ShieldCheck size={13} weight="bold" />{risk}</span>;
}

function MetricCard({ icon: Icon, label, value, change, tone = "cyan" }) {
  return (
    <article className={"metric-card metric-" + tone}>
      <span className="metric-icon"><Icon size={22} weight="duotone" /></span>
      <div className="metric-copy">
        <span className="metric-label">{label}</span>
        <strong>{value}</strong>
      </div>
      <span className="metric-change">{change}</span>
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
      {action && <button className="text-action" type="button" onClick={onAction}>{action}<ArrowRight size={14} /></button>}
    </div>
  );
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <span>{label}</span>
      {payload.map((item) => (
        <strong key={item.dataKey} style={{ color: item.color || "#d8c2ff" }}>
          {item.name}: {item.dataKey === "tvl" ? "$" + item.value.toFixed(2) + "B" : item.value}
        </strong>
      ))}
    </div>
  );
}

function PoolTable({ pools, onOpenPool, compact = false, onToggleWatch, watchlist = [] }) {
  return (
    <div className="table-scroll">
      <div className={"pool-table " + (compact ? "pool-table-compact" : "") + (onToggleWatch ? " has-watch" : "")}>
        <div className="pool-table-head">
          <span>Pool</span><span>DEX</span><span>Liquidity (TVL)</span><span>24H Volume</span><span>Net Flow (24H)</span><span>Age</span><span>Risk</span>{onToggleWatch && <span aria-hidden="true" />}
        </div>
        {pools.map((pool) => (
          <div className="pool-table-row" key={pool.pair}>
            <button className="pool-cell pool-identity" type="button" onClick={() => onOpenPool(pool)}>
              <PairAvatar pair={pool.pair} />
              <span><strong>{pool.pair}</strong><small>{pool.dex} pool</small></span>
            </button>
            <span className="pool-cell dex-name">{pool.dex}</span>
            <span className="pool-cell">{pool.liquidity}</span>
            <span className="pool-cell">{pool.volume}</span>
            <span className={"pool-cell flow-value " + (pool.flow.startsWith("+") ? "positive" : "negative")}>{pool.flow}</span>
            <span className="pool-cell age-value">{pool.age}</span>
            <span className="pool-cell"><RiskPill risk={pool.risk} /></span>
            {onToggleWatch && (
              <button className={"row-watch " + (watchlist.includes(pool.pair) ? "is-saved" : "")} type="button" aria-label={(watchlist.includes(pool.pair) ? "Remove " : "Add ") + pool.pair + " to watchlist"} onClick={() => onToggleWatch(pool.pair)}>
                <Star size={15} weight={watchlist.includes(pool.pair) ? "fill" : "regular"} />
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function EventRows({ events = EVENTS }) {
  return (
    <div className="event-list">
      {events.map((event) => (
        <div className="event-row" key={event.time + event.pair}>
          <span className={"event-direction " + (event.positive ? "positive" : "negative")}>
            {event.positive ? <ArrowUpRight size={17} weight="bold" /> : <ArrowDownRight size={17} weight="bold" />}
          </span>
          <span className="event-amount">{event.amount}</span>
          <span className="event-description">{event.type} · {event.pair}</span>
          <span className="event-time">{event.time}</span>
        </div>
      ))}
    </div>
  );
}

function AlertRows({ alerts = ALERTS }) {
  return (
    <div className="alert-list">
      {alerts.map((alert) => (
        <div className="alert-row" key={alert.title + alert.pair}>
          <span className={"alert-symbol severity-" + alert.severity.toLowerCase()}>
            {alert.severity === "High" ? <WarningCircle size={19} weight="duotone" /> : <BellRinging size={18} weight="duotone" />}
          </span>
          <span className="alert-copy">
            <strong>{alert.title}</strong>
            <small>{alert.detail}</small>
          </span>
          <span className={"severity-pill severity-pill-" + alert.severity.toLowerCase()}>{alert.severity}</span>
          <small className="alert-time">{alert.time}</small>
        </div>
      ))}
    </div>
  );
}

function OverviewPage({ onOpenPool, period, pools, dataStatus, fetchedAt, onRetry }) {
  const totalLiquidity = pools.reduce((sum, pool) => sum + pool.liquidityUsd, 0);
  const totalVolume = pools.reduce((sum, pool) => sum + pool.volumeUsd, 0);
  const topMovers = [...pools].sort((a, b) => b.volumeUsd - a.volumeUsd).slice(0, 5);
  const updatedLabel = fetchedAt ? new Date(fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "Not yet updated";

  return (
    <div className="page-content overview-page">
      <div className="source-note" role="status">
        <Database size={13} /> Live Solana pool data · GeckoTerminal · Updated {updatedLabel}
        {dataStatus === "loading" && <span> · Refreshing…</span>}
        {dataStatus === "error" && <><span> · Live feed unavailable</span><button type="button" onClick={onRetry}>Retry</button></>}
      </div>
      <section className="metric-grid" aria-label="Live Solana pool metrics">
        <MetricCard icon={Waves} label="Liquidity in loaded pools" value={formatUsd(totalLiquidity)} change={pools.length + " pools"} tone="cyan" />
        <MetricCard icon={ChartLineUp} label="24H volume in loaded pools" value={formatUsd(totalVolume)} change="24H" tone="violet" />
        <MetricCard icon={ArrowUpRight} label="Pools with price data" value={pools.filter((pool) => pool.priceUsd > 0).length.toLocaleString()} change="Live feed" tone="green" />
        <MetricCard icon={Database} label="Pools loaded" value={pools.length.toLocaleString()} change="Solana" tone="blue" />
      </section>

      <section className="overview-top-grid">
        <article className="dashboard-panel chart-panel">
          <PanelHeading title="Highest-volume pools" subtitle="Live 24H volume · Solana" />
          {pools.length ? (
            <div className="chart-area" style={{ minHeight: 320 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topMovers} layout="vertical" margin={{ top: 8, right: 24, left: 16, bottom: 8 }}>
                  <CartesianGrid stroke="#252744" strokeDasharray="3 4" horizontal={false} />
                  <XAxis type="number" tick={{ fill: "#8990ac", fontSize: 10 }} tickFormatter={(value) => formatUsd(value)} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="pair" width={90} tick={{ fill: "#c9cce0", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(value) => formatUsd(value)} />
                  <Bar dataKey="volumeUsd" name="24H volume" fill="#a855f7" radius={[0, 5, 5, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-state"><Database size={24} /><strong>{dataStatus === "loading" ? "Loading live pools…" : "No live pool data yet"}</strong><span>{dataStatus === "error" ? "The provider could not be reached. Try again shortly." : "Pool data will appear here when the feed responds."}</span></div>
          )}
        </article>

        <article className="dashboard-panel movements-panel">
          <PanelHeading title="Top pools by volume" subtitle="Highest reported 24H trading volume" />
          <div className="movement-list">
            {topMovers.map((pool) => (
              <button className="movement-row" type="button" key={pool.address} onClick={() => onOpenPool(pool)}>
                <span className="movement-token tone-violet">{pool.token.slice(0, 1)}</span>
                <span className="movement-pair"><strong>{pool.pair}</strong><small>{pool.dex}</small></span>
                <strong className="movement-amount">{pool.volume}</strong>
              </button>
            ))}
            {!topMovers.length && <div className="empty-state"><span>Waiting for live pool data.</span></div>}
          </div>
        </article>
      </section>
      <div className="source-note"><Database size={13} /> Totals above represent only the pools returned by the current API page, not all Solana liquidity.</div>
    </div>
  );
}

function PoolExplorerPage({ onOpenPool, watchlist, onToggleWatch, pools, dataStatus }) {
  const [query, setQuery] = useState("");
  const [dex, setDex] = useState("All");
  const [minLiquidity, setMinLiquidity] = useState("0.1");
  const [volume, setVolume] = useState("All");
  const [age, setAge] = useState("All");
  const filteredPools = useMemo(() => pools.filter((pool) => {
    const matchesQuery = (pool.pair + " " + pool.dex + " " + (pool.address || "")).toLowerCase().includes(query.toLowerCase());
    const matchesDex = dex === "All" || pool.dex === dex;
    const numericLiquidity = Number(pool.liquidity.replace(/[$M]/g, ""));
    const matchesLiquidity = minLiquidity === "All" || numericLiquidity >= Number(minLiquidity);
    const matchesVolume = volume === "All" || (pool.volume.endsWith("B") ? Number(pool.volume.replace(/[$B]/g, "")) * 1000 : Number(pool.volume.replace(/[$M]/g, ""))) >= Number(volume);
    const matchesAge = age === "All" || (age === "1y+" ? pool.age.includes("y") : !pool.age.includes("y"));
    return matchesQuery && matchesDex && matchesLiquidity && matchesVolume && matchesAge;
  }), [pools, query, dex, minLiquidity, volume, age]);

  return (
    <div className="page-content">
      <section className="dashboard-panel explorer-panel">
        <div className="explorer-toolbar">
          <label className="search-field">
            <MagnifyingGlass size={18} />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search token, pool address, or symbol..." aria-label="Search pools" />
            {query && <button type="button" aria-label="Clear search" onClick={() => setQuery("")}><X size={15} /></button>}
          </label>
          <label className="filter-select"><span>DEX</span><select value={dex} onChange={(event) => setDex(event.target.value)}><option>All</option><option>Meteora</option><option>Raydium</option><option>Orca</option><option>PumpSwap</option></select><CaretDown size={13} /></label>
          <label className="filter-select"><span>Liquidity</span><select value={minLiquidity} onChange={(event) => setMinLiquidity(event.target.value)}><option value="All">All</option><option value="0.1">$100K+</option><option value="50">$50M+</option><option value="100">$100M+</option></select><CaretDown size={13} /></label>
          <label className="filter-select"><span>Volume</span><select value={volume} onChange={(event) => setVolume(event.target.value)}><option value="All">All</option><option value="200">$200M+</option><option value="500">$500M+</option></select><CaretDown size={13} /></label>
          <label className="filter-select"><span>Age</span><select value={age} onChange={(event) => setAge(event.target.value)}><option>All</option><option value="1y+">1 year+</option><option value="new">Under 1 year</option></select><CaretDown size={13} /></label>
        </div>
        <div className="explorer-summary">
          <span><Funnel size={14} /> Showing <strong>{filteredPools.length}</strong> pools</span>
          <button type="button" onClick={() => { setQuery(""); setDex("All"); setMinLiquidity("All"); setVolume("All"); setAge("All"); }}>Reset filters</button>
        </div>
        <PoolTable pools={filteredPools} onOpenPool={onOpenPool} watchlist={watchlist} onToggleWatch={onToggleWatch} />
        {filteredPools.length === 0 && <div className="empty-state"><MagnifyingGlass size={24} /><strong>No pools match these filters</strong><span>Try a different token, DEX, or liquidity threshold.</span></div>}
      </section>
      <div className="source-note"><Database size={13} /> Live pool data · GeckoTerminal {dataStatus === "loading" ? "· Refreshing…" : ""}</div>
    </div>
  );
}

function PriceLiquidityChart({ data, metric, period }) {
  const visibleData = period === "1H"
    ? data.slice(-4)
    : period === "4H"
      ? data.slice(-6)
      : data.map((point, index) => ({
          ...point,
          time: period === "7D"
            ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][index % 7]
            : period === "30D"
              ? "Day " + (index * 2 + 1)
              : point.time
        }));

  const width = 1000;
  const height = 380;
  const left = 70;
  const right = 930;
  const top = 24;
  const bottom = 314;
  const priceMin = 2.8;
  const priceMax = 3.6;
  const liquidityMin = 50;
  const liquidityMax = 90;
  const x = (index) => left + (visibleData.length <= 1 ? 0 : index / (visibleData.length - 1)) * (right - left);
  const priceY = (value) => bottom - ((value - priceMin) / (priceMax - priceMin)) * (bottom - top);
  const liquidityY = (value) => bottom - ((value - liquidityMin) / (liquidityMax - liquidityMin)) * (bottom - top);
  const liquidityPath = visibleData.map((point, index) => (index ? "L" : "M") + x(index) + " " + liquidityY(point.liquidity)).join(" ");
  const liquidityArea = liquidityPath + " L " + right + " " + bottom + " L " + left + " " + bottom + " Z";
  const volumeMax = Math.max(...visibleData.map((point) => point.volume), 1);
  const candleWidth = Math.max(12, Math.min(24, (right - left) / visibleData.length * .36));
  const priceTicks = [3.6, 3.4, 3.2, 3.0, 2.8];
  const liquidityTicks = [90, 80, 70, 60, 50];

  return (
    <svg className="candlestick-svg" viewBox={"0 0 " + width + " " + height} preserveAspectRatio="none" role="img" aria-label={metric + " chart for the selected liquidity pool"}>
      <defs>
        <linearGradient id="detailLiquidityFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#8b35ef" stopOpacity=".36" />
          <stop offset="100%" stopColor="#8b35ef" stopOpacity=".025" />
        </linearGradient>
        <linearGradient id="detailLiquidityLine" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#813cff" />
          <stop offset="100%" stopColor="#c14bff" />
        </linearGradient>
      </defs>

      {priceTicks.map((tick) => {
        const y = priceY(tick);
        return (
          <g key={"grid-" + tick}>
            <line x1={left} y1={y} x2={right} y2={y} className="candle-grid-line" />
            <text x={left - 13} y={y + 4} textAnchor="end" className="candle-axis-label">{"$" + tick.toFixed(2)}</text>
          </g>
        );
      })}

      {metric === "Price" && (
        <>
          <path d={liquidityArea} className="liquidity-area-fill" />
          <path d={liquidityPath} className="liquidity-area-line" />
          {visibleData.map((point, index) => {
            const candleX = x(index);
            const rising = point.close >= point.open;
            const color = rising ? "#20d8b0" : "#f05b78";
            const bodyTop = Math.min(priceY(point.open), priceY(point.close));
            const bodyHeight = Math.max(5, Math.abs(priceY(point.open) - priceY(point.close)));
            return (
              <g key={"candle-" + point.time}>
                <line x1={candleX} y1={priceY(point.high)} x2={candleX} y2={priceY(point.low)} stroke={color} strokeWidth="2.2" strokeLinecap="round" />
                <rect x={candleX - candleWidth / 2} y={bodyTop} width={candleWidth} height={bodyHeight} rx="2" fill={color} stroke={color} strokeWidth="1" className="candle-body" />
                <circle cx={candleX} cy={priceY(point.close)} r="2.5" fill={color} opacity=".85" />
              </g>
            );
          })}
        </>
      )}

      {metric === "Liquidity" && (
        <>
          <path d={liquidityArea} className="liquidity-area-fill" />
          <path d={liquidityPath} className="liquidity-area-line" />
        </>
      )}

      {metric === "Volume" && visibleData.map((point, index) => {
        const barHeight = (point.volume / volumeMax) * (bottom - top) * .72;
        return <rect key={"volume-" + point.time} x={x(index) - candleWidth / 2} y={bottom - barHeight} width={candleWidth} height={barHeight} rx="3" className="detail-volume-bar" />;
      })}

      {metric === "Price" && liquidityTicks.map((tick) => (
        <text key={"liquidity-" + tick} x={right + 14} y={liquidityY(tick) + 4} textAnchor="start" className="candle-axis-label">{tick + "M"}</text>
      ))}

      {visibleData.map((point, index) => (
        index % 2 === 0 || index === visibleData.length - 1
          ? <text key={"time-" + point.time + "-" + index} x={x(index)} y={height - 17} textAnchor="middle" className="candle-time-label">{point.time}</text>
          : null
      ))}
    </svg>
  );
}

function PoolDetailPage({ pool, onBack, watchlist, onToggleWatch }) {
  const [activeTab, setActiveTab] = useState("Overview");
  const [chartMetric, setChartMetric] = useState("Price");
  const [chartPeriod, setChartPeriod] = useState("1D");
  const isSaved = watchlist.includes(pool.pair);
  const metricKey = chartMetric === "Price" ? "price" : chartMetric === "Liquidity" ? "liquidity" : "volume";

  return (
    <div className="page-content pool-detail-page">
      <div className="pool-detail-heading">
        <div className="pool-detail-title">
          <button className="back-button" type="button" onClick={onBack} aria-label="Back to pool explorer"><ArrowLeft size={18} /></button>
          <PairAvatar pair={pool.pair} />
          <div><h2>{pool.pair}</h2><span className="detail-dex"><i />{pool.dex} · Solana</span></div>
          <button className={"star-button " + (isSaved ? "is-saved" : "")} type="button" onClick={() => onToggleWatch(pool.pair)} aria-label={isSaved ? "Remove from watchlist" : "Add to watchlist"}><Star size={18} weight={isSaved ? "fill" : "regular"} /></button>
        </div>
        <div className="pool-price-block"><span>Price</span><strong>{pool.price}</strong><ChangePill value={pool.change + " (24H)"} positive={!pool.change.startsWith("-")} /></div>
        <div className="detail-actions">
          <button className={"outline-button " + (isSaved ? "saved-button" : "")} type="button" onClick={() => onToggleWatch(pool.pair)}>{isSaved ? <Check size={15} /> : <Star size={15} />} {isSaved ? "In Watchlist" : "Add to Watchlist"}</button>
          <button className="outline-button" type="button" onClick={() => navigator.clipboard?.writeText(window.location.href)}><ShareNetwork size={15} /> Share</button>
        </div>
      </div>

      <nav className="detail-tabs" aria-label="Pool detail sections">
        {["Overview", "Liquidity Events", "Trades", "Holders", "Analysis"].map((tab) => (
          <button key={tab} className={activeTab === tab ? "active" : ""} type="button" onClick={() => setActiveTab(tab)}>{tab}</button>
        ))}
      </nav>

      {activeTab === "Overview" ? (
        <div className="detail-content-grid">
          <article className="dashboard-panel detail-chart-panel">
            <div className="detail-chart-toolbar">
              <div><h3>Price & Liquidity</h3><p>Pool price candles with liquidity depth · preview data</p></div>
              <div className="chart-control-group">
                <div className="segmented-control">
                  {["Price", "Liquidity", "Volume"].map((metric) => <button key={metric} className={chartMetric === metric ? "active" : ""} type="button" onClick={() => setChartMetric(metric)}>{metric}</button>)}
                </div>
                <div className="segmented-control compact-segments">
                  {["1H", "4H", "1D", "7D", "30D"].map((period) => <button key={period} className={chartPeriod === period ? "active" : ""} type="button" onClick={() => setChartPeriod(period)}>{period}</button>)}
                </div>
              </div>
            </div>
            <div className="chart-area detail-chart">
              <PriceLiquidityChart data={PRICE_DATA} metric={chartMetric} period={chartPeriod} />
            </div>
          </article>
          <div className="detail-side-stack">
            <article className="dashboard-panel detail-stats-panel">
              <PanelHeading title="Pool statistics" />
              <div className="detail-stat-list">
                <div><span>Liquidity (TVL)</span><strong>{pool.liquidity}</strong></div>
                <div><span>24H Volume</span><strong>{pool.volume}</strong></div>
                <div><span>Net Liquidity Flow</span><strong className={pool.flow.startsWith("+") ? "positive" : "negative"}>{pool.flow}</strong></div>
                <div><span>Pool age</span><strong>{pool.age}</strong></div>
                <div><span>Risk assessment</span><RiskPill risk={pool.risk} /></div>
              </div>
            </article>
            <article className="dashboard-panel detail-events-panel">
              <PanelHeading title="Recent liquidity events" />
              <EventRows events={EVENTS.slice(0, 3)} />
            </article>
          </div>
        </div>
      ) : (
        <article className="dashboard-panel tab-content-panel">
          <PanelHeading title={activeTab} subtitle={"Recent " + activeTab.toLowerCase() + " for " + pool.pair} />
          {activeTab === "Liquidity Events" ? <EventRows /> : (
            <div className="detail-tab-placeholder">
              <ChartLineUp size={28} />
              <strong>{activeTab} analytics</strong>
              <span>This panel is ready for verified on-chain {activeTab.toLowerCase()} data.</span>
            </div>
          )}
        </article>
      )}
      <div className="source-note"><Database size={13} /> Preview dataset · Sample values for interface testing</div>
    </div>
  );
}

function LiquidityRadarPage({ period }) {
  const [selectedDex, setSelectedDex] = useState("All DEXes");
  const visibleNodes = selectedDex === "All DEXes" ? networkNodes : networkNodes.filter((node) => node.id === "sol" || node.data.label === selectedDex);
  const visibleNodeIds = new Set(visibleNodes.map((node) => node.id));
  const visibleEdges = networkEdges.filter((edge) => visibleNodeIds.has(edge.source) && visibleNodeIds.has(edge.target));
  return (
    <div className="page-content radar-page">
      <div className="page-toolbar radar-toolbar">
        <label className="filter-select"><span>Network</span><select value={selectedDex} onChange={(event) => setSelectedDex(event.target.value)}><option>All DEXes</option><option>Meteora</option><option>Raydium</option><option>Orca</option><option>PumpSwap</option></select><CaretDown size={13} /></label>
      </div>
      <div className="radar-layout">
        <article className="dashboard-panel network-panel">
          <PanelHeading title="Liquidity network" subtitle="Pool and DEX relationships · select a node to inspect" />
          <div className="network-canvas">
            <ReactFlow
              nodes={visibleNodes}
              edges={visibleEdges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={{ padding: 0.18 }}
              minZoom={0.45}
              maxZoom={1.3}
              nodesDraggable={false}
              nodesConnectable={false}
              elementsSelectable={false}
              zoomOnScroll={false}
              panOnDrag
              proOptions={{ hideAttribution: true }}
            >
              <Background color="#242447" gap={22} size={1} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
        </article>
        <div className="radar-side-stack">
          <article className="dashboard-panel dex-share-panel">
            <PanelHeading title="DEX Liquidity Share" subtitle="Distribution by total value locked" />
            <div className="dex-share-content">
              <div className="donut-chart-wrap">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie isAnimationActive={false} data={DEX_DATA} dataKey="share" nameKey="name" innerRadius="65%" outerRadius="91%" paddingAngle={3} stroke="none">
                      {DEX_DATA.map((item) => <Cell key={item.name} fill={item.color} />)}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center"><strong>$1.42B</strong><span>Total TVL</span></div>
              </div>
              <div className="dex-legend">
                {DEX_DATA.map((dex) => <div key={dex.name}><span><i style={{ background: dex.color }} />{dex.name}</span><strong>{dex.share}%</strong></div>)}
              </div>
            </div>
          </article>
          <article className="dashboard-panel net-flow-panel">
            <PanelHeading title={"Net Liquidity Flow (" + period + ")"} subtitle="Net capital movement across pools" />
            <div className="net-flow-total"><strong>+$64.3M</strong><ChangePill value="+8.4%" /></div>
            <div className="mini-bars">
              {[18, 28, 24, 42, 34, 51, 39, 62, 46, 76, 58, 91, 72, 55, 81, 48, 68, 38, 59, 29].map((height, index) => <i key={index} style={{ height: height + "%" }} />)}
            </div>
          </article>
        </div>
      </div>
      <div className="source-note"><Database size={13} /> Preview dataset · Sample values for interface testing</div>
    </div>
  );
}

function EventIntelligencePage() {
  const [eventType, setEventType] = useState("Liquidity Events");
  const [dex, setDex] = useState("All DEXes");
  const [window, setWindow] = useState("24H");
  const typeFilteredEvents = eventType === "Large Movements" ? EVENTS.filter((event) => Math.abs(Number(event.amount.replace(/[$,+-]/g, "").replace(/,/g, ""))) >= 650000) : eventType === "Cross-Pool Activity" ? EVENTS.slice(0, 3) : EVENTS;
  const filteredEvents = typeFilteredEvents.filter((event) => dex === "All DEXes" || event.dex === dex);
  return (
    <div className="page-content">
      <div className="event-toolbar">
        <div className="event-tabs">
          {["Liquidity Events", "Large Movements", "Cross-Pool Activity", "AI Insights"].map((tab) => <button key={tab} className={eventType === tab ? "active" : ""} type="button" onClick={() => setEventType(tab)}>{tab}{tab === "AI Insights" && <span>Beta</span>}</button>)}
        </div>
        <div className="page-toolbar">
          <label className="filter-select"><span>DEX</span><select value={dex} onChange={(event) => setDex(event.target.value)}><option>All DEXes</option><option>Meteora</option><option>Raydium</option><option>Orca</option><option>PumpSwap</option></select><CaretDown size={13} /></label>
          <label className="filter-select"><span>Window</span><select value={window} onChange={(event) => setWindow(event.target.value)}><option>24H</option><option>7D</option><option>30D</option></select><CaretDown size={13} /></label>
        </div>
      </div>
      <article className="dashboard-panel event-table-panel">
        <PanelHeading title={eventType} subtitle={"Latest " + eventType.toLowerCase() + " across Solana pools"} />
        {eventType === "AI Insights" ? (
          <div className="detail-tab-placeholder"><Sparkle size={28} /><strong>Liquidity intelligence is being prepared</strong><span>AI-generated summaries will appear when verified pool-event data is connected.</span></div>
        ) : (
          <div className="event-table">
            <div className="event-table-head"><span>Time</span><span>Pool</span><span>Event</span><span>Amount (USD)</span><span>Sender (Short)</span><span aria-hidden="true"></span></div>
            {filteredEvents.map((event) => (
              <div className="event-table-row" key={event.time + event.pair}>
                <span className="muted-cell">{event.time}</span>
                <span className="table-pair"><PairAvatar pair={event.pair.replace(" ", "")} /><strong>{event.pair}</strong></span>
                <span><i className={"event-type-pill " + (event.positive ? "add" : "remove")}>{event.type}</i></span>
                <strong className={event.positive ? "positive" : "negative"}>{event.amount}</strong>
                <span className="sender-cell">{event.sender}</span>
                <button className="icon-button" type="button" aria-label={"Copy transaction sender " + event.sender} onClick={() => navigator.clipboard?.writeText(event.sender)}><Copy size={15} /></button>
              </div>
            ))}
          </div>
        )}
      </article>
      <div className="source-note"><Database size={13} /> Preview dataset · {dex} · {window} · Sample values for interface testing</div>
    </div>
  );
}

function WatchtowerPage() {
  const [severity, setSeverity] = useState("All");
  const visibleAlerts = ALERTS.filter((alert) => severity === "All" || alert.severity === severity);
  return (
    <div className="page-content">
      <div className="page-toolbar">
        <div className="toolbar-copy"><strong>Risk monitoring</strong><span>Signals from significant liquidity activity</span></div>
        <label className="filter-select"><span>Severity</span><select value={severity} onChange={(event) => setSeverity(event.target.value)}><option>All</option><option>High</option><option>Medium</option></select><CaretDown size={13} /></label>
      </div>
      <article className="dashboard-panel watchtower-full-panel">
        <PanelHeading title="Active alerts" subtitle={visibleAlerts.length + " alerts in this preview"} />
        <AlertRows alerts={visibleAlerts} />
      </article>
      <div className="source-note"><Database size={13} /> Preview dataset · Alert rules are illustrative until live monitoring is connected</div>
    </div>
  );
}

function WatchlistPage({ watchlist, onToggleWatch, onOpenPool }) {
  const savedPools = POOLS.filter((pool) => watchlist.includes(pool.pair));
  return (
    <div className="page-content">
      <article className="dashboard-panel watchlist-panel">
        <PanelHeading title="Saved pools" subtitle="Pools you want to keep an eye on" />
        {savedPools.length ? <PoolTable pools={savedPools} onOpenPool={onOpenPool} watchlist={watchlist} onToggleWatch={onToggleWatch} /> : (
          <div className="empty-state"><BookmarkSimple size={26} /><strong>Your watchlist is empty</strong><span>Open Pool Explorer and save pools with the star icon.</span></div>
        )}
      </article>
    </div>
  );
}

function SettingsPage() {
  const [preferences, setPreferences] = useState({ largeMoves: true, removals: true, weeklyDigest: false, compactTables: false });
  const update = (key) => setPreferences((current) => ({ ...current, [key]: !current[key] }));
  const options = [
    ["largeMoves", "Large liquidity movements", "Show a notification when a pool moves beyond its normal range."],
    ["removals", "Significant liquidity removals", "Highlight unusually large LP withdrawals."],
    ["weeklyDigest", "Weekly liquidity digest", "Prepare a weekly summary of saved pools and activity."],
    ["compactTables", "Compact data tables", "Use tighter row spacing in pool and event tables."]
  ];
  return (
    <div className="page-content settings-page">
      <article className="dashboard-panel settings-panel">
        <PanelHeading title="Alert preferences" subtitle="Choose which activity you want PoolTrace to highlight" />
        <div className="settings-options">
          {options.map(([key, title, description]) => (
            <label className="setting-row" key={key}>
              <span><strong>{title}</strong><small>{description}</small></span>
              <button type="button" role="switch" aria-checked={preferences[key]} className={"toggle-switch " + (preferences[key] ? "on" : "")} onClick={() => update(key)}><i /></button>
            </label>
          ))}
        </div>
      </article>
      <article className="dashboard-panel settings-panel">
        <PanelHeading title="Workspace" subtitle="Current preview configuration" />
        <div className="detail-stat-list">
          <div><span>Network</span><strong>Solana Mainnet (preview)</strong></div>
          <div><span>Data mode</span><strong>Sample dataset</strong></div>
          <div><span>Interface version</span><strong>PoolTrace beta</strong></div>
        </div>
      </article>
    </div>
  );
}

export default function Dashboard() {
  const [activePage, setActivePage] = useState("overview");
  const [period, setPeriod] = useState("24H");
  const [chainOpen, setChainOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedPool, setSelectedPool] = useState(null);
  const [watchlist, setWatchlist] = useState(["SOL/USDC", "WIF/SOL"]);
  const [toast, setToast] = useState("");
  const [chain, setChain] = useState("Solana");
  const [livePools, setLivePools] = useState([]);
  const [dataStatus, setDataStatus] = useState("loading");
  const [fetchedAt, setFetchedAt] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setDataStatus("loading");
    fetchSolanaPools({ signal: controller.signal })
      .then((result) => { if (active) { setLivePools(result.pools); setFetchedAt(result.fetchedAt); setDataStatus("ready"); } })
      .catch((error) => { if (active && error.name !== "AbortError") setDataStatus("error"); });
    const refreshTimer = window.setInterval(() => setRefreshKey((key) => key + 1), 60000);
    return () => { active = false; controller.abort(); window.clearInterval(refreshTimer); };
  }, [refreshKey]);

  const title = activePage === "pool-detail" ? "Pool Detail" : PAGE_COPY[activePage][0];
  const subtitle = activePage === "pool-detail" ? "Pool analytics and liquidity activity" : PAGE_COPY[activePage][1];
  const activeNav = activePage === "pool-detail" ? "explorer" : activePage;

  const navigateTo = (page) => {
    setActivePage(page);
    setMobileNavOpen(false);
    setChainOpen(false);
  };

  const openPool = (pool) => {
    setSelectedPool(pool);
    setActivePage("pool-detail");
    setMobileNavOpen(false);
  };

  const toggleWatch = (pair) => {
    setWatchlist((current) => current.includes(pair) ? current.filter((item) => item !== pair) : [...current, pair]);
  };

  const showToast = (message) => {
    setToast(message);
    window.clearTimeout(showToast.timeout);
    showToast.timeout = window.setTimeout(() => setToast(""), 2200);
  };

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
                {item.id === "watchtower" && <i className="nav-alert-dot" />}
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
            <div className="workspace-heading">
              <h1>{title}</h1>
              <p>{subtitle}</p>
            </div>
          </div>
          <div className="workspace-controls">
            {activePage !== "pool-detail" && activePage !== "overview" && (
              <div className="period-switch" aria-label="Time period">
                {["24H", "7D", "30D"].map((value) => <button key={value} type="button" className={period === value ? "active" : ""} onClick={() => setPeriod(value)}>{value}</button>)}
              </div>
            )}
            <div className="chain-select-wrap">
              <button className="chain-select" type="button" aria-expanded={chainOpen} onClick={() => setChainOpen((value) => !value)}><MiniSolanaMark className="chain-solana-mark" />{chain}<CaretDown size={13} /></button>
              {chainOpen && <div className="chain-menu">{["Solana", "All networks"].map((item) => <button key={item} type="button" onClick={() => { setChain(item); setChainOpen(false); }}>{item}{chain === item && <Check size={14} />}</button>)}</div>}
            </div>
          </div>
        </header>

        {activePage === "overview" && <OverviewPage onOpenPool={openPool} period={period} pools={livePools} dataStatus={dataStatus} fetchedAt={fetchedAt} onRetry={() => setRefreshKey((key) => key + 1)} />}
        {activePage === "explorer" && <PoolExplorerPage onOpenPool={openPool} watchlist={watchlist} onToggleWatch={toggleWatch} pools={livePools} dataStatus={dataStatus} />}
        {activePage === "pool-detail" && selectedPool && <PoolDetailPage pool={selectedPool} onBack={() => navigateTo("explorer")} watchlist={watchlist} onToggleWatch={toggleWatch} />}
        {activePage === "radar" && <LiquidityRadarPage period={period} />}
        {activePage === "events" && <EventIntelligencePage />}
        {activePage === "watchtower" && <WatchtowerPage />}
        {activePage === "watchlist" && <WatchlistPage watchlist={watchlist} onToggleWatch={toggleWatch} onOpenPool={openPool} pools={livePools} />}
        {activePage === "settings" && <SettingsPage />}
      </main>

      {toast && <div className="dashboard-toast"><Check size={16} />{toast}</div>}
    </div>
  );
}
