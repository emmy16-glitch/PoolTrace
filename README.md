# PoolTrace

**PoolTrace flags anomalous Solana liquidity records before they distort pool rankings.**

PoolTrace is a read-only Solana DEX liquidity-intelligence workspace. It compares raw and rankable provider-reported TVL, investigates liquidity additions and removals across supported pools, and links observations to on-chain transaction evidence. It does not connect wallets, sign transactions, trade, or take custody.

- **Live application:** https://pooltrace.vercel.app/app
- **Pool Explorer:** https://pooltrace.vercel.app/app/explorer
- **Liquidity Radar:** https://pooltrace.vercel.app/app/radar
- **Hackathon:** Long Tail · CoinGecko API × Superteam · Trading & Financial Markets
- **Submission deadline:** 15 December 2026, 23:59 UTC

## The $456M illusion — a dated provider snapshot

At **7 December 2026, 19:30 WAT**, a GeckoTerminal API v2 response contained 20 Solana pools with **$483.59M raw provider-reported TVL**. One flagged **USDT/USDT** record represented **94.4%** of that loaded sample. PoolTrace excluded **12 anomalous records**, leaving **$27.30M across 8 rankable pools** — a **$456.29M** difference between raw and rankable TVL.

| Historical loaded-sample measure | Value |
|---|---:|
| Raw provider-reported TVL | $483.59M |
| Rankable TVL after anomaly quarantine | $27.30M |
| Difference excluded from headline rankings | $456.29M |
| Share represented by the flagged record | 94.4% |
| Anomalous records excluded | 12 |
| Rankable pools | 8 of 20 |

**Scope matters:** these figures describe one dated 20-pool provider response, not all Solana TVL. The record was flagged for confusable token symbols, the same token on both sides, and an extreme reported price change. A data-quality anomaly is not proof of fraud, manipulation, or a security issue.

## Try it first

Choose one of the four guided presets on the landing page or at the top of the workspace Overview:

1. **The $456M illusion** — compare the current loaded-set raw and rankable totals with the dated case study.
2. **PumpSwap drain** — run or restore a Liquidity Radar scan and inspect the largest returned PumpSwap removals and Solscan evidence.
3. **Whale moves pool to pool** — look for a same-sender remove-then-add sequence. If none exists, the app says so instead of inventing one.
4. **Top real pools** — rank the current loaded provider sample by 24-hour volume after high-severity anomaly quarantine.

Each preset opens the relevant workspace view. Live presets use provider responses; missing data remains unavailable. The dated case study is explicitly historical.

## Liquidity Radar

Liquidity Radar is an evidence-first cross-pool workflow built on PoolTrace's existing pool explorer.

- Discovers supported Solana pools from GeckoTerminal API v2 PumpSwap and Meteora DAMM v2 feeds.
- Scans up to 10 rankable pools, requesting up to 50 recent provider-reported liquidity events per pool.
- Uses explicit thresholds for large removals, requiring both a minimum USD value and a minimum share of current reported TVL.
- Looks for possible cross-pool remove-then-add sequences from matching provider-reported transaction senders.
- Links transactions and sender addresses to Solscan and supports read-only Solana RPC verification.
- Shows discovery pages checked, fallback sort attempts, stale pages and every failed page by DEX, page and message.
- Exports CSV evidence and a JSON receipt with a SHA-256 digest.

A sender may be a router or intermediary. Matching sender addresses do not prove common beneficial LP ownership or that the same funds moved. Event value divided by current TVL is a comparison, not historical TVL at the event block. A threshold observation is not proof of malicious activity.

## Pool exit-cost estimate

Pool detail includes a read-only hypothetical exit estimator with $1k, $10k and $50k shortcuts. It shows an estimated quote-side output, modeled price impact and effective price versus spot.

**Important:** GeckoTerminal's pool-list response provides aggregate TVL, not both current token reserve balances. The estimator therefore uses a clearly labelled balanced 50/50 constant-product proxy (`x × y = k`). It is not a live route quote; concentrated, dynamic or imbalanced pools can differ materially. PoolTrace never executes the hypothetical exit.

