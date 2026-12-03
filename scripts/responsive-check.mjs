import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";

const baseUrl = "http://127.0.0.1:4173";
const viewports = [
  { name: "desktop-1536", width: 1536, height: 1024, mobile: false },
  { name: "desktop-1536-730", width: 1536, height: 730, mobile: false },
  { name: "desktop-1440", width: 1440, height: 900, mobile: false },
  { name: "laptop-1366", width: 1366, height: 768, mobile: false },
  { name: "laptop-1280", width: 1280, height: 800, mobile: false },
  { name: "tablet-1024", width: 1024, height: 768, mobile: false },
  { name: "tablet-768", width: 768, height: 1024, mobile: true },
  { name: "mobile-430", width: 430, height: 932, mobile: true },
  { name: "mobile-414", width: 414, height: 896, mobile: true },
  { name: "mobile-390", width: 390, height: 844, mobile: true },
  { name: "mobile-375", width: 375, height: 812, mobile: true },
  { name: "mobile-360", width: 360, height: 800, mobile: true },
  { name: "mobile-320", width: 320, height: 740, mobile: true }
];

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
      // Vite preview is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error("PoolTrace preview server did not start in time.");
}

async function openSidebarPage(page, viewport, label) {
  if (viewport.mobile) {
    await page.locator(".mobile-sidebar-toggle").click();
    await page.locator(".sidebar-scrim").waitFor({ state: "visible" });
  }
  await page.locator(".sidebar-link").filter({ hasText: label }).click();
  if (viewport.mobile) {
    await page.waitForTimeout(280);
    const drawerClosed = await page.locator(".dashboard-sidebar").evaluate((element) => !element.classList.contains("sidebar-open"));
    if (!drawerClosed) throw new Error(viewport.name + ": workspace drawer did not close after navigation.");
  }
}

async function assertNoOverflow(page, viewport, surface) {
  const measurements = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    dashboard: document.querySelector(".dashboard-shell")?.getBoundingClientRect().width ?? 0,
    main: document.querySelector(".dashboard-main")?.getBoundingClientRect().width ?? 0
  }));
  if (measurements.document > viewport.width + 1 || measurements.body > viewport.width + 1) {
    throw new Error(viewport.name + " " + surface + ": horizontal overflow " + JSON.stringify(measurements));
  }
}

