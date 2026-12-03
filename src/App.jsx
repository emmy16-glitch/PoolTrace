import React, { useState } from "react";

function WaveLogo() {
  return (
    <svg className="wave-logo" viewBox="0 0 64 54" role="img" aria-label="PoolTrace">
      <defs>
        <linearGradient id="waveGradient" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#12E8D0" />
          <stop offset="0.48" stopColor="#328DFF" />
          <stop offset="1" stopColor="#B43CFF" />
        </linearGradient>
      </defs>
      <path d="M7 13.5C17 13.5 19.5 5.5 29.5 5.5C39 5.5 41.5 13.5 52 13.5" />
      <path d="M7 27C17 27 19.5 19 29.5 19C39 19 41.5 27 52 27" />
      <path d="M7 40.5C17 40.5 19.5 32.5 29.5 32.5C39 32.5 41.5 40.5 52 40.5" />
    </svg>
  );
}

function MiniSolanaMark() {
  return (
    <svg viewBox="0 0 30 25" aria-hidden="true">
      <path d="M5 3.5H25L21.5 7.2H1.5L5 3.5Z" />
      <path d="M5 10.8H25L21.5 14.5H1.5L5 10.8Z" />
      <path d="M5 18.1H25L21.5 21.8H1.5L5 18.1Z" />
    </svg>
  );
}

function ArrowRight() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 12h14M12.5 5.8 19 12l-6.5 6.2" />
    </svg>
  );
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.8c0-1.1 1.2-1.8 2.2-1.2l9.2 5.6a2.1 2.1 0 0 1 0 3.6l-9.2 5.6C9.2 20 8 19.3 8 18.2V5.8Z" />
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
      <>
        <svg className="feature-icon-desktop" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M16 39V9M16 9l-6 6M16 9l6 6M32 9v30M32 39l-6-6M32 39l6-6" />
        </svg>
        <svg className="feature-icon-mobile" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="24" cy="24" r="16" />
          <circle cx="24" cy="24" r="10" />
          <circle cx="24" cy="24" r="3.5" />
          <path d="m24 24 12-12M30 12h6v6" />
        </svg>
      </>
    );
  }
  if (type === "explorer") {
    return (
      <>
        <svg className="feature-icon-desktop" viewBox="0 0 48 48" aria-hidden="true">
          <circle cx="21" cy="21" r="12.5" />
          <path d="m30.5 30.5 9 9" />
        </svg>
        <svg className="feature-icon-mobile" viewBox="0 0 48 48" aria-hidden="true">
          <path d="M8 17V9h8M32 9h8v8M40 31v8h-8M16 39H8v-8" />
          <circle cx="21" cy="21" r="8.5" />
          <path d="m27.5 27.5 8 8" />
        </svg>
      </>
    );
  }
  if (type === "events") {
    return (
      <>
        <svg className="feature-icon-desktop" viewBox="0 0 48 48" aria-hidden="true">
          <path d="m24 5 17 9.5-17 9-17-9L24 5Z" />
          <path d="m7 22 17 9 17-9M7 30l17 9 17-9" />
        </svg>
        <svg className="feature-icon-mobile" viewBox="0 0 48 48" aria-hidden="true">
          <rect x="8" y="11" width="32" height="29" rx="5" />
          <path d="M16 7v8M32 7v8M8 20h32M16 27h5M27 27h5M16 34h5" />
        </svg>
      </>
    );
  }
  return (
    <svg className="feature-icon-shared" viewBox="0 0 48 48" aria-hidden="true">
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
  {
    id: "radar",
    title: "Liquidity Radar",
    description: "Real-time flows",
    detail: "Follow liquidity entering and leaving Solana pools, with movements presented in a clear, time-aware feed."
  },
  {
    id: "explorer",
    title: "Pool Explorer",
    description: "Discover & filter",
    detail: "Find pools across supported Solana DEXes and narrow the field by liquidity, volume, token pair, and activity."
  },
  {
    id: "events",
    title: "Event Intelligence",
    description: "Track add/remove",
    detail: "Inspect liquidity additions and removals as individual events, with the pool and transaction context beside them."
  },
  {
    id: "watchtower",
    title: "Watchtower",
    description: "Alerts & monitoring",
    detail: "Keep an eye on selected pools and surface important liquidity changes without watching every chart."
  }
];

