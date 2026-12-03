# PoolTrace

PoolTrace is a Solana liquidity intelligence interface for discovering pools, following liquidity movements, and inspecting on-chain liquidity events.

## Current implementation

- Responsive public landing page with PoolTrace branding and Solana-inspired artwork
- Launch App opens the `/app` workspace
- Overview dashboard with liquidity metrics, TVL trend chart, net-flow bars, and top liquidity movements
- Pool Explorer with working search and DEX, liquidity, volume, and age filters
- Pool Detail with watchlist controls, price/liquidity/volume chart modes, and detail tabs
- Liquidity Radar with an interactive DEX relationship graph and liquidity-share chart
- Event Intelligence with event categories, DEX filters, and sender-copy controls
- Watchtower alerts, saved-pool Watchlist, and Settings preferences
- Responsive sidebar drawer for mobile layouts
- No wallet connection on the public landing page

## Preview data notice

The workspace currently uses a clearly labelled sample dataset for interface development and interaction testing. The displayed figures are not live market data and do not represent verified on-chain activity. CoinGecko and Solana data services will be connected in a separate data-layer implementation.

## Stack

- React 18 and Vite 6
- React Router for the `/` and `/app` routes
- Recharts for liquidity, price, volume, and distribution charts
- React Flow for the DEX relationship graph
- Phosphor Icons for interface iconography
- Space Grotesk, Inter, and DM Mono typography

## Run locally

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Run `npm run dev`.
4. Open the local URL printed by Vite.

## Production build and checks

- Run `npm run build` to create the production build in `dist`.
- Run `npm run preview` to inspect the production build locally.
- Run `npm run test:responsive` to exercise landing and workspace layouts, navigation, filters, charts, and controls across desktop, tablet, and mobile viewports.

## Product direction

The next engineering stage is the verified data layer: supported Solana DEX pool discovery, liquidity add/remove event indexing, TVL and volume aggregation, freshness indicators, and risk/alert rules. The UI should only display live or historical values after their source and update time are verified.
