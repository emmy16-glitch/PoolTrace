import {
  fetchPoolLiquidityEvents,
  fetchSolanaPoolsByDex,
  isLiquidityEventsSupported
} from "./geckoTerminal.js";
import { assessPoolDataQuality } from "./poolQuality.js";

export const LIQUIDITY_RADAR_LIMITS = Object.freeze({
  maxPoolsPerScan: 10,
  maxDiscoveryPagesPerDex: 5,
  supportedDexIds: Object.freeze(["pumpswap", "meteora-damm-v2"]),
  eventsPerPool: 50,
  concurrency: 2,
  largeRemovalMinimumUsd: 10_000,
  largeRemovalMinimumCurrentTvlPct: 5,
  highRemovalMinimumUsd: 25_000,
  highRemovalMinimumCurrentTvlPct: 10,
  reallocationWindowMs: 6 * 60 * 60 * 1000,
  minimumReliableCurrentTvlUsd: 10_000,
  maximumComparableEventToTvlPct: 1_000,
  smallFollowUpAddMaximumUsd: 10,
  smallFollowUpMaximumRemovalSharePct: 0.1,
  smallFollowUpWindowMs: 60_000,
  maxEventsPerSender: 100,
  maxReallocationPatterns: 500
});

function finite(value) {
  return typeof value === "number" && Number.isFinite(value);
}

function abortError() {
  const error = new Error("The liquidity radar scan was cancelled.");
  error.name = "AbortError";
  return error;
}

function isRateLimitedDiscoveryError(error) {
  return error?.code === "PROVIDER_RATE_LIMITED" ||
    error?.status === 429 ||
    Boolean(error?.retryAfter);
}

function isTransientDiscoveryError(error) {
  // A provider Retry-After is authoritative: another sort request will hit
  // the same limit, so stop this DEX and report the pages not attempted.
  return !isRateLimitedDiscoveryError(error) &&
    !error?.retrySuppressed &&
    (!Number.isFinite(error?.status) || error.status >= 500);
}

