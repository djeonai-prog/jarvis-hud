import { chromium, type BrowserContext, type CDPSession, type Page } from "playwright";
import { homedir } from "node:os";
import { join } from "node:path";
import { config } from "../config.js";

/** Sink for live screencast frames (base64 jpeg). Set by the WS turn. */
let frameSink: ((b64: string) => void) | null = null;
let cdp: CDPSession | null = null;
let casting = false;

export function setFrameSink(cb: ((b64: string) => void) | null): void {
  frameSink = cb;
}

export function isLive(): boolean {
  return Boolean(ctx && page && !page.isClosed());
}

/** Begin a CDP screencast so the HUD sees the browser in real time. */
async function startScreencast(p: Page): Promise<void> {
  if (casting || !ctx) return;
  try {
    cdp = await ctx.newCDPSession(p);
    cdp.on("Page.screencastFrame", async (frame: { data: string; sessionId: number }) => {
      frameSink?.(frame.data);
      try {
        await cdp?.send("Page.screencastFrameAck", { sessionId: frame.sessionId });
      } catch {
        /* session ended */
      }
    });
    await cdp.send("Page.startScreencast", {
      format: "jpeg",
      quality: 55,
      maxWidth: 1100,
      maxHeight: 720,
      everyNthFrame: 1,
    });
    casting = true;
  } catch {
    casting = false;
  }
}

/**
 * Tania's automation browser. Uses the *system* Chrome (channel: "chrome")
 * with a dedicated user-data-dir so it never fights Djeon's everyday Chrome.
 *
 * Set TANIA_CHROME_PROFILE=Profile 7 to reuse a logged-in profile instead —
 * but Chrome must be fully closed first (it locks the profile dir).
 */

let ctx: BrowserContext | null = null;
let page: Page | null = null;

async function ensure(): Promise<Page> {
  if (ctx && page && !page.isClosed()) return page;

  const userDataDir = config.chromeProfile
    ? join(homedir(), "Library", "Application Support", "Google", "Chrome")
    : join(homedir(), ".hermes", "chrome-tania");

  const args = ["--disable-blink-features=AutomationControlled"];
  if (config.chromeProfile) args.push(`--profile-directory=${config.chromeProfile}`);

  ctx = await chromium.launchPersistentContext(userDataDir, {
    channel: "chrome",
    headless: false,
    viewport: { width: 1280, height: 800 },
    args,
  });
  page = ctx.pages()[0] ?? (await ctx.newPage());
  await startScreencast(page);
  return page;
}

export async function goto(url: string): Promise<string> {
  const p = await ensure();
  const full = /^https?:\/\//.test(url) ? url : `https://${url}`;
  await p.goto(full, { waitUntil: "domcontentloaded", timeout: 30000 });
  return `at ${p.url()} — "${await p.title()}"`;
}

/** Click by visible text (preferred) or a CSS selector. */
export async function click(target: string): Promise<string> {
  const p = await ensure();
  if (target.startsWith("css=") || /^[.#\[]/.test(target)) {
    const sel = target.replace(/^css=/, "");
    await p.locator(sel).first().click({ timeout: 10000 });
    return `clicked selector ${sel}`;
  }
  // Match a link/button/role by accessible name, fall back to any text.
  const byRole = p.getByRole("link", { name: target }).or(
    p.getByRole("button", { name: target }),
  );
  if (await byRole.count()) {
    await byRole.first().click({ timeout: 10000 });
  } else {
    await p.getByText(target, { exact: false }).first().click({ timeout: 10000 });
  }
  return `clicked "${target}"`;
}

/** Type into a field. If selector omitted, types into the focused element. */
export async function type(text: string, selector?: string): Promise<string> {
  const p = await ensure();
  if (selector) {
    await p.locator(selector).first().fill(text, { timeout: 10000 });
  } else {
    await p.keyboard.type(text, { delay: 20 });
  }
  return `typed "${text}"`;
}

export async function press(keyName: string): Promise<string> {
  const p = await ensure();
  await p.keyboard.press(keyName);
  return `pressed ${keyName}`;
}

export async function scroll(dy = 600): Promise<string> {
  const p = await ensure();
  await p.mouse.wheel(0, dy);
  return `scrolled ${dy}px`;
}

export async function back(): Promise<string> {
  const p = await ensure();
  await p.goBack({ waitUntil: "domcontentloaded" }).catch(() => {});
  return `back → ${p.url()}`;
}

export async function forward(): Promise<string> {
  const p = await ensure();
  await p.goForward({ waitUntil: "domcontentloaded" }).catch(() => {});
  return `forward → ${p.url()}`;
}

/** Visible page text, trimmed to keep observations small for the brain. */
export async function readText(max = 4000): Promise<string> {
  const p = await ensure();
  const text = await p.locator("body").innerText().catch(() => "");
  const clean = text.replace(/\n{3,}/g, "\n\n").trim();
  return clean.length > max ? clean.slice(0, max) + "\n…[truncated]" : clean;
}

/** Base64 PNG screenshot of the current viewport. */
export async function screenshot(): Promise<string> {
  const p = await ensure();
  const buf = await p.screenshot({ type: "png" });
  return buf.toString("base64");
}

export async function currentUrl(): Promise<string> {
  const p = await ensure();
  return p.url();
}

export async function close(): Promise<void> {
  try {
    if (casting) await cdp?.send("Page.stopScreencast");
  } catch {
    /* ignore */
  }
  casting = false;
  cdp = null;
  await ctx?.close().catch(() => {});
  ctx = null;
  page = null;
}
