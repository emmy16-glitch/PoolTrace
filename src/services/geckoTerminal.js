import { isValidSolanaAddress } from "./solanaAddress.js";

const API_BASE = "/api/gecko";
export { isValidSolanaAddress };
const NETWORK = "solana";
const API_VERSION = "20230203";
const CACHE_TTL_MS = 55_000;
const STALE_CACHE_TTL_MS = 5 * 60_000;
const MAX_CACHE_ENTRIES = 120;
const MAX_RETRIES = 2;
const responseCache = new Map();

export function resetGeckoTerminalCacheForTests() {
  responseCache.clear();
}

function number(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function formatUsd(value) {
  const amount = number(value);
  if (amount === null) return "—";
  const absolute = Math.abs(amount);
  const sign = amount < 0 ? "-" : "";
  if (absolute >= 1e9) return sign + "$" + (absolute / 1e9).toFixed(2) + "B";
  if (absolute >= 1e6) return sign + "$" + (absolute / 1e6).toFixed(2) + "M";
  if (absolute >= 1e3) return sign + "$" + (absolute / 1e3).toFixed(1) + "K";
  if (absolute > 0 && absolute < 0.01) return sign + "$" + absolute.toFixed(6);
  return sign + "$" + absolute.toFixed(2);
}

export function formatPrice(value) {
  const price = number(value);
  if (price === null || price <= 0) return "—";
  if (price < 0.0001) {
    if (price < 1e-14) return "$" + price.toExponential(3);
    const digits = price < 1e-10 ? 16 : price < 1e-6 ? 12 : 8;
    return "$" + price.toFixed(digits).replace(/[.]?0+$/, "");
  }
  if (price < 1) return "$" + price.toFixed(5);
  return "$" + price.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

export function formatPercent(value) {
  const change = number(value);
  if (change === null) return "—";
  return (change > 0 ? "+" : "") + change.toFixed(2) + "%";
}

export function formatAge(createdAt) {
  if (!createdAt) return "—";
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return "—";
  const days = Math.max(0, Math.floor((Date.now() - created) / 86_400_000));
  if (days >= 365) return (days / 365).toFixed(1) + "y";
  if (days >= 30) return Math.floor(days / 30) + "mo";
  return days + "d";
}

function relationshipId(resource, key) {
  return resource.relationships?.[key]?.data?.id || null;
}

function mapIncluded(included = []) {
  return new Map(included.map((resource) => [resource.id, resource]));
}

function mapPool(resource, includedById) {
  const attributes = resource.attributes || {};
  const baseId = relationshipId(resource, "base_token");
  const quoteId = relationshipId(resource, "quote_token");
  const baseToken = includedById.get(baseId)?.attributes || {};
  const quoteToken = includedById.get(quoteId)?.attributes || {};
  const dexId = relationshipId(resource, "dex");
  const dexResource = includedById.get(dexId);
  const dex = dexResource?.attributes?.name || dexId || "Unknown DEX";
  const baseSymbol = baseToken.symbol || "";
  const quoteSymbol = quoteToken.symbol || "";
  const pair = baseSymbol && quoteSymbol
    ? baseSymbol + "/" + quoteSymbol
    : (attributes.name || "Unknown pool").replace(/\s+\d+(?:\.\d+)?%?$/, "");
  const address = attributes.address || resource.id?.split("_").slice(1).join("_") || "";
  const change = number(attributes.price_change_percentage?.h24);
  const netBuyVolume = number(attributes.net_buy_volume_usd?.h24);
  const volume = number(attributes.volume_usd?.h24);
  const liquidity = number(attributes.reserve_in_usd);
  const transactions = attributes.transactions?.h24 || {};
  const buys = number(transactions.buys);
  const sells = number(transactions.sells);

  return {
    id: resource.id || address,
    address,
    pair,
    baseSymbol,
    quoteSymbol,
    baseTokenAddress: baseToken.address || baseId?.split("_").slice(1).join("_") || "",
    quoteTokenAddress: quoteToken.address || quoteId?.split("_").slice(1).join("_") || "",
    dexId: dexId || "",
    dex: dex.replace(/[_-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase()),
    liquidityUsd: liquidity,
    volumeUsd: volume,
    priceUsd: number(attributes.base_token_price_usd),
    quoteTokenPriceUsd: number(attributes.quote_token_price_usd),
    priceChange24h: change,
    netBuyVolumeUsd: netBuyVolume,
    buys24h: buys,
    sells24h: sells,
    transactions24h: buys !== null && sells !== null ? buys + sells : null,
    poolCreatedAt: attributes.pool_created_at || null,
    age: formatAge(attributes.pool_created_at),
    fdvUsd: number(attributes.fdv_usd),
    marketCapUsd: number(attributes.market_cap_usd),
    source: "GeckoTerminal"
  };
}

function mapPools(payload) {
  const includedById = mapIncluded(payload.included);
  return (payload.data || [])
    .map((resource) => mapPool(resource, includedById))
    .filter((pool) => pool.address);
}

function createRequestSignal(signal) {
  if (typeof AbortSignal === "undefined" || typeof AbortSignal.timeout !== "function") return signal;
  const timeoutSignal = AbortSignal.timeout(12_000);
  if (!signal) return timeoutSignal;
  return typeof AbortSignal.any === "function" ? AbortSignal.any([signal, timeoutSignal]) : signal;
}

function retryDelayMs(response, attempt, retryAfterOverride) {
  const retryAfter = response?.headers?.get("Retry-After") || retryAfterOverride;
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds)) {
      const delay = Math.max(0, seconds * 1_000);
      return delay <= 5_000 ? delay : null;
    }
    const date = Date.parse(retryAfter);
    if (Number.isFinite(date)) {
      const delay = Math.max(0, date - Date.now());
      return delay <= 5_000 ? delay : null;
    }
  }
  return Math.min(2_000, 250 * (2 ** attempt));
}

