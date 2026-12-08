# PoolTrace UI and Data QA

## Product constraints

- The public landing page is wallet-free. Wallet connection or wallet-specific actions must only be introduced inside the application and only when a real integration is ready.
- Preserve the PoolTrace dark navy visual identity, violet active states, cyan/teal data accents, Space Grotesk display type, Inter body type, and DM Mono data labels.
- The supplied reference images are visual direction only. Their sample prices, TVL, pool counts, risk scores, alerts, wallets, and event rows must never be copied into production.
- Production screens show provider-backed values only. Missing values remain unavailable; they are not silently formatted as zero.
- Aggregate values state their coverage and are limited to the pools returned by the current API response.
- Desktop, tablet, and mobile layouts must remain usable without page-level horizontal overflow.

## Implemented live screens

- [x] Landing page: product identity, live-data scope, feature descriptions, and Launch App navigation; no wallet prompt or demo data.
- [x] Overview: reported pool liquidity, 24H volume, transactions, returned-pool count, top pools, and DEX summaries from the current GeckoTerminal response.
- [x] Pool Explorer: live search, DEX filter, minimum-liquidity and minimum-volume filters, and address-based watchlist actions.
- [x] Pool Detail: current provider metrics, historical price and volume OHLCV, recent trades, and supported liquidity-event tab.
- [x] DEX Overview: reported liquidity share and volume grouped by DEX, scoped to the current loaded pool set.
- [x] Trade Activity: recent swaps for one selected pool, with wallet and Solscan transaction links.
- [x] Liquidity Events: CoinGecko Pro add/remove events, minimum USD and event-type filters, sender/transaction links, and cursor pagination.
- [x] Market Signals: transparent thresholds calculated only when the required provider metrics are present.
- [x] Watchlist: up to 20 saved pool addresses, refreshed from GeckoTerminal.
- [x] Settings: automatic refresh preference, data-source disclosure, provider coverage, and watchlist management.

## Explicitly deferred until verified data or a real integration exists

- Historical TVL charts and liquidity history: the current OHLCV endpoint supplies price and volume candles, not historical TVL snapshots.
- Holder distribution, holder concentration, and holder analytics: no verified holder-data source is integrated.
- Beneficial LP identity and wallet clustering: not inferred. Liquidity Radar reports same transaction-sender patterns from provider event records, not verified LP ownership or proof of funds moving between pools.
- AI insights, exploit detection, security scores, and automated risk grades: no verified source or validated model is integrated.
- Push, email, and external alert delivery: the current Market Signals page is informational and does not claim to notify users.
- Wallet connection and wallet-specific actions: not part of the current live-data implementation.
- DEX heatmaps and network-flow/Sankey charts: deferred until complete, comparable provider coverage supports them.

## Data integrity checks

- GeckoTerminal API v2 supplies Solana pool discovery, search, current pool metrics, OHLCV history, and recent trades.
- CoinGecko Pro supplies provider-reported liquidity add/remove events only for supported PumpSwap and Meteora DAMM v2 pools.
- Liquidity-event amounts are positive token quantities; the provider's event kind determines whether liquidity was added or removed.
- DEX totals and shares cover only the current loaded top-pools response. Missing TVL or volume fields are excluded and their reporting coverage is displayed.
- A transaction total is shown only when both provider buy and sell counts are present.
- Net buy volume is trading flow, not liquidity-provider flow.
- Market signals are threshold-based observations, not security audits or exploit detections.
- Test fixtures are isolated in automated tests and are not bundled into production.

## Automated verification

The GitHub Actions workflow runs:

- `npm run build`
- `npm run test:api`
- `npm run test:responsive`

The Playwright suite covers seven representative viewports:

- Desktop: 1536×1024 and 1280×800
- Tablet: 768×1024
- Mobile: 430×932, 390×844, 360×800, and 320×740

The browser checks verify:

- no page-level horizontal overflow on the landing page or workspace;
- the landing page remains wallet-free and contains no demo button;
- live Overview metrics and chart bars render from isolated API fixtures;
- pool search opens a real pool detail state;
- price history, trades, unsupported liquidity-event states, and DEX breakdown render;
- liquidity-event filtering and cursor pagination work;
- Market Signals, Watchlist, and Settings controls work;
- browser runtime errors are absent.

## Current verification status

Release verification (5 December 2026): the merged main release passed GitHub Actions production build, all 41 API tests, and Playwright responsive checks across seven viewports. The Production Vercel deployment is READY. The configured production CoinGecko key's current plan entitlement and live liquidity-events access still require a successful real-provider request; the automated API tests use test fixtures.


## Hardening additions

