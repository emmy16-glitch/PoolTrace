#!/usr/bin/env node
/**
 * Small production smoke check for PoolTrace's public, read-only data paths.
 * This intentionally makes only a few requests and never needs the provider key.
 */
const DEFAULT_BASE_URL = "https://pooltrace.vercel.app";
const BASE_URL = (process.env.POOLTRACE_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
const MAX_CANDIDATES_PER_DEX = 3;
const TIMEOUT_MS = 15_000;
const DEXES = ["pumpswap", "meteora-damm-v2"];

const base = new URL(BASE_URL);
if (base.protocol !== "https:" && !["localhost", "127.0.0.1"].includes(base.hostname)) {
  throw new Error("POOLTRACE_BASE_URL must use HTTPS (HTTP is allowed only for localhost).");
}

async function request(path) {
  const response = await fetch(new URL(path, base), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS)
  });
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { /* HTML or provider error text */ }
  return { response, body, text };
}

function requireOk(result, label) {
  if (!result.response.ok) {
    const detail = result.body?.error?.message || result.body?.status?.error_message || result.text.slice(0, 240);
    throw new Error(label + " returned HTTP " + result.response.status + (detail ? ": " + detail : ""));
  }
}

function poolAddress(resource) {
  const address = resource?.attributes?.address;
  if (typeof address === "string" && address.length >= 32) return address;
  const id = resource?.id;
  if (typeof id === "string" && id.startsWith("solana_")) return id.slice("solana_".length);
  return null;
}

async function main() {
  const summary = { baseUrl: BASE_URL, checks: [] };

  const landing = await request("/");
  requireOk(landing, "Landing page");
  if (!landing.text.includes("PoolTrace")) throw new Error("Landing page did not contain the PoolTrace app title.");
  summary.checks.push({ name: "landing page", status: "passed", httpStatus: landing.response.status });

  const appSlash = await request("/app/");
  requireOk(appSlash, "Overview trailing-slash deep link");
  if (!appSlash.text.includes("id=\"root\"")) throw new Error("Overview trailing-slash deep link did not return the SPA shell.");
  summary.checks.push({ name: "Overview trailing-slash deep link", status: "passed", httpStatus: appSlash.response.status });

  const radarPage = await request("/app/radar");
  requireOk(radarPage, "Radar deep link");
  if (!radarPage.text.includes("id=\"root\"")) throw new Error("Radar deep link did not return the SPA shell.");
  summary.checks.push({ name: "Radar deep link", status: "passed", httpStatus: radarPage.response.status });

  const radarSlash = await request("/app/radar/");
  requireOk(radarSlash, "Radar trailing-slash deep link");
  if (!radarSlash.text.includes("id=\"root\"")) throw new Error("Radar trailing-slash deep link did not return the SPA shell.");
  summary.checks.push({ name: "Radar trailing-slash deep link", status: "passed", httpStatus: radarSlash.response.status });

  const candidates = [];
  for (const dex of DEXES) {
    const path = "/api/gecko/networks/solana/dexes/" + dex +
      "/pools?include=base_token,quote_token,dex&sort=h24_volume_usd_desc&page=1";
    const feed = await request(path);
    requireOk(feed, dex + " pool discovery");
    if (!Array.isArray(feed.body?.data)) throw new Error(dex + " pool discovery returned an unexpected payload.");
    for (const resource of feed.body.data) {
      const address = poolAddress(resource);
      if (address && !candidates.some((item) => item.address === address)) {
        candidates.push({ address, dex });
      }
      if (candidates.filter((item) => item.dex === dex).length >= MAX_CANDIDATES_PER_DEX) break;
    }
    summary.checks.push({ name: dex + " pool discovery", status: "passed", poolsReturned: feed.body.data.length });
  }

  if (!candidates.length) throw new Error("No candidate pools were returned by the supported DEX feeds.");

  let successfulPool = null;
  let lastUnsupported = null;
  for (const candidate of candidates) {
    const path = "/api/solana/pools/" + encodeURIComponent(candidate.address) + "/liquidity-events?per_page=5";
    const result = await request(path);
    if (result.response.status === 422) {
      lastUnsupported = result.body?.error?.message || "Provider does not support this pool.";
      continue;
    }
    requireOk(result, "CoinGecko liquidity-events request for " + candidate.address);
    if (!Array.isArray(result.body?.data) || !result.body?.meta || !("next_cursor" in result.body.meta)) {
      throw new Error("CoinGecko liquidity-events response did not match the expected data/meta shape.");
    }
    const source = result.response.headers.get("x-data-source") || "";
    if (!source.toLowerCase().includes("coingecko")) {
      throw new Error("Liquidity-events response did not identify CoinGecko as its data source.");
    }
    successfulPool = {
      address: candidate.address,
      dex: candidate.dex,
      eventCount: result.body.data.length,
      hasOlderPage: Boolean(result.body.meta.next_cursor),
      source
    };
    break;
  }

  if (!successfulPool) {
    throw new Error("No candidate pool returned a valid CoinGecko liquidity-events response." +
      (lastUnsupported ? " Last unsupported-pool response: " + lastUnsupported : ""));
  }
  summary.checks.push({ name: "CoinGecko liquidity events", status: "passed", ...successfulPool });

  const verification = await request("/api/solana/verify?pool=" + encodeURIComponent(successfulPool.address));
  requireOk(verification, "Solana mainnet RPC verification");
  const account = verification.body?.data?.poolAccount;
  if (!account || account.exists !== true || account.address !== successfulPool.address) {
    throw new Error("Solana RPC did not confirm the discovered pool account exists.");
  }
  summary.checks.push({
    name: "Solana mainnet RPC",
    status: "passed",
    accountExists: account.exists,
    owner: account.owner,
    slot: account.slot
  });

  summary.status = "passed";
  summary.note = "Live provider smoke check; event count is a sample and may legitimately be zero.";
  process.stdout.write(JSON.stringify(summary, null, 2) + "\n");
}

main().catch((error) => {
  process.stderr.write(JSON.stringify({
    status: "failed",
    baseUrl: BASE_URL,
    error: error?.message || String(error)
  }, null, 2) + "\n");
  process.exitCode = 1;
});
