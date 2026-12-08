# PoolTrace

**A read-only Solana DEX liquidity-intelligence workspace.**

PoolTrace helps researchers discover Solana pools, separate rankable market records from high-severity data anomalies, investigate supported liquidity additions and removals, and inspect the transaction evidence behind an observation. It makes provider data easier to question and verify—not to tell users what to buy.

- **Public landing page:** https://pooltrace.vercel.app/
- **Open workspace:** https://pooltrace.vercel.app/app
- **Pool Explorer:** https://pooltrace.vercel.app/app/explorer
- **Liquidity Radar:** https://pooltrace.vercel.app/app/radar
- **Hackathon:** Long Tail · CoinGecko API × Superteam · Trading & Financial Markets
- **Submission deadline:** 15 December 2026, 23:59 UTC

PoolTrace does not connect wallets, request signatures, submit transactions, execute trades, or custody assets.

## What PoolTrace does

1. **Discover pools.** Load Solana DEX pool records and market metrics from GeckoTerminal API v2.
2. **Check data quality.** Flag suspicious provider records such as repeated or confusable token symbols, identical token mints, impossible values, zero TVL, and extreme volume-to-liquidity ratios.
3. **Keep rankings honest.** High-severity anomalies remain inspectable but are excluded from headline rankings and market-signal calculations. Missing provider fields stay unavailable; they are not silently changed to zero.
4. **Investigate liquidity events.** Use CoinGecko Onchain API add/remove records for supported PumpSwap and Meteora DAMM v2 pools.
5. **Inspect evidence.** Open Solscan transaction and sender references, and request read-only Solana mainnet account or transaction verification.
6. **Preserve research.** Save evidence reports locally in the browser or export CSV and JSON receipts for later review.

## The $456M illusion — a dated provider snapshot

At **7 December 2026, 19:30 WAT**, one GeckoTerminal API v2 response contained 20 Solana pools with **$483.59M raw provider-reported TVL**. A flagged **USDT/USDT** record represented **94.4%** of that loaded sample. PoolTrace excluded **12 anomalous records**, leaving **$27.30M across 8 rankable pools**—a **$456.29M** difference between raw and rankable TVL.

| Historical loaded-sample measure | Value |
|---|---:|
| Raw provider-reported TVL | $483.59M |
| Rankable TVL after anomaly quarantine | $27.30M |
| Difference excluded from headline rankings | $456.29M |
| Share represented by the flagged record | 94.4% |
| Anomalous records excluded | 12 |
| Rankable pools | 8 of 20 |

**Scope matters:** these figures describe one dated 20-pool provider response, not all Solana TVL. The record was flagged for confusable token symbols, the same token on both sides, and an extreme reported price change. A data-quality anomaly is not proof of fraud, manipulation, or a security issue.

## Try it first: four guided investigations

The landing page and workspace Overview offer four one-click presets:

1. **The $456M illusion** — compare the current loaded-set raw and rankable totals with the dated historical case study.
2. **PumpSwap drain** — inspect the largest live PumpSwap removals and their Solscan evidence.
3. **Whale moves pool to pool** — check for same-sender remove-then-add sequences. If no sequence exists in the returned sample, PoolTrace says so.
4. **Top real pools** — rank the currently loaded, non-anomalous provider sample by 24-hour volume.

Each preset opens the relevant workspace view. Live presets use provider responses; missing data remains unavailable. The dated case study is explicitly historical.

## Workspace navigation

| Route | Page | Purpose |
|---|---|---|
| /app | Overview | Loaded-set market summary, data quality, top pools, DEX distribution and guided investigations |
| /app/explorer | Pool Explorer | Search, filter, compare and save Solana pools |
| /app/dex | DEX Overview | Compare reported liquidity and volume by DEX within the loaded sample |
| /app/trades | Trade Activity | Inspect recent swap records for the selected pool |
| /app/liquidity-events | Liquidity Events | Review supported provider-reported add/remove records |
| /app/radar | Liquidity Radar | Scan supported pools, inspect event patterns, model stress, review local history and use the LP planner |
| /app/signals | Market Signals | Review transparent threshold-based market observations |
| /app/watchlist | Watchlist | Reopen saved pools and locally saved research |
| /app/settings | Settings | Manage refresh preferences and review data-source coverage |
| /app/pools/:address | Pool Detail | Inspect one pool's metrics, OHLCV, trades, supported liquidity events and exit estimate |

