# PoolTrace UI Design QA

## Reference and target

- Source of truth: the six-screen PoolTrace reference image supplied in the project conversation.
- Landing-page constraint: no Connect Wallet action on the public landing page.
- Workspace entry: Launch App opens `/app` and defaults to Overview.
- Visual system: dark navy surfaces, violet illuminated borders and active states, cyan/teal data accents, Space Grotesk display type, Inter body type, and DM Mono data labels.

## Screen review

- [x] Overview: four liquidity metrics, TVL area chart, net-flow bars, and top liquidity movements.
- [x] Pool Explorer: search, DEX/liquidity/volume/age filters, five reference rows, risk badges, and watchlist controls.
- [x] Pool Detail: selected pool summary, watchlist/share actions, detail tabs, price/liquidity/volume chart modes, pool statistics, and recent events.
- [x] Liquidity Radar: interactive SOL-to-DEX relationship graph, DEX liquidity donut, and net-flow panel.
- [x] Event Intelligence: event category tabs, DEX/time filters, liquidity add/remove table, and sender-copy actions.
- [x] Watchtower: severity filtering and alert cards.
- [x] Watchlist: saved-pool list with add/remove controls.
- [x] Settings: interactive alert-preference switches.
- [x] Shared PoolTrace brand mark and Solana mark used across the landing page and workspace.

## Interaction checks

- [x] Launch App navigates to `/app`.
- [x] Sidebar navigation switches all workspace sections.
- [x] Pool search filters the explorer and selecting a row opens Pool Detail.
- [x] Pool detail tabs and chart metric controls switch views.
- [x] Overview time-range controls update the displayed chart period.
- [x] Network selector changes the selected network label.
- [x] Liquidity Radar DEX filter changes the visible graph nodes.
- [x] Event Intelligence tabs and DEX filter change the event list.
- [x] Watchlist stars add/remove pools.
- [x] Settings switches update their checked state.
- [x] Mobile navigation opens and closes.

## Responsive verification

Automated Playwright checks cover 13 viewports:

- Desktop: 1536×1024, 1536×730, 1440×900, 1366×768, 1280×800
- Tablet: 1024×768, 768×1024
- Mobile: 430×932, 414×896, 390×844, 375×812, 360×800, 320×740

The checks assert:

- no horizontal overflow on the landing page or workspace
- landing hero and four feature tiles remain visible
- Connect Wallet remains absent from the landing page and preview workspace
- the four Overview metric cards and liquidity chart render
- chart curves span their chart containers and the DEX donut renders
- navigation, pool search, detail tabs, event tabs, and settings controls work

## Data and integration boundary

The current UI uses a labelled sample dataset for visual and interaction testing. Displayed values are not live market data. CoinGecko API access, Solana RPC/indexer ingestion, verified pool metadata, and production risk-alert calculations remain separate data-layer work.

## Current QA result

- Production build: passed
- Responsive browser suite: passed
- Browser console/page errors: none detected by the test suite
- Reference screenshots: generated for desktop and mobile workspace screens
