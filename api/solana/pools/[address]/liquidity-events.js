const COINGECKO_BASE_URL = "https://pro-api.coingecko.com/api/v3";
const SOLANA_ADDRESS_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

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

  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) {
    return sendError(
      response,
      503,
      "PROVIDER_NOT_CONFIGURED",
      "Liquidity events are not configured on this deployment. A server-side CoinGecko Analyst API key is required."
    );
  }

  const kind = queryValue(query.kind);
  if (kind !== undefined && kind !== "" && kind !== "add" && kind !== "remove") {
    return sendError(response, 400, "INVALID_EVENT_KIND", "The kind filter must be add or remove.");
  }

  const perPageValue = queryValue(query.per_page);
  const perPage = perPageValue === undefined || perPageValue === ""
    ? 20
    : Number(perPageValue);

  if (!Number.isInteger(perPage) || perPage < 1 || perPage > 50) {
    return sendError(response, 400, "INVALID_PAGE_SIZE", "per_page must be an integer between 1 and 50.");
  }

  const minimumValue = queryValue(query.volume_in_usd_greater_than);
  const minimumVolume = minimumValue === undefined || minimumValue === ""
    ? null
    : Number(minimumValue);

  if (minimumVolume !== null && (!Number.isFinite(minimumVolume) || minimumVolume <= 0)) {
    return sendError(response, 400, "INVALID_MINIMUM_VOLUME", "The minimum USD volume must be a positive number.");
  }

  const cursor = queryValue(query.cursor);
  if (cursor !== undefined && (typeof cursor !== "string" || cursor.length === 0 || cursor.length > 4096)) {
    return sendError(response, 400, "INVALID_CURSOR", "The pagination cursor is invalid.");
  }

  const url = new URL(
    "/api/v3/onchain/networks/solana/pools/" +
      encodeURIComponent(address) +
      "/liquidity_events",
    COINGECKO_BASE_URL
  );
  url.searchParams.set("per_page", String(perPage));
  if (kind) url.searchParams.set("kind", kind);
  if (minimumVolume !== null) {
    url.searchParams.set("volume_in_usd_greater_than", String(minimumVolume));
  }
  if (cursor) url.searchParams.set("cursor", cursor);

  let upstream;
  try {
    upstream = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "x-cg-pro-api-key": apiKey
      },
      signal: AbortSignal.timeout(12_000)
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
    const upstreamMessage =
      payload?.status?.error_message ||
      payload?.error?.message ||
      "CoinGecko rejected the liquidity-events request.";

    if (upstream.status === 400) {
      return sendError(
        response,
        422,
        cursor ? "CURSOR_REJECTED" : "POOL_NOT_SUPPORTED",
        cursor
          ? "CoinGecko rejected this pagination cursor. Refresh the event list to start again."
          : upstreamMessage
      );
    }

    if (upstream.status === 401 || upstream.status === 403) {
      return sendError(
        response,
        502,
        "PROVIDER_AUTH_FAILED",
        "CoinGecko rejected the server API key. Check that it is valid and has an Analyst plan or higher."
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
    "X-Data-Source": "CoinGecko Pro API",
    "X-Data-Fetched-At": new Date().toISOString()
  });
}
