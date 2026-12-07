const COINGECKO_PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const COINGECKO_DEMO_BASE_URL = "https://api.coingecko.com/api/v3";
import { isValidSolanaAddress } from "../../../../src/services/solanaAddress.js";
const PLAN_CACHE_TTL_MS = 30 * 60_000;
const REQUEST_WINDOW_MS = 60_000;
const REQUEST_LIMIT = 30;
const EVENT_CACHE_TTL_MS = 5 * 60_000;
const requestBuckets = new Map();
const eventResponseCache = new Map();
const inFlightEvents = new Map();
const scanBuckets = new Map();
const SCAN_WINDOW_MS = 5 * 60_000;
const SCAN_POOL_LIMIT = 20;

let apiPlanCache = null;

function queryValue(value) {
  return Array.isArray(value) ? value[0] : value;
}

function requestHeader(request, name) {
  const headers = request?.headers;
  if (typeof headers?.get === "function") return headers.get(name) || "";
  return headers?.[name] || headers?.[name.toLowerCase()] || "";
}

function clientKey(request) {
  const forwarded = String(requestHeader(request, "x-forwarded-for") || "").split(",")[0].trim();
  const realIp = String(requestHeader(request, "x-real-ip") || "").trim();
  return (forwarded || realIp || "unknown").slice(0, 96);
}

function consumeRequestBudget(request, now = Date.now()) {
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
    limit: REQUEST_LIMIT,
    remaining: Math.max(0, REQUEST_LIMIT - bucket.count),
    resetAt: bucket.startedAt + REQUEST_WINDOW_MS
  };
}

function consumeScanBudget(request, address, now = Date.now()) {
  const key = clientKey(request);
  const current = scanBuckets.get(key);
  const bucket = !current || now - current.startedAt >= SCAN_WINDOW_MS
    ? { startedAt: now, addresses: new Set() }
    : current;
  const alreadyScanned = bucket.addresses.has(address);
  const allowed = alreadyScanned || bucket.addresses.size < SCAN_POOL_LIMIT;
  if (allowed) bucket.addresses.add(address);
  scanBuckets.set(key, bucket);

  if (scanBuckets.size > 2_000) {
    for (const [bucketKey, value] of scanBuckets) {
      if (now - value.startedAt >= SCAN_WINDOW_MS) scanBuckets.delete(bucketKey);
    }
  }

  return {
    allowed,
    limit: SCAN_POOL_LIMIT,
    remaining: Math.max(0, SCAN_POOL_LIMIT - bucket.addresses.size),
    resetAt: bucket.startedAt + SCAN_WINDOW_MS
  };
}

function rateHeaders(budget) {
  return {
    "X-RateLimit-Limit": String(budget.limit),
    "X-RateLimit-Remaining": String(budget.remaining),
    "X-RateLimit-Reset": String(Math.ceil(budget.resetAt / 1000))
  };
}

function sendJson(response, statusCode, payload, headers = {}) {
  Object.entries(headers).forEach(([name, value]) => response.setHeader(name, value));
  return response.status(statusCode).json(payload);
}

function sendError(response, statusCode, code, message, extra = {}) {
  return sendJson(response, statusCode, {
    error: { code, message, ...extra }
  }, {
    "Cache-Control": "no-store"
  });
}

function planConfig(plan) {
  return plan === "demo"
    ? { plan: "demo", baseUrl: COINGECKO_DEMO_BASE_URL, headerName: "x-cg-demo-api-key" }
    : { plan: "paid", baseUrl: COINGECKO_PRO_BASE_URL, headerName: "x-cg-pro-api-key" };
}

async function pingApi(baseUrl, headerName, apiKey) {
  try {
    const response = await fetch(new URL("/api/v3/ping", baseUrl), {
      method: "GET",
      headers: { Accept: "application/json", [headerName]: apiKey },
      signal: AbortSignal.timeout(5_000)
    });
    return { status: response.status, retryAfter: response.headers.get("Retry-After") };
  } catch (error) {
    return { status: null, networkError: true, errorName: error?.name || "Error" };
  }
}

async function resolveApiPlan(apiKey) {
  const configuredPlan = String(process.env.COINGECKO_API_PLAN || "auto").toLowerCase();
  if (configuredPlan === "demo" || configuredPlan === "paid") {
    return { ...planConfig(configuredPlan), detected: false };
  }

  if (apiPlanCache && Date.now() - apiPlanCache.checkedAt < PLAN_CACHE_TTL_MS) {
    return { ...apiPlanCache.value, detected: true };
  }

  const paidProbe = await pingApi(COINGECKO_PRO_BASE_URL, "x-cg-pro-api-key", apiKey);
  if (paidProbe.status >= 200 && paidProbe.status < 300) {
    const value = planConfig("paid");
    apiPlanCache = { value, checkedAt: Date.now() };
    return { ...value, detected: true };
  }

  const demoProbe = await pingApi(COINGECKO_DEMO_BASE_URL, "x-cg-demo-api-key", apiKey);
  if (demoProbe.status >= 200 && demoProbe.status < 300) {
    const value = planConfig("demo");
    apiPlanCache = { value, checkedAt: Date.now() };
    return { ...value, detected: true };
  }

  const probes = [paidProbe, demoProbe];
  const rateLimited = probes.find((probe) => probe.status === 429);
  if (rateLimited) return { error: "rate_limited", retryAfter: rateLimited.retryAfter || null };
  if (probes.some((probe) => probe.networkError)) return { error: "unavailable" };
  return { error: "invalid_key" };
}

