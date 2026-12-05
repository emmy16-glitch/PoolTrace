# PoolTrace

PoolTrace is a Solana DEX pool dashboard powered by live GeckoTerminal API v2 data.

## What currently works

- Live Solana top-pool discovery, ordered by reported 24-hour volume
- GeckoTerminal pool search for Solana tokens and pool names
- Pool filters for DEX, minimum liquidity, and minimum 24-hour volume
- Current pool liquidity, 24-hour volume, base-token price, price change, age, and transaction counts when supplied by the provider
- Pool-specific historical price and volume charts from real OHLCV candles
- Pool-specific recent trade feed with transaction links to Solscan
- DEX liquidity and volume summaries calculated from the pools currently returned by the API
- Browser-persisted watchlist addresses, refreshed from the provider
- Transparent market signals calculated from explicit thresholds on provider-reported metrics
- Manual refresh and optional 60-second refresh of the top-pool list

## Data integrity rules

- The frontend contains no sample market figures or fabricated pool, trade, event, or alert records.
- Missing provider fields display as unavailable; they are not silently converted to zero.
- Totals and DEX shares are explicitly scoped to the pools returned by the current API response. They are not presented as total Solana-wide TVL.
- Net buy volume is labelled as trading flow, not liquidity-provider flow.
- The public GeckoTerminal API does not provide the LP add/remove event history or historical TVL snapshots used by some analytics products. PoolTrace does not simulate those features.
- Risk scores, holder analytics, AI insights, and cross-pool LP event detection are not shown because they are not currently backed by a verified data source.
- Market signals are threshold-based observations, not security audits or exploit detections.

## Data provider

PoolTrace uses the public GeckoTerminal API v2:
- Base URL: https://api.geckoterminal.com/api/v2
- Network: `solana`
- Provider documentation: https://api.geckoterminal.com/docs/index.html

The public API is beta and rate limited. The dashboard caches responses in memory and only automatically refreshes the top-pool list once per minute. Search and detail requests are user initiated.

## Stack

- React 18 and Vite 6
- React Router
- Recharts
- Phosphor Icons

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

## Build and checks

- `npm run build` creates the production build in `dist`.
- `npm run preview` serves the production build locally.
- `npm run test:responsive` runs responsive UI checks with provider responses mocked only inside the test runner. These fixtures are not bundled into the product.
