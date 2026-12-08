// Transparent hypothetical depth model; never an executable DEX quote.
export const STRESS_MODEL = "balanced-constant-product-proxy-v1";
const finite = n => typeof n === "number" && Number.isFinite(n);
export function estimatePoolExit({
  liquidityUsd,
  orderUsd,
  baseTokenPriceUsd,
  quoteTokenPriceUsd,
  quoteSymbol = "quote"
} = {}) {
  if (!finite(liquidityUsd) || liquidityUsd <= 0 ||
      !finite(orderUsd) || orderUsd <= 0 || orderUsd > 1e9 ||
      !finite(baseTokenPriceUsd) || baseTokenPriceUsd <= 0) return null;

  // GeckoTerminal reports aggregate pool TVL, not both token reserve balances.
  // This is therefore a transparent balanced 50/50 constant-product proxy,
  // not an observed reserve snapshot or an executable quote.
  const assumedQuoteReserveUsd = liquidityUsd / 2;
  if (!finite(assumedQuoteReserveUsd) || assumedQuoteReserveUsd <= 0) return null;
  const priceImpactPct = 100 * orderUsd / (assumedQuoteReserveUsd + orderUsd);
  const outputQuoteValueUsd = assumedQuoteReserveUsd * orderUsd / (assumedQuoteReserveUsd + orderUsd);
  const inputBaseTokenAmount = orderUsd / baseTokenPriceUsd;
  const effectivePriceUsd = inputBaseTokenAmount > 0 ? outputQuoteValueUsd / inputBaseTokenAmount : null;
  const quotePriceAvailable = finite(quoteTokenPriceUsd) && quoteTokenPriceUsd > 0;
  const receivedQuoteTokenAmount = quotePriceAvailable ? outputQuoteValueUsd / quoteTokenPriceUsd : null;

  if (![priceImpactPct, outputQuoteValueUsd, inputBaseTokenAmount, effectivePriceUsd].every(finite)) return null;
  return {
    model: "balanced-constant-product-proxy-v1",
    liquidityUsd,
    orderUsd,
    assumedQuoteReserveUsd,
    inputBaseTokenAmount,
    outputQuoteValueUsd,
    receivedQuoteTokenAmount,
    quoteTokenPriceUsd: quotePriceAvailable ? quoteTokenPriceUsd : null,
    quoteSymbol: String(quoteSymbol || "quote"),
    priceImpactPct,
    spotPriceUsd: baseTokenPriceUsd,
    effectivePriceUsd
  };
}

export function estimateLiquidityStress({ liquidityUsd, orderUsd, withdrawalPct = 0 } = {}) {
  if (!finite(liquidityUsd) || liquidityUsd <= 0 ||
      !finite(orderUsd) || orderUsd <= 0 || orderUsd > 1e9 ||
      !finite(withdrawalPct) || withdrawalPct < 0 || withdrawalPct > 99) return null;
  const remainingLiquidityUsd = liquidityUsd * (1 - withdrawalPct / 100);
  const assumedSideReserveUsd = remainingLiquidityUsd / 2;
  if (!finite(assumedSideReserveUsd) || assumedSideReserveUsd <= 0) return null;
  const impact = reserve => orderUsd / (reserve + orderUsd);
  return {
    model: STRESS_MODEL, liquidityUsd, orderUsd, withdrawalPct, remainingLiquidityUsd,
    baselineImpactPct: 100 * impact(liquidityUsd / 2),
    stressedImpactPct: 100 * impact(assumedSideReserveUsd),
    modeledOutputUsd: orderUsd * (1 - impact(assumedSideReserveUsd)),
    onePercentOrderUsd: assumedSideReserveUsd * (0.01 / 0.99),
    fivePercentOrderUsd: assumedSideReserveUsd * (0.05 / 0.95)
  };
}
export function makeScanReceipt(scanData) {
  if (!scanData || !Array.isArray(scanData.scans) || !scanData.scans.some(s => s?.status === "success")) return null;
  return {
    schema: "pooltrace.radar-receipt.v1",
    network: "solana",
    sources: ["GeckoTerminal", "CoinGecko Onchain API"],
    completedAt: scanData.completedAt ?? null,
    coverage: { selected: scanData.selectedPoolCount ?? null, successful: scanData.scannedPoolCount ?? null,
      perPage: scanData.perPage ?? null },
    limitations: ["Provider-reported event sample; not a complete ledger.",
      "Current reported TVL is not historical TVL.", "Sender matches do not establish beneficial ownership.",
      "Digest checks content integrity only; no independent signature or timestamp."],
    scans: scanData.scans.map(s => ({
      pool: { address: s.pool?.address ?? null, pair: s.pool?.pair ?? null, dex: s.pool?.dex ?? null,
        liquidityUsd: s.pool?.liquidityUsd ?? null },
      status: s.status, fetchedAt: s.fetchedAt ?? null, source: s.source ?? null,
      moreHistory: Boolean(s.nextCursor),
      errorCode: s.error?.code ?? null,
      events: s.status === "success" ? (s.events || []).map(e => ({
        id: e.id ?? null, kind: e.kind ?? null, timestamp: e.timestamp ?? null,
        volumeUsd: e.volumeUsd ?? null, sender: e.sender ?? null, txHash: e.txHash ?? null,
        blockNumber: e.blockNumber ?? null
      })) : []
    }))
  };
}
export async function hashReceiptPayload(payloadJson, cryptoImpl = globalThis.crypto) {
  if (typeof payloadJson !== "string" || !cryptoImpl?.subtle) throw new Error("SHA-256 is unavailable in this browser.");
  const bytes = await cryptoImpl.subtle.digest("SHA-256", new TextEncoder().encode(payloadJson));
  return Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, "0")).join("");
}
