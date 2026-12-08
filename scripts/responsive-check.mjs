import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";

const baseUrl = "http://127.0.0.1:4173";
const viewports = [
  { name: "desktop-1536", width: 1536, height: 1024, mobile: false },
  { name: "desktop-1280", width: 1280, height: 800, mobile: false },
  { name: "tablet-768", width: 768, height: 1024, mobile: true },
  { name: "mobile-430", width: 430, height: 932, mobile: true },
  { name: "mobile-390", width: 390, height: 844, mobile: true },
  { name: "mobile-360", width: 360, height: 800, mobile: true },
  { name: "mobile-320", width: 320, height: 740, mobile: true }
];

const tokens = [
  { id: "solana_sol", type: "token", attributes: { address: "So11111111111111111111111111111111111111112", name: "Wrapped SOL", symbol: "SOL" } },
  { id: "solana_usdc", type: "token", attributes: { address: "11111111111111111111111111111122", name: "USD Coin", symbol: "USDC" } },
  { id: "solana_wif", type: "token", attributes: { address: "11111111111111111111111111111123", name: "dogwifhat", symbol: "WIF" } },
  { id: "solana_bonk", type: "token", attributes: { address: "11111111111111111111111111111124", name: "Bonk", symbol: "BONK" } },
  { id: "solana_jup", type: "token", attributes: { address: "11111111111111111111111111111125", name: "Jupiter", symbol: "JUP" } },
  { id: "raydium", type: "dex", attributes: { name: "Raydium" } },
  { id: "orca", type: "dex", attributes: { name: "Orca" } },
  { id: "meteora-damm-v2", type: "dex", attributes: { name: "Meteora DAMM v2" } },
  { id: "pumpswap", type: "dex", attributes: { name: "PumpSwap" } }
];

const poolRows = [
  { address: "11111111111111111111111111111112", base: "solana_sol", quote: "solana_usdc", dex: "raydium", name: "SOL / USDC", tvl: "42000000", volume: "58000000", price: "182.45", change: "2.4", buys: 4200, sells: 3800, net: "1250000", created: "2024-02-10T12:00:00Z" },
  { address: "11111111111111111111111111111113", base: "solana_wif", quote: "solana_sol", dex: "orca", name: "WIF / SOL", tvl: "8500000", volume: "21000000", price: "2.85", change: "12.6", buys: 6200, sells: 5100, net: "720000", created: "2024-08-15T12:00:00Z" },
  { address: "11111111111111111111111111111114", base: "solana_bonk", quote: "solana_sol", dex: "meteora-damm-v2", name: "BONK / SOL", tvl: "6100000", volume: "4500000", price: "0.000025", change: "-3.2", buys: 900, sells: 1050, net: "-180000", created: "2025-01-20T12:00:00Z" },
  { address: "11111111111111111111111111111115", base: "solana_jup", quote: "solana_sol", dex: "pumpswap", name: "JUP / SOL", tvl: "12500000", volume: "8200000", price: "0.91", change: "1.1", buys: 1300, sells: 1200, net: "65000", created: "2024-04-11T12:00:00Z" }
];

function poolResource(row) {
  return {
    id: "solana_" + row.address,
    type: "pool",
    attributes: {
      address: row.address,
      name: row.name,
      pool_created_at: row.created,
      base_token_price_usd: row.price,
      quote_token_price_usd: row.quotePrice || (row.quote === "solana_usdc" ? "1" : "182.45"),
      price_change_percentage: { h24: row.change },
      volume_usd: { h24: row.volume },
      reserve_in_usd: row.tvl,
      net_buy_volume_usd: { h24: row.net },
      transactions: { h24: { buys: row.buys, sells: row.sells } }
    },
    relationships: {
      base_token: { data: { id: row.base, type: "token" } },
      quote_token: { data: { id: row.quote, type: "token" } },
      dex: { data: { id: row.dex, type: "dex" } }
    }
  };
}

const included = tokens;
const poolPayload = (rows) => ({ data: rows.map(poolResource), included });
const tradesPayload = {
  data: [
    { id: "trade-1", type: "trade", attributes: { kind: "buy", volume_in_usd: "24500", block_timestamp: "2026-12-05T10:20:00Z", tx_from_address: "Wallet111111111111111111111111111111111", tx_hash: "Transaction111111111111111111111111111111111" } },
    { id: "trade-2", type: "trade", attributes: { kind: "sell", volume_in_usd: "8700", block_timestamp: "2026-12-05T10:18:00Z", tx_from_address: "Wallet222222222222222222222222222222222", tx_hash: "Transaction222222222222222222222222222222222" } },
    { id: "trade-3", type: "trade", attributes: { kind: "buy", volume_in_usd: "152000", block_timestamp: "2026-12-05T10:15:00Z", tx_from_address: "Wallet333333333333333333333333333333333", tx_hash: "Transaction333333333333333333333333333333333" } }
  ]
};
function ohlcvPayloadForPool(pool) {
  const basePrice = Number(pool?.price) > 0 ? Number(pool.price) : 1;
  const changePct = Number(pool?.change) || 0;
  const startPrice = changePct > -99 ? basePrice / (1 + changePct / 100) : basePrice;
  return {
    data: {
      id: "solana_ohlcv",
      type: "ohlcv_request_response",
      attributes: {
        ohlcv_list: Array.from({ length: 24 }, (_, index) => {
          const progress = index / 23;
          const close = startPrice + (basePrice - startPrice) * progress;
          return [1764920000 + index * 3600, close * 0.999, close * 1.004, close * 0.996, close, 120000 + index * 2100];
        })
      }
    }
  };
}