export function resetApiPlanCacheForTests() {
  apiPlanCache = null;
  requestBuckets.clear();
  eventResponseCache.clear();
  inFlightEvents.clear();
  scanBuckets.clear();
}

export default async function liquidityEventsHandler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return sendError(response, 405, "METHOD_NOT_ALLOWED", "Use GET to request pool liquidity events.");
  }

  const query = request.query || {};
  const address = queryValue(query.address);
  if (typeof address !== "string" || !isValidSolanaAddress(address)) {
    return sendError(response, 400, "INVALID_POOL_ADDRESS", "A valid Solana pool address is required.");
  }

  const kind = queryValue(query.kind);
  if (kind !== undefined && kind !== "" && kind !== "add" && kind !== "remove") {
    return sendError(response, 400, "INVALID_EVENT_KIND", "The kind filter must be add or remove.");
  }

  const perPageValue = queryValue(query.per_page);
  const perPage = perPageValue === undefined || perPageValue === "" ? 20 : Number(perPageValue);
  if (!Number.isInteger(perPage) || perPage < 1 || perPage > 50) {
    return sendError(response, 400, "INVALID_PAGE_SIZE", "per_page must be an integer between 1 and 50.");
  }

  const minimumValue = queryValue(query.volume_in_usd_greater_than);
  const minimumVolume = minimumValue === undefined || minimumValue === "" ? null : Number(minimumValue);
  if (minimumVolume !== null && (!Number.isFinite(minimumVolume) || minimumVolume <= 0)) {
    return sendError(response, 400, "INVALID_MINIMUM_VOLUME", "The minimum USD volume must be a positive number.");
  }

  const cursor = queryValue(query.cursor);
  if (cursor !== undefined && (typeof cursor !== "string" || cursor.length === 0 || cursor.length > 4096)) {
    return sendError(response, 400, "INVALID_CURSOR", "The pagination cursor is invalid.");
  }

  const budget = consumeRequestBudget(request);
  if (!budget.allowed) {
    const retryAfter = Math.max(1, Math.ceil((budget.resetAt - Date.now()) / 1000));
    return sendJson(response, 429, {
      error: {
        code: "CLIENT_RATE_LIMITED",
        message: "This browser has reached the liquidity-event request budget. Wait before scanning again.",
        retryAfter: String(retryAfter)
      }
    }, {
      "Cache-Control": "no-store",
      "Retry-After": String(retryAfter),
      ...rateHeaders(budget)
    });
  }

  const scanBudget = consumeScanBudget(request, address);
  if (!scanBudget.allowed) {
    const retryAfter = Math.max(1, Math.ceil((scanBudget.resetAt - Date.now()) / 1000));
    return sendJson(response, 429, {
      error: {
        code: "SCAN_BUDGET_EXCEEDED",
        message: "This browser has inspected the maximum number of distinct pools for the current scan window. Wait before starting another broad scan.",
        retryAfter: String(retryAfter)
      }
    }, {
      "Cache-Control": "no-store",
      "Retry-After": String(retryAfter),
      "X-ScanLimit": String(scanBudget.limit),
      "X-ScanRemaining": String(scanBudget.remaining)
    });
  }

    const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) {
    return sendError(
      response,
      503,
      "PROVIDER_NOT_CONFIGURED",
      "Liquidity events are not configured. Add a server-side CoinGecko API key to Vercel."
    );
  }

  const apiConfig = await resolveApiPlan(apiKey);
  if (apiConfig.error === "rate_limited") {
    return sendError(
      response,
      503,
      "PROVIDER_RATE_LIMITED",
      "CoinGecko is rate limiting API-key validation. Wait before retrying.",
      apiConfig.retryAfter ? { retryAfter: apiConfig.retryAfter } : {}
    );
  }
  if (apiConfig.error === "unavailable") {
    return sendError(
      response,
      503,
      "PROVIDER_UNAVAILABLE",
      "CoinGecko could not be reached to validate the configured API key."
    );
  }
  if (apiConfig.error === "invalid_key") {
    return sendError(
      response,
      502,
      "PROVIDER_AUTH_FAILED",
      "CoinGecko rejected the configured API key. Check that the key is active and correctly stored."
    );
  }
  if (apiConfig.plan === "demo") {
    return sendError(
      response,
      403,
      "PLAN_UPGRADE_REQUIRED",
      "The configured key is a CoinGecko Demo key. PoolTrace liquidity-event history requires a paid Analyst plan or higher; live pool discovery, charts and trades remain available."
    );
  }

  const url = new URL(
    "/api/v3/onchain/networks/solana/pools/" + encodeURIComponent(address) + "/liquidity_events",
    apiConfig.baseUrl
  );
  url.searchParams.set("per_page", String(perPage));
  if (kind) url.searchParams.set("kind", kind);
  if (minimumVolume !== null) url.searchParams.set("volume_in_usd_greater_than", String(minimumVolume));
  if (cursor) url.searchParams.set("cursor", cursor);

  const cacheKey = url.toString();
  const cached = eventResponseCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < EVENT_CACHE_TTL_MS) {
    return sendJson(response, 200, cached.payload, {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      "X-Data-Source": "CoinGecko Pro Onchain API",
      "X-Data-Fetched-At": new Date(cached.savedAt).toISOString(),
      "X-Data-Cache": "HIT",
      ...rateHeaders(budget)
    });
  }

  let providerResult;
  let requestPromise = inFlightEvents.get(cacheKey);
  if (!requestPromise) {
    requestPromise = (async () => {
      let upstreamResponse;
      try {
        upstreamResponse = await fetch(url, {
          method: "GET",
          headers: {
            Accept: "application/json",
            [apiConfig.headerName]: apiKey
          },
          signal: AbortSignal.timeout(8_000)
        });
      } catch (error) {
        const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
        return {
          transportError: {
            status: timedOut ? 504 : 502,
            code: timedOut ? "PROVIDER_TIMEOUT" : "PROVIDER_UNAVAILABLE",
            message: timedOut
              ? "CoinGecko did not respond before the request timed out."
              : "The CoinGecko liquidity-events service could not be reached."
          }
        };
      }

      let body;
      try {
        body = await upstreamResponse.json();
      } catch {
        return {
          transportError: {
            status: 502,
            code: "INVALID_PROVIDER_RESPONSE",
            message: "CoinGecko returned an unreadable response."
          }
        };
      }
      return {
        status: upstreamResponse.status,
        ok: upstreamResponse.ok,
        retryAfter: upstreamResponse.headers.get("Retry-After"),
        payload: body
      };
    })();
    inFlightEvents.set(cacheKey, requestPromise);
  }

  try {
    providerResult = await requestPromise;
  } finally {
    if (inFlightEvents.get(cacheKey) === requestPromise) inFlightEvents.delete(cacheKey);
  }

  if (providerResult.transportError) {
    const failure = providerResult.transportError;
    return sendError(response, failure.status, failure.code, failure.message);
  }

  const upstream = providerResult;

  if (!upstream.ok) {
    if (upstream.status === 400) {
      return sendError(
        response,
        422,
        cursor ? "CURSOR_REJECTED" : "POOL_NOT_SUPPORTED",
        cursor
          ? "CoinGecko rejected this pagination cursor. Refresh the event list to start again."
          : upstream.payload?.status?.error_message || "This pool may not be supported by the liquidity-events endpoint."
      );
    }

    if (upstream.status === 401) {
      return sendError(
        response,
        502,
        "PROVIDER_AUTH_FAILED",
        "CoinGecko rejected the API key for the liquidity-events request. Check the key and plan."
      );
    }

    if (upstream.status === 403) {
      return sendError(
        response,
        403,
        "PLAN_UPGRADE_REQUIRED",
        "The key is valid, but this liquidity-events endpoint requires CoinGecko Analyst or a higher paid plan."
      );
    }

    if (upstream.status === 429) {
      const retryAfter = upstream.retryAfter;
      return sendError(
        response,
        503,
        "PROVIDER_RATE_LIMITED",
        "The CoinGecko API rate limit has been reached. Wait before retrying.",
        retryAfter ? { retryAfter } : {}
      );
    }

    return sendError(
      response,
      502,
      "PROVIDER_REQUEST_FAILED",
      "CoinGecko could not return liquidity events for this pool.",
      { upstreamStatus: upstream.status }
    );
  }

  if (!upstream.payload || !Array.isArray(upstream.payload.data) || !upstream.payload.meta || !("next_cursor" in upstream.payload.meta)) {
    return sendError(
      response,
      502,
      "INVALID_PROVIDER_RESPONSE",
      "CoinGecko returned liquidity-event data in an unexpected format."
    );
  }

  const savedAt = Date.now();
  eventResponseCache.set(cacheKey, { payload: upstream.payload, savedAt });
  while (eventResponseCache.size > 500) {
    const oldestKey = eventResponseCache.keys().next().value;
    if (!oldestKey) break;
    eventResponseCache.delete(oldestKey);
  }

  return sendJson(response, 200, upstream.payload, {
    "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    "X-Data-Source": "CoinGecko Pro Onchain API",
    "X-Data-Fetched-At": new Date(savedAt).toISOString(),
    "X-Data-Cache": "MISS",
    ...rateHeaders(budget)
  });
}
