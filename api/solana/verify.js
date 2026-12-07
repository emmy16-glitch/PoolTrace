import { isValidSolanaAddress } from "../../src/services/solanaAddress.js";

const DEFAULT_RPC_URL = "https://api.mainnet-beta.solana.com";
const SIGNATURE_PATTERN = /^[1-9A-HJ-NP-Za-km-z]{64,88}$/;
const WINDOW_MS = 60_000;
const REQUEST_LIMIT = 20;
const MAX_CLIENT_BUCKETS = 2_000;
const CACHE_TTL_MS = 60_000;
const buckets = new Map();
const cache = new Map();
const inFlight = new Map();

function respond(response, status, payload, headers = {}) {
  Object.entries(headers).forEach(([name, value]) => response.setHeader(name, value));
  return response.status(status).json(payload);
}

function fail(response, status, code, message, headers = {}) {
  return respond(response, status, { error: { code, message } }, {
    "Cache-Control": "no-store",
    ...headers
  });
}

function header(request, name) {
  const headers = request?.headers;
  if (typeof headers?.get === "function") return headers.get(name) || "";
  return headers?.[name] || headers?.[name.toLowerCase()] || "";
}

function consumeBudget(request, now = Date.now()) {
  const forwarded = String(header(request, "x-forwarded-for") || "").split(",")[0].trim();
  const realIp = String(header(request, "x-real-ip") || "").trim();
  const key = (forwarded || realIp || "unknown").slice(0, 96);
  const current = buckets.get(key);
  const bucket = !current || now - current.startedAt >= WINDOW_MS
    ? { startedAt: now, count: 0 }
    : current;
  bucket.count += 1;
  buckets.delete(key);
  buckets.set(key, bucket);
  if (buckets.size > MAX_CLIENT_BUCKETS) {
    for (const [bucketKey, value] of buckets) {
      if (now - value.startedAt >= WINDOW_MS) buckets.delete(bucketKey);
    }
    while (buckets.size > MAX_CLIENT_BUCKETS) {
      const oldestKey = buckets.keys().next().value;
      if (!oldestKey) break;
      buckets.delete(oldestKey);
    }
  }
  return {
    allowed: bucket.count <= REQUEST_LIMIT,
    remaining: Math.max(0, REQUEST_LIMIT - bucket.count),
    resetAt: bucket.startedAt + WINDOW_MS
  };
}

async function rpcCall(endpoint, method, params, id) {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
    signal: AbortSignal.timeout(8_000)
  });
  if (!response.ok) {
    const error = new Error("RPC_HTTP_ERROR");
    error.status = response.status;
    error.retryAfter = response.headers.get("Retry-After");
    throw error;
  }
  const payload = await response.json();
  if (payload?.error) throw new Error("RPC_RESPONSE_ERROR");
  return payload?.result ?? null;
}

function resolveRpcEndpoint() {
  const configured = String(process.env.SOLANA_RPC_URL || DEFAULT_RPC_URL);
  let endpoint;
  try {
    endpoint = new URL(configured);
  } catch {
    return null;
  }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password) return null;
  return endpoint.toString();
}

export function resetSolanaVerifyStateForTests() {
  buckets.clear();
  cache.clear();
  inFlight.clear();
}

