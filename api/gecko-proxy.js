import { isValidSolanaAddress } from "../src/services/solanaAddress.js";

const GECKO_TERMINAL_BASE_URL = "https://api.geckoterminal.com/api/v2";

function providerUrl(path) {
  return new URL(String(path).replace(/^\/+/, ""), GECKO_TERMINAL_BASE_URL + "/");
}

const REQUEST_WINDOW_MS = 60_000;
const REQUEST_LIMIT = 120;
const CACHE_TTL_MS = 90_000;
const requestBuckets = new Map();
const responseCache = new Map();
const inFlight = new Map();

function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

function header(request, name) {
  const headers = request?.headers;
  if (typeof headers?.get === "function") return headers.get(name) || "";
  return headers?.[name] || headers?.[name.toLowerCase()] || "";
}

function clientKey(request) {
  const forwarded = String(header(request, "x-forwarded-for") || "").split(",")[0].trim();
  const realIp = String(header(request, "x-real-ip") || "").trim();
  return (forwarded || realIp || "unknown").slice(0, 96);
}

function consumeBudget(request, now = Date.now()) {
  const key = clientKey(request);
  const current = requestBuckets.get(key);
  const bucket = !current || now - current.startedAt >= REQUEST_WINDOW_MS
    ? { startedAt: now, count: 0 }
    : current;
  bucket.count += 1;
  requestBuckets.set(key, bucket);
  if (requestBuckets.size > 2_000) {
    for (const [bucketKey, value] of requestBuckets) {
      if (now - value.startedAt >= REQUEST_WINDOW_MS) requestBuckets.delete(bucketKey);
    }
  }
  return {
    allowed: bucket.count <= REQUEST_LIMIT,
    remaining: Math.max(0, REQUEST_LIMIT - bucket.count),
    resetAt: bucket.startedAt + REQUEST_WINDOW_MS
  };
}

function respond(response, status, payload, headers = {}) {
  Object.entries(headers).forEach(([key, value]) => response.setHeader(key, value));
  return response.status(status).json(payload);
}

function fail(response, status, code, message, extra = {}, headers = {}) {
  return respond(response, status, { error: { code, message, ...extra } }, {
    "Cache-Control": "no-store",
    ...headers
  });
}

function validPage(value) {
  const page = Number(value ?? 1);
  return Number.isInteger(page) && page >= 1 && page <= 10 ? page : null;
}

