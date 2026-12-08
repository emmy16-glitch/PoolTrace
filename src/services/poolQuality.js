export const POOL_QUALITY_THRESHOLDS = Object.freeze({
  lowLiquidityUsd: 1_000,
  materialVolumeUsd: 100_000,
  suspiciousTurnover: 50,
  extremeTurnover: 1_000,
  extremePriceChangePct: 10_000,
  concentrationWarningPct: 90
});

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

const CONFUSABLE_SYMBOLS = Object.freeze({
  "А": "A", "а": "A", "В": "B", "Е": "E", "е": "E", "К": "K", "М": "M",
  "Н": "H", "О": "O", "о": "O", "Р": "P", "р": "P", "С": "C", "с": "C",
  "Т": "T", "Х": "X", "х": "X", "Ѕ": "S", "ѕ": "S", "І": "I", "і": "I",
  "Ӏ": "I", "Ј": "J", "ј": "J", "ԁ": "D", "ԛ": "Q"
});

function normalizedSymbol(value) {
  return [...String(value || "").normalize("NFKC").trim()]
    .map((character) => CONFUSABLE_SYMBOLS[character] || character)
    .join("")
    .toUpperCase();
}

function addFlag(flags, code, severity, title, detail) {
  flags.push({ code, severity, title, detail });
}

export function assessPoolDataQuality(pool = {}) {
  const flags = [];
  const baseSymbol = String(pool.baseSymbol || "").trim();
  const quoteSymbol = String(pool.quoteSymbol || "").trim();
  const baseAddress = String(pool.baseTokenAddress || "").trim();
  const quoteAddress = String(pool.quoteTokenAddress || "").trim();
  const symbols = [baseSymbol, quoteSymbol].filter(Boolean);

  if (symbols.some((symbol) => /[^\x20-\x7E]/u.test(symbol))) {
    addFlag(flags, "non_ascii_token_symbol", "high", "Unusual token symbol characters",
      "One or more provider token symbols contain non-ASCII characters. Lookalike characters can make unrelated tokens appear identical.");
  }

  if (baseSymbol && quoteSymbol && normalizedSymbol(baseSymbol) === normalizedSymbol(quoteSymbol)) {
    addFlag(flags, "duplicate_pair_symbol", "high", "Both sides use the same token symbol",
      "The displayed pair repeats one symbol. Verify both token mint addresses before treating this as a normal market pair.");
  }

  if (baseAddress && quoteAddress && baseAddress === quoteAddress) {
    addFlag(flags, "same_token_mint", "high", "Both sides resolve to the same token mint",
      "The provider returned an identical mint address for both sides of this pool.");
  }

  const liquidity = pool.liquidityUsd;
  const volume = pool.volumeUsd;
  const priceChange = pool.priceChange24h;
  const price = pool.priceUsd;

  if ((finite(liquidity) && liquidity < 0) || (finite(volume) && volume < 0) || (finite(price) && price < 0)) {
    addFlag(flags, "negative_market_metric", "high", "Invalid negative market metric",
      "A price, liquidity or volume field is negative and has been excluded from trusted ranking.");
  }

  if (finite(liquidity) && liquidity === 0) {
    addFlag(flags, "zero_reported_liquidity", "high", "Zero reported pool liquidity",
      "The provider reports no current pool liquidity. This record is excluded from headline rankings until positive liquidity is reported.");
  }

  if (finite(liquidity) && liquidity >= 0 && liquidity < POOL_QUALITY_THRESHOLDS.lowLiquidityUsd) {
    addFlag(flags, "very_low_reported_liquidity", "medium", "Very low reported liquidity",
      "Reported pool liquidity is below $1,000. Ratios that divide by this value are not considered reliable.");
  }

  if (finite(liquidity) && liquidity >= 0 && finite(volume) && volume >= 0) {
    if (liquidity === 0 && volume >= POOL_QUALITY_THRESHOLDS.materialVolumeUsd) {
      addFlag(flags, "near_zero_liquidity_volume_mismatch", "high", "Volume is disproportionate to zero liquidity",
        "The provider reports at least $100,000 in 24-hour volume against zero current TVL. This snapshot is excluded from headline rankings and turnover signals.");
    } else if (liquidity > 0) {
      const turnover = volume / liquidity;
      if (liquidity < POOL_QUALITY_THRESHOLDS.lowLiquidityUsd &&
          volume >= POOL_QUALITY_THRESHOLDS.materialVolumeUsd &&
          turnover >= POOL_QUALITY_THRESHOLDS.suspiciousTurnover) {
        addFlag(flags, "near_zero_liquidity_volume_mismatch", "high", "Volume is disproportionate to near-zero liquidity",
          "The reported 24-hour volume is at least 50 times a pool TVL below $1,000. The pool is excluded from headline rankings and turnover signals.");
      } else if (turnover >= POOL_QUALITY_THRESHOLDS.extremeTurnover) {
        addFlag(flags, "extreme_volume_to_liquidity", "high", "Extreme volume-to-liquidity ratio",
          "Reported 24-hour volume exceeds 1,000 times current reported liquidity. Treat this provider snapshot as anomalous.");
      } else if (turnover >= POOL_QUALITY_THRESHOLDS.suspiciousTurnover) {
        addFlag(flags, "high_volume_to_liquidity", "medium", "Unusually high volume-to-liquidity ratio",
          "Reported 24-hour volume is at least 50 times current reported liquidity.");
      }
    }
  }

  if (finite(price) && price === 0) {
    addFlag(flags, "zero_base_token_price", "high", "Zero reported base-token price",
      "The provider reports a zero base-token price. This value is not usable for market ranking or price-based estimates.");
  }

  if (finite(priceChange) && Math.abs(priceChange) > POOL_QUALITY_THRESHOLDS.extremePriceChangePct) {
    addFlag(flags, "extreme_price_change", "high", "Extreme 24-hour price change",
      "The reported price change exceeds 10,000% and is excluded from market-signal scoring.");
  }

  const highSeverity = flags.some((flag) => flag.severity === "high");
  return {
    flags,
    flagCount: flags.length,
    hasWarnings: flags.length > 0,
    isAnomalous: highSeverity,
    rankable: !highSeverity,
    severity: highSeverity ? "high" : flags.length ? "medium" : "none"
  };
}

export function buildPoolQualityReport(pools = []) {
  const records = Array.isArray(pools) ? pools : [];
  const reviewed = records.map((pool) => ({ pool, quality: assessPoolDataQuality(pool) }));
  const flagged = reviewed.filter(({ quality }) => quality.hasWarnings);
  const anomalous = reviewed.filter(({ quality }) => quality.isAnomalous);
  const byCode = new Map();

  for (const { quality } of flagged) {
    for (const flag of quality.flags) {
      const current = byCode.get(flag.code) || { ...flag, count: 0 };
      current.count += 1;
      byCode.set(flag.code, current);
    }
  }

  return {
    reviewedCount: records.length,
    flaggedCount: flagged.length,
    anomalousCount: anomalous.length,
    rankableCount: records.length - anomalous.length,
    flags: [...byCode.values()].sort((a, b) => b.count - a.count),
    flaggedPools: flagged
      .sort((a, b) => {
        const severity = (b.quality.severity === "high" ? 1 : 0) - (a.quality.severity === "high" ? 1 : 0);
        return severity || b.quality.flagCount - a.quality.flagCount;
      })
      .map(({ pool, quality }) => ({ pool, ...quality }))
  };
}

export function getRankablePools(pools = []) {
  return (Array.isArray(pools) ? pools : []).filter((pool) => assessPoolDataQuality(pool).rankable);
}
