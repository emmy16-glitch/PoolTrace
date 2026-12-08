// Dated provider snapshot supplied and verified for the 7 Dec 2026 hackathon review.
 // These are historical loaded-sample figures, never a live or network-wide TVL claim.
export const VERIFIED_LIQUIDITY_CASE_STUDY = Object.freeze({
  observedAt: "7 Dec 2026 · 19:30 WAT",
  provider: "GeckoTerminal API v2",
  samplePoolCount: 20,
  rawTvlUsd: 483_590_000,
  rankableTvlUsd: 27_300_000,
  flaggedPoolSharePct: 94.4,
  flaggedPoolPair: "USDT/USDT",
  anomalousExcludedCount: 12,
  rankablePoolCount: 8,
  checks: ["confusable token symbols", "same token on both sides", "extreme reported price change"]
});
export const VERIFIED_LIQUIDITY_CASE_STUDY_GAP_USD =
  VERIFIED_LIQUIDITY_CASE_STUDY.rawTvlUsd - VERIFIED_LIQUIDITY_CASE_STUDY.rankableTvlUsd;
