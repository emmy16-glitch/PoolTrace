# PoolTrace

PoolTrace is a Solana liquidity intelligence interface. This repository currently contains the responsive public landing page; the analytics workspace and data services are planned as later implementation stages.

## Current scope

- Responsive desktop, tablet, and mobile landing page
- PoolTrace wave wordmark and Solana-inspired orbital hero artwork
- Features, Explore, and Docs navigation
- Launch App and Watch Demo interaction previews
- Four product entry points: Liquidity Radar, Pool Explorer, Event Intelligence, and Watchtower
- No wallet connection on the public landing page

## Stack

- React 18
- Vite 6
- Plain CSS with responsive breakpoints
- Inline SVG artwork and icons

## Run locally

1. Install Node.js 20 or newer.
2. Run npm install.
3. Run npm run dev.
4. Open the local URL printed by Vite.

## Production build

Run npm run build. Vite writes the production site to the dist directory. Run npm run preview to inspect the production build locally.

## Next implementation stage

Build the PoolTrace application shell and analytics dashboard, then connect the data layer for pool discovery, liquidity movements, event intelligence, charts, and monitoring. Wallet functionality should be introduced only inside the application where it is needed, never on this public landing page.

## Brand note

PoolTrace is an independent ecosystem project. Solana is referenced to describe the network the product is built for; this project does not imply endorsement by the Solana Foundation.