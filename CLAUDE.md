# Project: JARVIS HUD — Hermes (Tania) Control Interface

A futuristic Iron Man / JARVIS style web command center for an AI agent named **Tania** (a Hermes agent / personal assistant). The owner is **Djeon**. He chats and gives voice commands; Tania responds in text + voice, and the HUD pops up relevant panels (summaries, charts, an embedded browser, status cards) like a sci-fi supercomputer.

## What "done" means
A running web app, started with a single command, that Djeon can open in a browser and:
1. See a cinematic Iron Man HUD (animated arc-reactor core, rotating rings, cyan/amber glow, scan lines, HUD grid).
2. Type a message and get a streamed reply from the brain.
3. Hold-to-talk (or toggle) voice: speak, get transcribed, Tania speaks back (Gemini Live API).
4. When the reply implies data, dynamic PANELS animate into the HUD (e.g. a "Meta Ads status" card, a chart, a summary card, or an embedded web page).
5. Be reachable from another device on the LAN/Tailscale (bind 0.0.0.0).

## Architecture (build exactly this)
- **Monorepo**, two packages: `server/` (Node + TypeScript) and `web/` (Vite + React + TypeScript).
- **server/**: Express + `ws` WebSocket on port **9120** (9119 is taken by another app — never use it).
  - `POST`/WS chat endpoint streams from the **brain**: an OpenAI/Anthropic-compatible endpoint at `http://127.0.0.1:3456/v1` (this is a local proxy "claude-local"). Use model **`claude-opus-4-8`**. Try the Anthropic-style `/v1/messages` first; if that 404s, fall back to OpenAI-style `/v1/chat/completions`. Stream tokens to the client over WebSocket.
  - System prompt makes the assistant **Tania**, Djeon's witty, concise Indonesian/English PA (think JARVIS). Tania may emit **panel directives** (see protocol) to drive the UI.
  - **Voice**: `GET /api/voice/token` mints an **ephemeral token** for the **Gemini Live API** using `GEMINI_API_KEY` (read from `~/.hermes/.env` — load via dotenv pointing at that path, do NOT copy the key into the repo). Model: `gemini-2.5-flash-native-audio-preview` (or the current Gemini Live native-audio model; pick a valid one and make it a constant). The browser connects directly to Gemini Live with the ephemeral token for low-latency bidirectional audio.
  - A small **panel/tool layer**: provide a documented way for the brain to request panels. Implement at least these panel types end-to-end with MOCK data (clearly stubbed in `server/src/panels/`): `ads_status` (Meta ads summary card + tiny bar chart), `summary` (markdown card), `chart` (generic series), `browser` (renders a URL in an iframe panel), `metric` (big number + delta). Wiring real data sources is a later phase — make the boundary clean and documented in `server/src/panels/README.md`.
- **web/**: React + Three.js via `@react-three/fiber` + `@react-three/drei` for the reactor core & rings; `framer-motion` for panel entrance/exit; `tailwindcss` for layout. WebSocket client with auto-reconnect.

## WebSocket protocol (client <-> server)
JSON messages, `{ "type": ..., ... }`:
- client→server: `{type:"chat", text}`, `{type:"voice_transcript", text}`
- server→client: `{type:"token", text}` (streamed assistant text), `{type:"message_done"}`, `{type:"panel", panel:{id,kind,title,data}}`, `{type:"panel_close", id}`, `{type:"status", state:"idle"|"thinking"|"listening"|"speaking"}`, `{type:"error", message}`
The HUD reflects `status` in the reactor core animation (idle = slow pulse, thinking = fast spin, listening = ripple, speaking = waveform).

## Panel directive format (how the brain triggers panels)
Instruct the brain (in the system prompt) that to show a panel it appends a fenced block to its reply:
```panel
{"kind":"ads_status","title":"Meta Ads — Today","data":{...}}
```
The server parses these blocks out of the stream, strips them from the visible text, and emits `panel` WS messages. Document this in `server/src/brain/README.md`.

## Aesthetic (follow precisely — this is wanted, not generic)
Cinematic Iron Man / Stark HUD. Deep near-black background (#03060a). Primary glow **cyan** (#19d2ff) with **amber/gold** (#ffb02e) secondary accents. Thin concentric rotating rings, tick marks, reticles, subtle film-grain + scanline overlay, faint hex/triangulated grid. Typography: a technical mono/geometric font (e.g. `Orbitron` or `Rajdhani` for headings, `IBM Plex Mono` for data). Motion is smooth and weighty, never bouncy. Panels slide in with a glowing border draw-on animation. Avoid cheesy: no comic-sans, no rainbow, no excessive blur. Reference the feel of the films' interfaces.

## Commands (create these in root package.json, use workspaces)
- `npm install` at root installs both.
- `npm run dev` — runs server (tsx watch) + web (vite) concurrently.
- `npm run build` — builds web (vite build) and typechecks server (tsc --noEmit).
- `npm start` — production: build web, serve static `web/dist` from the Express server on 9120, plus the WS.
Bind server to `0.0.0.0` so it's reachable over Tailscale.

## Hard rules
- Node ESM + TypeScript everywhere. No `any` where avoidable. Keep it typed and clean.
- NEVER hardcode secrets. Read `GEMINI_API_KEY` from `~/.hermes/.env` at runtime.
- Do NOT touch port 9119. Use 9120.
- `npm run build` MUST pass with zero errors before you consider the task done.
- Write a short root `README.md` with run instructions and the WS protocol.
- Keep dependencies reasonable; pin nothing exotic.

## Definition of done checklist (verify each, then write `.build/RESULT.md` summarizing)
- [ ] `npm install` succeeds
- [ ] `npm run build` passes (web build + server typecheck) with zero errors
- [ ] `npm start` boots, server logs "listening on 0.0.0.0:9120"
- [ ] Hitting `http://localhost:9120` serves the HUD
- [ ] WebSocket connects; a typed message streams a reply from the brain (claude-opus-4-8 via 127.0.0.1:3456)
- [ ] `GET /api/voice/token` returns an ephemeral token (or a clear error if Gemini key missing)
- [ ] At least the `ads_status` and `summary` panels render from a brain `panel` directive (you can trigger a demo by asking "show me ads status")
- [ ] README written
