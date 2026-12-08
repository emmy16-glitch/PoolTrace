# PoolTrace — Long Tail submission copy

## Short pitch

PoolTrace helps Solana market researchers spot anomalous liquidity records before they distort pool rankings, investigate provider-reported liquidity additions and removals, and follow the underlying transaction evidence. It is a read-only intelligence workspace: no wallet connection, signing, trading, or custody.

## The problem and proof

A single anomalous pool record can dominate a provider's loaded TVL sample and make the rest of the market look much deeper than the rankable data supports.

In a dated GeckoTerminal API v2 snapshot at **7 Dec 2026, 19:30 WAT**, the 20-pool Solana response showed **$483.59M raw reported TVL**. One flagged USDT/USDT record represented **94.4%** of that loaded sample. PoolTrace excluded **12 anomalous records**, leaving **$27.30M across 8 rankable pools** — a **$456.29M** raw-to-rankable difference. These figures are a historical provider-response sample, not total Solana TVL and not proof of fraud.

## What to try

1. **The $456M illusion:** compare current raw and rankable TVL, then inspect the dated anomaly case and the current data-quality flags.
2. **PumpSwap drain:** run or restore Liquidity Radar and inspect the largest PumpSwap removals returned by the provider, including event value, current-TVL comparison, and Solscan transaction links.
3. **Whale moves pool to pool:** check for a same-sender remove-then-add sequence across different pools. If none is present, the app says so and shows a weaker cross-pool sender observation only when the scan supports one.
4. **Top real pools:** inspect the highest-volume rankable pools in the current loaded response after high-severity anomaly quarantine.

## CoinGecko API use

PoolTrace uses GeckoTerminal API v2 for live Solana pool discovery, pool metrics, OHLCV, trades, and the DEX pool feeds used by Liquidity Radar. The CoinGecko Onchain API liquidity-events endpoint supplies provider-reported LP add/remove events for supported Solana DEX pools. The app shows scan coverage and provider limitations, and preserves CoinGecko attribution in the landing page and workspace. The Analyst API key is used only by server-side Vercel routes; it is never shipped to the browser.

## Solana integration

PoolTrace uses read-only Solana RPC verification for transaction evidence and links transaction signatures and sender addresses to Solscan. It does not connect a wallet, request signatures, execute swaps, or custody assets.

## What PoolTrace does not claim

- A same transaction sender is not proof of beneficial LP ownership or direct movement of the same funds.
- Event value divided by current TVL is not historical TVL at the event block.
- The exit-cost estimator is a balanced 50/50 constant-product proxy based on aggregate reported TVL, not a live route quote or executable price.
- A data-quality anomaly is not proof of fraud, an exploit, or a security audit.
- Loaded provider samples are not presented as total Solana-wide TVL.

**Live application:** https://pooltrace.vercel.app/app  
**Source code:** https://github.com/emmy16-glitch/PoolTrace

*Demo video and submission screenshots are intentionally not included in this implementation pass.*
