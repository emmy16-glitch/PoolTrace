const COINGECKO_PRO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const COINGECKO_DEMO_BASE_URL = "https://api.coingecko.com/api/v3";
const SOLANA_ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const PLAN_CACHE_TTL_MS = 10 * 60_000;

let apiPlanCache = null;

function queryValue(value) {
  return Array.isArray(value) ? value[0] : value;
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
  if (probes.every((probe) => probe.networkError)) return { error: "unavailable" };
  return { error: "invalid_key" };
}

export function resetApiPlanCacheForTests() {
  apiPlanCache = null;
}

export default async function liquidityEventsHandler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return sendError(response, 405, "METHOD_NOT_ALLOWED", "Use GET to request pool liquidity events.");
  }

  const query = request.query || {};
  const address = queryValue(query.address);
  if (typeof address !== "string" || !SOLANA_ADDRESS_PATTERN.test(address)) {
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

  let upstream;
  try {
    upstream = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        [apiConfig.headerName]: apiKey
      },
      signal: AbortSignal.timeout(8_000)
    });
  } catch (error) {
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    return sendError(
      response,
      timedOut ? 504 : 502,
      timedOut ? "PROVIDER_TIMEOUT" : "PROVIDER_UNAVAILABLE",
      timedOut
        ? "CoinGecko did not respond before the request timed out."
        : "The CoinGecko liquidity-events service could not be reached."
    );
  }

  let payload;
  try {
    payload = await upstream.json();
  } catch {
    return sendError(response, 502, "INVALID_PROVIDER_RESPONSE", "CoinGecko returned an unreadable response.");
  }

  if (!upstream.ok) {
    if (upstream.status === 400) {
      return sendError(
        response,
        422,
        cursor ? "CURSOR_REJECTED" : "POOL_NOT_SUPPORTED",
        cursor
          ? "CoinGecko rejected this pagination cursor. Refresh the event list to start again."
          : payload?.status?.error_message || "This pool may not be supported by the liquidity-events endpoint."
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
      const retryAfter = upstream.headers.get("Retry-After");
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

  if (!payload || !Array.isArray(payload.data) || !payload.meta || !("next_cursor" in payload.meta)) {
    return sendError(
      response,
      502,
      "INVALID_PROVIDER_RESPONSE",
      "CoinGecko returned liquidity-event data in an unexpected format."
    );
  }

  return sendJson(response, 200, payload, {
    "Cache-Control": "public, s-maxage=20, stale-while-revalidate=40",
    "X-Data-Source": "CoinGecko Pro Onchain API",
    "X-Data-Fetched-At": new Date().toISOString()
  });
}