## Data sources and attribution

- **GeckoTerminal API v2** supplies Solana pool discovery, reported pool metrics, OHLCV history and recent swaps.
- **CoinGecko Pro Onchain API** supplies provider-reported liquidity add/remove events for supported pools.
- **Solana mainnet JSON-RPC** supports read-only pool-account and transaction verification.
- **Solscan** provides independent links to transaction signatures and sender addresses.

Attribution: **Built with CoinGecko API**. See [CoinGecko API documentation](https://docs.coingecko.com/reference/introduction).

The CoinGecko Analyst API key is read only by server-side Vercel routes through `COINGECKO_API_KEY`. It must never be placed in frontend code, exposed through a `VITE_*` variable, or committed to Git.

## Data integrity and product limits

- Pool and event figures are provider-reported and represent bounded samples, not a complete Solana-wide ledger.
- Serverless in-memory request buckets are best-effort per function instance; Vercel Firewall and provider-side quotas are the edge/provider controls.
- High-severity anomalous pool records remain inspectable but are excluded from headline rankings and market signals.
- Explicit zero-TVL records and zero base-token prices are treated as high-severity data-quality failures; missing fields remain unavailable rather than being treated as zero.
- Missing provider fields remain unavailable; they are not silently converted to zero.
- Same-sender patterns are observations, not proof of common ownership or direct liquidity movement.
- The exit estimator is a balanced reserve proxy, not a quote or trade simulation.
- Watchlists, history and saved research are browser-local; they are not cloud-synced accounts or continuous server-side monitoring.
- PoolTrace is read-only and does not connect wallets, request signatures, submit transactions, trade, or custody assets.

## Run locally

Requirements: **Node.js 26**.

```bash
npm ci
npm run dev
```

For Vercel API routes, use `npx vercel dev` with `COINGECKO_API_KEY` set in your local environment. Never commit the key.

## Automated checks

```bash
npm run build
npm run test:api
npm run test:responsive
npm run smoke:provider
```

The build workflow runs the frontend build, API tests, and Playwright desktop/tablet/mobile checks. The provider smoke test calls the public deployment and real provider-backed endpoints; do not run it repeatedly in a short period.

## Latest production provider verification

The production smoke check passed on **8 December 2026**. It verified the landing page and Radar deep link (HTTP 200), returned 20 pools from each supported PumpSwap and Meteora DAMM v2 GeckoTerminal feed, received three provider-reported liquidity events from the CoinGecko Pro Onchain API for the sampled PumpSwap pool, and confirmed the pool account through Solana mainnet JSON-RPC.

[View the successful GitHub Actions run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48024245752). This is a point-in-time check, not a guarantee of continuous provider availability or complete pool coverage.

## Submission checklist

- [x] Public GitHub repository
- [x] CoinGecko attribution and API-use explanation
- [x] Meaningful Solana integration explanation
- [x] Production provider smoke check passed on 8 December 2026
- [ ] Confirm complimentary CoinGecko Analyst key claim by 12 December 2026, 23:59 UTC
- [ ] Re-run a fresh end-to-end Radar scan immediately before submission
- [ ] Capture two to four screenshots from real production data
- [ ] Record a demo video of no more than three minutes (Emmanuel)
- [ ] Submit on Superteam Earn before 15 December 2026, 23:59 UTC

Screenshots and the demo video are deliberately not created by this implementation pass. Use real production data for submission evidence; do not use Playwright fixtures.

## Project documentation

- [Hackathon submission notes](docs/hackathon-submission.md)
- [Three-minute demo script](docs/demo-script.md)
- [Technical reference](docs/technical-reference.md)
- [UI and data QA checklist](design-qa.md)

## Security

Set `COINGECKO_API_KEY` as a sensitive server-side Vercel environment variable. Optional `SOLANA_RPC_URL` must be an HTTPS Solana mainnet RPC endpoint. Never expose secrets in frontend variables, screenshots, issue reports or commits.
