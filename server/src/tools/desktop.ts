import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readFile, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";

const run = promisify(execFile);

/**
 * macOS desktop control: cliclick for pointer/keys, osascript (AppleScript)
 * for app + system events, screencapture for vision.
 *
 * Requires:
 *  - `cliclick` (brew install cliclick)
 *  - Accessibility + Screen Recording permission for the terminal running this.
 * Without those permissions the OS silently no-ops; we surface a hint.
 */

async function cliclick(args: string[]): Promise<string> {
  try {
    const { stdout } = await run("cliclick", args, { timeout: 15000 });
    return stdout.trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/ENOENT/.test(msg)) {
      throw new Error("cliclick not installed — run: brew install cliclick");
    }
    throw new Error(`cliclick failed: ${msg}`);
  }
}

async function osa(script: string): Promise<string> {
  const { stdout } = await run("osascript", ["-e", script], { timeout: 15000 });
  return stdout.trim();
}

/** Move + click at absolute screen coordinates. */
export async function click(x: number, y: number): Promise<string> {
  await cliclick([`c:${Math.round(x)},${Math.round(y)}`]);
  return `clicked (${Math.round(x)}, ${Math.round(y)})`;
}

export async function doubleClick(x: number, y: number): Promise<string> {
  await cliclick([`dc:${Math.round(x)},${Math.round(y)}`]);
  return `double-clicked (${Math.round(x)}, ${Math.round(y)})`;
}

export async function moveTo(x: number, y: number): Promise<string> {
  await cliclick([`m:${Math.round(x)},${Math.round(y)}`]);
  return `moved to (${Math.round(x)}, ${Math.round(y)})`;
}

/** Type literal text at the current focus. */
export async function type(text: string): Promise<string> {
  await cliclick([`t:${text}`]);
  return `typed ${text.length} chars`;
}

/**
 * Press a key combo. Accepts "return", "esc", "tab", "space", "arrow-left",
 * or modifier combos like "cmd+space", "cmd+shift+4".
 */
export async function key(combo: string): Promise<string> {
  const parts = combo
    .toLowerCase()
    .split("+")
    .map((p) => p.trim());
  const mods = parts.filter((p) =>
    ["cmd", "command", "ctrl", "control", "alt", "option", "shift", "fn"].includes(p),
  );
  const main = parts.find((p) => !mods.includes(p));
  const norm = (m: string): string =>
    ({ command: "cmd", control: "ctrl", option: "alt" })[m] ?? m;
  const args: string[] = [];
  for (const m of mods) args.push(`kd:${norm(m)}`);
  if (main) args.push(`kp:${main}`);
  for (const m of [...mods].reverse()) args.push(`ku:${norm(m)}`);
  if (args.length === 0) throw new Error(`empty key combo: ${combo}`);
  await cliclick(args);
  return `pressed ${combo}`;
}

/** Launch / focus an application by name. */
export async function openApp(name: string): Promise<string> {
  await run("open", ["-a", name], { timeout: 15000 });
  return `opened ${name}`;
}

/** Name of the frontmost application. */
export async function frontApp(): Promise<string> {
  return osa(
    'tell application "System Events" to get name of first application process whose frontmost is true',
  );
}

/** Capture the whole screen as a base64 JPEG (small enough to stream live). */
export async function screenshot(): Promise<string> {
  const file = join(tmpdir(), `tania-screen-${randomUUID()}.jpg`);
  try {
    // -x: no sound, -t jpg keeps frames ~10x smaller than PNG for live view.
    await run("screencapture", ["-x", "-t", "jpg", file], { timeout: 15000 });
    const buf = await readFile(file);
    return buf.toString("base64");
  } finally {
    await unlink(file).catch(() => {});
  }
}

/** Current main-display resolution, useful for grounding click coordinates. */
export async function screenSize(): Promise<{ width: number; height: number }> {
  const out = await osa(
    'tell application "Finder" to get bounds of window of desktop',
  );
  // bounds => "0, 0, 1920, 1080"
  const nums = out.split(",").map((n) => Number(n.trim()));
  return { width: nums[2] ?? 0, height: nums[3] ?? 0 };
}

export interface NowPlaying {
  playing: boolean;
  app: string;
  title: string;
  artist: string;
}

/** Real now-playing from Spotify or Apple Music (whichever is running). */
export async function nowPlaying(): Promise<NowPlaying | null> {
  const tryApp = async (app: string): Promise<NowPlaying | null> => {
    const script = `
      tell application "System Events"
        if not (exists process "${app}") then return "NORUN"
      end tell
      tell application "${app}"
        set st to player state as string
        set t to name of current track
        set a to artist of current track
        return st & "||" & t & "||" & a
      end tell`;
    try {
      const out = await osa(script);
      if (out === "NORUN" || !out.includes("||")) return null;
      const [state, title, artist] = out.split("||");
      return {
        playing: /play/i.test(state),
        app,
        title: title ?? "",
        artist: artist ?? "",
      };
    } catch {
      return null;
    }
  };
  return (await tryApp("Spotify")) ?? (await tryApp("Music"));
}

export interface SysInfo {
  host: string;
  os: string;
  uptime: string;
  trash: number;
}

/** Static-ish machine identity: hostname, OS version, uptime, Trash count. */
export async function sysInfo(): Promise<SysInfo> {
  const { hostname, uptime } = await import("node:os");
  let os = "macOS";
  try {
    const { stdout } = await run("sw_vers", ["-productVersion"], { timeout: 3000 });
    os = `macOS ${stdout.trim()}`;
  } catch {
    /* ignore */
  }
  let trash = 0;
  try {
    const { readdir } = await import("node:fs/promises");
    const { homedir } = await import("node:os");
    trash = (await readdir(join(homedir(), ".Trash"))).filter(
      (f) => !f.startsWith("."),
    ).length;
  } catch {
    /* ignore */
  }
  const up = uptime();
  const d = Math.floor(up / 86400);
  const h = Math.floor((up % 86400) / 3600);
  const m = Math.floor((up % 3600) / 60);
  const uptimeStr = d > 0 ? `${d}d ${h}h` : h > 0 ? `${h}h ${m}m` : `${m}m`;
  return { host: hostname(), os, uptime: uptimeStr, trash };
}