function App() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState(null);
  const [selectedFeature, setSelectedFeature] = useState(null);

  const closeModal = () => {
    setModal(null);
    setSelectedFeature(null);
  };

  const openFeature = (feature) => {
    setSelectedFeature(feature);
    setModal("feature");
  };

  const goToFeatures = () => {
    setMenuOpen(false);
    document.getElementById("features")?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <>
      <div className="page-shell">
        <header className="topbar">
          <a className="brand" href="#top" aria-label="PoolTrace home">
            <WaveLogo />
            <span>PoolTrace</span>
          </a>

          <nav className="desktop-nav" aria-label="Main navigation">
            <a href="#features">Features</a>
            <a href="#features">Explore</a>
            <button type="button" onClick={() => setModal("docs")}>Docs</button>
          </nav>

          <button
            className="mobile-menu-button"
            type="button"
            aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((value) => !value)}
          >
            <MenuIcon open={menuOpen} />
          </button>

          {menuOpen && (
            <nav className="mobile-nav" aria-label="Mobile navigation">
              <a href="#features" onClick={() => setMenuOpen(false)}>Features</a>
              <a href="#features" onClick={() => setMenuOpen(false)}>Explore</a>
              <button type="button" onClick={() => { setMenuOpen(false); setModal("docs"); }}>Docs</button>
            </nav>
          )}
        </header>

        <main id="top">
          <section className="hero" aria-labelledby="hero-title">
            <div className="hero-copy">
              <div className="eyebrow">
                <span className="eyebrow-mark"><MiniSolanaMark /></span>
                <span>Built for Solana</span>
              </div>

              <h1 id="hero-title">
                <span>Pool</span><span className="gradient-word">Trace</span>
              </h1>

              <p className="hero-subtitle">Solana Liquidity Intelligence</p>
              <p className="hero-description">
                Track liquidity, detect movements, and understand risk across Solana DEXes.
              </p>

              <div className="hero-actions">
                <button className="action-button primary-button" type="button" onClick={() => setModal("launch")}>
                  <span>Launch App</span>
                  <ArrowRight />
                </button>
                <button className="action-button secondary-button" type="button" onClick={() => setModal("demo")}>
                  <PlayIcon />
                  <span>Watch Demo</span>
                </button>
              </div>
            </div>

            <div className="hero-visual">
              <SolanaArtwork />
            </div>
          </section>

          <section className="feature-grid" id="features" aria-label="PoolTrace features">
            {features.map((feature) => (
              <button
                className="feature-item"
                type="button"
                key={feature.id}
                onClick={() => openFeature(feature)}
                aria-label={"Learn about " + feature.title}
              >
                <span className={"feature-icon feature-icon-" + feature.id}>
                  <FeatureIcon type={feature.id} />
                </span>
                <span className="feature-copy">
                  <span className="feature-title">{feature.title}</span>
                  <span className="feature-description">{feature.description}</span>
                </span>
              </button>
            ))}
          </section>
        </main>
      </div>

      {modal && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) closeModal();
        }}>
          <section className="info-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
            <button className="modal-close" type="button" aria-label="Close dialog" onClick={closeModal}>
              <MenuIcon open />
            </button>
            {modal === "launch" && (
              <>
                <span className="modal-kicker">POOLTRACE WORKSPACE</span>
                <h2 id="modal-title">The dashboard is the next build stage.</h2>
                <p>The landing page is being built first. The live PoolTrace workspace — including pool discovery, liquidity events, charts, and monitoring — will be connected in the next implementation stage.</p>
                <button className="modal-action" type="button" onClick={closeModal}>Back to landing page</button>
              </>
            )}
            {modal === "demo" && (
              <>
                <span className="modal-kicker">PRODUCT PREVIEW</span>
                <h2 id="modal-title">See liquidity, not just price.</h2>
                <p>PoolTrace is designed to bring four views together: live liquidity flows, pool discovery, add/remove event history, and watchlist monitoring.</p>
                <div className="demo-points">
                  <span><b>01</b> Discover pools across Solana DEXes</span>
                  <span><b>02</b> Trace liquidity additions and removals</span>
                  <span><b>03</b> Monitor pools for important changes</span>
                </div>
                <button className="modal-action" type="button" onClick={closeModal}>Close preview</button>
              </>
            )}
            {modal === "docs" && (
              <>
                <span className="modal-kicker">POOLTRACE DOCS</span>
                <h2 id="modal-title">Documentation is being prepared.</h2>
                <p>Developer documentation will cover supported DEX sources, data freshness, liquidity-event definitions, and the PoolTrace API once the data layer is implemented.</p>
                <button className="modal-action" type="button" onClick={closeModal}>Got it</button>
              </>
            )}
            {modal === "feature" && selectedFeature && (
              <>
                <span className="modal-kicker">POOLTRACE FEATURE</span>
                <h2 id="modal-title">{selectedFeature.title}</h2>
                <p>{selectedFeature.detail}</p>
                <button className="modal-action" type="button" onClick={closeModal}>Back to landing page</button>
              </>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export default App;