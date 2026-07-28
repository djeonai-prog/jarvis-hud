import type { ScreenSource } from "../types.js";
import * as browser from "./browser.js";
import * as desktop from "./desktop.js";
import { isHudTool, hudToolCatalog } from "./hud.js";

/** Result of executing one action directive. */
export interface ToolResult {
  ok: boolean;
  /** Short text observation fed back to the brain. */
  result: string;
  /** Optional base64 PNG to show in the HUD's Computer View. */
  screenshot?: string;
  /** Which surface produced the screenshot. */
  source?: ScreenSource;
}

interface ToolSpec {
  /** One-line description + arg shape, injected into the system prompt. */
  doc: string;
  run: (args: Record<string, unknown>) => Promise<ToolResult>;
}

const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : v == null ? fallback : String(v);
const numOr = (v: unknown, fallback: number): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
};

/** The full catalogue of actions Tania can take. */
const TOOLS: Record<string, ToolSpec> = {
  "browser.goto": {
    doc: 'browser.goto {"url":"youtube.com"} — open a URL in Tania\'s browser.',
    run: async (a) => {
      const result = await browser.goto(str(a.url));
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "browser.click": {
    doc: 'browser.click {"target":"Sign in"} — click by visible text or CSS selector.',
    run: async (a) => {
      const result = await browser.click(str(a.target ?? a.selector ?? a.text));
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "browser.type": {
    doc: 'browser.type {"text":"lofi","selector":"input[name=q]"} — type text (selector optional; omit to type into focus).',
    run: async (a) => {
      const result = await browser.type(str(a.text), a.selector ? str(a.selector) : undefined);
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "browser.press": {
    doc: 'browser.press {"key":"Enter"} — press a keyboard key in the browser.',
    run: async (a) => {
      const result = await browser.press(str(a.key, "Enter"));
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "browser.scroll": {
    doc: 'browser.scroll {"dy":600} — scroll the page vertically.',
    run: async (a) => {
      const result = await browser.scroll(numOr(a.dy, 600));
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "browser.read": {
    doc: "browser.read {} — return the visible text of the current page (use this to see/understand a page).",
    run: async () => {
      const result = await browser.readText();
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "browser.back": {
    doc: "browser.back {} — go back one page.",
    run: async () => {
      const result = await browser.back();
      return { ok: true, result, screenshot: await browser.screenshot(), source: "browser" };
    },
  },
  "desktop.open_app": {
    doc: 'desktop.open_app {"name":"Spotify"} — launch or focus a macOS app.',
    run: async (a) => {
      const result = await desktop.openApp(str(a.name));
      return { ok: true, result, screenshot: await desktop.screenshot(), source: "desktop" };
    },
  },
  "desktop.click": {
    doc: 'desktop.click {"x":640,"y":400} — click at absolute screen pixels.',
    run: async (a) => {
      const result = await desktop.click(numOr(a.x, 0), numOr(a.y, 0));
      return { ok: true, result, screenshot: await desktop.screenshot(), source: "desktop" };
    },
  },
  "desktop.type": {
    doc: 'desktop.type {"text":"hello"} — type text into the focused app.',
    run: async (a) => {
      const result = await desktop.type(str(a.text));
      return { ok: true, result, screenshot: await desktop.screenshot(), source: "desktop" };
    },
  },
  "desktop.key": {
    doc: 'desktop.key {"combo":"cmd+space"} — press a key / combo (cmd, ctrl, alt, shift + key).',
    run: async (a) => {
      const result = await desktop.key(str(a.combo ?? a.key));
      return { ok: true, result, screenshot: await desktop.screenshot(), source: "desktop" };
    },
  },
  "desktop.screenshot": {
    doc: "desktop.screenshot {} — capture the whole screen (use to see the desktop).",
    run: async () => {
      const result = "captured screen";
      return { ok: true, result, screenshot: await desktop.screenshot(), source: "desktop" };
    },
  },
};

/** Catalogue text for the system prompt — GUI tools plus HUD-control tools, so
 * the brain treats them all as first-class actions. */
export function toolCatalog(): string {
  const gui = Object.values(TOOLS).map((t) => `- ${t.doc}`);
  return [...gui, hudToolCatalog()].join("\n");
}

export function isKnownTool(name: string): boolean {
  return name in TOOLS || isHudTool(name);
}

/** Execute one directive. Never throws — failures come back as ok:false. */
export async function dispatch(
  tool: string,
  args: Record<string, unknown>,
): Promise<ToolResult> {
  const spec = TOOLS[tool];
  if (!spec) return { ok: false, result: `unknown tool: ${tool}` };
  try {
    return await spec.run(args);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { ok: false, result: msg };
  }
}

export { browser, desktop };
export { hudToolCatalog, isHudTool, buildHud } from "./hud.js";
