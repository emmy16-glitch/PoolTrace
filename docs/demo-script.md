# PoolTrace — three-minute demo script

**Goal:** Show one real Solana liquidity investigation from pool discovery to independently inspectable evidence. Keep the recording under three minutes.

## 0:00–0:20 — Introduce the problem

**On screen:** PoolTrace landing page.

**Say:**  
"PoolTrace is a read-only Solana liquidity-intelligence workspace. It helps researchers discover pools, inspect liquidity additions and removals on supported DEXes, and verify the underlying transaction evidence. It does not require a wallet or ask users to trade."

## 0:20–0:45 — Discover pools

**On screen:** Open Explore and show live pool rows, DEX names, reported TVL and 24-hour movement.

**Say:**  
"Pool discovery and market context come from GeckoTerminal. The values are provider-reported and the dashboard makes its coverage and data-quality limits visible."

## 0:45–1:30 — Run Liquidity Radar

**On screen:** Open Activity / Liquidity Radar and start a fresh scan. Show selected pools, successful requests, empty pools and failures.

**Say:**  
"Radar discovers supported PumpSwap and Meteora DAMM v2 pools, selects up to ten rankable pools, and requests up to fifty recent liquidity events per pool from CoinGecko. The coverage panel shows what actually returned; this is a bounded sample, not a complete Solana-wide history."

## 1:30–2:10 — Inspect an event

**On screen:** Open a returned event or large-removal observation. Show pool, direction, event value, timestamp, sender and transaction link. Open the Solscan reference if the connection is available.

**Say:**  
"These are provider-reported add/remove events. A large-removal flag is a transparent threshold observation, not an exploit verdict. A sender can be a router or intermediary, so a matching sender across pools does not prove common LP ownership."

**Fallback if there is no qualifying large removal:** Show the event sample and explain that no event crossed the configured thresholds. Do not substitute a fixture.

## 2:10–2:40 — Verify and export evidence

**On screen:** Run the read-only RPC verification, then show CSV export and JSON evidence receipt.

**Say:**  
"PoolTrace can independently query Solana mainnet RPC for account or transaction evidence. The export preserves the source references, scan coverage and limitations. Its SHA-256 digest can detect payload changes when independently trusted; it is not a digital signature."

## 2:40–3:00 — Close

**On screen:** Return to the Radar summary or landing page.

**Say:**  
"PoolTrace brings pool discovery, liquidity-event investigation and verifiable Solana references into one research workflow. The current release is read-only and clearly states what its data can—and cannot—prove."

## Recording checklist

- Run `npm run smoke:provider` immediately before recording.
- Refresh the production app and run a fresh scan.
- Use only real production provider records.
- Keep browser zoom and viewport consistent; avoid exposing API keys or private account information.
- If an endpoint fails, stop and fix it rather than hiding the failure or substituting fixture data.
- Keep the final export and all on-screen claims consistent with the actual scan.
