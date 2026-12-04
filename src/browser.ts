import { connect } from "puppeteer-real-browser";
import { existsSync, mkdirSync } from "node:fs";
import os from "node:os";
import path from "path";
import { fileURLToPath } from "url";
import { getFreePort } from "./browser-port.js";

const thisFolder = path.dirname(fileURLToPath(import.meta.url));
const cookieFilePath = path.join(thisFolder, "..", "cookies.json");
const appDataFolder = process.platform === "win32"
  ? path.join(process.env.LOCALAPPDATA ?? os.homedir(), "paste-co-de-mcp")
  : path.join(process.env.XDG_DATA_HOME ?? path.join(os.homedir(), ".local", "share"), "paste-co-de-mcp");
const chromeProfileFolder = process.env.PCD_PROFILE_DIR ?? path.join(appDataFolder, "chrome-profile");
const cloudSigns = ["Just a moment", "cf-browser-verification", "Checking your browser"];
const navTimeoutMs = 30_000;
const navRetryTimeoutMs = 60_000;
const cfWaitMs = Number(process.env.PCD_CF_WAIT_MS ?? 45_000);

function hasScreen(): boolean {
  return process.platform === "darwin" || !!(process.env.DISPLAY || process.env.WAYLAND_DISPLAY);
}

function runHeadless(): boolean {
  return process.env.PCD_HEADLESS === "1" || (process.platform !== "win32" && !hasScreen());
}

const allowedHosts = new Set(["paste-co.de", "www.paste-co.de"]);

export function checkUrl(url: string): void {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`Bad URL: ${url}`);
  }
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new Error(`Blocked URL scheme: ${parsedUrl.protocol}`);
  }
  if (!allowedHosts.has(parsedUrl.hostname)) {
    throw new Error(`Blocked host: ${parsedUrl.hostname}`);
  }
}

export function cleanPasteUrl(input: string): string {
  const value = input.trim();
  if (/^\d+$/.test(value)) return `https://paste-co.de/project/${value}`;
  if (/^\/project\/\d+\/?$/i.test(value)) return `https://paste-co.de${value}`;
  return value;
}

type BrowserBox = {
  browser: Awaited<ReturnType<typeof connect>>["browser"];
  page: Awaited<ReturnType<typeof connect>>["page"];
};

let browserBox: BrowserBox | null = null;
let browserLine: Promise<void> = Promise.resolve();

export function runWithBrowser<T>(task: () => Promise<T>, maxWaitMs = 10_000): Promise<T> {
  let started = false;
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout>;
  const waitLimit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      if (started) return;
      cancelled = true;
      reject(new Error(`Browser busy for ${maxWaitMs} ms`));
    }, maxWaitMs);
  });
  const run = browserLine.then(() => {
    if (cancelled) throw new Error("Browser request was cancelled");
    started = true;
    clearTimeout(timer);
    return task();
  });
  browserLine = run.then(() => undefined, () => undefined);
  return Promise.race([run, waitLimit]);
}

async function loadSavedCookies(page: BrowserBox["page"]): Promise<void> {
  try {
    const file = Bun.file(cookieFilePath);
    if (await file.exists()) {
      const cookies = await file.json();
      if (Array.isArray(cookies) && cookies.length > 0) {
        await page.setCookie(...cookies);
        console.error("[browser] Loaded cookies");
      }
    }
  } catch (err) {
    console.error("[browser] Cookie load failed:", err);
  }
}

async function saveCookies(page: BrowserBox["page"]): Promise<void> {
  try {
    const cookies = await page.cookies();
    await Bun.write(cookieFilePath, JSON.stringify(cookies, null, 2));
  } catch (err) {
    console.error("[browser] Cookie save failed:", err);
  }
}