On phones, the quick navigation exposes Home, Explore, Activity and Saved. The full workspace drawer retains all nine workspace destinations. Direct workspace links and refreshes support both standard and trailing-slash paths.

## Liquidity Radar

Liquidity Radar is an evidence-first cross-pool workflow built on the existing Pool Explorer.

- Discovers supported Solana pools from GeckoTerminal PumpSwap and Meteora DAMM v2 DEX feeds.
- Checks up to five discovery pages per supported DEX, with transaction-count sorting as a fallback when a volume-ranked page fails transiently.
- Selects up to 10 rankable pools and requests up to 50 recent CoinGecko liquidity events per pool, with two event requests in flight at a time.
- Shows scan coverage, empty results, stale pages, fallback pages and failed pages instead of implying complete coverage.
- Flags large removals only when both the event USD amount and the event-to-current-reported-TVL comparison pass explicit thresholds. The standard observation threshold is at least $10,000 and 5%; the higher-severity threshold is at least $25,000 and 10%.
- Looks for possible cross-pool remove-then-add sequences when the same provider-reported transaction sender appears across pools within six hours.
- Links transactions and sender addresses to Solscan and supports read-only Solana RPC verification.
- Exports a UTF-8 CSV evidence report and a JSON receipt with a SHA-256 content digest.

A sender may be a router or intermediary. Matching sender addresses do not prove common beneficial LP ownership or that the same funds moved. Event value divided by current TVL is a comparison, not historical TVL at the event block. The scan is a bounded provider sample, not a complete Solana-wide event ledger. A threshold observation is not proof of malicious activity.

## Pool exit estimate and stress tools

Pool Detail includes a read-only hypothetical exit estimator with $1k, $10k and $50k shortcuts. It shows estimated quote-side output, modeled price impact and effective price versus spot.

GeckoTerminal's pool-list response provides aggregate TVL, not both current token reserve balances. The estimator therefore assumes a balanced 50/50 constant-product pool (x × y = k). It is not a live route quote; concentrated, dynamic or imbalanced pools can differ materially. PoolTrace never executes the hypothetical exit.

Liquidity Radar also includes a stress lab and LP planner. These are scenario models using explicit assumptions and user-entered inputs; they are not protocol-specific quotes, return forecasts or trading recommendations.

## Local research and saved data

- **Watchlist:** up to 20 valid pool addresses, stored in the current browser.
- **Liquidity history:** fresh snapshots are recorded while the workspace is open, for up to 40 rankable pools, no more often than every five minutes per pool. The browser retains up to 2,400 records from the last 30 days. This is not continuous server-side monitoring or historical backfill.
- **Saved research:** up to 12 JSON evidence reports are stored locally in the browser. Reports are not synced to an account or another device. Export a copy if it needs to be preserved elsewhere.
- **Refresh preference:** automatic pool-list refresh can be switched on or off in Settings.

## Data sources and attribution

- **GeckoTerminal API v2** supplies Solana pool discovery, search, reported pool metrics, OHLCV history and recent swaps.
- **CoinGecko Pro Onchain API** supplies provider-reported liquidity add/remove events for supported pools.
- **Solana mainnet JSON-RPC** supports read-only pool-account and transaction verification.
- **Solscan** provides independent links to transaction signatures and sender addresses.