const liquidityEvents = [
  {
    id: "liquidity-event-add",
    type: "liquidity_event",
    attributes: {
      block_number: 389001001,
      tx_hash: "5P7sJLwQ3KnZ7RuFQfPf2bB9CHtQxk8V8fZQxR5yN3Lw",
      tx_from_address: "7YttLkHn7w4A4v9jLwhsNgXQTS5xTjB5fTUgZwDVpD3a",
      block_timestamp: "2026-12-05T10:32:18Z",
      kind: "add",
      base_token_address: "11111111111111111111111111111124",
      base_token_amount: "125000000",
      quote_token_address: "So11111111111111111111111111111111111111112",
      quote_token_amount: "125.5",
      base_token_price_in_usd: "0.000025",
      quote_token_price_in_usd: "182.45",
      volume_in_usd: "26043.63"
    }
  },
  {
    id: "liquidity-event-remove",
    type: "liquidity_event",
    attributes: {
      block_number: 389000992,
      tx_hash: "4K8mN3wQ7rP2xL9vB6cD1eF5gH0jT4yU8iO2pA6sD9fG3hJ7kL1mN5qR8tV2wX6",
      tx_from_address: "9ZttLkHn7w4A4v9jLwhsNgXQTS5xTjB5fTUgZwDVpD3b",
      block_timestamp: "2026-12-05T10:27:18Z",
      kind: "remove",
      base_token_address: "11111111111111111111111111111124",
      base_token_amount: "25000000",
      quote_token_address: "So11111111111111111111111111111111111111112",
      quote_token_amount: "25",
      base_token_price_in_usd: "0.000025",
      quote_token_price_in_usd: "182.45",
      volume_in_usd: "5198.75"
    }
  },
  {
    id: "liquidity-event-next-page",
    type: "liquidity_event",
    attributes: {
      block_number: 389000980,
      tx_hash: "3P7sJLwQ3KnZ7RuFQfPf2bB9CHtQxk8V8fZQxR5yN3Lw",
      tx_from_address: "8YttLkHn7w4A4v9jLwhsNgXQTS5xTjB5fTUgZwDVpD3c",
      block_timestamp: "2026-12-05T10:22:18Z",
      kind: "add",
      base_token_address: "11111111111111111111111111111124",
      base_token_amount: "50000000",
      quote_token_address: "So11111111111111111111111111111111111111112",
      quote_token_amount: "50",
      base_token_price_in_usd: "0.000025",
      quote_token_price_in_usd: "182.45",
      volume_in_usd: "10397.5"
    }
  }
];

async function mockGeckoTerminal(page) {
  await page.route("**/api/solana/pools/*/liquidity-events**", async (route) => {
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get("cursor");
    const address = url.pathname.split("/api/solana/pools/")[1]?.split("/")[0];
    const isRadarScan = url.searchParams.get("per_page") === "50";
    let payload;

    if (isRadarScan) {
      const removalEvent = {
        id: "radar-remove-bonk",
        type: "liquidity_event",
        attributes: {
          ...liquidityEvents[1].attributes,
          tx_from_address: "9ZttLkHn7w4A4v9jLwhsNgXQTS5xTjB5fTUgZwDVpD3b",
          block_timestamp: "2026-12-05T10:27:18Z",
          kind: "remove",
          volume_in_usd: "750000"
        }
      };
      const additionEvent = {
        id: "radar-add-jup",
        type: "liquidity_event",
        attributes: {
          ...liquidityEvents[0].attributes,
          tx_from_address: "9ZttLkHn7w4A4v9jLwhsNgXQTS5xTjB5fTUgZwDVpD3b",
          block_timestamp: "2026-12-05T10:35:18Z",
          kind: "add",
          volume_in_usd: "150000"
        }
      };
      const events = address === poolRows[3].address
        ? [removalEvent]
        : address === poolRows[2].address
          ? [additionEvent]
          : [];
      payload = { data: events, meta: { next_cursor: null } };
    } else {
      payload = cursor
        ? { data: [liquidityEvents[2]], meta: { next_cursor: null } }
        : { data: liquidityEvents.slice(0, 2), meta: { next_cursor: "test-next-cursor" } };
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {
        "X-Data-Source": "CoinGecko Pro API",
        "X-Data-Fetched-At": "2026-12-05T10:35:00Z"
      },
      body: JSON.stringify(payload)
    });
  });

  await page.route(/\/api\/gecko\//, async (route) => {
    const url = new URL(route.request().url());
    console.log("MOCK GECKO REQUEST", url.pathname);
    const path = url.pathname.startsWith("/api/gecko/")
      ? "/api/v2/" + url.pathname.slice("/api/gecko/".length)
      : url.pathname;
    let payload;

    if (path.endsWith("/trades")) {
      payload = tradesPayload;
    } else if (path.includes("/ohlcv/")) {
      const address = path.split("/pools/")[1]?.split("/")[0];
      const pool = poolRows.find((item) => item.address === address) ||
        (address === "11111111111111111111111111111117" ? { price: "2.85", change: "571.70" } : null);
      payload = ohlcvPayloadForPool(pool);
    } else if (path.includes("/pools/multi/")) {
      const addresses = path.split("/pools/multi/")[1].split("?")[0].split(",");
      payload = poolPayload(poolRows.filter((pool) => addresses.includes(pool.address)));
    } else if (path === "/api/v2/search/pools") {
      const query = (url.searchParams.get("query") || "").toLowerCase();
      if(query==="layoutqa"){
        payload=poolPayload([
          {...poolRows[0],base:"solana_layoutqa",address:"11111111111111111111111111111116",name:"EXCEPTIONALLY-LONG-POOL-NAME / USDC",tvl:"184400",volume:"200000"},
          {...poolRows[1],address:"11111111111111111111111111111117",name:"WIF / SOL",tvl:"0.000002",volume:"200000",change:"571.70"}
        ]);
        payload.included=[...payload.included,{id:"solana_layoutqa",type:"token",attributes:{address:"11111111111111111111111111111126",name:"Long label layout fixture",symbol:"EXCEPTIONALLY-LONG-POOL-NAME"}}];
      }else payload=poolPayload(poolRows.filter((pool) => pool.name.toLowerCase().includes(query) || pool.address.toLowerCase().includes(query)));
    } else if (path.endsWith("/pools") && path.includes("/networks/solana/")) {
      payload = poolPayload(poolRows);
    } else if (path.includes("/pools/")) {
      const address = path.split("/pools/")[1].split("/")[0];
      const row = poolRows.find((pool) => pool.address === address);
      payload = { data: row ? poolResource(row) : null, included };
    } else {
      payload = { data: [], included: [] };
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: {"X-Data-Fetched-At":new Date(Date.now()-1000).toISOString()},
      body: JSON.stringify(payload)
    });
  });
}

const server = spawn("npm", [
  "run", "preview", "--", "--host", "127.0.0.1", "--port", "4173", "--strictPort"
], { stdio: "inherit" });

let browser;

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(baseUrl);
      if (response.ok) return;
    } catch {
      // Preview server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("PoolTrace preview server did not start in time.");
}

