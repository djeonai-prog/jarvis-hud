import express from "express";
import { createServer } from "node:http";
import { WebSocketServer, WebSocket } from "ws";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { existsSync } from "node:fs";
import { config } from "./config.js";
import { type ChatTurn } from "./brain/index.js";
import { runBrainAgent } from "./brain/agent.js";
import { demoPanel } from "./panels/index.js";
import {
  stopSpeaking,
  beginSpeech,
  pushSpeech,
  endSpeech,
} from "./voice/speak.js";
import { startSysStats } from "./sysstats.js";
import { browser, desktop } from "./tools/index.js";
import type { ClientMessage, ServerMessage, PanelKind } from "./types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// In dev: src/ -> ../../web/dist ; in build: dist/ -> ../../web/dist
const WEB_DIST = join(__dirname, "..", "..", "web", "dist");

const app = express();

// Optional Basic-Auth gate (active only when JARVIS_PASS is set). Protects the
// SPA, the API, and — via the same browser-cached credentials — the WS upgrade.
function checkBasicAuth(header: string | undefined): boolean {
  if (!config.authPass) return true;
  if (!header?.startsWith("Basic ")) return false;
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const i = decoded.indexOf(":");
  const user = decoded.slice(0, i);
  const pass = decoded.slice(i + 1);
  return user === config.authUser && pass === config.authPass;
}

if (config.authPass) {
  app.use((req, res, next) => {
    if (checkBasicAuth(req.headers.authorization)) return next();
    res.set("WWW-Authenticate", 'Basic realm="TANIA HUD"');
    res.status(401).send("Authentication required.");
  });
}

app.use(express.json({ limit: "1mb" }));

// Local Whisper STT proxy. The browser/Electron renderer records an utterance
// (WAV) and POSTs it here; we forward to the local faster-whisper server and
// return the transcript. Replaces the Chrome-only Web Speech API.
const WHISPER_URL = process.env.WHISPER_URL ?? "http://127.0.0.1:9121";
app.post(
  "/api/stt",
  express.raw({ type: () => true, limit: "10mb" }),
  async (req, res) => {
    try {
      const r = await fetch(`${WHISPER_URL}/transcribe`, {
        method: "POST",
        headers: { "Content-Type": "application/octet-stream" },
        body: req.body as Buffer,
      });
      const body = await r.json();
      res.status(r.ok ? 200 : 503).json(body);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      res.status(503).json({ error: `Whisper unavailable: ${message}` });
    }
  },
);

app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    service: "jarvis-hud",
    model: config.brainModel,
    brain: config.brainBaseUrl,
    voice: "browser-webspeech", // STT = Web Speech API, TTS = speechSynthesis
  });
});

// Wake-word (Porcupine) config for the browser. Key never appears in the bundle.
app.get("/api/wake/config", (_req, res) => {
  res.json({
    enabled: Boolean(config.picovoiceAccessKey),
    accessKey: config.picovoiceAccessKey,
    keyword: config.wakeKeyword,
  });
});

// Real ambient widgets for the JARVIS desktop (no dummy data).
app.get("/api/nowplaying", async (_req, res) => {
  res.json((await desktop.nowPlaying()) ?? { playing: false, app: "", title: "", artist: "" });
});

app.get("/api/sysinfo", async (_req, res) => {
  res.json(await desktop.sysInfo());
});

// Serve the built HUD in production (npm start).
if (existsSync(WEB_DIST)) {
  app.use(express.static(WEB_DIST));
  app.get(/^(?!\/api\/).*/, (_req, res) => {
    res.sendFile(join(WEB_DIST, "index.html"));
  });
}

const server = createServer(app);
const wss = new WebSocketServer({ noServer: true });

