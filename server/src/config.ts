import { config as loadEnv } from "dotenv";
import { homedir } from "node:os";
import { join } from "node:path";

// Secrets live in ~/.hermes/.env — never copy them into the repo.
const HERMES_ENV_PATH = join(homedir(), ".hermes", ".env");
loadEnv({ path: HERMES_ENV_PATH });
// Also load a local .env if present (does not override the hermes one).
loadEnv();

export const config = {
  /** 9119 is taken by another app — never use it. */
  port: Number(process.env.JARVIS_PORT ?? 9120),
  host: process.env.JARVIS_HOST ?? "0.0.0.0",

  /** Local "claude-local" OpenAI/Anthropic-compatible proxy. */
  brainBaseUrl: process.env.BRAIN_BASE_URL ?? "http://127.0.0.1:3456/v1",
  brainModel: process.env.BRAIN_MODEL ?? "claude-opus-4-8",
  /** Optional key for the brain proxy (usually unauthenticated locally). */
  brainApiKey: process.env.BRAIN_API_KEY ?? process.env.ANTHROPIC_API_KEY ?? "",

  /** Optional Basic-Auth gate. When pass is set, the whole HUD (HTTP + WS) is
   * locked behind it. Leave unset for friction-free local/Tailscale access. */
  authUser: process.env.JARVIS_USER ?? "djeon",
  authPass: process.env.JARVIS_PASS ?? "",

  /** Picovoice Porcupine access key for the browser wake-word engine.
   * Empty → wake word disabled (manual mic still works). */
  picovoiceAccessKey: process.env.PICOVOICE_ACCESS_KEY ?? "",
  /** Built-in Porcupine keyword to listen for. "Jarvis" ships with the SDK. */
  wakeKeyword: process.env.TANIA_WAKE_KEYWORD ?? "Jarvis",

  /** When set (e.g. "Profile 7"), Tania's browser reuses that logged-in Chrome
   * profile — requires Chrome to be fully closed. Empty → isolated profile. */
  chromeProfile: process.env.TANIA_CHROME_PROFILE ?? "",

  /** Max agentic action steps per user turn (guards runaway loops). */
  maxAgentSteps: Number(process.env.TANIA_MAX_STEPS ?? 8),

  hermesEnvPath: HERMES_ENV_PATH,
} as const;

export type AppConfig = typeof config;