async function captureScreenshot(page, options) {
  const skipLink = page.locator(".workspace-skip-link");
  const hasSkipLink = (await skipLink.count()) > 0;
  await page.evaluate(() => document.activeElement?.blur?.());
  if (hasSkipLink) {
    await skipLink.evaluate((element) => {
      element.blur();
      element.style.visibility = "hidden";
    });
  }
  try {
    await page.screenshot(options);
  } finally {
    if (hasSkipLink) {
      await skipLink.evaluate((element) => element.style.removeProperty("visibility"));
    }
  }
}

async function assertNoOverflow(page, viewport, surface) {
  const measurements = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    horizontalScroll: window.scrollX
  }));
  if (measurements.document > viewport.width + 1 || measurements.body > viewport.width + 1 || Math.abs(measurements.horizontalScroll) > 1) {
    throw new Error(viewport.name + " " + surface + ": horizontal overflow " + JSON.stringify(measurements));
  }
  const collisions=await page.evaluate(()=>{
    const failures=[];
    for(const group of document.querySelectorAll(".metric-grid,.workspace-controls,.explorer-quick-sort,.section-switch,.stress-fields,.stress-results,.mobile-primary-nav,.market-preview-list,.guided-presets-grid,.guided-preset-button,.hero-case-study,.hero-case-study-metrics,.guided-result-metrics,.guided-result-row,.exit-estimator-results,.exit-estimator-shortcuts,.guided-radar-row-actions")){
      if(!group.getClientRects().length||getComputedStyle(group).visibility==="hidden")continue;
      const kids=[...group.children].filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility!=="hidden").map(el=>el.getBoundingClientRect());
      for(let i=0;i<kids.length;i++)for(let j=i+1;j<kids.length;j++){
        const a=kids[i],b=kids[j];
        if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)failures.push(group.className+" children "+i+" and "+j);
      }
    }
    return failures;
  });
  if(collisions.length)throw Error(viewport.name+" "+surface+": overlapping components "+collisions.join("; "));
}

async function assertMobileNavYieldsToFocusedControl(page, viewport, selector, surface) {
  if (!viewport.mobile) return;
  const control = page.locator(selector).first();
  await control.scrollIntoViewIfNeeded();
  await control.focus();
  await page.waitForFunction(() => {
    const nav = document.querySelector(".mobile-primary-nav");
    if (!nav) return true;
    const style = getComputedStyle(nav);
    return style.visibility === "hidden" || style.opacity === "0";
  });
  const result = await page.evaluate((targetSelector) => {
    const control = document.querySelector(targetSelector);
    const nav = document.querySelector(".mobile-primary-nav");
    if (!control || !nav) return { controlFound: Boolean(control), navFound: Boolean(nav) };
    const controlRect = control.getBoundingClientRect();
    const navRect = nav.getBoundingClientRect();
    const style = getComputedStyle(nav);
    return {
      controlFound: true,
      navHidden: style.visibility === "hidden" || style.opacity === "0",
      controlVisible: controlRect.top >= -1 && controlRect.bottom <= window.innerHeight + 1,
      overlap: Math.min(controlRect.right, navRect.right) > Math.max(controlRect.left, navRect.left) &&
        Math.min(controlRect.bottom, navRect.bottom) > Math.max(controlRect.top, navRect.top)
    };
  }, selector);
  if (!result.controlFound || !result.navFound || !result.navHidden || !result.controlVisible) {
    throw new Error(viewport.name + " " + surface + ": focused control is obscured by mobile navigation " + JSON.stringify(result));
  }
  await control.evaluate((element) => element.blur());
}

// Unlike document overflow, this catches elements intersecting inside a valid-width row.
async function assertPoolRowGeometry(page, viewport, surface) {
  if (!viewport.mobile) return;
  const issues=await page.evaluate(()=>{
    const issues=[];
    const visible=el=>el&&el.getClientRects().length>0&&getComputedStyle(el).visibility!=="hidden";
    const rect=el=>el.getBoundingClientRect();
    const overlap=(a,b)=>Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
    const inside=(a,b)=>a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1;
    for(const row of document.querySelectorAll(".pool-table-row")){
      if(!visible(row))continue;
      const outer=rect(row);
      const selectors=[".pair-avatar",".pool-identity>span:last-child",'[data-label="Liquidity"]','[data-label="24H change"]',".row-watch",".row-compare"];
      const parts=selectors.map(name=>({name,el:row.querySelector(name)})).filter(p=>visible(p.el)).map(p=>({...p,r:rect(p.el)}));
      for(const part of parts){
        if(!inside(part.r,outer))issues.push(part.name+" outside row");
        if(part.name===".row-watch"||part.name===".row-compare"){
          if(getComputedStyle(part.el).position==="absolute")issues.push(part.name+" absolutely positioned");
          if(part.r.width<43||part.r.height<43)issues.push(part.name+" touch target too small");
        }
      }
      const tokens=[...row.querySelectorAll(".pair-avatar .token")];
      const avatar=parts.find(p=>p.name===".pair-avatar");
      if(avatar)for(const token of tokens)if(!inside(rect(token),avatar.r))issues.push("token outside avatar");
      for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++)if(overlap(parts[i].r,parts[j].r))issues.push(parts[i].name+" overlaps "+parts[j].name);
    }
    return issues.slice(0,20);
  });
  if(issues.length)throw Error(viewport.name+" "+surface+": "+issues.join("; "));
}

async function openSidebarPage(page, viewport, label) {
  if (viewport.mobile) {
    await page.locator(".mobile-sidebar-toggle").click();
    await page.locator(".sidebar-scrim").waitFor({ state: "visible" });
  }
  const navItem = page.locator(".sidebar-link").filter({ hasText: label });
  await navItem.click();
  await page.waitForFunction((expectedLabel) => {
    const active = document.querySelector(".sidebar-link[aria-current='page']");
    return Boolean(active?.textContent?.includes(expectedLabel));
  }, label);
  if (viewport.mobile) {
    await page.waitForFunction(() => !document.querySelector(".dashboard-sidebar")?.classList.contains("sidebar-open"));
    await page.waitForTimeout(280);
  }
}

