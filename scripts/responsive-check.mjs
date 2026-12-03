import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";

const baseUrl = "http://127.0.0.1:4173";
const viewports = [
  { name: "desktop-1536", width: 1536, height: 1024, mobile: false },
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

try {
  await mkdir("artifacts", { recursive: true });
  await waitForServer();
  browser = await chromium.launch({ headless: true });

  const page = await browser.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") pageErrors.push(message.text()); });
  page.on("requestfailed", (request) => pageErrors.push(`Request failed: ${request.url()} - ${request.failure()?.errorText ?? "unknown"}`));

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto(baseUrl, { waitUntil: "networkidle" });
    await page.waitForTimeout(1200);

    const result = await page.evaluate(() => {
      const shell = document.querySelector(".page-shell");
      const heading = document.querySelector("#hero-title");
      const launch = document.querySelector(".primary-button");
      const demo = document.querySelector(".secondary-button");
      const features = document.querySelectorAll(".feature-item");
      const mobileMenu = document.querySelector(".mobile-menu-button");
      const desktopNav = document.querySelector(".desktop-nav");
      return {
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        bodyWidth: document.body.scrollWidth,
        shellRight: shell?.getBoundingClientRect().right ?? null,
        headingVisible: Boolean(heading && heading.getBoundingClientRect().height > 0),
        launchVisible: Boolean(launch && launch.getBoundingClientRect().height > 0),
        demoVisible: Boolean(demo && demo.getBoundingClientRect().height > 0),
        featureCount: features.length,
        mobileMenuVisible: mobileMenu ? getComputedStyle(mobileMenu).display !== "none" : false,
        desktopNavVisible: desktopNav ? getComputedStyle(desktopNav).display !== "none" : false,
        walletCtaPresent: /connect wallet/i.test(document.body.innerText),
        title: document.title,
        rootText: document.querySelector("#root")?.innerText?.slice(0, 300) ?? "missing root",
        rootHtml: document.querySelector("#root")?.innerHTML?.slice(0, 600) ?? "missing root"
      };
    });

    if (viewport.name === "desktop-1536" || viewport.name === "mobile-390") {
      await page.screenshot({ path: `artifacts/pooltrace-${viewport.name}.png`, fullPage: true });
    }

    if (result.documentWidth > viewport.width + 1 || result.bodyWidth > viewport.width + 1) {
      throw new Error(`${viewport.name}: horizontal overflow detected (${result.documentWidth}px document in ${viewport.width}px viewport).`);
    }
    if (result.shellRight > viewport.width + 1) {
      throw new Error(`${viewport.name}: glowing page frame extends beyond the viewport.`);
    }
    if (!result.headingVisible || !result.launchVisible || !result.demoVisible) {
      throw new Error(`${viewport.name}: a primary landing-page element is not visible. Measurements: ${JSON.stringify(result)}. Browser errors: ${JSON.stringify(pageErrors)}`);
    }
    if (result.featureCount !== 4) {
      throw new Error(`${viewport.name}: expected four feature tiles, found ${result.featureCount}.`);
    }
    if (result.walletCtaPresent) {
      throw new Error(`${viewport.name}: Connect Wallet must not appear on the public landing page.`);
    }
    if (viewport.mobile && !result.mobileMenuVisible) {
      throw new Error(`${viewport.name}: mobile navigation control is missing.`);
    }
    if (!viewport.mobile && !result.desktopNavVisible) {
      throw new Error(`${viewport.name}: desktop navigation is missing.`);
    }

    if (viewport.mobile) {
      await page.locator(".mobile-menu-button").click();
      if (!(await page.locator(".mobile-nav").isVisible())) {
        throw new Error(`${viewport.name}: mobile navigation did not open.`);
      }
      await page.locator(".mobile-nav a[href='#features']").click();
    }

    if (viewport.name === "desktop-1536" || viewport.name === "mobile-390") {
      await page.locator(".secondary-button").click();
      if (!(await page.getByRole("dialog").isVisible())) {
        throw new Error(`${viewport.name}: Watch Demo did not open its preview dialog.`);
      }
      await page.locator(".modal-close").click();
      await page.locator(".primary-button").click();
      if (!(await page.getByRole("dialog").isVisible())) {
        throw new Error(`${viewport.name}: Launch App did not open its current-stage notice.`);
      }
      await page.locator(".modal-close").click();
    }

    console.log(
      `PASS ${viewport.name}: ${viewport.width}x${viewport.height} | no horizontal overflow | 4 features | wallet CTA absent`
    );
  }

  if (pageErrors.length) {
    throw new Error(`Browser errors detected: ${pageErrors.join(" | ")}`);
  }

  console.log("All PoolTrace responsive landing-page checks passed.");
} finally {
  if (browser) await browser.close();
  server.kill("SIGTERM");
}