function waitForRetry(milliseconds, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const error = new Error("The request was aborted.");
      error.name = "AbortError";
      reject(error);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, milliseconds);
    const onAbort = () => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", onAbort);
      const error = new Error("The request was aborted.");
      error.name = "AbortError";
      reject(error);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function rememberResponse(path, data, savedAt, providerFetchedAt) {
  responseCache.set(path, { data, savedAt, providerFetchedAt });
  while (responseCache.size > MAX_CACHE_ENTRIES) {
    let oldestKey = null;
    let oldestTime = Infinity;
    for (const [key, value] of responseCache.entries()) {
      if (value.savedAt < oldestTime) {
        oldestTime = value.savedAt;
        oldestKey = key;
      }
    }
    if (oldestKey === null) break;
    responseCache.delete(oldestKey);
  }
}

async function requestJson(path, { signal, allowStale = true, forceRefresh = false } = {}) {
  const cached = responseCache.get(path);
  const cacheAge = cached ? Date.now() - cached.savedAt : Infinity;
  if (!forceRefresh && cached && cacheAge < CACHE_TTL_MS) {
    return {
      payload: cached.data,
      fetchedAt: cached.providerFetchedAt || new Date(cached.savedAt).toISOString(),
      providerFetchedAt: cached.providerFetchedAt || null,
      cached: true,
      stale: false
    };
  }

  let lastError = null;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const requestUrl = API_BASE + path +
        (forceRefresh ? (path.includes("?") ? "&" : "?") + "fresh=1" : "");
      const response = await fetch(requestUrl, {
        signal: createRequestSignal(signal),
        ...(forceRefresh ? { cache: "no-store" } : {}),
        headers: {
          Accept: "application/json;version=" + API_VERSION,
          ...(forceRefresh ? { "Cache-Control": "no-cache" } : {})
        }
      });

      if (!response.ok) {
        let errorPayload = null;
        try {
          errorPayload = await response.json();
        } catch {
          // Keep the HTTP status as the reliable fallback when a provider body is unreadable.
        }
        const providerError = errorPayload?.error;
        const error = new Error(
          providerError?.message ||
          (response.status === 429
            ? "The public market-data rate limit has been reached. Wait before retrying."
            : "GeckoTerminal returned an error (" + response.status + ").")
        );
        error.code = providerError?.code || (response.status === 429 ? "PROVIDER_RATE_LIMITED" : "GECKO_TERMINAL_REQUEST_FAILED");
        error.status = response.status;
        const retryAfter = response.headers.get("Retry-After") || providerError?.retryAfter;
        if (retryAfter) error.retryAfter = String(retryAfter);
        const retryable = response.status === 429 || response.status >= 500;
        const retryDelay = retryDelayMs(response, attempt, providerError?.retryAfter);
        if (retryable && attempt < MAX_RETRIES && retryDelay !== null) {
          await waitForRetry(retryDelay, signal);
          continue;
        }
        error.retrySuppressed = retryable && retryDelay === null;
        throw error;
      }

      const data = await response.json();
      const savedAt = Date.now();
      const upstreamTime = Date.parse(response.headers.get("X-Data-Fetched-At") || "");
      const providerFetchedAt = Number.isFinite(upstreamTime) && upstreamTime <= savedAt + 60_000 ? new Date(upstreamTime).toISOString() : null;
      const proxyCache = response.headers.get("X-Data-Cache") || "";
      const edgeCache = response.headers.get("x-vercel-cache") || "";
      const responseAgeMs = Number.isFinite(upstreamTime) ? Math.max(0, savedAt - upstreamTime) : 0;
      const responseWasCached = proxyCache === "HIT" ||
        edgeCache === "HIT" || edgeCache === "STALE" ||
        responseAgeMs > 90_000;
      rememberResponse(path, data, savedAt, providerFetchedAt);
      return {
        payload: data,
        fetchedAt: providerFetchedAt || new Date(savedAt).toISOString(),
        providerFetchedAt,
        cached: responseWasCached,
        cacheState: forceRefresh ? "REFRESH" : proxyCache || edgeCache || (responseWasCached ? "CACHED" : "MISS"),
        stale: false
      };
    } catch (error) {
      if (error?.name === "AbortError" || signal?.aborted) throw error;
      lastError = error;
      const retryable = !error?.retrySuppressed &&
        (!Number.isFinite(error?.status) || error.status === 429 || error.status >= 500);
      if (retryable && attempt < MAX_RETRIES) {
        await waitForRetry(Math.min(2_000, 250 * (2 ** attempt)), signal);
        continue;
      }
      break;
    }
  }

  const canUseStaleCache = !Number.isFinite(lastError?.status) ||
    lastError.status === 429 || lastError.status >= 500;
  if (allowStale && cached && canUseStaleCache && Date.now() - cached.savedAt <= STALE_CACHE_TTL_MS) {
    return {
      payload: cached.data,
      fetchedAt: cached.providerFetchedAt || new Date(cached.savedAt).toISOString(),
      providerFetchedAt: cached.providerFetchedAt || null,
      cached: true,
      stale: true,
      refreshError: lastError?.message || "The provider could not refresh this response."
    };
  }

  throw lastError || new Error("GeckoTerminal could not return market data.");
}

