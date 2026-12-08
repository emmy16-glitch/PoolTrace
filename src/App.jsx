import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import ErrorBoundary from "./ErrorBoundary.jsx";

const Dashboard = lazy(() => import("./Dashboard.jsx"));
import { WaveLogo, MiniSolanaMark } from "./BrandMark.jsx";
import { fetchSolanaPools, formatUsd } from "./services/geckoTerminal.js";
import { getRankablePools } from "./services/poolQuality.js";
import GuidedPresets from "./GuidedPresets.jsx";
import { VERIFIED_LIQUIDITY_CASE_STUDY } from "./services/hackathonEvidence.js";

function ArrowRight() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 12h14M12.5 5.8 19 12l-6.5 6.2" />
    </svg>
  );
}

function MenuIcon({ open }) {
  return open ? (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m6 6 12 12M18 6 6 18" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}


function FeatureIcon({ type }) {
  if (type === "radar") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="24" cy="24" r="16" />
        <circle cx="24" cy="24" r="8" />
        <path d="M24 24 35.5 12.5M24 7v3M41 24h-3" />
        <circle className="feature-icon-dot" cx="24" cy="24" r="2.4" />
      </svg>
    );
  }

  if (type === "explorer") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <circle cx="21" cy="21" r="12.5" />
        <path d="m30.5 30.5 9 9" />
        <path d="M16 21h10M21 16v10" opacity=".72" />
      </svg>
    );
  }

  if (type === "events") {
    return (
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <path d="m7 34 10-10 8 6 16-18" />
        <circle className="feature-icon-dot" cx="7" cy="34" r="2.5" />
        <circle className="feature-icon-dot" cx="17" cy="24" r="2.5" />
        <circle className="feature-icon-dot" cx="25" cy="30" r="2.5" />
        <circle className="feature-icon-dot" cx="41" cy="12" r="2.5" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 48 48" aria-hidden="true">
      <path d="M12 20a12 12 0 0 1 24 0c0 14 5 14 5 17H7c0-3 5-3 5-17Z" />
      <path d="M19 41a5.5 5.5 0 0 0 10 0M24 7V4" />
      <path d="M7 13 4.5 10.5M41 13l2.5-2.5" className="icon-detail" />
    </svg>
  );
}

const features = [
  { id: "radar", title: "Liquidity Radar", description: "Trace add/remove events and cross-pool sender patterns.", route:"/app/radar" },
  { id: "explorer", title: "Pool Explorer", description: "Discover and compare live Solana liquidity pools.", route:"/app/explorer" },
  { id: "events", title: "Event Evidence", description: "Inspect provider-reported LP activity and Solscan transactions.", route:"/app/liquidity-events" },
  { id: "watchtower", title: "Market Signals", description: "See transparent triggers, thresholds and data coverage.", route:"/app/signals" }
];

