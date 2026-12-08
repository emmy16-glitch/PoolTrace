# PoolTrace UI and data QA

**Last updated:** 8 December 2026  
**Scope:** public landing page, all workspace routes, navigation, responsive layout, data integrity and evidence presentation.

## Product and visual constraints

- The public landing page is wallet-free. No wallet connection, signature prompt or trading action belongs in the current release.
- Preserve the dark navy identity, violet active states, cyan/teal data accents, Space Grotesk display type, Inter body type and DM Mono data labels.
- Reference images are visual direction only. Their sample prices, TVL, pool counts, wallets, alerts and event rows must never be copied into production.
- Production screens show provider-backed values or clearly labelled derived calculations. Missing values remain unavailable; they are not silently formatted as zero.
- Aggregates state their coverage and are limited to the currently loaded provider response.
- Desktop, tablet and mobile layouts must remain usable without page-level horizontal overflow.

## Implemented screens

- [x] Public landing page: product identity, live-data scope, four guided presets, methodology, provider attribution and workspace navigation.
- [x] Overview: loaded-set liquidity, 24-hour volume, transactions, pool count, data-quality coverage, top pools and DEX distribution.
- [x] Pool Explorer: live search, DEX filter, minimum-liquidity and minimum-volume filters, sorting, comparison and watchlist actions.
- [x] Pool Detail: provider metrics, price/volume OHLCV, recent trades, supported liquidity-event view, read-only verification and hypothetical exit estimate.
- [x] DEX Overview: reported liquidity share and volume grouped by DEX within the loaded pool set.
- [x] Trade Activity: returned swap records, buy/sell summary, volume coverage, wallet and Solscan transaction links.
- [x] Liquidity Events: CoinGecko add/remove records for supported pools, event filters, sender/transaction links and cursor pagination.
- [x] Liquidity Radar: supported-pool discovery, scan coverage, large-removal observations, possible same-sender sequences, event evidence and CSV export.
- [x] Liquidity Radar Stress test: hypothetical withdrawal and order-size model with explicit balanced-reserve assumptions.
- [x] Liquidity Radar History: browser-local snapshots and configurable threshold observations.
- [x] Liquidity Radar LP planner: idealized balanced LP versus hold scenario with user-entered fee assumptions.
- [x] Market Signals: transparent threshold observations calculated only when required provider metrics are present.
- [x] Watchlist: up to 20 browser-local pool addresses and saved research reports.
- [x] Settings: automatic refresh preference, source disclosure, provider coverage and watchlist management.

## Navigation map

| Route | Expected page | Desktop navigation | Mobile quick nav |
|---|---|---|---|
| /app | Overview | Workspace | Home |
| /app/explorer | Pool Explorer | Explore | Explore |
| /app/dex | DEX Overview | Explore | Explore |
| /app/trades | Trade Activity | Explore | Explore |
| /app/liquidity-events | Liquidity Events | Intelligence | Activity |
| /app/radar | Liquidity Radar | Intelligence | Activity |
| /app/signals | Market Signals | Intelligence | Activity |
| /app/watchlist | Watchlist | Saved | Saved |
| /app/settings | Settings | Saved | Saved |
| /app/pools/:address | Pool Detail | Explore | Explore |

The mobile drawer contains all workspace routes. The bottom quick navigation is a shortcut, not a replacement for the full route list. Active destinations use aria-current="page". Liquidity Radar exposes Activity, Stress test, History and LP planner as in-page sections.

## Interaction and accessibility checks

- [x] Landing desktop navigation and mobile menu open/close.
- [x] Landing feature cards and four guided presets navigate to their intended workspace destinations.
- [x] Grouped workspace navigation includes all nine primary destinations.
- [x] Mobile Home, Explore, Activity and Saved shortcuts navigate to the correct route and update the active state.
- [x] Mobile drawer closes after route selection, Escape and scrim activation.
- [x] Browser back/forward and direct deep links close the mobile drawer.
- [x] Route matching accepts trailing slashes; unknown workspace paths return to Overview.
- [x] Sidebar and mobile quick navigation expose the current destination with aria-current.
- [x] Keyboard skip links move focus to the main workspace content.
- [x] Visible focus styles, descriptive button labels and reduced-motion rules are present.
- [x] Mobile pool rows use explicit grid areas; watch/compare targets meet the tested minimum size.
- [x] Desktop, tablet and mobile checks assert no page-level horizontal overflow.