export async function fetchSolanaPools({ signal, page = 1, query = "" } = {}) {
  const path = query.trim()
    ? "/search/pools?query=" + encodeURIComponent(query.trim()) +
      "&network=" + NETWORK + "&include=base_token,quote_token,dex&page=" + page
    : "/networks/" + NETWORK +
      "/pools?include=base_token,quote_token,dex&sort=h24_volume_usd_desc&page=" + page;

  const { payload, fetchedAt, providerFetchedAt, cached, stale, refreshError } = await requestJson(path, { signal });
  return {
    pools: mapPools(payload),
    fetchedAt,
    providerFetchedAt,
    cached,
    stale,
    refreshError: refreshError || null,
    source: "GeckoTerminal",
    network: NETWORK,
    page
  };
}

export async function fetchSolanaDexes({ signal, page = 1 } = {}) {
  const safePage = Math.max(1, Math.min(10, Math.trunc(Number(page) || 1)));
  const { payload, fetchedAt, cached, stale, refreshError } = await requestJson(
    "/networks/" + NETWORK + "/dexes?page=" + safePage,
    { signal }
  );
  return {
    dexes: (payload.data || []).map((resource) => ({
      id: resource.id,
      name: resource.attributes?.name || resource.id
    })).filter((dex) => dex.id),
    fetchedAt,
    cached,
    stale,
    refreshError: refreshError || null,
    source: "GeckoTerminal"
  };
}