function buildUpstreamUrl(pathParts, query) {
  const parts = pathParts.map((part) => String(part));
  if (parts.some((part) => !part || part === "." || part === ".." || part.includes("/") || part.includes("\\"))) {
    return { error: "INVALID_PATH" };
  }

  if (parts.length === 2 && parts[0] === "search" && parts[1] === "pools") {
    const search = String(first(query.query) || "").trim();
    if (!search || search.length > 100) return { error: "INVALID_SEARCH_QUERY" };
    const page = validPage(first(query.page));
    if (!page) return { error: "INVALID_PAGE" };
    const url = providerUrl("/search/pools");
    url.searchParams.set("query", search);
    url.searchParams.set("network", "solana");
    url.searchParams.set("include", "base_token,quote_token,dex");
    url.searchParams.set("page", String(page));
    return { url };
  }

  if (parts[0] !== "networks" || parts[1] !== "solana") {
    return { error: "UNSUPPORTED_ENDPOINT" };
  }

  if (parts.length === 3 && parts[2] === "dexes") {
    const page = validPage(first(query.page));
    if (!page) return { error: "INVALID_PAGE" };
    const url = providerUrl("/networks/solana/dexes");
    url.searchParams.set("page", String(page));
    return { url };
  }

  if (parts.length === 5 && parts[2] === "dexes" && parts[4] === "pools") {
    const dexId = parts[3];
    const page = validPage(first(query.page));
    const sort = String(first(query.sort) || "h24_volume_usd_desc");
    if (!/^[a-z0-9][a-z0-9_-]{1,63}$/u.test(dexId)) return { error: "INVALID_DEX_ID" };
    if (!page || !["h24_volume_usd_desc", "h24_tx_count_desc"].includes(sort)) return { error: "INVALID_DEX_QUERY" };
    const url = providerUrl("/networks/solana/dexes/" + dexId + "/pools");
    url.searchParams.set("include", "base_token,quote_token,dex");
    url.searchParams.set("sort", sort);
    url.searchParams.set("page", String(page));
    return { url };
  }

  if (parts[2] !== "pools") return { error: "UNSUPPORTED_ENDPOINT" };

  if (parts.length === 3) {
    const page = validPage(first(query.page));
    const sort = String(first(query.sort) || "h24_volume_usd_desc");
    if (!page || sort !== "h24_volume_usd_desc") return { error: "INVALID_POOL_QUERY" };
    const url = providerUrl("/networks/solana/pools");
    url.searchParams.set("include", "base_token,quote_token,dex");
    url.searchParams.set("sort", sort);
    url.searchParams.set("page", String(page));
    return { url };
  }

  if (parts.length === 5 && parts[3] === "multi") {
    const addresses = parts[4].split(",");
    if (!addresses.length || addresses.length > 20 || addresses.some((address) => !isValidSolanaAddress(address))) {
      return { error: "INVALID_POOL_ADDRESSES" };
    }
    const url = providerUrl("/networks/solana/pools/multi/" + addresses.join(","));
    url.searchParams.set("include", "base_token,quote_token,dex");
    return { url };
  }

  const address = parts[3];
  if (!isValidSolanaAddress(address)) return { error: "INVALID_POOL_ADDRESS" };

  if (parts.length === 4) {
    const url = providerUrl("/networks/solana/pools/" + address);
    url.searchParams.set("include", "base_token,quote_token,dex");
    return { url };
  }

  if (parts.length === 5 && parts[4] === "trades") {
    return { url: providerUrl("/networks/solana/pools/" + address + "/trades") };
  }

  if (parts.length === 6 && parts[4] === "ohlcv") {
    const timeframe = parts[5];
    if (!["minute", "hour", "day"].includes(timeframe)) return { error: "INVALID_TIMEFRAME" };
    const aggregate = Number(first(query.aggregate) ?? 1);
    const limit = Number(first(query.limit) ?? 24);
    const currency = String(first(query.currency) || "usd");
    const token = String(first(query.token) || "base");
    if (!Number.isInteger(aggregate) || aggregate < 1 || aggregate > 24) return { error: "INVALID_AGGREGATE" };
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return { error: "INVALID_LIMIT" };
    if (currency !== "usd" || !["base", "quote"].includes(token)) return { error: "INVALID_CANDLE_OPTIONS" };
    const url = providerUrl("/networks/solana/pools/" + address + "/ohlcv/" + timeframe);
    url.searchParams.set("aggregate", String(aggregate));
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("currency", currency);
    url.searchParams.set("token", token);
    return { url };
  }

  return { error: "UNSUPPORTED_ENDPOINT" };
}

export function resetGeckoProxyStateForTests() {
  requestBuckets.clear();
  responseCache.clear();
  inFlight.clear();
}