These checks are targeted automated checks, not a certification of full WCAG 2.2 AA conformance. Physical-device testing with assistive technology remains valuable before a broad public release.

## Data integrity checks

- GeckoTerminal API v2 supplies Solana pool discovery, search, current pool metrics, OHLCV history and recent swaps.
- CoinGecko Pro supplies provider-reported liquidity add/remove events for supported PumpSwap and Meteora DAMM v2 pools.
- Solana mainnet JSON-RPC supports read-only pool-account and transaction verification.
- Liquidity-event amounts are positive token quantities; the provider event kind determines add or remove.
- DEX totals and shares cover only the loaded provider response. Missing TVL or volume fields are excluded and their coverage is shown.
- Transaction totals are shown only when both buy and sell counts are present.
- Net buy volume is trading flow, not liquidity-provider flow.
- High-severity anomalies remain inspectable but are excluded from headline rankings and signals.
- Market Signals are threshold observations, not security audits or exploit detection.
- Sender matching is not beneficial LP identity or proof that the same funds moved.
- Test fixtures are isolated in the automated test runner and are not bundled into production.

## Explicitly deferred

- Historical TVL charts and a complete historical liquidity-event ledger.
- Holder distribution, holder concentration and wallet clustering.
- Beneficial LP identity or proof that liquidity moved between pools.
- AI insights, exploit detection, security scores and automated risk grades.
- Push, email or external alert delivery.
- Wallet connection, wallet signatures, trading and custody.
- DEX heatmaps and network-flow charts until comparable provider coverage supports them.

## Automated verification

The GitHub Actions build workflow runs:

- npm audit --audit-level=high
- npm run build
- npm run test:api
- npm run test:responsive

The Playwright suite covers seven viewports:

- Desktop: 1536×1024 and 1280×800
- Tablet: 768×1024
- Mobile: 430×932, 390×844, 360×800 and 320×740

The browser suite uses isolated provider fixtures to check layout and interactions. It covers the landing page, workspace routes, direct route loading, trailing slashes, mobile navigation, guided presets, pool detail, event filtering and pagination, Radar tabs, saved reports, settings, CSV/JSON exports, keyboard skip links, long labels and row geometry. Fixtures are test-only; they are not evidence of live provider availability. The production provider smoke also checks the deployed Overview and Radar routes with and without trailing slashes.

## Current verification — 8 December 2026

- [x] Frontend build and API regression suite passed on app-code commit f49b110; GitHub Actions run [#226](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48105184932).
- [x] Responsive Playwright checks passed at all seven viewports, including horizontal overflow, overlap and mobile pool-row geometry checks.
- [x] Landing and Radar deep links on the protected Preview returned HTTP 200 through authenticated Vercel access.
- [x] Preview GeckoTerminal PumpSwap and Meteora DAMM v2 page-one feeds each returned 20 pools.
- [x] Sampled Preview CoinGecko liquidity-event requests returned provider records.
- [x] Preview Solana mainnet RPC verification confirmed the sampled pool account exists.
- [x] Post-merge production provider smoke passed on 8 December 2026, including trailing-slash route checks; [successful workflow run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48114570914).

Preview deployments are protected by Vercel Authentication. Anonymous GitHub runners receive an authentication redirect; the protected Preview provider check was therefore performed with authenticated Vercel access. Production remains the public automated provider-smoke target.

## Remaining release tasks

- [ ] Review the production deployment on a physical phone and tablet.
- [ ] Capture two to four screenshots from real production data, not Playwright fixtures.
- [ ] Record the final end-to-end demo of no more than three minutes.
- [ ] Re-run the provider smoke and one fresh Radar scan immediately before submission.
