# PoolTrace

**Solana DEX liquidity intelligence.** Discover pools, investigate provider-reported liquidity additions and removals, and independently inspect the Solana evidence.

- **Live demo:** https://pooltrace.vercel.app
- **Workspace:** https://pooltrace.vercel.app/app/explorer
- **Hackathon:** Long Tail · Trading & Financial Markets · submission deadline 15 December 2026, 23:59 UTC

PoolTrace is a read-only research tool. It does not connect wallets, sign or submit transactions, custody assets, or provide trade instructions.

## What makes PoolTrace different

### Liquidity Radar

Liquidity Radar scans supported Solana PumpSwap and Meteora DAMM v2 pools, retrieves recent CoinGecko liquidity add/remove events, highlights rule-based observations, and lets researchers inspect the related transaction and sender in Solscan.

- Up to 10 supported pools per scan, selected by reported TVL.
- Up to 50 recent events per pool; two event requests in flight.
- Large-removal observations use explicit event-value and current-reported-TVL thresholds.
- Possible cross-pool patterns are based on matching provider-reported transaction senders—not proof of common LP ownership or direct fund movement.
- CSV exports and SHA-256 JSON evidence receipts preserve the returned sample and its limitations.

### Pool research

- Discover and filter live Solana pools.
- Inspect reported liquidity, 24-hour volume, price movement, trades and OHLCV history.
- Compare pools and review transparent market-signal triggers.
- Save watchlists and research locally in the current browser.

## Data sources and Solana integration

- **GeckoTerminal API v2** supplies pool discovery, pool metrics, OHLCV candles and recent swaps.
- **CoinGecko Pro Onchain API** supplies add/remove liquidity-event records for supported pools. The protected Vercel API route reads `COINGECKO_API_KEY` server-side; the credential is never placed in the browser bundle.
- **Solana mainnet JSON-RPC** independently checks pool-account and transaction evidence. Solscan links make the underlying references easy to inspect.

Attribution: **Built with CoinGecko API**. See [CoinGecko API documentation](https://docs.coingecko.com/reference/introduction).

## Important data limitations

PoolTrace reports provider data and bounded samples, not a complete Solana-wide ledger. Liquidity-event coverage is limited to the supported DEXes and the provider's available history. Event value compared with current TVL is not historical TVL. A transaction sender may be a router or intermediary. Same-sender patterns do not establish beneficial ownership. Threshold observations are not security audits, exploit findings, or safety scores.

The liquidity stress lab is an explicitly labelled mathematical proxy, not a live DEX quote. Browser-saved watchlists, history and reports are device/browser-specific; they are not cloud-synced accounts or continuous server-side monitoring.

## Screenshots

Capture two to four screenshots from the live production app after a successful real-provider scan. Do not use Playwright fixture screenshots as product evidence. The screenshot and video checklist is in [docs/hackathon-submission.md](docs/hackathon-submission.md).

## Run locally

Requirements: Node.js 26.

```bash
npm ci
npm run dev
```

For the Vercel API routes, use `npx vercel dev` with `COINGECKO_API_KEY` set in your local environment. Never commit the key or prefix it with `VITE_`.

## Checks

```bash
npm run build
npm run test:api
npm run test:responsive
npm run smoke:provider
```

The first three commands run local build and automated test suites. `smoke:provider` calls the live PoolTrace deployment and real provider-backed endpoints; it uses a small number of requests and should not be run in a tight loop.

## Latest production verification

The production smoke check passed on 8 December 2026. It verified the landing page and Radar deep link (HTTP 200), returned 20 pools from each of the PumpSwap and Meteora DAMM v2 GeckoTerminal feeds, received three provider-reported liquidity events from the CoinGecko Pro Onchain API for the sampled PumpSwap pool, and confirmed the pool account through Solana mainnet JSON-RPC.

[View the successful GitHub Actions run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48024245752). This is a point-in-time check, not a guarantee of continuous provider availability or complete pool coverage.

## Project documentation

- [Hackathon submission checklist and product explanation](docs/hackathon-submission.md)
- [Three-minute demo script](docs/demo-script.md)
- [Archived detailed technical README](docs/technical-reference.md)
- [UI and data QA checklist](design-qa.md)

## Security

Set `COINGECKO_API_KEY` as a sensitive server-side Vercel environment variable for the required deployment environments. Optional `SOLANA_RPC_URL` must be an HTTPS Solana mainnet RPC endpoint. Do not put secrets in frontend variables, screenshots, issue reports or commits.
