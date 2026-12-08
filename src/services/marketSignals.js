import { assessPoolDataQuality, buildPoolQualityReport, getRankablePools } from "./poolQuality.js";

export const MARKET_SIGNAL_THRESHOLDS = Object.freeze({
  priceMovePct: 10,
  elevatedPriceMovePct: 20,
  volumeToLiquidity: 0.5,
  elevatedVolumeToLiquidity: 2,
  minimumLiquidityForTurnover: 10_000,
  maximumSignalTurnover: 1_000,
  absoluteNetFlowUsd: 250_000,
  netFlowShare: 0.25,
  transactionShare: 0.75,
  minimumTransactions: 100
});

const SEVERITY_ORDER = { high: 0, medium: 1, low: 2 };

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function scoreSeverity(score) {
  if (score >= 80) return "high";
  if (score >= 55) return "medium";
  return "low";
}

function addSignal(signals, pool, signal) {
  const impactScore = Math.max(0, Math.min(100, Math.round(signal.impactScore || 0)));
  signals.push({
    id: pool.address + "-" + signal.id,
    pool,
    ...signal,
    impactScore,
    severity: signal.severity || scoreSeverity(impactScore)
  });
}

export function buildMarketSignals(pools = []) {
  const signals = [];

  for (const pool of Array.isArray(pools) ? pools : []) {
    if (!pool?.address || assessPoolDataQuality(pool).isAnomalous) continue;

    const volume = finite(pool.volumeUsd) && pool.volumeUsd >= 0 ? pool.volumeUsd : null;
    const liquidity = finite(pool.liquidityUsd) && pool.liquidityUsd > 0 ? pool.liquidityUsd : null;
    const change = finite(pool.priceChange24h) ? pool.priceChange24h : null;

    if (change !== null && Math.abs(change) >= MARKET_SIGNAL_THRESHOLDS.priceMovePct) {
      const magnitude = Math.abs(change);
      const impactScore = Math.min(100, 28 + Math.log10(1 + magnitude / 10) * 26);
      addSignal(signals, pool, {
        id: "price-move",
        category: "price",
        impactScore,
        severity: magnitude >= MARKET_SIGNAL_THRESHOLDS.elevatedPriceMovePct ? "high" : "medium",
        title: change >= 0 ? "Sharp 24H price increase" : "Sharp 24H price decline",
        detail: "The base-token price changed " + (change > 0 ? "+" : "") + change.toFixed(2) + "% over 24 hours.",
        evidence: "Provider-reported 24H price change: " + (change > 0 ? "+" : "") + change.toFixed(2) + "%",
        rule: "Absolute 24H price change ≥ " + MARKET_SIGNAL_THRESHOLDS.priceMovePct + "%"
      });
    }

    if (
      volume !== null &&
      liquidity !== null &&
      liquidity >= MARKET_SIGNAL_THRESHOLDS.minimumLiquidityForTurnover
    ) {
      const turnover = volume / liquidity;
      if (
        turnover >= MARKET_SIGNAL_THRESHOLDS.volumeToLiquidity &&
        turnover <= MARKET_SIGNAL_THRESHOLDS.maximumSignalTurnover
      ) {
        const impactScore = Math.min(100, 30 + Math.log10(1 + turnover) * 38);
        addSignal(signals, pool, {
          id: "turnover",
          category: "turnover",
          impactScore,
          severity: turnover >= MARKET_SIGNAL_THRESHOLDS.elevatedVolumeToLiquidity ? "high" : "medium",
          title: turnover >= MARKET_SIGNAL_THRESHOLDS.elevatedVolumeToLiquidity
            ? "Very high volume relative to reported liquidity"
            : "High volume relative to reported liquidity",
          detail: "24H trading volume is " + turnover.toFixed(2) + "× the reported pool liquidity.",
          evidence: "24H volume $" + volume.toLocaleString("en-US") +
            " / reported liquidity $" + liquidity.toLocaleString("en-US") +
            " = " + turnover.toFixed(2) + "×",
          rule: "24H volume / reported TVL ≥ " + MARKET_SIGNAL_THRESHOLDS.volumeToLiquidity.toFixed(2) +
            "×, with at least $" + MARKET_SIGNAL_THRESHOLDS.minimumLiquidityForTurnover.toLocaleString("en-US") +
            " reported TVL and no more than " + MARKET_SIGNAL_THRESHOLDS.maximumSignalTurnover.toLocaleString("en-US") + "×"
        });
      }
    }

    if (volume !== null && volume > 0 && finite(pool.netBuyVolumeUsd)) {
      const netFlow = pool.netBuyVolumeUsd;
      const flowShare = Math.abs(netFlow) / volume;
      if (
        Math.abs(netFlow) >= MARKET_SIGNAL_THRESHOLDS.absoluteNetFlowUsd &&
        flowShare >= MARKET_SIGNAL_THRESHOLDS.netFlowShare &&
        flowShare <= 1.5
      ) {
        const side = netFlow >= 0 ? "buy" : "sell";
        const impactScore = Math.min(
          100,
          35 + flowShare * 40 + Math.log10(1 + Math.abs(netFlow) / MARKET_SIGNAL_THRESHOLDS.absoluteNetFlowUsd) * 10
        );
        addSignal(signals, pool, {
          id: "net-flow",
          category: "flow",
          impactScore,
          title: "Strong net " + side + " trading flow",
          detail: "Reported net " + side + " flow is " + (flowShare * 100).toFixed(1) + "% of 24H volume.",
          evidence: "Net flow " + (netFlow > 0 ? "+" : netFlow < 0 ? "-" : "") +
            "$" + Math.abs(netFlow).toLocaleString("en-US") +
            " / 24H volume $" + volume.toLocaleString("en-US"),
          rule: "Absolute net flow ≥ $" + MARKET_SIGNAL_THRESHOLDS.absoluteNetFlowUsd.toLocaleString("en-US") +
            " and ≥ " + (MARKET_SIGNAL_THRESHOLDS.netFlowShare * 100) + "% of reported 24H volume"
        });
      }
    }

    if (finite(pool.buys24h) && pool.buys24h >= 0 &&
        finite(pool.sells24h) && pool.sells24h >= 0) {
      const totalTransactions = pool.buys24h + pool.sells24h;
      if (totalTransactions >= MARKET_SIGNAL_THRESHOLDS.minimumTransactions) {
        const buyShare = pool.buys24h / totalTransactions;
        if (buyShare >= MARKET_SIGNAL_THRESHOLDS.transactionShare || buyShare <= 1 - MARKET_SIGNAL_THRESHOLDS.transactionShare) {
          const dominantSide = buyShare >= 0.5 ? "buy" : "sell";
          const dominantShare = Math.max(buyShare, 1 - buyShare);
          const impactScore = Math.min(100, 35 + (dominantShare - MARKET_SIGNAL_THRESHOLDS.transactionShare) * 160);
          addSignal(signals, pool, {
            id: "transaction-skew",
            category: "activity",
            impactScore,
            title: "One-sided transaction-count distribution",
            detail: (dominantShare * 100).toFixed(1) + "% of reported 24H transactions are " + dominantSide + "s. This measures transaction count, not trade size.",
            evidence: "Buys " + pool.buys24h.toLocaleString("en-US") +
              " · sells " + pool.sells24h.toLocaleString("en-US") +
              " · total " + totalTransactions.toLocaleString("en-US"),
            rule: "Buy or sell transaction share ≥ " + (MARKET_SIGNAL_THRESHOLDS.transactionShare * 100) +
              "% with at least " + MARKET_SIGNAL_THRESHOLDS.minimumTransactions + " transactions"
          });
        }
      }
    }
  }

  return signals.sort((a, b) => {
    const scoreDifference = b.impactScore - a.impactScore;
    if (scoreDifference !== 0) return scoreDifference;
    const aVolume = finite(a.pool.volumeUsd) ? a.pool.volumeUsd : -1;
    const bVolume = finite(b.pool.volumeUsd) ? b.pool.volumeUsd : -1;
    return bVolume - aVolume;
  });
}

