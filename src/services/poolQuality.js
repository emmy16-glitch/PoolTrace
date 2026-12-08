export const POOL_QUALITY_THRESHOLDS = Object.freeze({
  lowLiquidityUsd: 1_000,
  materialVolumeUsd: 100_000,
  suspiciousTurnover: 50,
  extremeTurnover: 1_000,
  extremePriceChangePct: 10_000,
  concentrationWarningPct: 90
});

export const TVL_STABILITY_THRESHOLDS = Object.freeze({
  minimumBaselineUsd: 10_000,
  materialChangePct: 50,
  recheckTolerancePct: 20
});

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

export function assessTvlStability({
  baselineTvlUsd,
  firstRecheckTvlUsd,
  confirmedTvlUsd = null,
  recheckError = null,
  baselineSource = "loaded list snapshot",
  allowLowBaseline = false,
  checkedAt = new Date().toISOString()
} = {}) {
  const comparable = finite(baselineTvlUsd) &&
    (baselineTvlUsd >= TVL_STABILITY_THRESHOLDS.minimumBaselineUsd ||
      (allowLowBaseline && baselineTvlUsd >= 0)) &&
    finite(firstRecheckTvlUsd) &&
    firstRecheckTvlUsd >= 0;
  if (!comparable) {
    return {
      status: "not_comparable",
      baselineTvlUsd: finite(baselineTvlUsd) ? baselineTvlUsd : null,
      firstRecheckTvlUsd: finite(firstRecheckTvlUsd) ? firstRecheckTvlUsd : null,
      baselineSource,
      checkedAt
    };
  }

  const baselineDenominator = Math.max(baselineTvlUsd, 0.000001);
  const changePct = ((firstRecheckTvlUsd - baselineTvlUsd) / baselineDenominator) * 100;
  const materialChange = Math.abs(changePct) >= TVL_STABILITY_THRESHOLDS.materialChangePct;
  if (!finite(confirmedTvlUsd) || confirmedTvlUsd < 0) {
    return materialChange
      ? {
          status: "changed_unconfirmed",
          baselineTvlUsd,
          firstRecheckTvlUsd,
          changePct,
          baselineSource,
          recheckError: recheckError || "A second direct provider read was unavailable.",
          checkedAt
        }
      : { status: "stable", baselineTvlUsd, firstRecheckTvlUsd, changePct, baselineSource, checkedAt };
  }

  const recheckDifferencePct =
    Math.abs(confirmedTvlUsd - firstRecheckTvlUsd) /
    Math.max(Math.abs(firstRecheckTvlUsd), 0.000001) * 100;
  const consistent = recheckDifferencePct <= TVL_STABILITY_THRESHOLDS.recheckTolerancePct;
  return {
    status: !consistent ? "unstable" : materialChange ? "unstable_rechecked" : "stable",
    baselineTvlUsd,
    firstRecheckTvlUsd,
    confirmedTvlUsd,
    changePct,
    recheckDifferencePct,
    baselineSource,
    checkedAt
  };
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

  const tvlStability = pool.tvlStability;
  if (tvlStability && ["unstable_rechecked", "unstable", "changed_unconfirmed"].includes(tvlStability.status)) {
    const change = finite(tvlStability.changePct) ? Math.abs(tvlStability.changePct).toFixed(1) + "%" : "a material amount";
    const recheckDetail = tvlStability.status === "unstable_rechecked"
      ? "A second direct provider read confirmed the latest value within the 20% recheck tolerance."
      : tvlStability.status === "unstable"
        ? "The second direct provider read disagreed with the first recheck by more than 20%."
        : "The second direct provider read could not confirm the changed value.";
    addFlag(flags, "tvl_changed_on_recheck", "high", "Reported TVL changed materially on direct recheck",
      "The pool's reported TVL changed by " + change + " from the loaded list snapshot. " + recheckDetail + " Keep this record out of rankings until a later stable observation.");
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