async function startBrowser(): Promise<BrowserBox> {
  console.error("[browser] Launching Chrome...");
  const onWayland = process.env.XDG_SESSION_TYPE === "wayland" || !!process.env.WAYLAND_DISPLAY;
  const chromePath = process.env.PCD_CHROME_PATH?.trim();
  const hadProfile = existsSync(chromeProfileFolder);
  mkdirSync(chromeProfileFolder, { recursive: true });
  const debugPort = await getFreePort();
  const { browser, page } = await connect({
    headless: runHeadless(),
    turnstile: true,
    args: onWayland ? ["--ozone-platform=wayland", "--start-maximized"] : ["--start-maximized"],
    customConfig: {
      ...(chromePath ? { chromePath } : {}),
      userDataDir: chromeProfileFolder,
      port: debugPort,
    },
    connectOption: { defaultViewport: null },
    disableXvfb: hasScreen(),
  });

  browser.on("disconnected", () => {
    console.error("[browser] Browser disconnected");
    browserBox = null;
  });

  if (!hadProfile) await loadSavedCookies(page);
  return { browser, page };
}

export async function getBrowserPage(): Promise<BrowserBox["page"]> {
  if (!browserBox) {
    browserBox = await startBrowser();
  }
  return browserBox.page;
}

export async function restartBrowser(): Promise<BrowserBox["page"]> {
  if (browserBox) {
    try {
      await browserBox.browser.close();
    } catch {
    }
    browserBox = null;
  }
  browserBox = await startBrowser();
  return browserBox.page;
}

function hasCloudChallenge(html: string): boolean {
  return cloudSigns.some((sign) => html.includes(sign));
}

function pageNotReady(html: string): boolean {
  return html.length < 200 || hasCloudChallenge(html);
}

async function waitForCloudPass(page: BrowserBox["page"], firstHtml: string, stopAt?: number): Promise<string> {
  if (!pageNotReady(firstHtml)) return firstHtml;
  if (runHeadless()) {
    throw new Error("Cloudflare challenge appeared in headless mode. Run with visible Chrome.");
  }
  const waitMs = Number.isFinite(cfWaitMs) ? Math.max(0, cfWaitMs) : 45_000;
  const endTime = Math.min(Date.now() + waitMs, stopAt ?? Infinity);
  console.error("[browser] Waiting for Cloudflare challenge to be solved in Chrome...");
  while (Date.now() < endTime) {
    await Bun.sleep(Math.min(1_000, endTime - Date.now()));
    try {
      const html = await page.content();
      if (!pageNotReady(html)) return html;
    } catch (err) {
      if (!isDeadFrameError(err)) throw err;
    }
  }
  throw new Error("Cloudflare challenge did not finish in time.");
}

function isDeadFrameError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message;
  return (
    msg.includes("Detached Frame") ||
    msg.includes("Execution context was destroyed") ||
    msg.includes("Target closed") ||
    msg.includes("Session closed")
  );
}

function isNavAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.message.includes("ERR_ABORTED") || err.message.includes("Navigation failed");
}

export async function openPage(url: string, stopAt?: number): Promise<{ page: BrowserBox["page"]; html: string }> {
  url = cleanPasteUrl(url);
  checkUrl(url);
  let page = await getBrowserPage();
  let navRetried = false;
  let frameRetried = false;

  const timeLeft = (maxMs: number): number => {
    if (stopAt === undefined) return maxMs;
    const left = stopAt - Date.now();
    if (left <= 0) throw new Error("Browser time budget ran out");
    return Math.max(1, Math.min(maxMs, left));
  };

  const tryOpen = async (timeoutMs: number, waitMode: "networkidle2" | "domcontentloaded" = "domcontentloaded"): Promise<string> => {
    await page.goto(url, { waitUntil: waitMode, timeout: timeLeft(timeoutMs) });
    const html = await waitForCloudPass(page, await page.content(), stopAt);
    timeLeft(1);
    await saveCookies(page);
    return html;
  };

  try {
    const html = await tryOpen(navTimeoutMs);
    return { page, html };
  } catch (err) {
    if (isNavAbortError(err) && !navRetried) {
      console.error("[browser] Navigation aborted, retrying...");
      navRetried = true;
      const html = await tryOpen(navRetryTimeoutMs, "domcontentloaded");
      return { page, html };
    }
    if (isDeadFrameError(err) && !frameRetried) {
      console.error("[browser] Frame died, restarting browser...");
      frameRetried = true;
      page = await restartBrowser();
      const html = await tryOpen(navRetryTimeoutMs);
      return { page, html };
    }
    throw err;
  }
}

export async function closeBrowser(): Promise<void> {
  if (browserBox) {
    try {
      await browserBox.browser.close();
    } catch {
    }
    browserBox = null;
  }
}
