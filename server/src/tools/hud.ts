import type { HudCommand } from "../types.js";

/**
 * HUD-control tools. Unlike browser/desktop tools (which run on the server and
 * return a screenshot), these produce a HudCommand that the server forwards to
 * the browser over the WebSocket so Tania can drive the interface itself —
 * showing the big Computer View, muting her voice, toggling Live mode, etc.
 */

const str = (v: unknown, fallback = ""): string =>
  typeof v === "string" ? v : v == null ? fallback : String(v);

// Default true for "on/open" flags so a bare call (e.g. hud.live {}) means "on".
const bool = (v: unknown, fallback = true): boolean => {
  if (typeof v === "boolean") return v;
  if (v == null) return fallback;
  const s = String(v).toLowerCase();
  if (["false", "0", "no", "off", "hide", "close", "stop"].includes(s)) return false;
  if (["true", "1", "yes", "on", "open", "show", "start"].includes(s)) return true;
  return fallback;
};

interface HudToolSpec {
  doc: string;
  build: (args: Record<string, unknown>) => { command: HudCommand; result: string };
}

const HUD_TOOLS: Record<string, HudToolSpec> = {
  "hud.computer_view": {
    doc: 'hud.computer_view {"mode":"big"} — show the live Computer View large in the center of the HUD ("big"), in the side rail ("side"), or hide it ("hide").',
    build: (a) => {
      const m = str(a.mode, "big");
      const mode = (["big", "side", "hide"].includes(m) ? m : "big") as
        | "big"
        | "side"
        | "hide";
      return { command: { action: "computer_view", mode }, result: `computer view: ${mode}` };
    },
  },
  "hud.mute": {
    doc: 'hud.mute {"on":true} — mute (true) or unmute (false) Tania\'s spoken voice.',
    build: (a) => {
      const on = bool(a.on);
      return { command: { action: "mute", on }, result: `voice ${on ? "muted" : "unmuted"}` };
    },
  },
  "hud.live": {
    doc: 'hud.live {"on":true} — enter (true) or exit (false) always-aware Live conversation mode (Tania keeps listening without a wake word).',
    build: (a) => {
      const on = bool(a.on);
      return { command: { action: "live", on }, result: `live mode ${on ? "on" : "off"}` };
    },
  },
  "hud.wake": {
    doc: 'hud.wake {"on":true} — turn the wake word listener on/off.',
    build: (a) => {
      const on = bool(a.on);
      return { command: { action: "wake", on }, result: `wake word ${on ? "on" : "off"}` };
    },
  },
  "hud.history": {
    doc: 'hud.history {"open":true} — open (true) or close (false) the full chat-history overlay.',
    build: (a) => {
      const open = bool(a.open);
      return { command: { action: "history", open }, result: `history ${open ? "open" : "closed"}` };
    },
  },
  "hud.close_panels": {
    doc: "hud.close_panels {} — close all open side panels.",
    build: () => ({ command: { action: "close_panels" }, result: "panels closed" }),
  },
  "hud.clear": {
    doc: "hud.clear {} — clear the HUD: close panels and hide the Computer View.",
    build: () => ({ command: { action: "clear" }, result: "hud cleared" }),
  },
};

/** Catalogue text for the system prompt. */
export function hudToolCatalog(): string {
  return Object.values(HUD_TOOLS)
    .map((t) => `- ${t.doc}`)
    .join("\n");
}

export function isHudTool(name: string): boolean {
  return name in HUD_TOOLS;
}

/** Translate a hud.* directive into a client command (or null if unknown). */
export function buildHud(
  name: string,
  args: Record<string, unknown>,
): { command: HudCommand; result: string } | null {
  const spec = HUD_TOOLS[name];
  return spec ? spec.build(args ?? {}) : null;
}