// Net trading flow is deliberately NOT a coverage metric: GeckoTerminal
// does not report net_buy_volume_usd for the loaded pools, so it rendered
// as an empty "Net trading flow 0/20 · 0%" row. The net-flow market signal
// in buildMarketSignals still fires when a provider does report the field;
// coverage only lists fields the provider actually supplies here.
const COVERAGE_METRICS = [
  { key: "liquidityUsd", label: "Liquidity" },
  { key: "volumeUsd", label: "24H volume" },
  { key: "priceUsd", label: "Token price" },
  { key: "priceChange24h", label: "24H price change" },
  { key: "transactions24h", label: "Transaction count" }
];

export function buildDataQuality(pools = [], fetchedAt = null) {
  const records = Array.isArray(pools) ? pools : [];
  const total = records.length;
  const addresses = records.map((pool) => pool?.address).filter(Boolean);
  const uniqueAddresses = new Set(addresses);
  const timestamp = fetchedAt ? Date.parse(fetchedAt) : NaN;
  const ageMs = Number.isFinite(timestamp) ? Math.max(0, Date.now() - timestamp) : null;
  const freshness = ageMs === null
    ? "unknown"
    : ageMs <= 90_000
      ? "fresh"
      : ageMs <= 5 * 60_000
        ? "aging"
        : "stale";

  return {
    poolCount: total,
    duplicateAddresses: Math.max(0, addresses.length - uniqueAddresses.size),
    poolQuality: buildPoolQualityReport(records),
    coverage: COVERAGE_METRICS.map((metric) => {
      const count = records.filter((pool) => finite(pool?.[metric.key])).length;
      return {
        ...metric,
        count,
        total,
        percent: total ? Math.round((count / total) * 100) : 0
      };
    }),
    ageMs,
    freshness
  };
}

