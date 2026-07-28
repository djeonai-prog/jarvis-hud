import {
  spawn,
  execFile,
  execFileSync,
  type ChildProcess,
} from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { unlink } from "node:fs";

/**
 * Tania's voice (TTS), server-side and STREAMING. Text is spoken in order as it
 * arrives (sentence/clause segments are queued), so Tania starts talking on the
 * first few words instead of waiting for the whole reply. Engine: Microsoft Edge
 * neural TTS via `edge-tts` (free, natural); falls back to macOS `say`
 * (Damayanti) if edge-tts fails. While she speaks, other audio (Spotify/Music)
 * is ducked so only her voice stands out.
 *
 * Env: TANIA_TTS_VOICE, TANIA_TTS_RATE, TANIA_TTS_FALLBACK_VOICE,
 *      TANIA_TTS_DUCK=0 to disable ducking.
 */

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = join(__dirname, "..", "..", "..");
const EDGE_TTS = join(PROJECT_ROOT, ".tts-venv", "bin", "edge-tts");
const VOICE = process.env.TANIA_TTS_VOICE ?? "en-US-EmmaMultilingualNeural";
const RATE = process.env.TANIA_TTS_RATE ?? "+20%";
const FALLBACK_VOICE = process.env.TANIA_TTS_FALLBACK_VOICE ?? "Damayanti";
const DUCK = process.env.TANIA_TTS_DUCK !== "0";
const DUCK_LEVEL = 12; // % volume for other apps while Tania speaks

let queue: string[] = [];
let genProc: ChildProcess | null = null;
let playProc: ChildProcess | null = null;
let active = false; // a segment is generating/playing right now
let ended = true; // no more segments will be pushed for this utterance
let idleCb: (() => void) | null = null;

function killProcs(): void {
  for (const p of [genProc, playProc]) {
    if (p) {
      p.removeAllListeners();
      p.kill("SIGTERM");
    }
  }
  genProc = null;
  playProc = null;
}

/** Stop everything immediately (barge-in / new turn / mute). */
export function stopSpeaking(): void {
  queue = [];
  ended = true;
  idleCb = null;
  killProcs();
  active = false;
  unduck();
}

// Strip markdown / fenced blocks / links so the TTS reads clean prose.
function clean(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`[^`]*`/g, " ")
    .replace(/\[(.*?)\]\([^)]*\)/g, "$1")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[*_#>~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ── Audio ducking: lower Spotify/Music volume while Tania speaks ──────────────
let duckOriginals: Record<string, number> = {};

function duck(): void {
  if (!DUCK || Object.keys(duckOriginals).length > 0) return;
  const script = `
set out to ""
try
  if application "Spotify" is running then
    tell application "Spotify"
      set out to out & "Spotify=" & (sound volume) & "\n"
      set sound volume to ${DUCK_LEVEL}
    end tell
  end if
end try
try
  if application "Music" is running then
    tell application "Music"
      set out to out & "Music=" & (sound volume) & "\n"
      set sound volume to ${DUCK_LEVEL}
    end tell
  end if
end try
return out`;
  try {
    const out = execFileSync("osascript", ["-e", script], { timeout: 1500 })
      .toString()
      .trim();
    for (const line of out.split("\n")) {
      const [app, vol] = line.split("=");
      const n = Number(vol);
      if (app && Number.isFinite(n)) duckOriginals[app] = n;
    }
  } catch {
    /* osascript unavailable — skip ducking */
  }
}

function unduck(): void {
  const apps = Object.entries(duckOriginals);
  duckOriginals = {};
  if (!apps.length) return;
  const restore = apps
    .map(
      ([app, vol]) =>
        `try\n tell application "${app}" to set sound volume to ${vol}\nend try`,
    )
    .join("\n");
  execFile("osascript", ["-e", restore], () => {});
}

// ── Playback queue ───────────────────────────────────────────────────────────
function segDone(): void {
  active = false;
  pump();
}

function playFile(file: string): void {
  const play = spawn("afplay", [file], { stdio: "ignore" });
  playProc = play;
  const fin = (): void => {
    if (playProc === play) playProc = null;
    unlink(file, () => {});
    segDone();
  };
  play.on("exit", fin);
  play.on("error", fin);
}

function sayFallback(seg: string): void {
  const s = spawn("say", ["-v", FALLBACK_VOICE, "-r", "190", seg], {
    stdio: "ignore",
  });
  playProc = s;
  const fin = (): void => {
    if (playProc === s) playProc = null;
    segDone();
  };
  s.on("exit", fin);
  s.on("error", fin);
}

function pump(): void {
  if (active) return;
  const seg = queue.shift();
  if (seg === undefined) {
    if (ended) {
      unduck();
      const cb = idleCb;
      idleCb = null;
      cb?.();
    }
    return;
  }
  active = true;
  duck();

  const file = join(
    tmpdir(),
    `tania_tts_${Date.now()}_${Math.random().toString(36).slice(2)}.mp3`,
  );
  const gen = spawn(
    EDGE_TTS,
    ["--voice", VOICE, "--rate", RATE, "--text", seg, "--write-media", file],
    { stdio: "ignore" },
  );
  genProc = gen;
  gen.on("error", () => {
    if (genProc === gen) genProc = null;
    sayFallback(seg);
  });
  gen.on("exit", (code) => {
    if (genProc !== gen) return;
    genProc = null;
    if (code !== 0) sayFallback(seg);
    else playFile(file);
  });
}

/** Begin a streaming utterance. onIdle fires once the whole queue has drained. */
export function beginSpeech(onIdle?: () => void): void {
  stopSpeaking();
  queue = [];
  ended = false;
  idleCb = onIdle ?? null;
  active = false;
}

/** Queue the next spoken segment (spoken in order, no interruption). */
export function pushSpeech(text: string): void {
  const c = clean(text);
  if (!c) return;
  queue.push(c);
  pump();
}

/** Mark the utterance complete; idle fires after the last segment finishes. */
export function endSpeech(): void {
  ended = true;
  pump();
}

/** One-shot convenience (whole text at once). */
export function speak(text: string, opts: { onDone?: () => void } = {}): void {
  const c = clean(text);
  if (!c) {
    opts.onDone?.();
    return;
  }
  beginSpeech(opts.onDone);
  pushSpeech(c);
  endSpeech();
}
