import test from "node:test";
import assert from "node:assert/strict";
import { fetchSolanaPools } from "../src/services/geckoTerminal.js";

test("pool discovery requests the requested provider page", async () => {
  const originalFetch = global.fetch;
  let requestedUrl;
  global.fetch = async (url) => {
    requestedUrl = new URL(url, "https://pooltrace.test");
    return {
      ok: true,
      status: 200,
      headers: { get: () => null },
      async json() {
        return { data: [], included: [] };
      }
    };
  };

  try {
    const result = await fetchSolanaPools({ page: 3, query: "SOL" });
    assert.equal(requestedUrl.origin, "https://pooltrace.test");
    assert.equal(requestedUrl.pathname, "/api/gecko/search/pools");
    assert.equal(requestedUrl.searchParams.get("network"), "solana");
    assert.equal(requestedUrl.searchParams.get("query"), "SOL");
    assert.equal(requestedUrl.searchParams.get("page"), "3");
    assert.equal(result.page, 3);
  } finally {
    global.fetch = originalFetch;
  }
});
