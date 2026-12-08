# PoolTrace — three-minute demo script

**Goal:** Show one real Solana liquidity investigation from data quality to independently inspectable evidence. Keep the recording under three minutes.

Use the public production deployment after running a fresh provider smoke check. Do not use Playwright fixtures or synthetic market records as demo evidence. If the provider returns no usable event sample, show the honest empty state rather than inventing a result.

## 0:00–0:20 — Introduce the problem

**On screen:** PoolTrace landing page.

**Say:**

"PoolTrace is a read-only Solana liquidity-intelligence workspace. It helps researchers discover pools, spot provider-data anomalies, investigate liquidity additions and removals on supported DEXes, and inspect the underlying transaction evidence. It does not need a wallet and it never asks users to trade."

## 0:20–0:45 — Show the $456M case

**On screen:** The dated $456M illusion case study and the four guided presets.

**Say:**

"One historical GeckoTerminal response showed $483.59 million of raw reported TVL in twenty loaded pools. A single flagged USDT/USDT record represented 94.4 percent of that sample. After twelve high-severity records were excluded, eight rankable pools represented $27.30 million. That is a loaded-sample data-quality example, not total Solana TVL and not proof of fraud."

## 0:45–1:05 — Discover live pools

**On screen:** Open the workspace, then Pool Explorer. Show live pool rows, DEX names, reported TVL and 24-hour movement.

**Say:**

"Pool discovery and market context come from GeckoTerminal. PoolTrace keeps suspicious records inspectable but prevents high-severity anomalies from distorting headline rankings. Missing provider values remain unavailable."

## 1:05–1:35 — Run Liquidity Radar

**On screen:** Open Liquidity Radar, start a fresh scan and show selected pools, successful requests, empty pools and failures.

**Say:**

"Radar discovers supported PumpSwap and Meteora DAMM v2 pools, selects up to ten rankable pools, and requests up to fifty recent liquidity events per pool from CoinGecko. The coverage panel shows exactly what returned. This is a bounded provider sample, not a complete Solana-wide event history."

## 1:35–2:05 — Inspect a removal and a possible sequence

**On screen:** Open a large-removal observation, compare the event value with current reported TVL, then inspect the event and sender links.

**Say:**

"Large-removal observations require both an absolute event threshold and a percentage of current reported TVL. Radar can also show a possible remove-then-add sequence when the same transaction sender appears across pools within six hours. A sender can be a router or intermediary, so this is an address pattern—not proof of common LP ownership or movement of the same funds."

## 2:05–2:30 — Verify on Solana

**On screen:** Open the Solscan transaction reference, then show PoolTrace's read-only verification result for the pool or transaction.

**Say:**

"Each event links to a Solscan reference. PoolTrace can also ask Solana mainnet JSON-RPC whether the pool account exists and inspect the returned transaction status. This is independent evidence to review, not a security audit."

## 2:30–2:50 — Save or export the evidence

**On screen:** Save research, show the saved report, then export the CSV or JSON receipt.

**Say:**

"The investigation can be kept in this browser or exported as a CSV and a JSON receipt. The SHA-256 digest helps detect later content changes when the hash is retained independently; it is not a digital signature or proof that the source data is accurate."

## 2:50–3:00 — Close

**On screen:** Return to the Liquidity Radar or landing page.

**Say:**

"PoolTrace makes Solana liquidity data easier to question and verify. It is transparent about coverage, careful about anomalies, and read-only by design."

## Recording checklist

- Run npm run smoke:provider immediately before recording.
- Open the public production URL, not a protected Preview URL.
- Use a fresh real Radar scan; record the actual selected-pool and event counts.
- Keep wallet and transaction execution out of the recording.
- Do not call a sender match proof of LP identity or common ownership.
- Do not call the exit estimate a live DEX quote.
- If an endpoint is rate-limited or unavailable, show the recorded failure state honestly.
- Keep the final edit below three minutes.