try {
  await mkdir("artifacts", { recursive: true });
  await waitForServer();
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(message.text());
  });
  page.on("requestfailed", (request) => {
    pageErrors.push("Request failed: " + request.url() + " - " + (request.failure()?.errorText ?? "unknown"));
  });

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(350);
    try {
      await page.locator("#hero-title").waitFor({ state: "visible", timeout: 10000 });
    } catch (error) {
      const bodyText = await page.locator("body").innerText().catch(() => "body unavailable");
      throw new Error("Landing page did not render. Title: " + await page.title() + ". Body: " + bodyText.slice(0, 500) + ". Browser errors: " + JSON.stringify(pageErrors) + ". Wait error: " + error.message);
    }

    const landing = await page.evaluate(() => ({
      headingVisible: Boolean(document.querySelector("#hero-title")?.getBoundingClientRect().height),
      launchVisible: Boolean(document.querySelector(".primary-button")?.getBoundingClientRect().height),
      demoVisible: Boolean(document.querySelector(".secondary-button")?.getBoundingClientRect().height),
      featureCount: document.querySelectorAll(".feature-item").length,
      mobileMenuVisible: document.querySelector(".mobile-menu-button")
        ? getComputedStyle(document.querySelector(".mobile-menu-button")).display !== "none"
        : false,
      desktopNavVisible: document.querySelector(".desktop-nav")
        ? getComputedStyle(document.querySelector(".desktop-nav")).display !== "none"
        : false,
      walletCtaPresent: /connect wallet/i.test(document.body.innerText)
    }));

    if (!landing.headingVisible || !landing.launchVisible || !landing.demoVisible) {
      throw new Error(viewport.name + ": landing hero controls are missing. " + JSON.stringify(landing) + " Browser errors: " + JSON.stringify(pageErrors) + " Title: " + await page.title());
    }
    if (landing.featureCount !== 4) throw new Error(viewport.name + ": expected four landing feature tiles.");
    if (landing.walletCtaPresent) throw new Error(viewport.name + ": Connect Wallet must remain absent from landing page.");
    if (viewport.mobile && !landing.mobileMenuVisible) throw new Error(viewport.name + ": mobile landing navigation is missing.");
    if (!viewport.mobile && !landing.desktopNavVisible) throw new Error(viewport.name + ": desktop landing navigation is missing.");
    await assertNoOverflow(page, viewport, "landing");

    if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
      await page.screenshot({ path: "artifacts/pooltrace-landing-" + viewport.name + ".png", fullPage: true });
    }

    await page.locator(".primary-button").click();
    await page.waitForURL("**/app");
    await page.locator(".dashboard-shell").waitFor({ state: "visible" });
    await page.waitForTimeout(450);

    const dashboard = await page.evaluate(() => ({
      title: document.querySelector(".workspace-heading h1")?.textContent?.trim(),
      metricCards: document.querySelectorAll(".metric-card").length,
      navItems: document.querySelectorAll(".sidebar-link").length,
      chartVisible: Boolean(document.querySelector(".overview-chart-stack")?.getBoundingClientRect().height),
      walletCtaPresent: /connect wallet/i.test(document.body.innerText)
    }));

    if (dashboard.title !== "Overview") throw new Error(viewport.name + ": Launch App did not open the Overview dashboard.");
    if (dashboard.metricCards !== 4) throw new Error(viewport.name + ": expected four overview metric cards.");
    if (dashboard.navItems !== 7) throw new Error(viewport.name + ": expected seven workspace navigation items.");
    if (!dashboard.chartVisible) throw new Error(viewport.name + ": overview liquidity chart is missing.");
    if (dashboard.walletCtaPresent) throw new Error(viewport.name + ": unexpected wallet CTA in preview dashboard.");

    await page.locator(".period-switch button").filter({ hasText: "7D" }).click();
    const selectedPeriod = await page.locator(".chart-panel .panel-heading p").innerText();
    if (!selectedPeriod.includes("7D")) throw new Error(viewport.name + ": overview period control did not update the chart label.");
    await page.locator(".period-switch button").filter({ hasText: "24H" }).click();

    const overviewCurve = await page.evaluate(() => {
      const container = document.querySelector(".overview-area-chart");
      const curve = document.querySelector(".overview-area-chart .recharts-area-curve");
      return {
        containerWidth: container?.getBoundingClientRect().width ?? 0,
        curveWidth: curve?.getBoundingClientRect().width ?? 0
      };
    });
    if (overviewCurve.containerWidth > 0 && overviewCurve.curveWidth < overviewCurve.containerWidth * 0.7) {
      throw new Error(viewport.name + ": overview TVL curve does not span the chart width " + JSON.stringify(overviewCurve));
    }

    await page.locator(".chain-select").click();
    await page.locator(".chain-menu button").filter({ hasText: "All networks" }).click();
    if (!(await page.locator(".chain-select").innerText()).includes("All networks")) {
      throw new Error(viewport.name + ": network selector did not update.");
    }
    await page.locator(".chain-select").click();
    await page.locator(".chain-menu button").filter({ hasText: "Solana" }).click();

    await assertNoOverflow(page, viewport, "overview");

    if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
      await page.screenshot({ path: "artifacts/pooltrace-overview-" + viewport.name + ".png", fullPage: true });
    }

    if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
      await openSidebarPage(page, viewport, "Pool Explorer");
      await page.locator(".explorer-panel").waitFor({ state: "visible" });
      if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
        await page.screenshot({ path: "artifacts/pooltrace-explorer-" + viewport.name + ".png", fullPage: true });
      }
      await page.getByRole("textbox", { name: "Search pools" }).fill("WIF");
      const filteredCount = await page.locator(".pool-table-row").count();
      if (filteredCount !== 1) throw new Error(viewport.name + ": pool search should return one WIF pool, got " + filteredCount + ".");
      await page.locator(".pool-identity").filter({ hasText: "WIF/SOL" }).click();
      await page.getByRole("heading", { name: "Pool Detail" }).waitFor({ state: "visible" });
      await page.locator(".detail-chart .candlestick-svg").waitFor({ state: "visible" });
      const detailChart = await page.evaluate(() => ({
        containerWidth: document.querySelector(".detail-chart")?.getBoundingClientRect().width ?? 0,
        svgWidth: document.querySelector(".detail-chart .candlestick-svg")?.getBoundingClientRect().width ?? 0,
        candleCount: document.querySelectorAll(".detail-chart .candle-body").length,
        liquidityOverlay: Boolean(document.querySelector(".detail-chart .liquidity-area-line"))
      }));
      if (detailChart.containerWidth > 0 && detailChart.svgWidth < detailChart.containerWidth * 0.95) {
        throw new Error(viewport.name + ": pool detail chart does not fill its container " + JSON.stringify(detailChart));
      }
      if (detailChart.candleCount < 10 || !detailChart.liquidityOverlay) {
        throw new Error(viewport.name + ": pool detail candlesticks or liquidity overlay are missing " + JSON.stringify(detailChart));
      }
      await page.locator(".compact-segments button").filter({ hasText: "1H" }).click();
      if (await page.locator(".detail-chart .candle-body").count() !== 4) {
        throw new Error(viewport.name + ": 1H chart range did not update the candle count.");
      }
      await page.locator(".compact-segments button").filter({ hasText: "1D" }).click();
      await page.locator(".chart-control-group .segmented-control").first().getByRole("button", { name: "Liquidity" }).click();
      if (await page.locator(".detail-chart .candle-body").count() !== 0) {
        throw new Error(viewport.name + ": Liquidity chart mode should replace price candles.");
      }
      await page.locator(".chart-control-group .segmented-control").first().getByRole("button", { name: "Volume" }).click();
      if (await page.locator(".detail-chart .detail-volume-bar").count() !== 12) {
        throw new Error(viewport.name + ": Volume chart mode did not render all volume bars.");
      }
      await page.locator(".chart-control-group .segmented-control").first().getByRole("button", { name: "Price" }).click();
      if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
        await page.screenshot({ path: "artifacts/pooltrace-pool-detail-" + viewport.name + ".png", fullPage: true });
      }
      await page.locator(".detail-tabs button").filter({ hasText: "Liquidity Events" }).click();
      await page.locator(".tab-content-panel").waitFor({ state: "visible" });
      await openSidebarPage(page, viewport, "Liquidity Radar");
      await page.locator(".network-canvas .react-flow").waitFor({ state: "visible" });
      await page.locator(".dex-share-panel").waitFor({ state: "visible" });
      const donutSlices = await page.locator(".dex-share-panel .recharts-pie-sector").count();
      const radarNodes = await page.locator(".network-canvas .radar-node-symbol").count();
      if (donutSlices < 5) throw new Error(viewport.name + ": DEX liquidity donut chart is not fully rendered.");
      if (radarNodes !== 5) throw new Error(viewport.name + ": expected five circular Solana/DEX radar nodes, found " + radarNodes + ".");
      if (await page.locator(".radar-page .page-toolbar .segmented-control").count() !== 0) {
        throw new Error(viewport.name + ": Liquidity Radar should use the single shared header time selector, not a duplicate.");
      }
      if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
        await page.screenshot({ path: "artifacts/pooltrace-radar-" + viewport.name + ".png", fullPage: true });
      }
      await openSidebarPage(page, viewport, "Event Intelligence");
      await page.locator(".event-table-panel").waitFor({ state: "visible" });
      if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
        await page.screenshot({ path: "artifacts/pooltrace-events-" + viewport.name + ".png", fullPage: true });
      }
      await page.locator(".event-tabs button").filter({ hasText: "Large Movements" }).click();
      await page.locator(".event-table-row").first().waitFor({ state: "visible" });
      await openSidebarPage(page, viewport, "Watchtower");
      await page.locator(".watchtower-full-panel").waitFor({ state: "visible" });
      await openSidebarPage(page, viewport, "Watchlist");
      await page.locator(".watchlist-panel").waitFor({ state: "visible" });
      await openSidebarPage(page, viewport, "Settings");
      await page.locator(".settings-panel").first().waitFor({ state: "visible" });
      await page.getByRole("switch").first().click();
      if ((await page.getByRole("switch").first().getAttribute("aria-checked")) !== "false") {
        throw new Error(viewport.name + ": settings toggle did not update.");
      }
      await assertNoOverflow(page, viewport, "workspace sections");
      if (viewport.name === "desktop-1536" || viewport.name === "desktop-1536-730" || viewport.name === "mobile-390") {
        await page.screenshot({ path: "artifacts/pooltrace-settings-" + viewport.name + ".png", fullPage: true });
      }
    }

    console.log("PASS " + viewport.name + ": landing + /app overview | no horizontal overflow | dashboard navigation present");
  }

  if (pageErrors.length) throw new Error("Browser errors detected: " + pageErrors.join(" | "));
  console.log("All PoolTrace landing and workspace responsive checks passed.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