export default async function solanaVerifyHandler(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return fail(response, 405, "METHOD_NOT_ALLOWED", "Use GET to verify read-only Solana evidence.");
  }

  const pool = Array.isArray(request.query?.pool) ? request.query.pool[0] : request.query?.pool;
  const signature = Array.isArray(request.query?.signature) ? request.query.signature[0] : request.query?.signature;
  if (!pool && !signature) return fail(response, 400, "MISSING_EVIDENCE", "Provide a Solana pool address or transaction signature.");
  if (pool && (typeof pool !== "string" || !isValidSolanaAddress(pool))) {
    return fail(response, 400, "INVALID_POOL_ADDRESS", "The pool address is not a valid Solana address.");
  }
  if (signature && (typeof signature !== "string" || !SIGNATURE_PATTERN.test(signature))) {
    return fail(response, 400, "INVALID_SIGNATURE", "The transaction signature is not valid base58.");
  }

  const budget = consumeBudget(request);
  const rateHeaders = {
    "X-RateLimit-Limit": String(REQUEST_LIMIT),
    "X-RateLimit-Remaining": String(budget.remaining),
    "X-RateLimit-Reset": String(Math.ceil(budget.resetAt / 1000))
  };
  if (!budget.allowed) {
    const retryAfter = Math.max(1, Math.ceil((budget.resetAt - Date.now()) / 1000));
    return fail(response, 429, "CLIENT_RATE_LIMITED", "The read-only Solana verification request budget has been reached.", {
      ...rateHeaders,
      "Retry-After": String(retryAfter)
    });
  }

  const endpoint = resolveRpcEndpoint();
  if (!endpoint) return fail(response, 503, "RPC_NOT_CONFIGURED", "A valid HTTPS Solana mainnet RPC endpoint is not configured.", rateHeaders);

  const cacheKey = (pool || "") + "|" + (signature || "");
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < CACHE_TTL_MS) {
    return respond(response, 200, cached.payload, {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=180",
      "X-Data-Source": "Solana mainnet JSON-RPC",
      "X-Data-Cache": "HIT",
      "X-Data-Fetched-At": new Date(cached.savedAt).toISOString(),
      ...rateHeaders
    });
  }

  let promise = inFlight.get(cacheKey);
  if (!promise) {
    promise = (async () => {
      const tasks = [];
      if (pool) {
        tasks.push(rpcCall(endpoint, "getAccountInfo", [pool, { encoding: "base64", commitment: "confirmed" }], "pool-account"));
      } else tasks.push(Promise.resolve(null));
      if (signature) {
        tasks.push(rpcCall(endpoint, "getTransaction", [signature, {
          encoding: "json",
          commitment: "confirmed",
          maxSupportedTransactionVersion: 0
        }], "transaction"));
      } else tasks.push(Promise.resolve(null));
      return Promise.all(tasks);
    })();
    inFlight.set(cacheKey, promise);
  }

  let result;
  try {
    result = await promise;
  } catch (error) {
    const rateLimited = error?.status === 429;
    const timedOut = error?.name === "TimeoutError" || error?.name === "AbortError";
    const status = rateLimited ? 503 : timedOut ? 504 : 502;
    const code = rateLimited ? "RPC_RATE_LIMITED" : timedOut ? "RPC_TIMEOUT" : "RPC_UNAVAILABLE";
    const message = rateLimited
      ? "The Solana RPC is rate limiting verification requests. Wait before retrying."
      : timedOut
        ? "The Solana RPC did not respond before the verification request timed out."
        : "The Solana mainnet RPC could not verify this evidence. Provider records remain available separately.";
    const headers = {
      ...rateHeaders,
      ...(error?.retryAfter ? { "Retry-After": String(error.retryAfter) } : {})
    };
    return fail(response, status, code, message, headers);
  } finally {
    if (inFlight.get(cacheKey) === promise) inFlight.delete(cacheKey);
  }

  const [accountResult, transactionResult] = result;
  const account = pool ? {
    address: pool,
    exists: Boolean(accountResult?.value),
    owner: accountResult?.value?.owner || null,
    lamports: accountResult?.value?.lamports ?? null,
    executable: accountResult?.value?.executable ?? null,
    slot: accountResult?.context?.slot ?? null
  } : null;
  const transaction = signature ? {
    signature,
    found: Boolean(transactionResult),
    slot: transactionResult?.slot ?? null,
    blockTime: transactionResult?.blockTime ?? null,
    status: !transactionResult ? "not_found" : transactionResult.meta?.err ? "failed" : "confirmed"
  } : null;

  const payload = {
    data: {
      network: "solana-mainnet",
      source: "Solana mainnet JSON-RPC",
      verifiedAt: new Date().toISOString(),
      poolAccount: account,
      transaction
    }
  };
  const savedAt = Date.now();
  cache.set(cacheKey, { payload, savedAt });
  while (cache.size > 250) {
    const oldestKey = cache.keys().next().value;
    if (!oldestKey) break;
    cache.delete(oldestKey);
  }

  return respond(response, 200, payload, {
    "Cache-Control": "public, s-maxage=60, stale-while-revalidate=180",
    "X-Data-Source": "Solana mainnet JSON-RPC",
    "X-Data-Cache": "MISS",
    "X-Data-Fetched-At": new Date(savedAt).toISOString(),
    ...rateHeaders
  });
}