export async function fetchSolanaPoolsByDex(dexId, { signal, page = 1, sort = "h24_volume_usd_desc" } = {}) {
  if (typeof dexId !== "string" || !/^[a-z0-9][a-z0-9_-]{1,63}$/u.test(dexId)) {
    throw new Error("A valid GeckoTerminal Solana DEX identifier is required.");
  }
  const safePage = Math.max(1, Math.min(10, Math.trunc(Number(page) || 1)));
  const safeSort = ["h24_volume_usd_desc", "h24_tx_count_desc"].includes(sort)
    ? sort
    : "h24_volume_usd_desc";
  const path = "/networks/" + NETWORK + "/dexes/" + encodeURIComponent(dexId) +
    "/pools?include=base_token,quote_token,dex&sort=" + safeSort + "&page=" + safePage;
  const { payload, fetchedAt, cached, stale, refreshError } = await requestJson(path, { signal });
  return {
    pools: mapPools(payload),
    fetchedAt,
    cached,
    stale,
    refreshError: refreshError || null,
    source: "GeckoTerminal",
    network: NETWORK,
    dexId,
    page: safePage
  };
}

export async function fetchSolanaPoolsByAddresses(addresses, { signal } = {}) {
  const uniqueAddresses = [...new Set(addresses.filter(Boolean))].slice(0, 20);
  if (!uniqueAddresses.length) {
    return { pools: [], fetchedAt: new Date().toISOString(), source: "GeckoTerminal" };
  }

  const path = "/networks/" + NETWORK + "/pools/multi/" + uniqueAddresses.join(",") +
    "?include=base_token,quote_token,dex";
  const { payload, fetchedAt, cached, stale, refreshError } = await requestJson(path, { signal });
  return {
    pools: mapPools(payload),
    fetchedAt,
    cached,
    stale,
    refreshError: refreshError || null,
    source: "GeckoTerminal",
    network: NETWORK
  };
}

export async function fetchSolanaPoolDetails(address, { signal, forceRefresh = false } = {}) {
  if (!address) throw new Error("A pool address is required.");
  const path = "/networks/" + NETWORK + "/pools/" + encodeURIComponent(address) +
    "?include=base_token,quote_token,dex";
  const { payload } = await requestJson(path, { signal, allowStale: false, forceRefresh });
  const pool = mapPools({ data: payload.data ? [payload.data] : [], included: payload.included })[0];
  if (!pool) throw new Error("GeckoTerminal did not return this pool.");
  return pool;
}

export async function fetchPoolOhlcv(address, { timeframe = "hour", aggregate = 1, limit = 24, signal } = {}) {
  if (!address) throw new Error("A pool address is required.");
  const params = new URLSearchParams({
    aggregate: String(aggregate),
    limit: String(limit),
    currency: "usd",
    token: "base"
  });
  const path = "/networks/" + NETWORK + "/pools/" + encodeURIComponent(address) +
    "/ohlcv/" + timeframe + "?" + params.toString();
  const { payload } = await requestJson(path, { signal, allowStale: false });
  const rows = payload.data?.attributes?.ohlcv_list || [];

  return rows
    .filter((row) => Array.isArray(row) && row.length >= 6)
    .map(([timestamp, open, high, low, close, volume]) => ({
      timestamp: number(timestamp),
      time: new Date(Number(timestamp) * 1000).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }),
      open: number(open),
      high: number(high),
      low: number(low),
      close: number(close),
      volumeUsd: number(volume)
    }))
    .filter((candle) =>
      candle.timestamp !== null &&
      candle.open !== null &&
      candle.high !== null &&
      candle.low !== null &&
      candle.close !== null
    )
    .sort((a, b) => a.timestamp - b.timestamp);
}

export async function fetchPoolTrades(address, { signal } = {}) {
  if (!address) throw new Error("A pool address is required.");
  const path = "/networks/" + NETWORK + "/pools/" + encodeURIComponent(address) + "/trades";
  const { payload } = await requestJson(path, { signal, allowStale: false });

  return (payload.data || []).map((resource) => {
    const attributes = resource.attributes || {};
    const timestamp = attributes.block_timestamp ? new Date(attributes.block_timestamp).getTime() : null;
    return {
      id: resource.id || attributes.tx_hash,
      side: attributes.kind || "trade",
      volumeUsd: number(attributes.volume_in_usd),
      fromAmount: number(attributes.from_token_amount),
      toAmount: number(attributes.to_token_amount),
      wallet: attributes.tx_from_address || "",
      txHash: attributes.tx_hash || "",
      timestamp,
      time: timestamp
        ? new Date(timestamp).toLocaleString([], {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            timeZoneName: "short"
          })
        : "—",
      anomalous: attributes.is_anomalous === true
    };
  }).sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}