- [x] Overview data-quality panel: coverage for liquidity, volume, price, price change, transactions, and net trading flow; freshness and duplicate-address visibility.
- [x] Market Signals: separate evidence and threshold for each observation; adds transaction-count skew without implying volume imbalance.
- [x] Pool Explorer: null-safe minimum filters and client-side sorting by volume, liquidity, absolute price movement, or newest pool.
- [x] Provider resilience: bounded cache, retry/backoff for transient failures, stale-data fallback with an explicit stale state, and hidden-tab refresh pause.
- [x] CoinGecko key handling: server-side Demo/Paid plan detection, correct authentication headers and base URLs, and clear Analyst+ plan messaging.
- [x] Deployment safety: Vercel automatically deploys main; the former hardening branch is excluded from automatic deployments to prevent duplicate preview builds.


- [x] Freshness policy is endpoint-aware: cached pool lists/search/watchlists are labelled stale; pool detail, candles and trades do not silently reuse stale records.
- [x] Rate-limit handling respects short Retry-After values and avoids retrying early when the provider asks for a longer wait.


## Expanded research workflow checks

- [x] Pool Explorer requests subsequent provider pages on demand, caps discovery at ten pages, and removes duplicate pool addresses.
- [x] Cross-pool comparison supports a maximum of three selected pools and displays only provider-backed or explicitly derived metrics.
- [x] Liquidity concentration reports top-pool share, top-five share, and loaded-set HHI; labels explicitly prevent network-wide interpretation.
- [x] Trade Activity summarizes only returned records, exposes buy/sell counts and known volume coverage, and supports side, minimum-size, and sort controls.
- [x] Vercel SPA rewrites cover /app and nested /app/* paths without matching /api routes.
- [x] Sensitive COINGECKO_API_KEY environment variables are configured in Vercel Production and in the branch-scoped hardening Preview environment. The values are not exposed in repository files or browser code.

The hardening feature set was merged into main on 5 December 2026 and deployed to Production. The old hardening branch remains excluded from automatic Vercel deployments.


## Long Tail hackathon feature: Liquidity Radar

- [x] New Liquidity Radar workspace is a distinct feature, not a landing-page reskin.
- [x] Scans up to ten supported pools ordered by current reported TVL, with at most two event requests in flight.
- [x] Retrieves up to 50 recent CoinGecko liquidity events per pool and reports page/scan coverage.
- [x] Large-removal observations require both a minimum event USD value and a minimum event-to-current-reported-TVL ratio.
- [x] Possible cross-pool reallocation requires the same transaction sender to remove in one pool and later add in another within six hours.
- [x] Sender matching is explicitly not described as beneficial LP identity, wallet clustering, or proof that the same funds moved.
- [x] Event rows link to Solscan transaction and sender references.
- [x] Missing TVL, missing event values, failed requests, and partial scan results remain explicit.
- [x] Test fixtures for the Liquidity Radar exist only in the Playwright test runner and are not bundled into production.
- [x] Run `npm run smoke:provider` against the production alias and retain the successful workflow result (8 December 2026; [GitHub Actions run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48024245752)).
- [ ] Capture two to four production screenshots from real provider data.
- [ ] Record a real-data end-to-end demo of no more than three minutes.
- [ ] Complete final submission materials on Superteam Earn.

- [x] Liquidity Radar exports a UTF-8 CSV evidence report with source attribution, pool/event metadata, sender, transaction hash, and Solscan URLs.
- [x] CSV output escapes commas and quotes and preserves a header-only report for an empty event sample.


## Product-wide visual and interaction refresh

- [x] Shared visual tokens are loaded after the landing and workspace styles.
- [x] Landing page hierarchy, CTA language, feature cards, methodology and footer are aligned.
- [x] Inactive demo-video placeholders are replaced with working platform navigation.
- [x] Workspace navigation is grouped into Workspace, Explore, Intelligence and Saved.
- [x] Page headings, buttons, filters, panels, metrics, typography and data-source attribution use shared visual rules.
- [x] Settings content uses the full workspace width rather than an isolated narrow column.
- [x] Mobile metric cards, event panels and Liquidity Radar panels use consistent spacing and readable labels.
- [x] Pool comparison tables collapse into responsive cards, including watchlist and compare actions.
- [x] Keyboard skip links and visible focus styles are present.
- [x] Responsive checks verify landing methodology navigation, feature-copy fit, grouped navigation and mobile pool-card layout.
- [ ] Review the production deployment on a physical phone and tablet after release.



## Production smoke verification — 8 December 2026

- [x] Landing page and `/app/radar` returned HTTP 200.
- [x] GeckoTerminal PumpSwap feed returned 20 pools.
- [x] GeckoTerminal Meteora DAMM v2 feed returned 20 pools using the current `meteora-damm-v2` identifier.
- [x] CoinGecko Pro Onchain API returned three liquidity-event records for the sampled PumpSwap pool.
- [x] Solana mainnet JSON-RPC confirmed the sampled pool account exists and returned its owner and slot.
- [ ] Capture two to four production screenshots and record the final three-minute demo.