// Guard the WS upgrade with the same Basic-Auth credentials the browser caches
// after loading the page. Reject unauthenticated upgrades before the handshake.
server.on("upgrade", (req, socket, head) => {
  if (req.url?.split("?")[0] !== "/ws") {
    socket.destroy();
    return;
  }
  if (!checkBasicAuth(req.headers.authorization)) {
    socket.write("HTTP/1.1 401 Unauthorized\r\nWWW-Authenticate: Basic realm=\"TANIA HUD\"\r\n\r\n");
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});

function send(ws: WebSocket, msg: ServerMessage): void {
  if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
}

wss.on("connection", (ws) => {
  const history: ChatTurn[] = [];
  let busy = false;
  let abort: AbortController | null = null;
  let ttsMuted = false;
  send(ws, { type: "status", state: "idle" });

  // Streaming TTS: speak the reply in order as it arrives. Carve the running
  // buffer into speakable segments at sentence/clause boundaries so Tania starts
  // talking on the first words instead of waiting for the whole reply.
  let ttsBuf = "";
  let ttsStarted = false;
  const carve = (buf: string, final: boolean): { segs: string[]; rest: string } => {
    const segs: string[] = [];
    const re = /[\s\S]*?[.!?…\n]+/g; // chunks ending at a sentence terminator
    let m: RegExpExecArray | null;
    let last = 0;
    while ((m = re.exec(buf)) !== null) {
      segs.push(m[0]);
      last = re.lastIndex;
    }
    let rest = buf.slice(last);
    // Flush a long pending clause early (at the last space) to lower latency.
    if (!final && rest.length > 70) {
      const sp = rest.lastIndexOf(" ");
      if (sp > 20) {
        segs.push(rest.slice(0, sp));
        rest = rest.slice(sp + 1);
      }
    }
    if (final && rest.trim()) {
      segs.push(rest);
      rest = "";
    }
    return { segs, rest };
  };
  const speakSeg = (s: string): void => {
    if (ttsMuted || !s.trim()) return;
    if (!ttsStarted) {
      ttsStarted = true;
      send(ws, { type: "status", state: "speaking" });
      beginSpeech(() => send(ws, { type: "status", state: "idle" }));
    }
    pushSpeech(s);
  };
  const feedTts = (visible: string): void => {
    if (ttsMuted) return;
    ttsBuf += visible;
    const { segs, rest } = carve(ttsBuf, false);
    ttsBuf = rest;
    for (const s of segs) speakSeg(s);
  };
  const finishTts = (aborted: boolean): void => {
    if (!aborted && !ttsMuted) {
      const { segs } = carve(ttsBuf, true);
      for (const s of segs) speakSeg(s);
    }
    ttsBuf = "";
    if (ttsStarted) endSpeech();
    else send(ws, { type: "status", state: "idle" });
  };

  // Live machine telemetry, streamed independently of chat turns.
  const stopStats = startSysStats((stat) => send(ws, { type: "sysstat", stat }));

  ws.on("message", async (raw) => {
    let msg: ClientMessage;
    try {
      msg = JSON.parse(raw.toString()) as ClientMessage;
    } catch {
      send(ws, { type: "error", message: "Malformed message (not JSON)." });
      return;
    }

    // Emergency STOP — abort the in-flight agent loop and cut off speech.
    if (msg.type === "stop") {
      abort?.abort();
      stopSpeaking();
      send(ws, { type: "status", state: "idle" });
      return;
    }

    // Mute toggle — silence (or re-enable) Tania's server-side voice.
    if (msg.type === "mute") {
      ttsMuted = msg.muted;
      if (ttsMuted) stopSpeaking();
      return;
    }

    if (msg.type !== "chat" && msg.type !== "voice_transcript") return;
    const text = (msg.text ?? "").trim();
    if (!text) return;

    if (busy) {
      send(ws, { type: "error", message: "Tania is still responding…" });
      return;
    }
    // Barge-in: a new turn cuts off whatever Tania is currently saying.
    stopSpeaking();
    ttsBuf = "";
    ttsStarted = false;
    busy = true;
    abort = new AbortController();

    // Demo shortcut so the panel surfaces are testable without the model.
    const demoKind = matchDemo(text);
    if (demoKind) {
      send(ws, { type: "status", state: "thinking" });
      const line = `Bringing up the ${demoKind.replace("_", " ")} panel now, Boss.`;
      for (const chunk of line.match(/.{1,4}/g) ?? [line]) {
        send(ws, { type: "token", text: chunk });
      }
      history.push({ role: "user", content: text });
      history.push({ role: "assistant", content: line });
      send(ws, { type: "message_done" });
      send(ws, { type: "panel", panel: demoPanel(demoKind) });
      feedTts(line);
      finishTts(false);
      busy = false;
      return;
    }

    history.push({ role: "user", content: text });
    send(ws, { type: "status", state: "thinking" });

    // Realtime "Computer View": browser frames arrive via CDP screencast; the
    // desktop is polled (only once a desktop action has happened) as a fallback.
    browser.setFrameSink((b64) =>
      send(ws, { type: "screen", source: "browser", image: b64 }),
    );
    let desktopPoll: ReturnType<typeof setInterval> | null = null;
    const startDesktopPoll = () => {
      if (desktopPoll) return;
      desktopPoll = setInterval(async () => {
        if (browser.isLive()) return; // CDP already streaming the browser
        try {
          send(ws, { type: "screen", source: "desktop", image: await desktop.screenshot() });
        } catch {
          /* permission or transient capture error */
        }
      }, 1100);
    };

    try {
      await runBrainAgent(
        history,
        {
          onToken: (t) => {
            send(ws, { type: "token", text: t });
            feedTts(t); // stream the reply into speech as it arrives
          },
          onPanel: (panel) => send(ws, { type: "panel", panel }),
          onAction: (a) => {
            send(ws, { type: "status", state: "acting" });
            if (a.kind.startsWith("desktop.")) startDesktopPoll();
            send(ws, { type: "action", action: { ...a, status: "running" } });
          },
          onActionUpdate: (id, status, detail) =>
            send(ws, { type: "action_update", id, status, detail }),
          onScreen: (source, image, label) =>
            send(ws, { type: "screen", source, image, label }),
          onHud: (command) => send(ws, { type: "hud", command }),
        },
        abort.signal,
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (!abort.signal.aborted) {
        send(ws, { type: "error", message: `Brain error: ${message}` });
      }
    } finally {
      if (desktopPoll) clearInterval(desktopPoll);
      browser.setFrameSink(null);
    }

    send(ws, { type: "message_done" });
    finishTts(abort?.signal.aborted ?? false); // flush remaining speech
    busy = false;
    abort = null;
  });

  ws.on("close", () => {
    abort?.abort();
    stopSpeaking();
    stopStats();
    browser.setFrameSink(null);
  });
  ws.on("error", () => {
    /* swallow per-socket errors; connection will close */
  });
});

function matchDemo(text: string): PanelKind | null {
  const t = text.toLowerCase();
  // Narrow trigger so real commands ("open youtube") reach the agent instead.
  if (!/\bdemo\b/.test(t)) return null;
  if (t.includes("ads")) return "ads_status";
  if (t.includes("summary") || t.includes("brief")) return "summary";
  if (t.includes("chart") || t.includes("graph")) return "chart";
  if (t.includes("metric") || t.includes("number")) return "metric";
  if (t.includes("browser") || t.includes("website")) return "browser";
  return null;
}

server.listen(config.port, config.host, () => {
  console.log(`[jarvis] listening on ${config.host}:${config.port}`);
  console.log(`[jarvis] brain: ${config.brainBaseUrl} (model ${config.brainModel})`);
  console.log(`[jarvis] voice: browser Web Speech API (STT) + Edge neural TTS (say fallback)`);
  if (existsSync(WEB_DIST)) {
    console.log(`[jarvis] serving HUD from ${WEB_DIST}`);
  } else {
    console.log(`[jarvis] web/dist not built yet — run 'npm run build'`);
  }
});