function waitForDiscoveryRetry(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function discoverSupportedLiquidityPools({
  signal,
  pagesPerDex = LIQUIDITY_RADAR_LIMITS.maxDiscoveryPagesPerDex
} = {}) {
  const safePages = Math.max(1, Math.min(
    LIQUIDITY_RADAR_LIMITS.maxDiscoveryPagesPerDex,
    Math.floor(pagesPerDex) || 1
  ));
  const discovered = new Map();
  const dexResults = await Promise.all(
    LIQUIDITY_RADAR_LIMITS.supportedDexIds.map(async (dexId) => {
      let pagesScanned = 0;
      let stalePages = 0;
      let consecutiveFailures = 0;
      const failedPages = [];
      const fallbackPages = [];
      let stopReason = null;

      for (let page = 1; page <= safePages; page += 1) {
        if (signal?.aborted) throw abortError();
        let result = null;
        let lastError = null;
        let primaryError = null;
        let fallbackSort = null;
        try {
          result = await fetchSolanaPoolsByDex(dexId, { signal, page, sort: "h24_volume_usd_desc" });
        } catch (error) {
          if (error?.name === "AbortError" || signal?.aborted) throw abortError();
          primaryError = error;
          lastError = error;
          if (isTransientDiscoveryError(error)) {
            await waitForDiscoveryRetry(500, signal);
            try {
              result = await fetchSolanaPoolsByDex(dexId, { signal, page, sort: "h24_tx_count_desc" });
              fallbackSort = "h24_tx_count_desc";
            } catch (fallbackError) {
              if (fallbackError?.name === "AbortError" || signal?.aborted) throw abortError();
              lastError = fallbackError;
            }
          }
        }
        if (!result) {
          const rateLimited = isRateLimitedDiscoveryError(lastError);
          failedPages.push({
            dexId,
            page,
            code: lastError?.code || (rateLimited ? "PROVIDER_RATE_LIMITED" : "DEX_DISCOVERY_FAILED"),
            message: lastError?.message || "The supported DEX pool page could not be loaded.",
            primaryMessage: primaryError?.message || null,
            retryAfter: lastError?.retryAfter || null,
            rateLimited,
            fallbackSortAttempted: Boolean(primaryError && isTransientDiscoveryError(primaryError))
          });
          consecutiveFailures += 1;
          if (rateLimited) {
            stopReason = "provider_rate_limited";
            break;
          }
          if (consecutiveFailures >= 2) {
            stopReason = "repeated_failures";
            break;
          }
          continue;
        }
        if (fallbackSort) {
          fallbackPages.push({
            dexId,
            page,
            sort: fallbackSort,
            reason: "Volume-ranked page was unavailable; transaction-count ordering was used."
          });
        }
        consecutiveFailures = 0;
        pagesScanned += 1;
        if (result.stale) stalePages += 1;
        const pagePools = result.pools.filter(isLiquidityEventsSupported);
        for (const pool of pagePools) {
          if (!pool?.address || discovered.has(pool.address)) continue;
          discovered.set(pool.address, pool);
        }
        if (!pagePools.length && !fallbackSort) break;
      }

      const attemptedPages = pagesScanned + failedPages.length;
      return {
        dexId,
        pagesScanned,
        stalePages,
        failedPages,
        fallbackPages,
        stopReason,
        unattemptedPages: stopReason ? Math.max(0, safePages - attemptedPages) : 0
      };
    })
  );

  const pools = [...discovered.values()];
  const anomalousPoolCount = pools.filter((pool) => !assessPoolDataQuality(pool).rankable).length;
  return {
    pools,
    candidatePoolCount: pools.length,
    rankablePoolCount: pools.length - anomalousPoolCount,
    anomalousPoolCount,
    pagesScanned: dexResults.reduce((sum, result) => sum + result.pagesScanned, 0),
    stalePageCount: dexResults.reduce((sum, result) => sum + result.stalePages, 0),
    failedPages: dexResults.flatMap((result) => result.failedPages),
    fallbackPages: dexResults.flatMap((result) => result.fallbackPages),
    pagesChecked: dexResults.reduce((sum, result) => sum + result.pagesScanned + result.failedPages.length, 0),
    unattemptedPages: dexResults.reduce((sum, result) => sum + result.unattemptedPages, 0),
    dexes: dexResults,
    pagesPerDex: safePages,
    discoveredAt: new Date().toISOString()
  };
}

const FATAL_LIQUIDITY_EVENT_ERROR_CODES = new Set([
  "PROVIDER_NOT_CONFIGURED",
  "PROVIDER_RATE_LIMITED",
  "PROVIDER_UNAVAILABLE",
  "PROVIDER_AUTH_FAILED",
  "PLAN_UPGRADE_REQUIRED",
  "CLIENT_RATE_LIMITED",
  "SCAN_BUDGET_EXCEEDED",
  "INVALID_PROVIDER_RESPONSE"
]);

export async function scanSupportedPoolLiquidityEvents(pools = [], {
  signal,
  limit = LIQUIDITY_RADAR_LIMITS.maxPoolsPerScan,
  perPage = LIQUIDITY_RADAR_LIMITS.eventsPerPool,
  concurrency = LIQUIDITY_RADAR_LIMITS.concurrency
} = {}) {
  const uniquePools = [];
  const seen = new Set();

  for (const pool of Array.isArray(pools) ? pools : []) {
    if (!pool?.address || seen.has(pool.address) || !isLiquidityEventsSupported(pool) || !assessPoolDataQuality(pool).rankable) continue;
    seen.add(pool.address);
    uniquePools.push(pool);
  }

  uniquePools.sort((a, b) => {
    const aLiquidity = finite(a.liquidityUsd) ? a.liquidityUsd : -1;
    const bLiquidity = finite(b.liquidityUsd) ? b.liquidityUsd : -1;
    return bLiquidity - aLiquidity;
  });

  const safeLimit = Math.max(1, Math.min(LIQUIDITY_RADAR_LIMITS.maxPoolsPerScan, Math.floor(limit) || 1));
  const safePerPage = Math.max(1, Math.min(50, Math.floor(perPage) || 50));
  const safeConcurrency = Math.max(1, Math.min(4, Math.floor(concurrency) || 1));
  const selectedPools = uniquePools.slice(0, safeLimit);
  const scans = new Array(selectedPools.length);
  let nextIndex = 0;
  let fatalError = null;

  const worker = async () => {
    while (true) {
      if (signal?.aborted) throw abortError();
      if (fatalError) return;
      const index = nextIndex;
      nextIndex += 1;
      if (index >= selectedPools.length) return;

      const pool = selectedPools[index];
      try {
        const result = await fetchPoolLiquidityEvents(pool.address, {
          perPage: safePerPage,
          signal
        });
        scans[index] = {
          pool,
          events: result.events,
          nextCursor: result.nextCursor,
          fetchedAt: result.fetchedAt,
          source: result.source,
          status: "success",
          error: null
        };
      } catch (error) {
        if (error?.name === "AbortError" || signal?.aborted) throw abortError();
        scans[index] = {
          pool,
          events: [],
          nextCursor: null,
          fetchedAt: null,
          source: "CoinGecko API",
          status: "error",
          error: {
            code: error?.code || "LIQUIDITY_EVENTS_REQUEST_FAILED",
            message: error?.message || "Liquidity events could not be loaded.",
            retryAfter: error?.retryAfter || null
          }
        };
        if (FATAL_LIQUIDITY_EVENT_ERROR_CODES.has(error?.code)) {
          fatalError = fatalError || error;
          return;
        }
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(safeConcurrency, selectedPools.length) }, () => worker())
  );
  if (fatalError) throw fatalError;

  return {
    supportedPoolCount: uniquePools.length,
    excludedAnomalousPoolCount: (Array.isArray(pools) ? pools : []).filter((pool) =>
      pool?.address && isLiquidityEventsSupported(pool) && !assessPoolDataQuality(pool).rankable
    ).length,
    selectedPoolCount: selectedPools.length,
    scannedPoolCount: scans.filter((scan) => scan?.status === "success").length,
    scans,
    limit: safeLimit,
    perPage: safePerPage,
    completedAt: new Date().toISOString()
  };
}

export function buildLiquidityIntelligence(scans = [], { now = Date.now() } = {}) {
  const scanRecords = Array.isArray(scans) ? scans : [];
  const events = [];

  for (const scan of scanRecords) {
    if (scan?.status !== "success" || !scan.pool?.address) continue;
    for (const event of Array.isArray(scan.events) ? scan.events : []) {
      if (!event || (event.kind !== "add" && event.kind !== "remove")) continue;
      if (!finite(event.timestamp) || event.timestamp > now) continue;

      const currentTvlUsd = finite(scan.pool.liquidityUsd) && scan.pool.liquidityUsd > 0
        ? scan.pool.liquidityUsd
        : null;
      const rawEventToCurrentTvlPct = currentTvlUsd !== null && finite(event.volumeUsd) && event.volumeUsd >= 0
        ? (event.volumeUsd / currentTvlUsd) * 100
        : null;
      const reliableTvl = currentTvlUsd !== null &&
        currentTvlUsd >= LIQUIDITY_RADAR_LIMITS.minimumReliableCurrentTvlUsd;
      const ratioWithinGuardrail = rawEventToCurrentTvlPct !== null &&
        rawEventToCurrentTvlPct <= LIQUIDITY_RADAR_LIMITS.maximumComparableEventToTvlPct;
      const eventToCurrentTvlPct = reliableTvl && ratioWithinGuardrail
        ? rawEventToCurrentTvlPct
        : null;
      const comparisonSuppressedReason = !reliableTvl
        ? "Current reported TVL is below the $10,000 comparison floor."
        : !ratioWithinGuardrail
          ? "The event-to-current-TVL ratio exceeds the 1,000% sanity limit."
          : null;

      events.push({
        id: String(event.id || event.txHash || scan.pool.address + "-" + event.timestamp),
        event,
        pool: scan.pool,
        currentTvlUsd,
        eventToCurrentTvlPct,
        comparisonSuppressedReason,
        comparisonNote: eventToCurrentTvlPct !== null && eventToCurrentTvlPct > 100
          ? "The event value exceeds today's reported TVL. This cross-time ratio is not the percentage of historical reserves removed."
          : null
      });
    }
  }

  events.sort((a, b) => b.event.timestamp - a.event.timestamp);

  const sumVolume = (kind) => {
    const values = events
      .filter((row) => row.event.kind === kind && finite(row.event.volumeUsd) && row.event.volumeUsd >= 0)
      .map((row) => row.event.volumeUsd);
    return values.length ? values.reduce((sum, value) => sum + value, 0) : null;
  };

  const addVolumeUsd = sumVolume("add");
  const removeVolumeUsd = sumVolume("remove");
  const netSampleFlowUsd = addVolumeUsd === null && removeVolumeUsd === null
    ? null
    : (addVolumeUsd || 0) - (removeVolumeUsd || 0);

  const largeRemovals = events
    .filter((row) =>
      row.event.kind === "remove" &&
      finite(row.event.volumeUsd) &&
      row.event.volumeUsd >= LIQUIDITY_RADAR_LIMITS.largeRemovalMinimumUsd &&
      finite(row.eventToCurrentTvlPct) &&
      row.eventToCurrentTvlPct >= LIQUIDITY_RADAR_LIMITS.largeRemovalMinimumCurrentTvlPct
    )
    .map((row) => ({
      ...row,
      severity:
        row.event.volumeUsd >= LIQUIDITY_RADAR_LIMITS.highRemovalMinimumUsd &&
        row.eventToCurrentTvlPct >= LIQUIDITY_RADAR_LIMITS.highRemovalMinimumCurrentTvlPct
          ? "high"
          : "medium",
      rule: "Removal event ≥ $10,000 and ≥ 5% of current reported pool TVL"
    }));

  const largeAdditions = events
    .filter((row) =>
      row.event.kind === "add" &&
      finite(row.event.volumeUsd) &&
      row.event.volumeUsd >= LIQUIDITY_RADAR_LIMITS.highRemovalMinimumUsd &&
      finite(row.eventToCurrentTvlPct) &&
      row.eventToCurrentTvlPct >= LIQUIDITY_RADAR_LIMITS.highRemovalMinimumCurrentTvlPct
    );

  const bySender = new Map();
  for (const row of events) {
    const sender = row.event.sender;
    if (!sender) continue;
    if (!bySender.has(sender)) bySender.set(sender, []);
    bySender.get(sender).push(row);
  }

  const crossPoolSenders = [];
  const possibleReallocations = [];
  const reallocationKeys = new Set();

  let senderPatternLimitReached = false;
  for (const [sender, unsortedEvents] of bySender.entries()) {
    const senderEvents = unsortedEvents
      .sort((a, b) => a.event.timestamp - b.event.timestamp)
      .slice(-LIQUIDITY_RADAR_LIMITS.maxEventsPerSender);
    const distinctPools = new Map(senderEvents.map((row) => [row.pool.address, row.pool]));
    if (distinctPools.size < 2) continue;

    crossPoolSenders.push({
      sender,
      eventCount: senderEvents.length,
      pools: [...distinctPools.values()]
    });

    const removals = senderEvents.filter((row) => row.event.kind === "remove");
    const additions = senderEvents.filter((row) => row.event.kind === "add");

    for (const removal of removals) {
      if (possibleReallocations.length >= LIQUIDITY_RADAR_LIMITS.maxReallocationPatterns) {
        senderPatternLimitReached = true;
        break;
      }
      for (const addition of additions) {
        const elapsedMs = addition.event.timestamp - removal.event.timestamp;
        if (
          removal.pool.address === addition.pool.address ||
          elapsedMs < 0 ||
          elapsedMs > LIQUIDITY_RADAR_LIMITS.reallocationWindowMs
        ) continue;

        const key = sender + "|" + removal.id + "|" + addition.id;
        if (reallocationKeys.has(key)) continue;
        reallocationKeys.add(key);
        possibleReallocations.push({
          sender,
          removal,
          addition,
          elapsedMs,
          elapsedMinutes: Math.round(elapsedMs / 60_000),
          rule: "Same transaction sender removed liquidity from one pool, then added liquidity to another within six hours"
        });
        if (possibleReallocations.length >= LIQUIDITY_RADAR_LIMITS.maxReallocationPatterns) {
          senderPatternLimitReached = true;
          break;
        }
      }
      if (senderPatternLimitReached) break;
    }
    if (senderPatternLimitReached) break;
  }

  possibleReallocations.sort((a, b) => a.elapsedMs - b.elapsedMs);
  crossPoolSenders.sort((a, b) => b.pools.length - a.pools.length || b.eventCount - a.eventCount);

  const smallFollowUpAdds = [];
  const smallFollowUpKeys = new Set();
  for (const addition of events) {
    if (addition.event.kind !== "add" ||
        !addition.event.sender ||
        !finite(addition.event.volumeUsd) ||
        addition.event.volumeUsd > LIQUIDITY_RADAR_LIMITS.smallFollowUpAddMaximumUsd) continue;
    const precedingRemoval = events
      .filter((row) =>
        row.event.kind === "remove" &&
        row.event.sender === addition.event.sender &&
        finite(row.event.volumeUsd) &&
        row.event.volumeUsd >= LIQUIDITY_RADAR_LIMITS.largeRemovalMinimumUsd &&
        row.event.timestamp <= addition.event.timestamp &&
        addition.event.timestamp - row.event.timestamp <= LIQUIDITY_RADAR_LIMITS.smallFollowUpWindowMs &&
        row.event.volumeUsd > 0 &&
        (addition.event.volumeUsd / row.event.volumeUsd) * 100 <= LIQUIDITY_RADAR_LIMITS.smallFollowUpMaximumRemovalSharePct
      )
      .sort((a, b) => b.event.timestamp - a.event.timestamp)[0];
    if (!precedingRemoval) continue;
    const key = precedingRemoval.id + "|" + addition.id;
    if (smallFollowUpKeys.has(key)) continue;
    smallFollowUpKeys.add(key);
    smallFollowUpAdds.push({
      sender: addition.event.sender,
      removal: precedingRemoval,
      addition,
      elapsedMs: addition.event.timestamp - precedingRemoval.event.timestamp,
      elapsedSeconds: Math.round((addition.event.timestamp - precedingRemoval.event.timestamp) / 1000),
      samePool: precedingRemoval.pool.address === addition.pool.address,
      additionShareOfRemovalPct: (addition.event.volumeUsd / precedingRemoval.event.volumeUsd) * 100,
      note: "A small provider-reported add followed a large removal by the same transaction sender. This may reflect rounding, a separate LP action or protocol mechanics; it does not prove reversal or movement of the same funds."
    });
  }
  smallFollowUpAdds.sort((a, b) => a.elapsedMs - b.elapsedMs);

  const successfulScans = scanRecords.filter((scan) => scan?.status === "success");
  const failedScans = scanRecords.filter((scan) => scan?.status === "error");
  const emptyScans = successfulScans.filter((scan) => !scan.events?.length);
  const moreHistoryAvailable = successfulScans.filter((scan) => Boolean(scan.nextCursor)).length;
  const last24Hours = events.filter((row) => now - row.event.timestamp <= 24 * 60 * 60 * 1000);

  return {
    events,
    largeRemovals,
    largeAdditions,
    crossPoolSenders,
    possibleReallocations,
    smallFollowUpAdds,
    scannedPoolCount: successfulScans.length,
    failedPoolCount: failedScans.length,
    emptyPoolCount: emptyScans.length,
    moreHistoryAvailable,
    senderPatternLimitReached,
    last24HoursEventCount: last24Hours.length,
    summary: {
      eventCount: events.length,
      addCount: events.filter((row) => row.event.kind === "add").length,
      removeCount: events.filter((row) => row.event.kind === "remove").length,
      addVolumeUsd,
      removeVolumeUsd,
      netSampleFlowUsd,
      largeRemovalCount: largeRemovals.length,
      possibleReallocationCount: possibleReallocations.length
    }
  };
}


function csvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (typeof value === "string" && /^[\s]*[=+@\-\t\r]/u.test(value)) {
    text = "'" + text;
  }
  return '"' + text.replaceAll('"', '""') + '"';
}

