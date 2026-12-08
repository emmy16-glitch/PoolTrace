# Long Tail hackathon submission notes

**Project:** PoolTrace  
**Feature:** Liquidity Radar  
**Track:** Trading & Financial Markets  
**Build window:** 1–15 December 2026  
**Submission deadline:** 15 December 2026, 23:59 UTC

## One-sentence pitch

PoolTrace flags anomalous Solana liquidity records before they distort pool rankings, then helps researchers investigate supported liquidity additions and removals and inspect the underlying transaction evidence.


## The $456M illusion — verified historical case study

At **7 December 2026, 19:30 WAT**, one GeckoTerminal API v2 response contained 20 Solana pools with **$483.59M raw provider-reported TVL**. A flagged USDT/USDT record represented **94.4%** of that loaded sample. PoolTrace excluded **12 anomalous records**, leaving **$27.30M across 8 rankable pools** — a **$456.29M** raw-to-rankable difference. These figures describe that historical provider response, not total Solana TVL. The anomaly checks included confusable token symbols, the same token on both sides, and an extreme reported price change. A data-quality anomaly is not proof of fraud or manipulation.

## Four guided presets

The landing page and workspace Overview offer four one-click investigations: **The $456M illusion** (current raw versus rankable TVL plus the dated case study), **PumpSwap drain** (largest provider-reported PumpSwap removals with current-TVL comparisons and Solscan links), **Whale moves pool to pool** (same-sender remove-then-add sequence, or an explicit no-sequence result), and **Top real pools** (current loaded sample ranked by 24-hour volume after anomaly quarantine). Each preset navigates to the relevant workspace view. Live data is provider-backed; missing data remains unavailable.

## Read-only exit-cost estimator

Pool detail includes $1k, $10k and $50k hypothetical exit shortcuts and displays modeled quote-side output, price impact and effective price versus spot. GeckoTerminal supplies aggregate TVL rather than both current token reserves, so the calculation is a balanced 50/50 constant-product proxy, not a live route quote. Concentrated, dynamic or imbalanced pools may differ materially. No trade is executed.

## What the hackathon feature does

Liquidity Radar is a cross-pool investigation workflow, not just a pool list or price chart.

1. Discovers supported PumpSwap and Meteora DAMM v2 pools from GeckoTerminal DEX feeds.
2. Selects up to ten rankable pools using provider-reported TVL.
3. Requests up to 50 recent CoinGecko liquidity events per pool, with two requests in flight.
4. Summarizes the returned sample, including additions, removals and events within the last 24 hours.
5. Flags large removals when both the USD event value and event-to-current-reported-TVL comparison pass explicit thresholds.
6. Identifies possible remove-then-add sequences when the same provider-reported transaction sender appears across pools within six hours.
7. Links event transactions and sender addresses to Solscan.
8. Exports CSV data and a JSON evidence receipt with a SHA-256 digest.

## Why CoinGecko is meaningful

CoinGecko is used for the core LP activity signal, not only a decorative price widget.

- GeckoTerminal API v2 supplies the supported Solana pool universe, reported liquidity, volume, OHLCV candles and recent swaps.
- CoinGecko Pro Onchain API supplies the provider-reported liquidity add/remove event records used by Liquidity Radar.
- The protected Vercel route keeps `COINGECKO_API_KEY` on the server. It is not included in browser code or committed to Git.
- The UI attributes CoinGecko and distinguishes provider data from PoolTrace calculations.

## Why Solana is meaningful

- The application works with Solana pool addresses and Solana DEX records.
- Liquidity events refer to Solana transaction signatures and sender addresses.
- Solscan links let a reviewer inspect the transaction and address independently.
- `/api/solana/verify` can query Solana mainnet JSON-RPC for a pool account or transaction status and slot.
- The application is read-only: no wallet connection, wallet signature, transaction submission or asset custody is required.

## What is new and demonstrable

- Cross-pool LP event discovery across two supported DEX families.
- Four guided, one-click investigations that lead a first-time reviewer to the product’s strongest evidence.
- A transparent read-only pool exit estimator that clearly labels its balanced-reserve assumption.
- Explicit scan coverage, empty results, failed requests and pagination visibility.
- Large-removal observations with transparent thresholds.
- Possible same-sender cross-pool sequences, with ownership caveats.
- Transaction-level Solscan references and read-only RPC verification.
- Downloadable CSV and reproducible JSON/SHA-256 evidence receipts.

## Interpretation limits to say out loud

- The scan covers only supported PumpSwap and Meteora DAMM v2 pools discovered in the selected DEX pages; it is not every Solana pool.
- Each pool contributes at most the latest 50 events in the current scan. A next cursor means older events were not included.
- The event sample is not a complete historical ledger.
- Event value divided by current reported TVL is not TVL at the historical event block.
- A transaction sender may be a router or intermediary. Matching sender addresses do not prove common beneficial LP ownership or direct movement of the same funds.
- A threshold observation is not proof of malicious activity, an exploit detection, an audit or a trading recommendation.
- The exit estimator uses aggregate TVL as a balanced 50/50 reserve proxy, not observed reserve balances or an executable DEX quote.
- The current SHA-256 receipt detects payload changes when its digest is independently trusted; it is not a digital signature, trusted timestamp or proof that provider data is accurate.

## Live verification before recording

The production smoke check passed on 8 December 2026. It verified both supported DEX pool feeds (20 pools each), a successful CoinGecko Pro Onchain liquidity-events response (three records in the tested PumpSwap sample), and Solana mainnet RPC pool-account verification. [View the successful GitHub Actions run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48024245752). Rerun immediately before recording because this result is point-in-time.

Run from the repository root:

```bash
npm run smoke:provider
```

By default this checks `https://pooltrace.vercel.app`. It verifies the landing page and Radar deep link, discovers candidate pools from both supported DEX feeds, confirms at least one successful CoinGecko liquidity-events response, then checks the selected pool account through Solana mainnet JSON-RPC.

The smoke check makes a small number of requests. Do not run it repeatedly in a short period. The GitHub Actions workflow also supports manual execution and a daily scheduled check.

A passing smoke test proves the tested endpoints worked at that time; it does not prove complete provider coverage or uninterrupted availability.

## Production evidence assets

Capture two to four screenshots from the live production app after a successful smoke check and a fresh Radar scan. Suggested captures:

1. Explore page showing live pool discovery and provider attribution.
2. Liquidity Radar showing scan coverage and event sample.
3. An event detail showing the Solscan transaction reference and RPC verification.
4. A saved/exported evidence report, if the real scan returned useful records.

Use actual production records. Do not use Playwright fixtures, invented event rows, mock prices or synthetic screenshots as hackathon evidence.

## Three-minute demo

Use the detailed [demo script](demo-script.md). Keep the recording focused on one successful live investigation and explain the limitations rather than implying more certainty than the evidence supports.

## Submission checklist

- [ ] Confirm the complimentary CoinGecko Analyst key claim by 12 December 2026, 23:59 UTC.
- [x] Run the production provider smoke check successfully (8 December 2026; [successful run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48024245752)).
- [ ] Perform a fresh Liquidity Radar scan and capture two to four production screenshots.
- [ ] Record a demo video no longer than three minutes.
- [ ] Verify public GitHub repository and production demo links.
- [ ] Confirm README CoinGecko attribution and Solana integration explanation.
- [ ] Submit on Superteam Earn before 15 December 2026, 23:59 UTC.