export default async function geckoProxyHandler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return fail(response, 405, "METHOD_NOT_ALLOWED", "Use GET to request public market data.");
  }

  const budget = consumeBudget(request);
  const rateHeaders = {
    "X-RateLimit-Limit": String(REQUEST_LIMIT),
    "X-RateLimit-Remaining": String(budget.remaining),
    "X-RateLimit-Reset": String(Math.ceil(budget.resetAt / 1000))
  };
  if (!budget.allowed) {
    const retryAfter = Math.max(1, Math.ceil((budget.resetAt - Date.now()) / 1000));
    return fail(response, 429, "CLIENT_RATE_LIMITED", "This browser has reached the market-data request budget. Wait before retrying.", {
      retryAfter: String(retryAfter)
    }, { ...rateHeaders, "Retry-After": String(retryAfter) });
  }

  const rawPath = request.query?.path;
  const pathParts = Array.isArray(rawPath)
    ? rawPath
    : typeof rawPath === "string"
      ? rawPath.split("/").filter(Boolean)
      : [];
  const result = buildUpstreamUrl(pathParts, request.query || {});
  if (result.error) {
    const messages = {
      INVALID_SEARCH_QUERY: "A search query between 1 and 100 characters is required.",
      INVALID_PAGE: "The provider page must be an integer between 1 and 10.",
      INVALID_POOL_QUERY: "Only supported Solana pool-list queries are available.",
      INVALID_DEX_ID: "The Solana DEX identifier is invalid.",
      INVALID_DEX_QUERY: "The Solana DEX page or sort option is invalid.",
      INVALID_POOL_ADDRESSES: "Provide between 1 and 20 valid Solana pool addresses.",
      INVALID_POOL_ADDRESS: "A valid Solana pool address is required.",
      INVALID_TIMEFRAME: "The OHLCV timeframe is not supported.",
      INVALID_AGGREGATE: "The OHLCV aggregate is invalid.",
      INVALID_LIMIT: "The OHLCV limit must be between 1 and 100.",
      INVALID_CANDLE_OPTIONS: "The OHLCV currency or token selector is invalid.",
      INVALID_PATH: "The requested endpoint path is invalid.",
      UNSUPPORTED_ENDPOINT: "This market-data endpoint is not exposed by PoolTrace."
    };
    const status = result.error === "UNSUPPORTED_ENDPOINT" ? 404 : 400;
    return fail(response, status, result.error, messages[result.error], {}, rateHeaders);
  }

  const upstreamUrl = result.url;
  const cacheKey = upstreamUrl.toString();
  const forceRefresh = String(first(request.query?.fresh) || "") === "1";
  const cached = responseCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return respond(response, 200, cached.payload, {
      "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
      "X-Data-Source": "GeckoTerminal API v2",
      "X-Data-Fetched-At": new Date(cached.savedAt).toISOString(),
      "X-Data-Cache": "HIT",
      ...rateHeaders
    });
  }

  let promise = forceRefresh ? null : inFlight.get(cacheKey);
  if (!promise) {
    promise = (async () => {
      let upstream;
      try {
        upstream = await fetch(upstreamUrl, {
          headers: {
            Accept: "application/json;version=20230203",
            ...(forceRefresh ? { "Cache-Control": "no-cache" } : {})
          },
          ...(forceRefresh ? { cache: "no-store" } : {}),
          signal: AbortSignal.timeout(8_000)
        });
      } catch {
        return { transportError: true };
      }
      let payload;
      try {
        payload = await upstream.json();
      } catch {
        return { invalidPayload: true, status: upstream.status };
      }
      return {
        ok: upstream.ok,
        status: upstream.status,
        retryAfter: upstream.headers.get("Retry-After"),
        payload
      };
    })();
    inFlight.set(cacheKey, promise);
  }

  let upstreamResult;
  try {
    upstreamResult = await promise;
  } finally {
    if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
  }

  if (upstreamResult.transportError) {
    return fail(response, 502, "PROVIDER_UNAVAILABLE", "The GeckoTerminal market-data service could not be reached.", {}, rateHeaders);
  }
  if (upstreamResult.invalidPayload) {
    return fail(response, 502, "INVALID_PROVIDER_RESPONSE", "GeckoTerminal returned an unreadable response.", {}, rateHeaders);
  }
  if (!upstreamResult.ok) {
    if (upstreamResult.status === 429) {
      const retryAfter = upstreamResult.retryAfter || "30";
      return fail(response, 503, "PROVIDER_RATE_LIMITED", "GeckoTerminal is rate limiting requests. Wait before retrying.", {
        retryAfter
      }, { ...rateHeaders, "Retry-After": retryAfter });
    }
    if (upstreamResult.status >= 500) {
      return fail(response, 502, "PROVIDER_UNAVAILABLE", "GeckoTerminal is temporarily unavailable.", {}, rateHeaders);
    }
    return fail(response, upstreamResult.status === 404 ? 404 : 422, "PROVIDER_REQUEST_REJECTED", "GeckoTerminal could not fulfil this market-data request.", {}, rateHeaders);
  }

  const savedAt = Date.now();
  responseCache.set(cacheKey, { payload: upstreamResult.payload, savedAt });
  while (responseCache.size > 300) {
    const oldestKey = responseCache.keys().next().value;
    if (!oldestKey) break;
    responseCache.delete(oldestKey);
  }

  return respond(response, 200, upstreamResult.payload, {
    "Cache-Control": forceRefresh ? "no-store" : "public, s-maxage=120, stale-while-revalidate=300",
    "X-Data-Source": "GeckoTerminal API v2",
    "X-Data-Fetched-At": new Date(savedAt).toISOString(),
    "X-Data-Cache": forceRefresh ? "REFRESH" : "MISS",
    ...rateHeaders
  });
}