export function isLiquidityEventsSupported(pool) {
  if (!pool) return false;
  const dex = (String(pool.dexId || "") + " " + String(pool.dex || ""))
    .toLowerCase()
    .replace(/[_-]+/g, " ");
  const compactDex = dex.replaceAll(" ", "");
  const isPumpSwap = compactDex.includes("pumpswap");
  const isMeteoraDammV2 = compactDex.includes("meteora") && compactDex.includes("dammv2");
  return isPumpSwap || isMeteoraDammV2;
}

export function formatTokenAmount(value) {
  const amount = number(value);
  if (amount === null) return "—";
  const absolute = Math.abs(amount);
  if (absolute > 0 && absolute < 1e-14) return amount.toExponential(3);
  if (absolute > 0 && absolute < 0.000001) {
    const digits = absolute < 1e-10 ? 16 : 12;
    return amount.toFixed(digits).replace(/[.]?0+$/, "");
  }
  return amount.toLocaleString("en-US", {
    maximumFractionDigits: absolute >= 1000 ? 6 : absolute >= 1 ? 4 : 8
  });
}

function mapLiquidityEvent(resource) {
  const attributes = resource.attributes || {};
  const timestamp = attributes.block_timestamp
    ? new Date(attributes.block_timestamp).getTime()
    : null;

  return {
    id: resource.id || attributes.tx_hash || String(attributes.block_number || ""),
    kind: attributes.kind === "add" ? "add" : attributes.kind === "remove" ? "remove" : "unknown",
    blockNumber: number(attributes.block_number),
    txHash: attributes.tx_hash || "",
    sender: attributes.tx_from_address || "",
    timestamp: timestamp !== null && Number.isFinite(timestamp) ? timestamp : null,
    time: timestamp !== null && Number.isFinite(timestamp)
      ? new Date(timestamp).toLocaleString([], {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          timeZoneName: "short"
        })
      : "—",
    baseTokenAddress: attributes.base_token_address || "",
    baseTokenAmount: attributes.base_token_amount ?? null,
    quoteTokenAddress: attributes.quote_token_address || "",
    quoteTokenAmount: attributes.quote_token_amount ?? null,
    baseTokenPriceUsd: number(attributes.base_token_price_in_usd),
    quoteTokenPriceUsd: number(attributes.quote_token_price_in_usd),
    volumeUsd: number(attributes.volume_in_usd)
  };
}

export async function fetchPoolLiquidityEvents(address, {
  kind,
  minimumUsd,
  cursor,
  perPage = 20,
  signal
} = {}) {
  if (!address) throw new Error("A pool address is required.");

  const params = new URLSearchParams({ per_page: String(perPage) });
  if (kind === "add" || kind === "remove") params.set("kind", kind);
  if (Number.isFinite(Number(minimumUsd)) && Number(minimumUsd) > 0) {
    params.set("volume_in_usd_greater_than", String(Number(minimumUsd)));
  }
  if (cursor) params.set("cursor", cursor);

  const response = await fetch(
    "/api/solana/pools/" + encodeURIComponent(address) + "/liquidity-events?" + params.toString(),
    { signal: createRequestSignal(signal), headers: { Accept: "application/json" } }
  );

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("The liquidity-events service returned an unreadable response.");
  }

  if (!response.ok) {
    const error = new Error(
      payload?.error?.message || "Liquidity events could not be loaded."
    );
    error.code = payload?.error?.code || "LIQUIDITY_EVENTS_REQUEST_FAILED";
    error.status = response.status;
    error.retryAfter = payload?.error?.retryAfter || null;
    throw error;
  }

  return {
    events: (payload.data || []).map(mapLiquidityEvent),
    nextCursor: payload.meta?.next_cursor || null,
    fetchedAt: response.headers.get("X-Data-Fetched-At") || new Date().toISOString(),
    source: response.headers.get("X-Data-Source") || "CoinGecko Pro API"
  };
}
