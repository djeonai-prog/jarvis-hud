# JARVIS HUD — Tania (Hermes) Control Interface

A cinematic Iron Man / Stark style web command center for **Tania**, Djeon's
witty bilingual (Indonesian/English) AI assistant. Animated arc-reactor core,
rotating rings, streamed chat from a local Claude brain, Gemini Live voice, and
dynamic HUD panels.

## Stack

- **server/** — Node + TypeScript, Express + `ws` on port **9120**.
  - Streams chat from the local brain proxy at `http://127.0.0.1:3456/v1`
    (model `claude-opus-4-8`). Tries Anthropic `/v1/messages`, falls back to
    OpenAI `/v1/chat/completions`.
  - `GET /api/voice/token` mints an ephemeral **Gemini Live** token
    (`GEMINI_API_KEY` is read from `~/.hermes/.env` — never copied into the repo).
  - Panel system with mock data (`server/src/panels/`).
- **web/** — Vite + React + TypeScript, `@react-three/fiber` + `drei` reactor,
  `framer-motion` panels, `tailwindcss`.

## Run

```bash
npm install            # installs both workspaces
npm run dev            # server (tsx watch) + web (vite) together
# open http://localhost:5173  (dev, proxies /api + /ws to :9120)

# production-style (single server serves the built HUD + WS on 9120):
npm run build          # vite build + server typecheck
npm start              # builds web, serves web/dist on 0.0.0.0:9120
# open http://localhost:9120
```

The server binds `0.0.0.0`, so it's reachable from another device on the
LAN / Tailscale at `http://<host>:9120`.

### Demo the panels

Type **“show me ads status”** (or “show summary”, “show a chart”, “open a
browser”, “show a metric”). The brain can also trigger panels itself by emitting
` ```panel ` directives — see `server/src/brain/README.md`.

## WebSocket protocol (`/ws`)

JSON messages, `{ "type": ..., ... }`.

**client → server**
- `{type:"chat", text}`
- `{type:"voice_transcript", text}`

**server → client**
- `{type:"token", text}` — streamed assistant text
- `{type:"message_done"}`
- `{type:"panel", panel:{id,kind,title,data}}`
- `{type:"panel_close", id}`
- `{type:"status", state:"idle"|"thinking"|"listening"|"speaking"}`
- `{type:"error", message}`

The reactor core reflects `status`: idle = slow pulse, thinking = fast spin,
listening = ripple (amber), speaking = waveform pulse.

## Panel directive format

To surface a panel, Tania appends a fenced block to her reply:

\`\`\`panel
{"kind":"ads_status","title":"Meta Ads — Today","data":{ ... }}
\`\`\`

Kinds: `ads_status`, `summary`, `chart`, `browser`, `metric`. The server parses
these out of the stream, strips them from the visible text, hydrates them with
mock data where fields are missing, and emits `panel` messages. See
`server/src/panels/README.md`.

## v2 — GUI control, unified voice, wake word

Tania can now **act on the computer**, not just chat:

- **GUI actions.** Tania drives a real browser (Playwright, system Chrome) and
  the macOS desktop (cliclick + AppleScript + screencapture). She acts by
  emitting ` ```action ` blocks the server executes, looping until the task is
  done. Live screenshots stream into the **Computer View** panel and every step
  shows in the **Action Stream**. Auto-run is on — hit **■ STOP** to abort.
  - Browser: `goto`, `click`, `type`, `press`, `scroll`, `read`, `back`.
  - Desktop: `open_app`, `click(x,y)`, `type`, `key(combo)`, `screenshot`.
- **Voice → Claude.** The mic streams to Gemini Live purely as speech-to-text;
  the transcript drives the same Claude brain as typing, and Tania speaks her
  reply back via the browser's TTS.
- **Always-aware wake word.** Say **“Jarvis”** (Picovoice Porcupine, on-device)
  to arm the mic hands-free, like “Hey Google”. Toggle with the **AWARE** chip.

### One-time setup for the new powers

```bash
brew install cliclick                      # desktop click/type
# Grant the terminal running the server BOTH:
#   System Settings → Privacy & Security → Accessibility   (control clicks)
#   System Settings → Privacy & Security → Screen Recording (screenshots)
```

For the wake word, get a free key at console.picovoice.ai and add to
`~/.hermes/.env`:

```
PICOVOICE_ACCESS_KEY=xxxxxxxx
```

The Porcupine acoustic model is served from `web/public/porcupine_params.pv`.

## Environment

Secrets are read at runtime from `~/.hermes/.env` (via dotenv):

- `GEMINI_API_KEY` — required for `/api/voice/token` (speech-to-text).
- `PICOVOICE_ACCESS_KEY` — enables the “Jarvis” wake word (optional).

Optional overrides: `JARVIS_PORT` (default 9120), `JARVIS_HOST` (`0.0.0.0`),
`JARVIS_USER` / `JARVIS_PASS` (Basic-Auth gate), `BRAIN_BASE_URL`,
`BRAIN_MODEL`, `GEMINI_LIVE_MODEL`, `TANIA_WAKE_KEYWORD` (default `Jarvis`),
`TANIA_CHROME_PROFILE` (reuse a logged-in Chrome profile, e.g. `Profile 7` —
requires Chrome closed; default is an isolated `~/.hermes/chrome-tania`),
`TANIA_MAX_STEPS` (agent step cap, default 8).

> Port **9119 is reserved by another app — this project uses 9120.**