function LandingPage() {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [liveSnapshot, setLiveSnapshot] = useState({
    status: "loading",
    pools: [],
    fetchedAt: null
  });
  const liveMetrics = useMemo(() => {
    const rankablePools = getRankablePools(liveSnapshot.pools);
    const liquidityValues = rankablePools
      .map((pool) => pool.liquidityUsd)
      .filter((value) => Number.isFinite(value) && value > 0);
    const topPool = [...rankablePools]
      .filter((pool) => Number.isFinite(pool.liquidityUsd) && pool.liquidityUsd > 0)
      .sort((left, right) => right.liquidityUsd - left.liquidityUsd)[0] || null;
    return {
      rankableCount: rankablePools.length,
      reportedLiquidity: liquidityValues.length
        ? liquidityValues.reduce((sum, value) => sum + value, 0)
        : null,
      topPool
    };
  }, [liveSnapshot.pools]);

  useEffect(() => {
    const controller = new AbortController();
    fetchSolanaPools({ signal: controller.signal })
      .then((result) => {
        if (controller.signal.aborted) return;
        setLiveSnapshot({
          status: result.stale ? "stale" : result.cached ? "cached" : result.pools.length ? "ready" : "empty",
          pools: result.pools,
          fetchedAt: result.fetchedAt
        });
      })
      .catch((error) => {
        if (error?.name !== "AbortError" && !controller.signal.aborted) {
          setLiveSnapshot({ status: "error", pools: [], fetchedAt: null });
        }
      });
    return () => controller.abort();
  }, []);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="page-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="topbar">
        <a className="brand" href="#top" aria-label="PoolTrace home">
          <WaveLogo />
          <span>PoolTrace</span>
        </a>

        <nav className="desktop-nav" aria-label="Main navigation">
          <a href="#features">Platform</a>
          <a href="#methodology">Methodology</a>
          <a className="nav-workspace-link" href="/app/explorer">Open workspace <ArrowRight /></a>
        </nav>

        <button
          className="mobile-menu-button"
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="mobile-navigation"
          onClick={() => setMenuOpen((value) => !value)}
        >
          <MenuIcon open={menuOpen} />
        </button>

        {menuOpen && (
          <nav className="mobile-nav" id="mobile-navigation" aria-label="Mobile navigation">
            <a href="#features" onClick={closeMenu}>Platform</a>
            <a href="#methodology" onClick={closeMenu}>Methodology</a>
            <a href="/app/explorer" onClick={closeMenu}>Open workspace <ArrowRight /></a>
          </nav>
        )}
      </header>

      <main id="main-content">
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker"><span /> SOLANA ON-CHAIN INTELLIGENCE</p>
            <h1 id="hero-title">
              <span>One pool can</span><span className="gradient-word">distort the picture.</span>
            </h1>
            <p className="hero-subtitle">PoolTrace flags anomalous liquidity before it distorts your rankings.</p>
            <p className="hero-description">
              Compare raw and rankable pool TVL, inspect supported liquidity removals, and follow the transaction evidence yourself. Read-only: no wallet, custody or trade execution.
            </p>
            <p className="hero-data-credit">
              <a href="https://docs.coingecko.com/reference/introduction" target="_blank" rel="noreferrer">Built with CoinGecko API</a>
              <span>Built for Solana liquidity providers and market researchers</span>
            </p>

            <div className="hero-actions">
              <button className="action-button primary-button" type="button" onClick={() => navigate("/app?preset=illusion")}>
                <span>See the $456M case</span>
                <ArrowRight />
              </button>
              <a className="action-button secondary-button" href="#features">
                <span>Explore the platform</span>
                <ArrowRight />
              </a>
            </div>
            <div className="hero-case-study" aria-label="Verified historical liquidity anomaly case study">
              <div className="hero-case-study-heading"><strong>THE $456M ILLUSION</strong><span>VERIFIED SNAPSHOT · {VERIFIED_LIQUIDITY_CASE_STUDY.observedAt}</span></div>
              <div className="hero-case-study-metrics">
                <div><small>Raw provider TVL</small><strong>{formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY.rawTvlUsd)}</strong></div>
                <div><small>After anomaly quarantine</small><strong>{formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY.rankableTvlUsd)}</strong></div>
                <div><small>One flagged pool's raw share</small><strong>{VERIFIED_LIQUIDITY_CASE_STUDY.flaggedPoolSharePct.toFixed(1)}%</strong></div>
              </div>
              <p>One flagged {VERIFIED_LIQUIDITY_CASE_STUDY.flaggedPoolPair} provider record dominated a 20-pool loaded sample. PoolTrace excluded 12 anomalous records, leaving {formatUsd(VERIFIED_LIQUIDITY_CASE_STUDY.rankableTvlUsd)} across 8 rankable pools; this was not a network-wide Solana TVL figure.</p>
            </div>
            <GuidedPresets variant="landing" pools={liveSnapshot.pools} status={liveSnapshot.status} onSelect={(id) => navigate((id === "drain" || id === "whale" ? "/app/radar" : "/app") + "?preset=" + encodeURIComponent(id))} />

            <div className="hero-proofline" aria-label="Product principles">
              <span>READ-ONLY ANALYTICS</span>
              <i />
              <span>NO WALLET CONNECTION</span>
              <i />
              <span>VERIFIABLE SOURCES</span>
            </div>
          </div>

          <div className="hero-visual">
            <aside className="hero-live-evidence" aria-label="Live GeckoTerminal data snapshot" aria-live="polite">
              <div className="hero-live-evidence-heading">
                <span className={"hero-live-dot" + (liveSnapshot.status === "ready" ? " is-live" : "")} />
                <strong>MARKET / SOLANA</strong>
                <small>{liveSnapshot.status === "ready" ? "FRESH" : liveSnapshot.status === "cached" || liveSnapshot.status === "stale" ? "CACHED" : liveSnapshot.status === "loading" ? "CONNECTING" : "UNAVAILABLE"}</small>
              </div>
              {liveSnapshot.status === "ready" || liveSnapshot.status === "cached" || liveSnapshot.status === "stale" ? (
                <>
                  <div className="hero-live-evidence-metrics">
                    <div><span>Loaded pools</span><strong>{liveSnapshot.pools.length.toLocaleString("en-US")}</strong></div>
                    <div><span>Rankable reported TVL</span><strong>{formatUsd(liveMetrics.reportedLiquidity)}</strong></div>
                  </div>
                  {liveMetrics.topPool && (
                    <div className="hero-live-featured-pool">
                      <span>Largest rankable pool by reported TVL</span>
                      <strong>{liveMetrics.topPool.pair}</strong>
                      <small>{liveMetrics.topPool.dex} · {formatUsd(liveMetrics.topPool.liquidityUsd)}</small>
                    </div>
                  )}
                  <div className="market-preview-list">
                    <div className="market-preview-heading"><span>Top loaded pools</span><span>Reported TVL</span></div>
                    {getRankablePools(liveSnapshot.pools).filter(p=>Number.isFinite(p.liquidityUsd)&&p.liquidityUsd>0).sort((a,b)=>b.liquidityUsd-a.liquidityUsd).slice(0,4).map(p=>(
                      <a className="market-preview-row" key={p.address} href={"/app/pools/"+encodeURIComponent(p.address)}>
                        <span className="market-pair-mark" aria-hidden="true"><MiniSolanaMark/></span>
                        <span className="market-pair-name"><strong>{p.pair}</strong><small>{p.dex}</small></span>
                        <span className="market-tvl"><strong>{formatUsd(p.liquidityUsd)}</strong><span className="market-bar" aria-hidden="true"><i style={{width:Math.min(100,p.liquidityUsd/liveMetrics.topPool.liquidityUsd*100)+"%"}}/></span></span>
                      </a>
                    ))}
                  </div>
                  <small className="hero-live-evidence-source">
                    {liveMetrics.rankableCount} rankable · loaded provider set only
                    {liveSnapshot.fetchedAt ? " · " + new Date(liveSnapshot.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", timeZoneName: "short" }) : ""}
                  </small>
                </>
              ) : (
                <p>{liveSnapshot.status === "loading" ? "Requesting current Solana pool data…" : "Live provider evidence is temporarily unavailable. No sample metrics are shown."}</p>
              )}
            </aside>
            <div className="hero-visual-caption">
              <span className="visual-status-dot" />
              <span>Data you can independently inspect</span>
              <small>GeckoTerminal · CoinGecko · Solana RPC</small>
            </div>
          </div>
        </section>

        <section className="feature-section" id="features" aria-labelledby="feature-heading">
          <div className="section-intro">
            <p className="section-kicker">THE POOLTRACE TOOLKIT</p>
            <h2 id="feature-heading">One workspace. A clearer view of liquidity.</h2>
            <p>Move from market discovery to transaction evidence without losing sight of where each metric comes from.</p>
          </div>
          <div className="feature-grid" aria-label="PoolTrace features">
            {features.map((feature, index) => (
              <article className="feature-item" key={feature.id}>
                <span className="feature-index">0{index + 1}</span>
                <span className={"feature-icon feature-icon-" + feature.id} aria-hidden="true">
                  <FeatureIcon type={feature.id} />
                </span>
                <span className="feature-copy">
                  <span className="feature-title">{feature.title}</span>
                  <span className="feature-description">{feature.description}</span>
                  <a className="feature-link" href={feature.route}>Explore tool <ArrowRight/></a>
                </span>
              </article>
            ))}
          </div>
        </section>

        <section className="research-section" id="research" aria-labelledby="research-heading">
          <div className="section-intro"><p className="section-kicker">BEYOND THE DASHBOARD</p><h2 id="research-heading">From observation to preparation.</h2><p>Explore liquidity scenarios and keep a reproducible record of your research.</p></div>
          <div className="research-grid">
            <article className="research-card research-wide"><span className="research-tag">01 / SIMULATE</span><h3>What if liquidity disappears?</h3><p>Model execution impact after hypothetical withdrawals. Understand the assumptions before drawing conclusions.</p><div className="research-diagram" aria-label="Illustrative scenario: baseline depth compared with reduced depth"><div><span>Baseline depth</span><i/></div><div><span>Reduced depth · illustrative</span><i/></div></div><a href="/app/radar#stress-tools">Open stress lab <ArrowRight/></a></article>
            <article className="research-card"><span className="research-tag">02 / OBSERVE</span><h3>Keep liquidity history.</h3><p>Record fresh observations locally and review configurable deterioration thresholds.</p><a href="/app/radar#research-tools">View history tools <ArrowRight/></a></article>
            <article className="research-card"><span className="research-tag">03 / VERIFY</span><h3>Evidence that travels.</h3><p>Export scan scope and transaction references with a SHA-256 content digest.</p><a href="/app/radar#stress-tools">Explore receipts <ArrowRight/></a></article>
          </div>
        </section>

        <section className="method-section" id="methodology" aria-labelledby="method-heading">
          <div className="section-intro">
            <p className="section-kicker">HOW IT WORKS</p>
            <h2 id="method-heading">From discovery to evidence.</h2>
            <p>PoolTrace keeps the workflow transparent: provider data is surfaced, calculations are explained, and transaction references remain one click away.</p>
          </div>
          <div className="method-grid">
            <article className="method-card">
              <span className="method-step">01 / DISCOVER</span>
              <h3>Find the pools that matter.</h3>
              <p>Search Solana pools and compare reported liquidity, 24-hour volume, price movement and activity across the loaded provider dataset.</p>
            </article>
            <article className="method-card">
              <span className="method-step">02 / MONITOR</span>
              <h3>Understand what changed.</h3>
              <p>Review supported liquidity additions and removals, transparent market thresholds, and possible same-sender cross-pool sequences.</p>
            </article>
            <article className="method-card">
              <span className="method-step">03 / VERIFY</span>
              <h3>Follow the evidence.</h3>
              <p>Inspect transaction and sender references in Solscan, review scan coverage, and export the event evidence as a CSV report.</p>
            </article>
          </div>
        </section>

        <section className="final-cta" aria-labelledby="cta-title">
          <div><p className="section-kicker">NO WALLET REQUIRED</p><h2 id="cta-title">Start with the evidence.</h2><p>Explore a live Solana market or run your first liquidity scan.</p></div>
          <a className="action-button primary-button" href="/app/radar">Open Liquidity Radar <ArrowRight/></a>
        </section>
        <footer className="landing-footer">
          <div className="footer-brand">
            <WaveLogo />
            <strong>PoolTrace</strong>
          </div>
          <p>Read-only Solana liquidity intelligence. No wallet connection, custody or trade execution.</p>
          <div className="footer-links"><strong>Workspace</strong><a href="/app/explorer">Pool Explorer</a><a href="/app/radar">Liquidity Radar</a><a href="/app/signals">Market Signals</a></div>
          <div className="footer-links"><strong>Resources</strong><a href="/app/methodology">Methodology &amp; thresholds</a><a href="https://docs.coingecko.com/reference/introduction" target="_blank" rel="noreferrer">Built with CoinGecko API ↗</a><a href="https://github.com/emmy16-glitch/PoolTrace" target="_blank" rel="noreferrer">Source code ↗</a></div>
        </footer>
      </main>
    </div>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/app/*"
          element={
            <ErrorBoundary>
              <Suspense fallback={<main className="app-loading-shell"><span className="app-loading-mark">PoolTrace</span><p>Loading Solana workspace…</p></main>}>
                <Dashboard />
              </Suspense>
            </ErrorBoundary>
          }
        />
        <Route path="*" element={<LandingPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;