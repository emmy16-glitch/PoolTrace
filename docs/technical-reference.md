# PoolTrace technical reference

**Last updated:** 8 December 2026  
**Repository:** https://github.com/emmy16-glitch/PoolTrace  
**Production:** https://pooltrace.vercel.app

This document describes the current implementation. For the product overview and a first-time user explanation, start with the repository root README.

## 1. Product boundary

PoolTrace is a read-only Solana DEX liquidity-intelligence application. It discovers pools, evaluates the quality of provider-reported pool records, investigates supported liquidity add/remove events, and links those records to Solana transaction evidence.

It does not connect wallets, request signatures, submit transactions, execute swaps, manage positions, or custody assets. It has no user account system or server-side database for watchlists and research reports.

## 2. Application architecture

~~~text
Browser (React + Vite + React Router)
  ├─ Landing page and workspace navigation
  ├─ Pool discovery, overview, DEX, trades and signals
  ├─ Liquidity Radar, stress lab, history and LP planner
  └─ Browser-local watchlist, history and saved reports
       │
       ├─ /api/gecko/* ── Vercel rewrite ── api/gecko-proxy.js
       │                                      └─ GeckoTerminal API v2
       │
       ├─ /api/solana/pools/:address/liquidity-events
       │                                      └─ CoinGecko Pro Onchain API
       │
       └─ /api/solana/verify ──────────────── Solana mainnet JSON-RPC

External evidence links ───────────────────── Solscan
~~~

The frontend is a Vite/React single-page application using React Router 7.18.7 for client-side navigation. Vercel rewrites /app, /app/, nested /app/* paths and their trailing-slash variants to index.html so BrowserRouter deep links and refreshes work. The /api/gecko/:path* rewrite forwards only approved market-data paths to the GeckoTerminal proxy; it does not expose a general-purpose URL fetcher.

## 3. Route and navigation map

| Path | Page | Navigation group |
|---|---|---|
| / | Public landing page | Public |
| /app | Overview | Workspace |
| /app/explorer | Pool Explorer | Explore |
| /app/dex | DEX Overview | Explore |
| /app/trades | Trade Activity | Explore |
| /app/liquidity-events | Liquidity Events | Intelligence |
| /app/radar | Liquidity Radar | Intelligence |
| /app/signals | Market Signals | Intelligence |
| /app/watchlist | Watchlist | Saved |
| /app/settings | Settings | Saved |
| /app/pools/:address | Pool Detail | Explore |

Trailing slashes are normalized when the workspace resolves a route. Unknown /app paths return to Overview. Pool Detail is opened from a validated pool address.

The desktop drawer groups all nine workspace destinations into Workspace, Explore, Intelligence and Saved. The mobile quick navigation exposes Home, Explore, Activity and Saved; the drawer retains the full route list. The active destination is exposed with aria-current="page". The Liquidity Radar route contains four in-page sections: Activity, Stress test, History and LP planner.

## 4. Client-side modules

| File | Responsibility |
|---|---|
| src/App.jsx | BrowserRouter, public landing page, landing navigation and live market preview |
| src/Dashboard.jsx | Workspace shell, route matching, grouped navigation, Overview and Pool Detail |
| src/SecondaryPages.jsx | DEX Overview, Trade Activity, Market Signals and Settings |
| src/LiquidityRadarPage.jsx | Discovery scan, event sample, observations, evidence export and Radar tabs |
| src/GuidedPresets.jsx | Four guided investigations |
| src/PoolExitEstimator.jsx | Hypothetical pool exit estimate UI |
| src/services/geckoTerminal.js | Browser-side GeckoTerminal client, parsing, caching and formatting |
| src/services/poolQuality.js | Pool anomaly rules and rankable-pool selection |
| src/services/marketSignals.js | Transparent threshold-based observations and trade summaries |
| src/services/liquidityIntelligence.js | Supported-pool discovery, Radar scan and cross-pool sender pattern detection |
| src/services/liquidityHistory.js | Browser-local pool snapshots, history alerts and LP scenario calculation |
| src/services/savedResearch.js | Browser-local Radar receipt storage and validation |
| src/services/liquidityStress.js | Exit/stress calculations, receipt construction and SHA-256 digest |
| src/services/solanaVerification.js | Browser client for the read-only Solana verification route |

## 5. Provider API routes

### GeckoTerminal proxy

Browser requests use /api/gecko/... . Vercel rewrites that prefix to api/gecko-proxy.js.

The proxy supports a constrained set of Solana endpoints for pool search, DEX listing, DEX pool pages, pool lists, multi-pool details, individual pool details, recent trades and OHLCV candles. It validates path segments, Solana addresses, page numbers, DEX identifiers, timeframes and query options before constructing the upstream URL.

Operational controls in the function:

- Best-effort in-memory client budget: 120 requests per source IP per minute per function instance.
- In-memory response cache: 90 seconds, with shared cache headers of 120 seconds and stale-while-revalidate.
- In-flight request coalescing for identical upstream URLs.
- Bounded cache and client-bucket maps.
- Explicit provider errors for rate limits, upstream outages and invalid responses.

The in-memory request budget is not a globally coordinated quota. Provider and edge-level limits remain authoritative.

### CoinGecko liquidity events

Route: GET /api/solana/pools/:address/liquidity-events

The serverless handler reads COINGECKO_API_KEY from the server environment. It detects a Pro or Demo key unless COINGECKO_API_PLAN is explicitly set to auto, paid or demo. The Analyst+ Onchain liquidity-events endpoint requires an eligible paid plan; a Demo key cannot be treated as equivalent access.

Operational controls:

- 30 requests per source IP per minute per function instance.
- A best-effort distinct-pool scan budget of 20 pool addresses per client per five minutes per function instance.
- A five-minute event response cache and in-flight request coalescing.
- A 30-minute API-plan detection cache.
- Upstream timeout and explicit error mapping for missing configuration, invalid credentials, plan restrictions, rate limits, unsupported pools and malformed responses.

The per-instance in-memory budgets are not global quotas. The endpoint returns provider attribution and cache/fetch metadata in response headers.

### Solana evidence verification

Route: GET /api/solana/verify?pool=ADDRESS&signature=SIGNATURE

The route accepts a valid Solana pool address, transaction signature, or both. It uses the configured SOLANA_RPC_URL when present; otherwise it uses the public Solana mainnet JSON-RPC endpoint. The endpoint must be HTTPS and must not contain embedded credentials.

The handler requests getAccountInfo for a pool and/or getTransaction for a signature. It reports account existence, owner, lamports, executable flag, slot and transaction status when returned by the RPC. This is an RPC observation at the reported commitment, not an audit of a DEX program or proof of beneficial ownership.

Operational controls:

- 20 requests per source IP per minute per function instance.
- 60-second in-memory response cache.
- In-flight request coalescing and an eight-second upstream timeout.
- Explicit errors for invalid evidence, rate limits, timeouts and RPC outages.

## 6. Data-quality model

Pool quality is assessed before headline ranking and market-signal calculations. The current rules include:

- Non-ASCII token symbols and common confusable characters.
- Identical displayed symbols or identical token mint addresses on both sides.
- Negative reported price, liquidity or volume.
- Zero reported liquidity and zero base-token price.
- Very low reported liquidity below $1,000.
- Disproportionate 24-hour volume relative to current reported TVL.
- Extreme reported price changes above 10,000%.

The material-volume threshold is $100,000. Turnover at or above 50 times current reported TVL is unusual; at or above 1,000 times is extreme. High-severity records are not rankable. Medium warnings remain visible and do not automatically imply fraud or manipulation.

A missing metric is not a zero. Coverage counts show how many records supplied each field. All aggregate values and DEX shares are scoped to the loaded provider response, not the entire Solana network.

## 7. Liquidity Radar

Current scan limits are defined in src/services/liquidityIntelligence.js:

| Limit | Value |
|---|---:|
| Supported DEX identifiers | pumpswap, meteora-damm-v2 |
| Discovery pages per DEX | Up to 5 |
| Rankable pools selected | Up to 10 |
| Events requested per pool | Up to 50 |
| Concurrent event requests | 2 |
| Large-removal observation | At least $10,000 and 5% of current reported TVL |
| Higher-severity removal observation | At least $25,000 and 10% of current reported TVL |
| Same-sender sequence window | 6 hours |

Discovery first tries 24-hour volume ordering. A transient page failure can trigger a transaction-count ordering fallback. Provider rate-limit responses are respected; the scan records failed and unattempted pages instead of claiming full coverage.

A possible cross-pool reallocation pattern requires a provider-reported sender to remove liquidity from one pool and later add liquidity to another within the configured time window. This is an address-pattern observation only. A sender can be a router or intermediary; it does not establish common beneficial ownership or movement of the same funds.

Large-removal ratios compare the event value with current reported TVL. They are not historical TVL measurements at the event block. A scan reads a bounded recent event sample and is not a complete event ledger.

## 8. Models and derived values

### Pool exit estimate

The pool list supplies aggregate TVL, not both current token reserves. The estimator therefore assumes a balanced pool:

- Assumed quote-side reserve = reported TVL ÷ 2.
- Modeled impact = order USD ÷ (assumed quote-side reserve + order USD).
- Modeled quote output = reserve × order USD ÷ (reserve + order USD).

The model excludes routing, fees, concentrated liquidity, dynamic fees and imbalanced reserves. It is not an executable quote or a trade simulation.

### Liquidity stress lab

The stress lab applies a hypothetical proportional withdrawal to the same balanced reserve proxy, then compares baseline and stressed modeled impact for a user-entered order size. It is a scenario tool, not a risk score or forecast.

### LP planner

The LP planner compares an idealized balanced full-range constant-product LP with holding both assets, using relative price change and optional user-entered fees. It does not model a specific Meteora or other protocol position, actual fee generation or future returns.

### Market Signals

Market Signals are deterministic observations based on explicit provider-metric thresholds and data coverage. They are not AI predictions, security audits, exploit detection or trading instructions.

## 9. Browser-local state

There is no account-backed storage service. The following data stays in the current browser profile:

- Watchlist: up to 20 validated pool addresses.
- History: fresh snapshots for up to 40 rankable pools, at least five minutes apart per pool, up to 2,400 records from the previous 30 days. Sampling occurs only while the workspace is open; there is no server-side backfill or continuous monitoring.
- Saved research: up to 12 validated JSON Radar receipts, with a 300 KB payload limit per report.
- Automatic refresh preference.

Clearing browser storage or switching browsers/devices removes access to these local records. Export important research before clearing site data.

## 10. Evidence receipts

A successful scan can be saved and exported as a JSON receipt using schema pooltrace.radar-receipt.v1. The receipt includes source names, completion time, coverage, pool metadata, event fields and explicit interpretation limits.

The SHA-256 digest is computed over the exact UTF-8 JSON payload. It can help detect later content changes when the digest is independently retained. It is not a digital signature, trusted timestamp, provider attestation or proof that the source data is accurate.

CSV evidence exports include source attribution, pool/event metadata, sender, transaction hash and Solscan references. CSV escaping is covered by automated tests.

## 11. Environment configuration

| Variable | Required | Purpose |
|---|---|---|
| COINGECKO_API_KEY | For live liquidity events | Server-only CoinGecko API key |
| COINGECKO_API_PLAN | Optional | auto, paid or demo; default is auto |
| SOLANA_RPC_URL | Optional | HTTPS Solana mainnet JSON-RPC endpoint; public mainnet endpoint is the fallback |

Never prefix the CoinGecko secret with VITE_, expose it in client code, or commit a real value. The repository .env.example contains names and safe empty placeholders only.

## 12. Local development and verification

Requirements: Node.js 26.

~~~bash
npm ci
npm audit --audit-level=high
npm run dev
~~~

Use npx vercel dev when testing Vercel serverless routes locally. Set the required server-only environment variables in the local shell; do not add real secrets to .env.example.

Automated checks:

~~~bash
npm audit --audit-level=high
npm run build
npm run test:api
npm run test:responsive
npm run smoke:provider
~~~

The API test suite uses isolated fixtures. The Playwright responsive suite covers desktop 1536×1024 and 1280×800, tablet 768×1024, and mobile 430×932, 390×844, 360×800 and 320×740. It exercises workspace navigation, direct route loading, trailing-slash paths, mobile drawer close behaviour, page overflow, core page states and browser runtime errors.

The provider smoke test targets the public production alias by default. It checks the landing page, Overview and Radar deep links with and without trailing slashes, then makes a small number of real provider requests. Do not run it repeatedly in a short period.

## 13. Preview and production verification

Post-merge production provider smoke passed on 8 December 2026: landing, Overview and Radar paths (including trailing slashes), 20 PumpSwap pools, 20 Meteora DAMM v2 pools, a CoinGecko liquidity-event response and Solana mainnet pool-account verification. [Successful post-merge production smoke run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48114570914).

The protected Preview branch was checked through authenticated Vercel access on 8 December 2026. Landing and Radar deep links returned HTTP 200; both supported DEX feeds returned 20 pools; sampled CoinGecko liquidity-event requests returned records; and Solana mainnet RPC confirmed the sampled pool account.

Vercel Authentication protects Preview deployments. An anonymous GitHub Actions runner receives an authentication redirect rather than the application, so the protected Preview provider check is performed with authenticated Vercel access. The public production smoke workflow remains the anonymous CI provider check. Do not disable Preview protection to make a CI check pass.

## 14. Known limitations

- The supported liquidity-event scan covers PumpSwap and Meteora DAMM v2 only.
- Discovery and event requests are bounded and can be rate-limited by upstream providers.
- Provider event records are not a complete on-chain LP event index.
- Current TVL is not historical TVL at an event block.
- Sender matches do not prove LP identity or direct movement of funds.
- The estimator and stress lab use a balanced reserve proxy, not live route quotes.
- History, watchlist and saved reports are browser-local.
- Market Signals are threshold-based observations, not security or investment advice.
- Physical-device testing, fresh submission screenshots and the final short demo remain separate release tasks.