Attribution: **Built with CoinGecko API**. See the [CoinGecko API documentation](https://docs.coingecko.com/reference/introduction).

The CoinGecko API key is read only by server-side Vercel routes through the COINGECKO_API_KEY environment variable. It must never be placed in frontend code, exposed through a VITE_ variable, or committed to Git.

## Data integrity and product limits

- Pool and event figures are provider-reported and represent bounded samples, not a complete Solana-wide ledger.
- High-severity anomalous pool records remain inspectable but are excluded from headline rankings and market signals.
- Missing provider fields remain unavailable; they are not silently converted to zero.
- DEX totals and shares cover only the current loaded pool set.
- Net buy volume is trading flow, not liquidity-provider flow.
- Same-sender patterns are observations, not proof of common ownership or direct liquidity movement.
- The exit estimator and stress lab are transparent proxies, not executable quotes.
- Watchlists, history and saved research are browser-local; they are not cloud-synced accounts or continuous server-side monitoring.
- PoolTrace is read-only and does not connect wallets, request signatures, submit transactions, trade or custody assets.

## Run locally

Requirements: Node.js 26. The workspace uses React Router 7.18.7.

~~~bash
npm ci
npm audit --audit-level=high
npm run dev
~~~

For the Vercel serverless API routes, use npx vercel dev with COINGECKO_API_KEY set in your local environment. Never commit the key. The optional SOLANA_RPC_URL must be an HTTPS Solana mainnet RPC endpoint.

## Automated checks

~~~bash
npm run build
npm run test:api
npm run test:responsive
npm run smoke:provider
~~~

The build workflow audits dependencies and fails on high-severity npm advisories, then runs the frontend build, API regression tests and Playwright checks at desktop, tablet and mobile sizes. The API suite also checks the Vercel SPA rewrite rules and confirms they do not capture serverless API routes. The responsive suite exercises every workspace destination, trailing-slash deep links, active navigation state and mobile drawer close behaviour, in addition to layout and core interactions. The provider smoke test calls the public production deployment, checks Overview and Radar deep links with and without trailing slashes, and exercises real provider-backed endpoints; do not run it repeatedly in a short period.

## Latest verification

The post-merge production provider smoke check passed on **8 December 2026**. It verified the landing page and Overview/Radar deep links (including trailing-slash routes), returned 20 pools from each supported GeckoTerminal DEX feed, received three CoinGecko Pro Onchain liquidity-event records for the sampled PumpSwap pool, and confirmed the sampled pool account through Solana mainnet JSON-RPC. [View the successful post-merge production smoke run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48114570914).

The protected Preview branch was also checked through authenticated Vercel access on 8 December 2026: landing and Radar deep links returned HTTP 200; PumpSwap and Meteora DAMM v2 discovery each returned 20 pools; sampled CoinGecko liquidity-event requests returned provider records; and Solana mainnet RPC confirmed the sampled pool account. This is a point-in-time sample check, not a full ten-pool scan or a guarantee of continuous availability.

## Submission checklist

- [x] Public GitHub repository
- [x] CoinGecko attribution and API-use explanation
- [x] Meaningful Solana integration explanation
- [x] Production provider smoke check passed on 8 December 2026
- [ ] Confirm complimentary CoinGecko Analyst key claim by 12 December 2026, 23:59 UTC
- [ ] Re-run a fresh end-to-end Radar scan immediately before submission
- [ ] Capture two to four screenshots from real production data
- [ ] Record a demo video of no more than three minutes
- [ ] Submit on Superteam Earn before 15 December 2026, 23:59 UTC

Use real production data for submission evidence; do not use Playwright fixtures or synthetic screenshots.

## Project documentation

- [Hackathon submission notes](docs/hackathon-submission.md)
- [Three-minute demo script](docs/demo-script.md)
- [Technical reference](docs/technical-reference.md)
- [UI and data QA checklist](design-qa.md)

## Project layout

- src/App.jsx — landing page and BrowserRouter entry
- src/Dashboard.jsx — workspace shell, route map, navigation and Overview
- src/SecondaryPages.jsx — DEX Overview, Trade Activity, Market Signals and Settings
- src/LiquidityRadarPage.jsx — Radar scan, event evidence, history, stress lab and LP planner
- src/PoolExitEstimator.jsx — read-only pool exit estimator
- src/services/ — provider clients, data-quality rules, calculations, local history and saved research
- api/ — Vercel server-side provider and Solana verification routes
- scripts/responsive-check.mjs — Playwright UI and navigation checks
- docs/ — public product, demo and technical documentation

## Security

Set COINGECKO_API_KEY as a sensitive server-side Vercel environment variable. Optional SOLANA_RPC_URL must be HTTPS. Never expose secrets in frontend variables, screenshots, issue reports or commits.
