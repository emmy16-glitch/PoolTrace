# Long Tail hackathon submission notes

**Project:** PoolTrace  
**Feature:** Liquidity Radar  
**Track:** Trading & Financial Markets  
**Build window:** 1–15 December 2026  
**Submission deadline:** 15 December 2026, 23:59 UTC

## One-sentence pitch

PoolTrace flags anomalous Solana liquidity records before they distort pool rankings, then helps researchers investigate supported liquidity additions and removals and inspect the underlying transaction evidence.

## The $456M illusion — verified historical case study

At **7 December 2026, 19:30 WAT**, one GeckoTerminal API v2 response contained 20 Solana pools with **$483.59M raw provider-reported TVL**. A flagged USDT/USDT record represented **94.4%** of that loaded sample. PoolTrace excluded **12 anomalous records**, leaving **$27.30M across 8 rankable pools**—a **$456.29M** raw-to-rankable difference.

These figures describe one historical 20-pool provider response, not total Solana TVL. The anomaly checks included confusable token symbols, the same token on both sides and an extreme reported price change. A data-quality anomaly is not proof of fraud or manipulation.

## Four guided investigations

The landing page and workspace Overview offer four one-click entry points:

- **The $456M illusion:** compare the current loaded-set raw and rankable totals with the dated historical case.
- **PumpSwap drain:** inspect the largest live PumpSwap removals and their Solscan evidence.
- **Whale moves pool to pool:** look for a same-sender remove-then-add sequence, or show that no sequence appeared in the returned sample.
- **Top real pools:** rank the current loaded, non-anomalous provider sample by 24-hour volume.

These presets make the first investigation easier to follow. They do not fabricate missing market data or imply that the historical case study is current.

## Read-only exit-cost estimator

Pool Detail includes $1k, $10k and $50k hypothetical exit shortcuts. It displays modeled quote-side output, price impact and effective price versus spot.

GeckoTerminal supplies aggregate TVL rather than both current token reserves. The estimate therefore uses a balanced 50/50 constant-product proxy, not a live route quote. Concentrated, dynamic or imbalanced pools can differ materially. No trade is executed.

## What Liquidity Radar does

Liquidity Radar is a cross-pool investigation workflow, not just a pool list or price chart.

1. Discovers supported PumpSwap and Meteora DAMM v2 pools from GeckoTerminal DEX feeds.
2. Checks up to five discovery pages per supported DEX and records failed or fallback pages.
3. Selects up to ten rankable pools using current provider-reported TVL.
4. Requests up to fifty recent CoinGecko liquidity events per pool, with two requests in flight.
5. Summarizes the returned event sample, including additions, removals and events within the last 24 hours.
6. Flags large removals only when both the event USD value and event-to-current-reported-TVL comparison cross explicit thresholds.
7. Identifies possible remove-then-add sequences when the same provider-reported transaction sender appears across pools within six hours.
8. Links events and senders to Solscan and supports read-only Solana RPC verification.
9. Exports CSV evidence and a JSON receipt with a SHA-256 content digest.

## Why CoinGecko is meaningful

CoinGecko supplies core liquidity-event data, not only a decorative price feed.

- GeckoTerminal API v2 supplies the Solana pool universe, reported liquidity, volume, OHLCV candles and recent swaps.
- CoinGecko Pro Onchain API supplies the provider-reported liquidity add/remove records used by Liquidity Radar.
- The protected Vercel route keeps COINGECKO_API_KEY on the server. It is not included in browser code or committed to Git.
- The UI attributes CoinGecko and distinguishes provider data from PoolTrace calculations.

## Why Solana is meaningful

- The application works with Solana pool addresses and Solana DEX records.
- Liquidity events refer to Solana transaction signatures and sender addresses.
- Solscan links let reviewers inspect transaction and address references independently.
- The read-only verification route queries Solana mainnet JSON-RPC for pool-account or transaction evidence.
- The application is read-only: no wallet connection, wallet signature, transaction submission or asset custody is required.

## Interpretation limits to say out loud

- The scan covers supported PumpSwap and Meteora DAMM v2 pools discovered in a bounded set of DEX pages; it is not every Solana pool.
- Each pool contributes at most the latest 50 events in a scan. A next cursor means older events were not included.
- The event sample is not a complete historical ledger.
- Event value divided by current reported TVL is not TVL at the historical event block.
- A transaction sender may be a router or intermediary. Matching sender addresses do not prove common beneficial LP ownership or direct movement of the same funds.
- A threshold observation is not proof of malicious activity, exploit detection, an audit or a trading recommendation.
- The exit estimator uses aggregate TVL as a balanced 50/50 reserve proxy, not observed reserves or an executable DEX quote.
- The SHA-256 receipt detects content changes when its digest is independently retained; it is not a digital signature, trusted timestamp or proof that provider data is accurate.

## Live verification before recording

The post-merge production provider smoke check passed on **8 December 2026**. It verified the landing page and Overview/Radar deep links (including trailing-slash routes), returned 20 pools from each supported GeckoTerminal DEX feed, received a CoinGecko Pro Onchain liquidity-event response, and confirmed the sampled pool account through Solana mainnet JSON-RPC. [View the successful post-merge production run](https://github.com/emmy16-glitch/PoolTrace/actions/runs/48114570914).

The protected Preview branch was also checked through authenticated Vercel access on 8 December 2026. The landing page and Radar deep link returned HTTP 200; PumpSwap and Meteora DAMM v2 discovery each returned 20 pools; sampled CoinGecko liquidity-event requests returned provider records; and Solana mainnet RPC confirmed the sampled pool account. This was a sample check, not a full ten-pool scan.

Run the production smoke check from the repository root:

~~~bash
npm run smoke:provider
~~~

By default it targets https://pooltrace.vercel.app. It makes real provider requests; do not run it repeatedly in a short period. Rerun immediately before recording because every result is point-in-time.

Vercel Preview deployments are protected by Vercel Authentication. Use authenticated Vercel access for Preview checks; do not disable Preview protection just to allow an anonymous CI runner.

## Production evidence assets

Capture two to four screenshots from the live production app after a successful smoke check and a fresh Radar scan. Suggested captures:

1. Overview or Explore showing live pool discovery and provider attribution.
2. Liquidity Radar showing scan coverage and event sample.
3. An event detail showing the Solscan transaction reference and RPC verification.
4. A saved/exported evidence report, if the real scan returned useful records.

Use actual production records. Do not use Playwright fixtures, invented event rows, mock prices or synthetic screenshots as hackathon evidence.

## Three-minute demo

Use the detailed [demo script](demo-script.md). Keep the recording focused on one successful live investigation and explain the limitations rather than implying more certainty than the evidence supports.

## Submission checklist

- [ ] Confirm the complimentary CoinGecko Analyst key claim by 12 December 2026, 23:59 UTC.
- [x] Production provider smoke check passed on 8 December 2026.
- [x] Preview provider paths checked with authenticated Vercel access on 8 December 2026.
- [ ] Perform a fresh Liquidity Radar scan and capture two to four production screenshots.
- [ ] Record a demo video no longer than three minutes.
- [ ] Verify public GitHub repository and production demo links.
- [ ] Confirm README CoinGecko attribution and Solana integration explanation.
- [ ] Submit on Superteam Earn before 15 December 2026, 23:59 UTC.
