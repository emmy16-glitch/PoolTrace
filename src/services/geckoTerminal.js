const API_BASE = "https://api.geckoterminal.com/api/v2";
const NETWORK = "solana";

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function formatUsd(value) {
  const amount = toNumber(value);
  if (amount >= 1e9) return "$" + (amount / 1e9).toFixed(2) + "B";
  if (amount >= 1e6) return "$" + (amount / 1e6).toFixed(2) + "M";
  if (amount >= 1e3) return "$" + (amount / 1e3).toFixed(1) + "K";
  if (amount > 0 && amount < 0.01) return "$" + amount.toFixed(6);
  return "$" + amount.toFixed(2);
}

function formatPrice(value) {
  const price = toNumber(value);
  if (!price) return "—";
  if (price < 0.01) return "$" + price.toPrecision(3);
  if (price < 1) return "$" + price.toFixed(4);
  return "$" + price.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function formatAge(createdAt) {
  if (!createdAt) return "—";
  const created = new Date(createdAt).getTime();
  if (!Number.isFinite(created)) return "—";
  const days = Math.max(0, Math.floor((Date.now() - created) / 86400000));
  if (days >= 365) return (days / 365).toFixed(1) + "y";
  if (days >= 30) return Math.floor(days / 30) + "mo";
  return days + "d";
}

function relationshipId(pool, key) {
  return pool.relationships?.[key]?.data?.id;
}

function tokenSymbol(id, includedById) {
  return includedById.get(id)?.attributes?.symbol || "";
}

function dexName(pool, includedById) {
  const id = relationshipId(pool, "dex");
  const included = id ? includedById.get(id) : null;
  const name = included?.attributes?.name || id || "Unknown DEX";
  return name.replace(/_/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function mapPool(pool, includedById) {
  const attributes = pool.attributes || {};
  const baseId = relationshipId(pool, "base_token");
  const quoteId = relationshipId(pool, "quote_token");
  const base = tokenSymbol(baseId, includedById);
  const quote = tokenSymbol(quoteId, includedById);
  const pair = base && quote ? base + "/" + quote : (attributes.name || "Unknown pool").replace(/\s+\d+(?:\.\d+)?%?$/, "");
  const change = toNumber(attributes.price_change_percentage?.h24);
  const netFlow = attributes.net_buy_volume_usd?.h24;
  const poolAddress = attributes.address || pool.id?.split("_").slice(1).join("_") || "";
  return {
    pair,
    dex: dexName(pool, includedById),
    liquidity: formatUsd(attributes.reserve_in_usd),
    volume: formatUsd(attributes.volume_usd?.h24),
    flow: netFlow == null ? "—" : (toNumber(netFlow) >= 0 ? "+" : "-") + formatUsd(Math.abs(toNumber(netFlow))),
    age: formatAge(attributes.pool_created_at),
    risk: "Unrated",
    price: formatPrice(attributes.base_token_price_usd),
    change: (change >= 0 ? "+" : "") + change.toFixed(2) + "%",
    token: base || pair.split("/")[0],
    address: poolAddress,
    liquidityUsd: toNumber(attributes.reserve_in_usd),
    volumeUsd: toNumber(attributes.volume_usd?.h24),
    priceUsd: toNumber(attributes.base_token_price_usd),
    priceChange24h: change,
    poolCreatedAt: attributes.pool_created_at || null,
    transactions24h: toNumber(attributes.transactions?.h24?.buys) + toNumber(attributes.transactions?.h24?.sells),
    source: "GeckoTerminal"
  };
}

async function requestJson(path, signal) {
  const response = await fetch(API_BASE + path, {
    signal,
    headers: { Accept: "application/json" }
  });
  if (!response.ok) {
    const error = new Error("Market data request failed (" + response.status + ")");
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function fetchSolanaPools({ signal, page = 1 } = {}) {
  const payload = await requestJson(
    "/networks/" + NETWORK + "/pools?include=base_token,quote_token,dex&sort=h24_volume_usd_desc&page=" + page,
    signal
  );
  const includedById = new Map((payload.included || []).map((item) => [item.id, item]));
  const pools = (payload.data || [])
    .map((pool) => mapPool(pool, includedById))
    .filter((pool) => pool.address && pool.liquidityUsd > 0);
  return {
    pools,
    fetchedAt: new Date().toISOString(),
    source: "GeckoTerminal",
    network: NETWORK
  };
}

export async function fetchSolanaPoolDetails(address, { signal } = {}) {
  if (!address) throw new Error("A pool address is required.");
  const payload = await requestJson(
    "/networks/" + NETWORK + "/pools/" + encodeURIComponent(address) + "?include=base_token,quote_token,dex",
    signal
  );
  const includedById = new Map((payload.included || []).map((item) => [item.id, item]));
  const pool = payload.data;
  if (!pool) throw new Error("Pool details were not returned by the data provider.");
  return mapPool(pool, includedById);
}