try {
  await mkdir("artifacts", { recursive: true });
  await waitForServer();
  browser = await chromium.launch({ headless: true });

  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, acceptDownloads: true });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") console.log("BROWSER CONSOLE ERROR", message.text()); });
    page.on("requestfailed", (request) => { if (request.url().includes("/api/gecko/")) console.log("GECKO REQUEST FAILED", request.url(), request.failure()?.errorText); });
    page.on("response", (response) => { if (response.url().includes("/api/gecko/")) console.log("GECKO RESPONSE", response.status(), response.url()); });
    await mockGeckoTerminal(page);

    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.evaluate(() => localStorage.clear());
    await page.locator("#hero-title").waitFor({ state: "visible" });

    const landing = await page.evaluate(() => ({
      heading: Boolean(document.querySelector("#hero-title")?.getBoundingClientRect().height),
      launch: Boolean(document.querySelector(".primary-button")?.getBoundingClientRect().height),
      featureCount: document.querySelectorAll(".feature-item").length,
      presetCount: document.querySelectorAll(".guided-preset-button").length,
      caseStudy: Boolean(document.querySelector(".hero-case-study")),
      methodologyLink: [...document.querySelectorAll(".desktop-nav a, .mobile-nav a")].some((link) => link.getAttribute("href") === "#methodology"),
      methodologySection: Boolean(document.querySelector("#methodology")),
      methodologyFooterLink: [...document.querySelectorAll(".landing-footer a")].some((link) => link.getAttribute("href") === "/app/methodology"),
      coinGeckoCredit: [...document.querySelectorAll(".hero-data-credit a")].some((link) =>
        link.textContent?.trim() === "Built with CoinGecko API" && link.href === "https://docs.coingecko.com/reference/introduction"
      ),
      featureTextFits: [...document.querySelectorAll(".feature-copy")].every((copy) =>
        copy.scrollWidth <= copy.clientWidth + 1
      )
    }));
    if (!landing.heading || !landing.launch || landing.featureCount !== 4 || landing.presetCount !== 4 || !landing.caseStudy || !landing.methodologyLink || !landing.methodologySection || !landing.methodologyFooterLink || !landing.coinGeckoCredit || !landing.featureTextFits) {
      throw new Error(viewport.name + ": landing page contains missing content or overflowing feature copy " + JSON.stringify(landing));
    }
    if (viewport.width <= 900) {
      const headingRows = await page.locator("#hero-title > span").evaluateAll((spans) =>
        spans.map((span) => {
          const rect = span.getBoundingClientRect();
          return { top: rect.top, bottom: rect.bottom };
        })
      );
      if (headingRows.length !== 2 || headingRows[0].bottom > headingRows[1].top + 1) {
        throw new Error(viewport.name + ": landing headline spans overlap or are out of reading order " + JSON.stringify(headingRows));
      }
    }
    if (viewport.mobile) {
      await page.locator(".mobile-menu-button").click();
      await page.locator('.mobile-nav a[href="#methodology"]').waitFor({ state: "visible" });
      await page.locator(".mobile-menu-button").click();
    }
    await page.getByRole("heading",{name:"From observation to preparation."}).waitFor({state:"visible"});
    await page.getByRole("heading",{name:"Start with the evidence."}).waitFor({state:"visible"});
    if(await page.locator(".market-preview-row").count()<1) throw new Error(viewport.name+": market preview not rendered");
    if(await page.locator(".feature-link").count()!==4)throw new Error("Feature navigation missing");
    await assertNoOverflow(page, viewport, "landing");
    if (viewport.name === "desktop-1536" || viewport.name === "mobile-390") {
      await captureScreenshot(page, { path: "artifacts/pooltrace-landing-" + viewport.name + ".png", fullPage: true });
    }

    if (viewport.name === "desktop-1536") {
      await page.getByRole("button",{name:"Open preset: Top real pools"}).click();
      await page.waitForURL("**/app?preset=top-volume");
      await page.getByRole("heading",{name:"Top real pools by 24H volume"}).waitFor({state:"visible"});
      await page.goto(baseUrl,{waitUntil:"networkidle"});
      await page.getByRole("button",{name:"Open preset: PumpSwap drain"}).click();
      await page.waitForURL("**/app/radar?preset=drain");
      await page.getByRole("heading",{name:"PumpSwap drain"}).waitFor({state:"visible"});
      await page.getByText(/Scan complete ·/).waitFor({state:"visible"});
      await page.locator(".guided-radar-result .guided-result-row").first().waitFor({state:"visible"});
      await page.goto(baseUrl,{waitUntil:"networkidle"});
      await page.getByRole("button",{name:"Open preset: Whale moves pool to pool"}).click();
      await page.waitForURL("**/app/radar?preset=whale");
      await page.getByRole("heading",{name:"Whale moves pool to pool"}).waitFor({state:"visible"});
      await page.getByText(/Observed remove → add sequence/).waitFor({state:"visible"});
      await page.goto(baseUrl,{waitUntil:"networkidle"});
    }
    await page.locator(".hero .primary-button").click();
    await page.waitForURL("**/app?preset=illusion");
    await page.getByRole("heading",{name:"The $456M illusion"}).waitFor({state:"visible"});
    await page.locator(".dashboard-shell").waitFor({ state: "visible" });
    if (viewport.mobile) {
      await page.getByRole("navigation", { name: "Quick navigation" }).waitFor({ state: "visible" });
      await page.getByRole("button", { name: "Home", exact: true }).click();
      await page.waitForURL("**/app");
      await page.waitForFunction(() => document.querySelector(".mobile-primary-nav button[aria-current='page']")?.textContent?.includes("Home"));
      await page.getByRole("button", { name: "Explore", exact: true }).click();
      await page.waitForURL("**/app/explorer");
      await page.waitForFunction(() => document.querySelector(".mobile-primary-nav button[aria-current='page']")?.textContent?.includes("Explore"));

      await page.locator(".mobile-sidebar-toggle").click();
      await page.locator(".sidebar-scrim").waitFor({ state: "visible" });
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => !document.querySelector(".dashboard-sidebar")?.classList.contains("sidebar-open"));

      await page.locator(".mobile-sidebar-toggle").click();
      await page.locator(".sidebar-scrim").waitFor({ state: "visible" });
      await page.locator(".sidebar-scrim").click({ position: { x: viewport.width - 18, y: 90 } });
      await page.waitForFunction(() => !document.querySelector(".dashboard-sidebar")?.classList.contains("sidebar-open"));

      await page.locator(".mobile-sidebar-toggle").click();
      await page.locator(".sidebar-scrim").waitFor({ state: "visible" });
    }
    await page.getByRole("button", { name: "Overview", exact: true }).click();
    await page.waitForURL("**/app");
    if (viewport.mobile) {
      await page.waitForFunction(() => !document.querySelector(".dashboard-sidebar")?.classList.contains("sidebar-open"));
      await page.waitForTimeout(280);
    }
    await page.evaluate(() => {
      document.body.setAttribute("tabindex", "-1");
      document.body.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    });
    await page.keyboard.press("Tab");
    const skipLinkState = await page.locator(".workspace-skip-link").evaluate((element) => ({
      focused: document.activeElement === element,
      top: element.getBoundingClientRect().top
    }));
    if (!skipLinkState.focused || skipLinkState.top < 0 || skipLinkState.top > 80) {
      throw new Error(viewport.name + ": the keyboard skip link is not the first visible workspace control " + JSON.stringify(skipLinkState));
    }
    await page.keyboard.press("Enter");
    const mainHasFocus = await page.locator("#workspace-content").evaluate((element) => document.activeElement === element);
    if (!mainHasFocus) throw new Error(viewport.name + ": the workspace skip link did not move focus to main content");
    const skipNavigationScroll = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
    if (skipNavigationScroll.x !== 0) throw new Error(viewport.name + ": the workspace skip link caused horizontal page scrolling " + JSON.stringify(skipNavigationScroll));
    const sourceStatus = page.locator(".source-status");
    await sourceStatus.waitFor({ state: "visible" });
    await captureScreenshot(page, { path: "artifacts/debug-workspace-" + viewport.name + ".png", fullPage: true });
    const sourceStatusClass = await sourceStatus.getAttribute("class");
    if (!sourceStatusClass?.includes("status-ready") && !sourceStatusClass?.includes("status-cached")) {
      throw new Error(viewport.name + ": workspace source status did not become fresh or explicitly cached: " + sourceStatusClass + " · " + await sourceStatus.innerText());
    }
    const workspaceCredit = page.locator(".workspace-data-credit");
    if (await workspaceCredit.textContent() !== "Built with CoinGecko API ↗" || !(await workspaceCredit.getAttribute("href"))?.includes("docs.coingecko.com/reference/introduction")) {
      throw new Error(viewport.name + ": persistent CoinGecko data attribution is missing.");
    }
    if (await page.locator(".sidebar-nav-group").count() !== 4 || await page.locator(".sidebar-link").count() !== 10) {
      throw new Error(viewport.name + ": grouped workspace navigation is incomplete.");
    }

    await page.getByRole("heading",{name:"What would you like to investigate?"}).waitFor({state:"visible"});
    if(await page.locator(".guided-presets-workspace .guided-preset-button").count()!==4)throw new Error(viewport.name+": workspace guided presets are incomplete");
    await page.locator(".market-summary-disclosure>summary").click();
    await page.locator(".live-chart-area .recharts-bar-rectangle").first().waitFor({state:"visible"});
    const overview = await page.evaluate(() => {
      const chartLabels = [...document.querySelectorAll(".live-chart-area .recharts-yAxis .recharts-cartesian-axis-tick-value")]
        .map((node) => {
          const bounds = node.getBoundingClientRect();
          return { text: node.textContent?.trim(), top: bounds.top, bottom: bounds.bottom };
        })
        .sort((a, b) => a.top - b.top);
      return {
        title: document.querySelector(".workspace-heading h1")?.textContent?.trim(),
        metricCards: document.querySelectorAll(".metric-card").length,
        navItems: document.querySelectorAll(".sidebar-link").length,
        chartBars: document.querySelectorAll(".live-chart-area .recharts-bar-rectangle").length,
        chartLabels: chartLabels.length,
        chartLabelsOverlap: chartLabels.some((label, index) => index > 0 && label.top < chartLabels[index - 1].bottom + 1),
        firstBar: (() => {
          const rectangle = document.querySelector(".live-chart-area .recharts-bar-rectangle");
          const bounds = rectangle?.getBoundingClientRect();
          return bounds ? { width: bounds.width, height: bounds.height } : null;
        })(),
        fakeText: /sample values|preview dataset|previous winners|ai insights/i.test(document.body.innerText)
      };
    });
    if (overview.title !== "Overview" || overview.metricCards !== 4 || overview.navItems !== 9 || overview.chartBars < 1 || overview.chartLabels < 1 || overview.chartLabelsOverlap || !overview.firstBar || overview.firstBar.width < 2 || overview.firstBar.height < 2 || overview.fakeText) {
      throw new Error(viewport.name + ": overview UI check failed " + JSON.stringify(overview));
    }
    await assertNoOverflow(page, viewport, "overview");
    await assertPoolRowGeometry(page,viewport,"overview");
    if (viewport.name === "desktop-1536" || viewport.name === "mobile-390") {
      await captureScreenshot(page, { path: "artifacts/pooltrace-overview-" + viewport.name + ".png", fullPage: true });
    }

    if (viewport.name === "desktop-1536" || viewport.name === "mobile-390") {
      await openSidebarPage(page, viewport, "Pool Explorer");
      await page.locator(".pool-table-row").first().waitFor({ state: "visible" });
      await page.getByRole("textbox", { name: "Search pools" }).fill("WIF");
      await page.locator(".explorer-toolbar button[type=submit]").click();
      await page.locator(".pool-table-row").waitFor({ state: "visible" });
      if (await page.locator(".pool-table-row").count() !== 1) {
        throw new Error(viewport.name + ": pool search did not return the WIF result.");
      }
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-explorer-mobile-390.png", fullPage: true });
      }
      if (
        await page.getByRole("button", { name: "Open WIF/SOL pool details" }).count() !== 1 ||
        await page.getByRole("button", { name: "Add WIF/SOL to watchlist" }).count() !== 1 ||
        await page.getByRole("button", { name: "Add WIF/SOL to comparison" }).count() !== 1
      ) {
        throw new Error(viewport.name + ": pool table actions are not exposed as accessible buttons.");
      }
      if (viewport.mobile) {
        const poolCard = page.locator(".pool-table-row").first();
        const layout = await poolCard.evaluate((element) => ({
          width: element.clientWidth,
          scrollWidth: element.scrollWidth,
          columns: getComputedStyle(element).gridTemplateColumns
        }));
        if (layout.scrollWidth > layout.width + 1 || !layout.columns.includes(" ")) {
          throw new Error(viewport.name + ": pool comparison cards overflow or failed to collapse into a mobile grid " + JSON.stringify(layout));
        }
      }
      await page.getByRole("button",{name:"Filters",exact:true}).click();
      await page.locator("#explorer-filters").waitFor({state:"visible"});
      await page.getByRole("button",{name:"Filters",exact:true}).click();
      await page.locator("#explorer-filters").waitFor({state:"hidden"});
      await page.locator(".progressive-panel summary").filter({hasText:"Liquidity concentration"}).click();
      await page.getByRole("heading", { name: "Liquidity concentration" }).waitFor({ state: "visible" });
      if (viewport.name === "desktop-1536") {
        await page.getByRole("button", { name: "Add WIF/SOL to comparison" }).click();
        await page.getByRole("heading", { name: "Cross-pool comparison" }).waitFor({ state: "visible" });
        if (await page.locator(".compare-row").count() < 2) {
          throw new Error(viewport.name + ": selected pool comparison did not render.");
        }
        await page.getByRole("button", { name: "Load more pools" }).click();
        await page.getByText(/only previously loaded pool addresses/).waitFor({ state: "visible" });
        if (await page.getByRole("button", { name: "Load more pools" }).count() !== 0) {
          throw new Error(viewport.name + ": duplicate provider pages were not stopped.");
        }
      }
      await assertNoOverflow(page, viewport, "pool explorer");
      await assertPoolRowGeometry(page,viewport,"search result");
      await page.locator(".pool-identity").filter({ hasText: "WIF/SOL" }).click();
      await page.locator(".workspace-heading h1").filter({ hasText: "WIF/SOL" }).waitFor({ state: "visible" });
      await page.locator(".live-detail-chart .recharts-area").waitFor({ state: "visible" });
      await page.locator(".pool-exit-estimator").waitFor({state:"visible"});
      await page.getByRole("button",{name:"$10,000",exact:true}).click();
      const impact10=Number.parseFloat(await page.locator(".exit-estimator-results>div").nth(1).locator("strong").innerText());
      await page.getByRole("button",{name:"$50,000",exact:true}).click();
      const impact50=Number.parseFloat(await page.locator(".exit-estimator-results>div").nth(1).locator("strong").innerText());
      if(!Number.isFinite(impact10)||!Number.isFinite(impact50)||impact50<=impact10)throw new Error(viewport.name+": exit estimator did not increase modeled impact with order size");
      await assertNoOverflow(page,viewport,"pool exit estimator");
      if (viewport.name === "mobile-390") {
        await page.waitForTimeout(650);
        await captureScreenshot(page, { path: "artifacts/pooltrace-detail-mobile-390.png", fullPage: true });
      }
      await page.locator(".detail-tabs button").filter({ hasText: "Trades" }).click();
      await page.waitForFunction(() => new URL(location.href).searchParams.get("tab") === "trades");
      await page.locator(".trade-table-row").first().waitFor({ state: "visible" });
      if (await page.locator(".trade-table-row").count() !== 3) {
        throw new Error(viewport.name + ": pool trade feed did not render provider records.");
      }
      if (await page.getByRole("link", { name: /View transaction/ }).count() !== 3) {
        throw new Error(viewport.name + ": trade transaction links lost their accessible link semantics.");
      }
      await page.reload({ waitUntil: "networkidle" });
      await page.locator(".detail-tabs button[aria-pressed='true']").filter({ hasText: "Trades" }).waitFor({ state: "visible" });
      await page.locator(".trade-table-row").first().waitFor({ state: "visible" });
      await page.locator(".detail-tabs button").filter({ hasText: "Liquidity Events" }).click();
      await page.waitForFunction(() => new URL(location.href).searchParams.get("tab") === "liquidity-events");
      await page.getByText("Liquidity events aren't available for this DEX").waitFor({ state: "visible" });
      await page.goto(baseUrl + "/app/pools/" + poolRows[2].address + "?tab=liquidity-events", { waitUntil: "networkidle" });
      await page.locator(".liquidity-events-toolbar select").nth(2).waitFor({ state: "visible" });
      await assertMobileNavYieldsToFocusedControl(page, viewport, ".liquidity-events-toolbar .filter-select:nth-of-type(3) select", "pool detail time-range selector");

      await openSidebarPage(page, viewport, "DEX Overview");
      await page.locator(".dex-summary-row").first().waitFor({ state: "visible" });
      if (await page.locator(".dex-summary-row").count() !== 4) {
        throw new Error(viewport.name + ": DEX breakdown did not use the loaded pool set.");
      }
      if (viewport.name === "mobile-390") {
        await page.waitForTimeout(650);
        await captureScreenshot(page, { path: "artifacts/pooltrace-dex-mobile-390.png", fullPage: true });
      }

      await openSidebarPage(page, viewport, "Trade Activity");
      await captureScreenshot(page, { path: "artifacts/debug-trade-activity-" + viewport.name + ".png", fullPage: true });
      await page.locator(".trade-table-row").first().waitFor({ state: "visible" });
      if (await page.locator(".trade-summary-grid > div").count() !== 5) {
        throw new Error(viewport.name + ": advanced trade activity summary did not render.");
      }
      await page.locator(".trade-table-toolbar select").first().selectOption("buy");
      await page.waitForFunction(() => document.querySelectorAll(".trade-table-row").length === 2);
      if (await page.locator(".trade-table-row").count() !== 2) {
        throw new Error(viewport.name + ": buy-side activity filter returned an unexpected row count.");
      }
      await page.locator(".trade-table-toolbar select").first().selectOption("all");
      await page.waitForFunction(() => document.querySelectorAll(".trade-table-row").length === 3);
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-trades-mobile-390.png", fullPage: true });
      }

      await openSidebarPage(page, viewport, "Liquidity Events");
      await page.locator(".liquidity-event-row").first().waitFor({ state: "visible" });
      await assertMobileNavYieldsToFocusedControl(page, viewport, ".liquidity-events-toolbar select", "liquidity event filters");
      if (await page.locator(".liquidity-event-row").count() !== 2) {
        throw new Error(viewport.name + ": liquidity event page did not render provider event records.");
      }
      await page.getByRole("button", { name: "Load more events" }).click();
      await page.locator(".liquidity-event-row").nth(2).waitFor({ state: "visible" });
      if (await page.locator(".liquidity-event-row").count() !== 3) {
        throw new Error(viewport.name + ": cursor pagination did not append the next liquidity event page.");
      }
      await assertNoOverflow(page, viewport, "liquidity events");
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-liquidity-mobile-390.png", fullPage: true });
      }

      await openSidebarPage(page, viewport, "Liquidity Radar");
      await page.locator(".liquidity-radar-controls .primary-button").click();
      await page.getByText(/Scan complete · 2 of 2 selected pools returned successfully/).waitFor({ state: "visible" });
      await page.getByRole("heading", { name: "Large liquidity removals" }).waitFor({ state: "visible" });
      await page.getByRole("heading", { name: "Possible cross-pool reallocation" }).waitFor({ state: "visible" });
      if (await page.locator(".radar-insight-card").count() !== 2) {
        throw new Error(viewport.name + ": evidence-backed liquidity observations did not render.");
      }
      if (await page.locator(".radar-event-row").count() !== 2) {
        throw new Error(viewport.name + ": cross-pool event evidence list did not render both pool events.");
      }
      await assertNoOverflow(page, viewport, "liquidity radar scan results");
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-liquidity-radar-scan-mobile-390.png", fullPage: true });
      }
      await page.getByRole("button",{name:"Save research",exact:true}).click();
      await page.getByRole("button",{name:"Saved to research",exact:true}).waitFor({state:"visible"});
      const exportButton = page.getByRole("button", { name: "Export evidence CSV" });
      if (await exportButton.count() !== 1 || await exportButton.isDisabled()) {
        throw new Error(viewport.name + ": auditable liquidity evidence export is not available.");
      }
      if (viewport.name === "desktop-1536") {
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          exportButton.click()
        ]);
        if (!download.suggestedFilename().endsWith(".csv")) {
          throw new Error("Liquidity evidence export did not produce a CSV file.");
        }
      }
      await page.getByRole("navigation",{name:"Radar sections"}).waitFor({state:"visible"});
      await page.getByRole("button",{name:"Stress test",exact:true}).click();
      await page.getByRole("heading", { name: "Liquidity stress lab" }).waitFor({ state: "visible" });
      await page.getByLabel("Hypothetical order (USD)").fill("2000");
      await page.getByLabel("Liquidity withdrawn (%)").fill("75");
      await page.getByText("Stressed modeled impact").waitFor({ state: "visible" });
      const receiptButton = page.getByRole("button", { name: "Export evidence receipt" });
      if (await receiptButton.isDisabled()) throw new Error("Successful scan receipt unavailable");
      if (viewport.name === "desktop-1536") {
        const [receipt] = await Promise.all([page.waitForEvent("download"), receiptButton.click()]);
        if (!receipt.suggestedFilename().endsWith(".json")) throw new Error("Receipt export failed");
      }
      await page.getByRole("button",{name:"History",exact:true}).click();
      await page.getByRole("heading",{name:"Liquidity history & alerts"}).waitFor({state:"visible"});
      await page.getByLabel("TVL decline threshold").selectOption("10");
      await page.getByRole("button",{name:"LP planner",exact:true}).click();
      await page.getByRole("heading",{name:"LP position planner"}).waitFor({state:"visible"});
      await page.getByLabel("Relative asset price change (%)").fill("100");
      await page.getByText("Impermanent loss before fees").waitFor({state:"visible"});
      await assertNoOverflow(page, viewport, "liquidity radar");
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-liquidity-radar-mobile-390.png", fullPage: true });
      }

      await openSidebarPage(page, viewport, "Market Signals");
      await page.locator(".signal-row").first().waitFor({ state: "visible" });
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-signals-mobile-390.png", fullPage: true });
      }

      await openSidebarPage(page, viewport, "Pool Explorer");
      if (viewport.name === "desktop-1536") {
        await page.locator(".row-watch").first().click();
      }
      await openSidebarPage(page, viewport, "Watchlist");
      await page.getByRole("heading",{name:"Saved research"}).waitFor({state:"visible"});
      await page.getByRole("button",{name:/Liquidity scan/}).waitFor({state:"visible"});
      await page.getByRole("button",{name:/Liquidity scan/}).click();
      await page.getByRole("button",{name:"Export JSON"}).waitFor({state:"visible"});
      if (viewport.name === "desktop-1536") {
        await page.locator(".pool-table-row").first().waitFor({ state: "visible" });
      } else {
        await page.getByText("Your watchlist is empty").waitFor({ state: "visible" });
      }
      if (viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-watchlist-mobile-390.png", fullPage: true });
      }

      await openSidebarPage(page, viewport, "Settings");
      const autoRefresh = page.getByRole("switch");
      await autoRefresh.click();
      if (await autoRefresh.getAttribute("aria-checked") !== "false") {
        throw new Error(viewport.name + ": automatic refresh preference did not change.");
      }
      const clearWatchlistButton = page.getByRole("button", { name: "Clear saved pools" });
      if (viewport.name === "desktop-1536") {
        await clearWatchlistButton.click();
      } else if (!(await clearWatchlistButton.isDisabled())) {
        throw new Error(viewport.name + ": clear-watchlist action should be disabled for an empty watchlist.");
      }
      await assertNoOverflow(page, viewport, "workspace sections");
      if (viewport.name === "desktop-1536" || viewport.name === "mobile-390") {
        await captureScreenshot(page, { path: "artifacts/pooltrace-settings-" + viewport.name + ".png", fullPage: true });
      }
    }

    if(viewport.mobile){
      await openSidebarPage(page,viewport,"Pool Explorer");
      await page.locator(".pool-table-row").first().waitFor({state:"visible"});
      await assertPoolRowGeometry(page,viewport,"explorer all widths");
      await page.getByRole("textbox",{name:"Search pools"}).fill("layoutqa");
      await page.locator(".explorer-toolbar button[type=submit]").click();
      const anomaly=page.locator(".explorer-anomaly-panel");
      await anomaly.waitFor({state:"visible"});
      await page.getByRole("button",{name:"Open EXCEPTIONALLY-LONG-POOL-NAME/USDC pool details",exact:true}).waitFor({state:"visible"});
      await anomaly.locator("summary").click();
      await anomaly.locator(".pool-table-row").first().waitFor({state:"visible"});
      await assertPoolRowGeometry(page,viewport,"flagged and long-label fixtures");
      await anomaly.getByRole("button",{name:"Open WIF/SOL pool details",exact:true}).click();
      await page.locator(".pool-exit-estimator").waitFor({state:"visible"});
      await page.getByRole("button",{name:"$50,000",exact:true}).click();
      const tinyImpact=Number.parseFloat(await page.locator(".exit-estimator-results>div").nth(1).locator("strong").innerText());
      if(!(tinyImpact>25))throw new Error(viewport.name+": tiny-TVL exit estimate did not show extreme modeled impact");
      await page.locator(".exit-estimator-warning.is-severe").waitFor({state:"visible"});
      await assertNoOverflow(page,viewport,"tiny-TVL exit estimate");
      await assertNoOverflow(page,viewport,"flagged pool layout");
      if(viewport.name==="mobile-390")await captureScreenshot(page, {path:"artifacts/pooltrace-mobile-collision-check.png",fullPage:true});
    }
    if (viewport.name === "mobile-390") {
      await page.route("**/api/gecko/**", async (route) => {
        const url = new URL(route.request().url());
        if (url.pathname.includes("/dexes/") && url.pathname.endsWith("/pools")) {
          const requestedDex = url.pathname.split("/dexes/")[1]?.split("/")[0];
          const dexPools = poolRows.filter((pool) => pool.dexId === requestedDex);
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            headers: { "X-Data-Fetched-At": new Date().toISOString() },
            body: JSON.stringify(poolPayload(dexPools.length ? dexPools : poolRows))
          });
          return;
        }
        await route.fallback();
      });
      let providerErrorRequests = 0;
      await page.route("**/api/solana/pools/*/liquidity-events**", async (route) => {
        providerErrorRequests += 1;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: {
              code: "PROVIDER_NOT_CONFIGURED",
              message: "CoinGecko API key is not configured for this Preview deployment."
            }
          })
        });
      });
      await page.evaluate(() => sessionStorage.clear());
      await page.goto(baseUrl + "/app/radar", { waitUntil: "networkidle" });
      await page.locator(".liquidity-radar-controls .primary-button").click();
      const scanningState = page.locator(".empty-state").filter({
        hasText: "Scanning supported Solana pools"
      });
      await scanningState.waitFor({ state: "visible" });
      const providerErrorState = page.locator(".empty-state").filter({
        hasText: "CoinGecko event data is not configured"
      });
      await providerErrorState.waitFor({ state: "visible", timeout: 15000 });
      const providerErrorText = await providerErrorState.innerText();
      if (!providerErrorText.includes("CoinGecko event data is not configured") ||
          !providerErrorText.includes("CoinGecko API key is not configured for this Preview deployment.")) {
        throw new Error("The Radar provider-configuration state did not explain the missing CoinGecko key: " + providerErrorText);
      }
      if (providerErrorRequests < 1) {
        throw new Error("The Radar provider-configuration test did not reach the CoinGecko event endpoint.");
      }
      await assertNoOverflow(page, viewport, "liquidity radar provider configuration error");
      await captureScreenshot(page, { path: "artifacts/pooltrace-radar-provider-error-mobile-390.png", fullPage: true });
    }

    if (viewport.name === "desktop-1536") {
      const directRoutes = [
        { path: "/app/", heading: "Overview", nav: "Overview" },
        { path: "/app/explorer/", heading: "Pool Explorer", nav: "Pool Explorer" },
        { path: "/app/dex/", heading: "DEX Overview", nav: "DEX Overview" },
        { path: "/app/trades/", heading: "Trade Activity", nav: "Trade Activity" },
        { path: "/app/liquidity-events/", heading: "Liquidity Events", nav: "Liquidity Events" },
        { path: "/app/events", heading: "Liquidity Events", nav: "Liquidity Events" },
        { path: "/app/methodology/", heading: "Methodology", nav: "Methodology" },
        { path: "/app/radar/", heading: "Liquidity Radar", nav: "Liquidity Radar" },
        { path: "/app/signals/", heading: "Market Signals", nav: "Market Signals" },
        { path: "/app/watchlist/", heading: "Watchlist", nav: "Watchlist" },
        { path: "/app/settings/", heading: "Settings", nav: "Settings" }
      ];
      for (const route of directRoutes) {
        await page.goto(baseUrl + route.path, { waitUntil: "networkidle" });
        await page.waitForFunction((expectedHeading) =>
          document.querySelector(".workspace-heading h1")?.textContent?.trim() === expectedHeading,
          route.heading
        );
        await page.waitForFunction((expectedLabel) =>
          document.querySelector(".sidebar-link[aria-current='page']")?.textContent?.includes(expectedLabel),
          route.nav
        );
      }

      const unstablePoolAddress = poolRows[2].address;
      let forcedTvlReads = 0;
      await page.route("**/api/gecko/networks/solana/pools/" + unstablePoolAddress + "*", async (route) => {
        const url = new URL(route.request().url());
        if (url.searchParams.get("fresh") !== "1") {
          await route.fallback();
          return;
        }
        forcedTvlReads += 1;
        const unstableRow = { ...poolRows[2], tvl: "0.000001" };
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          headers: {
            "X-Data-Cache": "REFRESH",
            "X-Data-Fetched-At": new Date().toISOString()
          },
          body: JSON.stringify({ data: poolResource(unstableRow), included })
        });
      });
      await page.goto(baseUrl + "/app/pools/" + unstablePoolAddress, { waitUntil: "networkidle" });
      await page.locator(".tvl-stability-warning").waitFor({ state: "visible" });
      await page.locator(".pool-detail-quality-warning.is-anomalous").waitFor({ state: "visible" });
      if (forcedTvlReads < 2) {
        throw new Error("Pool detail did not perform two uncached direct TVL reads after a material swing.");
      }

      await page.goto(baseUrl + "/app/", { waitUntil: "networkidle" });
      const breadcrumb = (await page.locator(".workspace-overline").innerText()).replace(/\s+/g, " ").trim();
      if (breadcrumb !== "WORKSPACE / OVERVIEW") {
        throw new Error("Overview breadcrumb is duplicated or incorrect: " + breadcrumb);
      }
      await page.goto(baseUrl + "/app/not-a-real-page/", { waitUntil: "networkidle" });
      await page.waitForURL("**/app");
      await page.getByRole("heading", { name: "Overview", exact: true }).waitFor({ state: "visible" });
    }

    if (pageErrors.length) throw new Error(viewport.name + ": browser runtime errors " + pageErrors.join(" | "));
    console.log("PASS " + viewport.name + ": dashboard UI renders without horizontal overflow.");
    await context.close();
  }

  console.log("All PoolTrace responsive UI checks passed. Provider API fixtures are test-only; live provider verification is separate.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