export function formatFreshness(ageMs) {
  if (!finite(ageMs)) return "Not available";
  if (ageMs < 30_000) return "Just updated";
  if (ageMs < 90_000) return "Less than 2 min ago";
  if (ageMs < 60 * 60_000) return Math.floor(ageMs / 60_000) + " min ago";
  return Math.floor(ageMs / 3_600_000) + " hr ago";
}


export function summarizeTradeActivity(trades = []) {
  const records = Array.isArray(trades) ? trades : [];
  const buys = records.filter((trade) => String(trade?.side || "").toLowerCase() === "buy");
  const sells = records.filter((trade) => String(trade?.side || "").toLowerCase() === "sell");
  const volumeSummary = (items) => {
    const known = items.filter((trade) => finite(trade?.volumeUsd));
    return {
      count: known.length,
      value: known.length
        ? known.reduce((sum, trade) => sum + trade.volumeUsd, 0)
        : null
    };
  };
  const allVolume = volumeSummary(records);
  const buyVolume = volumeSummary(buys);
  const sellVolume = volumeSummary(sells);
  const largest = records.reduce((current, trade) => {
    if (!finite(trade?.volumeUsd)) return current;
    return current === null || trade.volumeUsd > current ? trade.volumeUsd : current;
  }, null);

  return {
    tradeCount: records.length,
    buyCount: buys.length,
    sellCount: sells.length,
    knownVolumeCount: allVolume.count,
    totalVolumeUsd: allVolume.value,
    buyVolumeUsd: buyVolume.value,
    sellVolumeUsd: sellVolume.value,
    largestTradeUsd: largest
  };
}


export function buildPoolConcentration(pools = []) {
  const records = Array.isArray(pools) ? pools : [];
  const rankableRecords = getRankablePools(records);
  const eligible = rankableRecords
    .filter((pool) => finite(pool?.liquidityUsd) && pool.liquidityUsd > 0)
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  const rawEligible = records
    .filter((pool) => finite(pool?.liquidityUsd) && pool.liquidityUsd > 0)
    .sort((a, b) => b.liquidityUsd - a.liquidityUsd);
  const totalLiquidityUsd = eligible.reduce((sum, pool) => sum + pool.liquidityUsd, 0);
  const rawTotalLiquidityUsd = rawEligible.reduce((sum, pool) => sum + pool.liquidityUsd, 0);
  const shares = totalLiquidityUsd > 0
    ? eligible.map((pool) => (pool.liquidityUsd / totalLiquidityUsd) * 100)
    : [];
  const orderedLiquidity = eligible.map((pool) => pool.liquidityUsd).sort((a, b) => a - b);
  const middle = Math.floor(orderedLiquidity.length / 2);
  const medianLiquidityUsd = orderedLiquidity.length
    ? orderedLiquidity.length % 2
      ? orderedLiquidity[middle]
      : (orderedLiquidity[middle - 1] + orderedLiquidity[middle]) / 2
    : null;
  const topPoolSharePct = shares[0] ?? null;
  const rawTopPool = rawEligible[0] || null;
  const rawTopPoolSharePct = rawTotalLiquidityUsd > 0 && rawTopPool
    ? (rawTopPool.liquidityUsd / rawTotalLiquidityUsd) * 100
    : null;
  const rawTopPoolAnomalous = rawTopPool
    ? !assessPoolDataQuality(rawTopPool).rankable
    : false;

  return {
    poolCount: records.length,
    rankablePoolCount: rankableRecords.length,
    excludedAnomalousCount: records.length - rankableRecords.length,
    tvlPoolCount: eligible.length,
    totalLiquidityUsd: totalLiquidityUsd > 0 ? totalLiquidityUsd : null,
    rawTotalLiquidityUsd: rawTotalLiquidityUsd > 0 ? rawTotalLiquidityUsd : null,
    medianLiquidityUsd,
    topPoolSharePct,
    rawTopPoolSharePct,
    rawTopPool,
    rawTopPoolAnomalous,
    rawConcentrationWarning: rawTopPoolSharePct !== null && rawTopPoolSharePct >= 90,
    topFiveSharePct: shares.length
      ? shares.slice(0, 5).reduce((sum, share) => sum + share, 0)
      : null,
    hhi: shares.length
      ? shares.reduce((sum, share) => sum + (share * share), 0)
      : null,
    concentrationWarning: topPoolSharePct !== null && topPoolSharePct >= 90,
    topPool: eligible[0] || null,
    topPools: eligible.slice(0, 5).map((pool) => ({
      ...pool,
      sharePct: (pool.liquidityUsd / totalLiquidityUsd) * 100
    }))
  };
}
