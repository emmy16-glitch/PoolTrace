import React, { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { BrowserRouter, Route, Routes, useNavigate } from "react-router-dom";
import ErrorBoundary from "./ErrorBoundary.jsx";

const Dashboard = lazy(() => import("./Dashboard.jsx"));
import { WaveLogo, MiniSolanaMark } from "./BrandMark.jsx";
import { fetchSolanaPools, formatUsd } from "./services/geckoTerminal.js";
import { getRankablePools } from "./services/poolQuality.js";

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

function SolanaArtwork() {
  return (
    <div className="orbital-art" aria-hidden="true">
      <svg viewBox="0 0 760 560" role="presentation">
        <defs>
          <radialGradient id="orbFill" cx="50%" cy="46%" r="58%">
            <stop offset="0" stopColor="#143F9D" stopOpacity=".58" />
            <stop offset=".56" stopColor="#07132E" stopOpacity=".62" />
            <stop offset="1" stopColor="#050611" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="orbitGradient" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#04D9E9" stopOpacity=".05" />
            <stop offset=".36" stopColor="#277CFF" stopOpacity=".88" />
            <stop offset=".72" stopColor="#A13BFF" stopOpacity=".98" />
            <stop offset="1" stopColor="#08D8D1" stopOpacity=".12" />
          </linearGradient>
          <linearGradient id="barGradient" x1="0" y1="0" x2="1" y2=".25">
            <stop offset="0" stopColor="#713BFF" />
            <stop offset=".52" stopColor="#278CFF" />
            <stop offset="1" stopColor="#08E4C8" />
          </linearGradient>
          <linearGradient id="barGradientTwo" x1="0" y1="0" x2="1" y2=".1">
            <stop offset="0" stopColor="#A33AFF" />
            <stop offset=".55" stopColor="#387DFF" />
            <stop offset="1" stopColor="#0AE0D4" />
          </linearGradient>
          <filter id="orbGlow" x="-70%" y="-70%" width="240%" height="240%">
            <feGaussianBlur stdDeviation="27" />
          </filter>
          <filter id="orbitGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="7" />
          </filter>
        </defs>

        <ellipse cx="382" cy="280" rx="226" ry="178" fill="#145DFF" opacity=".23" filter="url(#orbGlow)" />
        <circle cx="382" cy="276" r="174" fill="url(#orbFill)" stroke="#1C54B6" strokeOpacity=".28" strokeWidth="2" />
        <circle cx="382" cy="276" r="166" fill="none" stroke="#0D8DFF" strokeOpacity=".13" strokeWidth="2" />
        <ellipse cx="385" cy="280" rx="305" ry="116" transform="rotate(-21 385 280)" fill="none" stroke="url(#orbitGradient)" strokeWidth="4" opacity=".22" filter="url(#orbitGlow)" />
        <ellipse cx="385" cy="280" rx="305" ry="116" transform="rotate(-21 385 280)" fill="none" stroke="url(#orbitGradient)" strokeWidth="2.8" />
        <path d="M116 388C196 340 275 312 363 284C470 250 561 208 651 144" fill="none" stroke="#7A42FF" strokeOpacity=".18" strokeWidth="2" />
        <path d="M181 421C290 394 409 347 521 287C591 249 640 213 681 173" fill="none" stroke="#04D8E7" strokeOpacity=".22" strokeWidth="2" />

        <g>
          <path d="M275 175Q280 168 291 168H506Q519 168 511 178L474 216Q470 221 460 221H245Q233 221 241 211L275 175Z" fill="url(#barGradient)" />
          <path d="M244 254Q237 245 249 245H465Q476 245 482 253L514 288Q522 298 509 298H292Q282 298 276 290L244 254Z" fill="url(#barGradientTwo)" />
          <path d="M275 333Q280 325 291 325H506Q519 325 511 335L474 373Q470 378 460 378H245Q233 378 241 368L275 333Z" fill="url(#barGradient)" />
        </g>
        <ellipse cx="386" cy="276" rx="220" ry="173" fill="none" stroke="#2A78FF" strokeOpacity=".18" strokeWidth="1.5" />
        <circle cx="176" cy="378" r="4" fill="#8D3FFF" />
        <circle cx="620" cy="188" r="4" fill="#11DDE3" />
      </svg>
    </div>
  );
}

const features = [
  { id: "radar", title: "Liquidity Radar", description: "Trace add/remove events and cross-pool sender patterns" },
  { id: "explorer", title: "Live Pool Explorer", description: "Discover and compare Solana liquidity pools" },
  { id: "events", title: "Event Evidence", description: "Inspect provider-reported LP activity and Solscan transactions" },
  { id: "watchtower", title: "Evidence-Based Signals", description: "See transparent triggers, thresholds and data coverage" }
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
          status: result.stale ? "stale" : result.pools.length ? "ready" : "empty",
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
          <a className="nav-workspace-link" href="/app/radar">Open workspace <ArrowRight /></a>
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
            <a href="/app/radar" onClick={closeMenu}>Open workspace <ArrowRight /></a>
          </nav>
        )}
      </header>

      <main id="main-content">
        <section className="hero" id="top" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="hero-kicker"><span /> SOLANA ON-CHAIN INTELLIGENCE</p>
            <h1 id="hero-title">
              <span>Pool</span><span className="gradient-word">Trace</span>
            </h1>
            <p className="hero-subtitle">Understand liquidity. Verify the evidence.</p>
            <p className="hero-description">
              Discover Solana pools, monitor provider-reported liquidity changes, and investigate market activity with transaction-level evidence you can independently verify.
            </p>
            <p className="hero-data-credit">
              <a href="https://docs.coingecko.com/reference/introduction" target="_blank" rel="noreferrer">Built with CoinGecko API</a>
              <span>Built for Solana liquidity providers and market researchers</span>
            </p>

            <div className="hero-actions">
              <button className="action-button primary-button" type="button" onClick={() => navigate("/app/radar")}>
                <span>Launch workspace</span>
                <ArrowRight />
              </button>
              <a className="action-button secondary-button" href="#features">
                <span>Explore the platform</span>
                <ArrowRight />
              </a>
            </div>

            <div className="hero-proofline" aria-label="Product principles">
              <span>READ-ONLY ANALYTICS</span>
              <i />
              <span>NO WALLET CONNECTION</span>
              <i />
              <span>VERIFIABLE SOURCES</span>
            </div>
          </div>

          <div className="hero-visual">
            <SolanaArtwork />
            <aside className="hero-live-evidence" aria-label="Live GeckoTerminal data snapshot" aria-live="polite">
              <div className="hero-live-evidence-heading">
                <span className={"hero-live-dot" + (liveSnapshot.status === "ready" ? " is-live" : "")} />
                <strong>LIVE PROVIDER SNAPSHOT</strong>
                <small>{liveSnapshot.status === "ready" ? "LIVE" : liveSnapshot.status === "stale" ? "CACHED" : liveSnapshot.status === "loading" ? "CONNECTING" : "UNAVAILABLE"}</small>
              </div>
              {liveSnapshot.status === "ready" || liveSnapshot.status === "stale" ? (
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
              <span>Solana liquidity intelligence</span>
              <small>Discover · Monitor · Verify</small>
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
                </span>
              </article>
            ))}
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

        <footer className="landing-footer">
          <div className="footer-brand">
            <WaveLogo />
            <strong>PoolTrace</strong>
          </div>
          <p>Read-only Solana liquidity intelligence. No wallet connection, custody or trade execution.</p>
          <div className="footer-links">
            <a href="https://docs.coingecko.com/reference/introduction" target="_blank" rel="noreferrer">Built with CoinGecko API ↗</a>
            <a href="/app">Open workspace ↗</a>
          </div>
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