export function buildLiquidityRadarCsv(scans = [], { completedAt = null } = {}) {
  const header = [
    "source",
    "scan_completed_at",
    "pool_pair",
    "pool_dex",
    "pool_address",
    "event_id",
    "event_type",
    "block_timestamp",
    "block_number",
    "event_value_usd",
    "current_reported_tvl_usd",
    "event_to_current_tvl_pct",
    "event_to_current_tvl_interpretation",
    "transaction_sender",
    "transaction_hash",
    "sender_url",
    "transaction_url"
  ];

  const rows = [];
  for (const scan of Array.isArray(scans) ? scans : []) {
    if (scan?.status !== "success" || !scan.pool?.address) continue;
    for (const event of Array.isArray(scan.events) ? scan.events : []) {
      if (!event || (event.kind !== "add" && event.kind !== "remove")) continue;
      const currentTvlUsd = finite(scan.pool.liquidityUsd) && scan.pool.liquidityUsd > 0
        ? scan.pool.liquidityUsd
        : null;
      const rawRatio = currentTvlUsd !== null && finite(event.volumeUsd)
        ? (event.volumeUsd / currentTvlUsd) * 100
        : null;
      const eventToCurrentTvlPct =
        currentTvlUsd !== null &&
        currentTvlUsd >= LIQUIDITY_RADAR_LIMITS.minimumReliableCurrentTvlUsd &&
        rawRatio !== null &&
        rawRatio <= LIQUIDITY_RADAR_LIMITS.maximumComparableEventToTvlPct
          ? rawRatio
          : null;
      const timestamp = finite(event.timestamp) ? new Date(event.timestamp).toISOString() : "";

      rows.push([
        "CoinGecko API",
        completedAt || "",
        scan.pool.pair || "",
        scan.pool.dex || "",
        scan.pool.address,
        event.id || "",
        event.kind,
        timestamp,
        finite(event.blockNumber) ? event.blockNumber : "",
        finite(event.volumeUsd) ? event.volumeUsd : "",
        currentTvlUsd ?? "",
        finite(eventToCurrentTvlPct) ? eventToCurrentTvlPct.toFixed(4) : "",
        finite(eventToCurrentTvlPct) && eventToCurrentTvlPct > 100
          ? "Event value exceeds current reported TVL; not a historical reserve share."
          : "Event value divided by current reported TVL.",
        event.sender || "",
        event.txHash || "",
        event.sender ? "https://solscan.io/account/" + event.sender : "",
        event.txHash ? "https://solscan.io/tx/" + event.txHash : ""
      ]);
    }
  }

  return [header, ...rows]
    .map((row) => row.map(csvCell).join(","))
    .join("\r\n") + "\r\n";
}
