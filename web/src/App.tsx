import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { Chat, ChatHistory } from "./components/Chat.js";
import { HudFrame } from "./components/HudFrame.js";
import { PanelCard } from "./components/PanelCard.js";
import { ActionLog } from "./components/ActionLog.js";
import { ComputerView } from "./components/ComputerView.js";
import { SysBar } from "./components/SysBar.js";
import { Icon } from "./components/icons.js";
import { TopBar } from "./components/desktop/TopBar.js";
import { SideRail } from "./components/desktop/SideRail.js";
import { Dock } from "./components/desktop/Dock.js";
import { StatusStrip } from "./components/desktop/StatusStrip.js";
import { CenterCluster } from "./components/desktop/CenterCluster.js";
import { TabView } from "./components/desktop/TabView.js";
import { MicPicker } from "./components/desktop/MicPicker.js";
import { NowPlayingWidget, WeatherWidget, Framed } from "./components/desktop/Widgets.js";
import { useJarvisSocket } from "./hooks/useJarvisSocket.js";
import { useVoice } from "./hooks/useVoice.js";
import { useWakeWord } from "./hooks/useWakeWord.js";
import { useClock, useNowPlaying, useSysInfo, useWeather } from "./hooks/useDesktopData.js";
import type { HudCommand, ReactorState } from "./types.js";

function chime() {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.25);
    osc.start();
    osc.stop(ctx.currentTime + 0.26);
    osc.onended = () => void ctx.close();
  } catch {
    /* audio not allowed yet */
  }
}

export default function App() {
  // HUD-control commands from Tania arrive over the socket; a ref lets the
  // (stable) socket callback reach the latest handler defined below.
  const hudHandlerRef = useRef<(c: HudCommand) => void>(() => {});
  const socket = useJarvisSocket({ onHud: (c) => hudHandlerRef.current(c) });
  const clock = useClock();
  const nowPlaying = useNowPlaying();
  const sysInfo = useSysInfo();
  const weather = useWeather();
  const [muted, setMuted] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  // Big centered Computer View, driven by Tania (hud.computer_view).
  const [bigView, setBigView] = useState(false);
  // Live (always-aware) conversation mode: after the wake word, Tania keeps
  // listening continuously — no re-trigger — until Standby or an idle timeout.
  const [liveMode, setLiveMode] = useState(false);

  const voice = useVoice({
    onUtterance: (text) => socket.send(text),
    onStateChange: (s) => {
      if (s === "listening") socket.setStatus("listening");
      else if (s === "off") socket.setStatus("idle");
    },
  });

  const voiceRef = useRef(voice);
  voiceRef.current = voice;
  const wakeRef = useRef<ReturnType<typeof useWakeWord> | null>(null);

  // Enter always-aware mode: free the mic from the wake word and run continuous
  // dictation. Exit: stop dictation; the effect below re-arms the wake word.
  const enterLive = useCallback(() => {
    setLiveMode(true);
    void wakeRef.current?.pause();
    void voiceRef.current.start({ singleTurn: false });
  }, []);
  const exitLive = useCallback(() => {
    setLiveMode(false);
    voiceRef.current.stop();
  }, []);

  const handleWake = useCallback(() => {
    chime();
    socket.stop(); // barge-in: cut off whatever Tania is currently saying
    enterLive(); // "Hey Tania" → stay aware continuously
  }, [socket, enterLive]);
  const wake = useWakeWord(handleWake);
  wakeRef.current = wake;

  useEffect(() => {
    if (voice.state === "off" && wake.state === "paused") void wake.resume();
  }, [voice.state, wake]);

  // Half-duplex: while Tania is speaking (server TTS), suspend listening so she
  // doesn't transcribe her own voice; resume the moment she's done.
  useEffect(() => {
    if (liveMode) voiceRef.current.hold(socket.status === "speaking");
  }, [liveMode, socket.status]);

  // Idle timeout — drop back to wake-word standby after 90s with no activity
  // (best practice: avoid capturing unrelated talk indefinitely).
  useEffect(() => {
    if (!liveMode) return;
    const t = setTimeout(() => exitLive(), 90_000);
    return () => clearTimeout(t);
  }, [liveMode, socket.messages.length, socket.status, exitLive]);

  // TTS is now server-side (Edge neural / macOS `say` — Tania speaks through the
  // Mac directly), driven by `message_done`. The reactor's "speaking" state
  // arrives via socket.status. No browser speechSynthesis (unreliable here).

  // ── Tab View (big translucent preview of an opened browser tab) ────────────
  const [tab, setTab] = useState<{ image: string; label?: string } | null>(null);
  const [tabMin, setTabMin] = useState(false);
  const tabTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabLabelRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    const s = socket.screen;
    if (!s) return;
    if (s.source === "browser") {
      if (s.label) tabLabelRef.current = s.label;
      setTab({ image: s.image, label: tabLabelRef.current });
      if (tabTimer.current) clearTimeout(tabTimer.current);
      // Auto-hide if the tab goes idle (no new frames) for a while.
      tabTimer.current = setTimeout(() => setTab(null), 9000);
    } else if (s.source === "desktop") {
      // Switched to desktop work → drop the tab view.
      setTab(null);
    }
  }, [socket.screen]);

  // Apply HUD-control commands issued by Tania. Reassigned each render so the
  // closure always sees current state/handlers (the socket callback is stable).
  hudHandlerRef.current = (c: HudCommand) => {
    switch (c.action) {
      case "computer_view":
        setBigView(c.mode === "big");
        break;
      case "mute":
        setMuted(c.on);
        socket.setMute(c.on);
        break;
      case "live":
        if (c.on) enterLive();
        else exitLive();
        break;
      case "wake":
        if (c.on) void wake.start();
        else void wake.stop();
        break;
      case "history":
        setHistoryOpen(c.open);
        break;
      case "close_panels":
        socket.panels.forEach((p) => socket.closePanel(p.id));
        break;
      case "clear":
        socket.panels.forEach((p) => socket.closePanel(p.id));
        setBigView(false);
        setTab(null);
        break;
    }
  };

  const handleSend = useCallback(
    (text: string) => {
      // New command = context switch: clear any open tab view. (The server
      // barges in on Tania's speech when the new turn arrives.)
      setTab(null);
      setTabMin(false);
      tabLabelRef.current = undefined;
      socket.send(text);
    },
    [socket],
  );

  const reactorState: ReactorState =
    voice.state === "listening" ? "listening" : socket.status;

  const aware =
    wake.state === "armed" || wake.state === "paused" || wake.state === "loading";
  const busy = socket.status === "thinking" || socket.status === "acting";

  const toggleAware = useCallback(() => {
    if (aware) void wake.stop();
    else void wake.start();
  }, [aware, wake]);

  // Manual enter/exit of always-aware mode (also reachable via the wake word).
  const toggleLive = useCallback(() => {
    if (liveMode) exitLive();
    else enterLive();
  }, [liveMode, enterLive, exitLive]);

  const toggleMute = useCallback(() => {
    setMuted((m) => {
      const next = !m;
      socket.setMute(next); // server stops/skips `say` when muted
      return next;
    });
  }, [socket]);

  // Re-open the mic on the newly chosen device.
  const handleMicChange = useCallback(() => {
    if (liveMode) {
      exitLive();
      enterLive();
      return;
    }
    voice.stop();
    if (aware) {
      wake.stop();
      void wake.start();
    }
  }, [voice, wake, aware, liveMode, enterLive, exitLive]);

  useEffect(() => {
    document.title =
      socket.status === "idle" ? "TANIA · JARVIS HUD" : `TANIA · ${socket.status}`;
  }, [socket.status]);

  const rightActive = socket.screen || socket.actions.length > 0 || socket.panels.length > 0;
  const showTab = tab && !tabMin;
  // The big centered viewer shows either Tania's forced Computer View (bigView)
  // or an auto-surfaced browser tab. bigView takes priority.
  const bigScreen =
    bigView && socket.screen
      ? {
          image: socket.screen.image,
          label: "Computer View",
          onMin: () => setBigView(false),
        }
      : showTab && tab
        ? { image: tab.image, label: tab.label, onMin: () => setTabMin(true) }
        : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-hud-bg text-hud-text">
      {/* Backdrop */}
      <div className="absolute inset-0 hud-grid" />
      <div className="absolute inset-0 hud-scanlines opacity-40" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="hud-scanline absolute inset-x-0 animate-scan" />
      </div>
      <HudFrame />

      {/* Close button (frameless window has no title bar) */}
      <button
        onClick={() => window.close()}
        title="Close Tania"
        className="absolute top-3 right-3 z-50 flex h-7 w-7 items-center justify-center rounded-full border border-hud-muted/40 bg-black/50 text-hud-muted transition-all hover:border-red-500/70 hover:bg-red-500/20 hover:text-red-400 pointer-events-auto"
      >
        <Icon.close size={14} />
      </button>

      {/* ── Desktop grid: top / body / bottom ─────────────────────────────── */}
      <div className="relative z-30 grid h-full grid-rows-[auto_1fr_auto]">
        <TopBar info={sysInfo} connected={socket.connected} clock={clock} onCommand={handleSend} />

        {/* Body: rail | chat | center | right */}
        <div className="relative grid min-h-0 grid-cols-[auto_auto_1fr_auto]">
          {/* App rail */}
          <div className="flex items-center pl-3 z-30">
            <SideRail onLaunch={handleSend} />
          </div>

          {/* Chat column — transparent floating bubbles, no panel */}
          <div className="pointer-events-none relative z-30 flex w-[340px] max-w-[36vw] flex-col justify-end gap-3 py-4 pl-3 min-h-0">
            <Chat
              messages={socket.messages}
              status={socket.status}
              voiceState={voice.state}
              connected={socket.connected}
              onSend={handleSend}
              onToggleVoice={toggleLive}
              onOpenHistory={() => setHistoryOpen(true)}
            />
            {weather && (
              <div className="pointer-events-auto">
                <WeatherWidget wx={weather} />
              </div>
            )}
          </div>

          {/* Center: reactor + controls + dock */}
          <div className="relative flex flex-col items-center justify-between py-2 min-w-0">
            {/* Controls */}
            <div className="z-40 flex items-center gap-3 pointer-events-auto">
              <button
                onClick={toggleAware}
                title={aware ? "Wake word ON — say “Jarvis”" : "Enable wake word"}
                className={`flex items-center gap-2 rounded-full border px-3 py-1 font-head tracking-widest text-[10px] uppercase transition-all ${
                  aware
                    ? "border-hud-cyan bg-hud-cyan/10 text-hud-cyan shadow-glow"
                    : "border-hud-muted/40 text-hud-muted hover:text-hud-cyan"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    wake.state === "armed"
                      ? "bg-hud-cyan animate-pulse"
                      : aware
                        ? "bg-hud-amber"
                        : "bg-hud-muted"
                  }`}
                />
                {wake.state === "loading" ? "ARMING…" : aware ? `AWARE · “${wake.keyword}”` : "AWARE OFF"}
              </button>
              <button
                onClick={toggleLive}
                title={
                  liveMode
                    ? "Tania is always listening — click for Standby"
                    : "Go live — Tania listens continuously"
                }
                className={`flex items-center gap-2 rounded-full border px-3 py-1 font-head tracking-widest text-[10px] uppercase transition-all ${
                  liveMode
                    ? "border-hud-amber bg-hud-amber/15 text-hud-amber shadow-glowamber animate-pulse"
                    : "border-hud-muted/40 text-hud-muted hover:text-hud-cyan"
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    liveMode ? "bg-hud-amber" : "bg-hud-muted"
                  }`}
                />
                {liveMode ? "LIVE" : "STANDBY"}
              </button>
              <button
                onClick={toggleMute}
                title={muted ? "Voice muted" : "Tania speaks"}
                className={`flex h-7 w-7 items-center justify-center rounded-full border transition-all ${
                  muted ? "border-hud-muted/40 text-hud-muted" : "border-hud-cyan/50 text-hud-cyan hover:bg-hud-cyan/10"
                }`}
              >
                {muted ? <Icon.speakerOff size={14} /> : <Icon.speaker size={14} />}
              </button>
              <MicPicker onChange={handleMicChange} />
              {busy && (
                <button
                  onClick={socket.stop}
                  className="flex items-center gap-1.5 rounded-full border border-hud-amber bg-hud-amber/15 px-3 py-1 font-head tracking-widest text-[10px] uppercase text-hud-amber shadow-glowamber hover:bg-hud-amber/25 animate-pulse"
                >
                  <Icon.stop size={12} /> STOP
                </button>
              )}
            </div>

            {/* Reactor cluster */}
            <CenterCluster state={reactorState} stat={socket.sysstat} clock={clock} />

            {/* Dock */}
            <div className="z-30">
              <Dock onCommand={handleSend} disabled={busy} />
            </div>
          </div>

          {/* Right column */}
          <div className="z-30 w-[min(32vw,360px)] overflow-y-auto hud-scroll py-4 pr-3 pointer-events-auto">
            <div className="flex flex-col gap-3">
              <NowPlayingWidget np={nowPlaying} />
              {socket.screen && <ComputerView frame={socket.screen} />}
              <ActionLog actions={socket.actions} />
              {tabMin && tab && (
                <button
                  onClick={() => setTabMin(false)}
                  className="flex items-center justify-between rounded-sm border border-hud-cyan/40 bg-hud-panel/60 px-3 py-2 font-head tracking-widest text-[10px] text-hud-cyan hover:bg-hud-cyan/10"
                >
                  <span className="flex items-center gap-2"><Icon.expand size={13} /> RESTORE TAB VIEW</span>
                </button>
              )}
              {sysInfo && !rightActive && (
                <Framed title="System">
                  <div className="grid grid-cols-2 gap-y-1 font-mono text-[11px] text-hud-muted">
                    <span>Host</span>
                    <span className="text-right text-hud-text">{sysInfo.host}</span>
                    <span>OS</span>
                    <span className="text-right text-hud-text">{sysInfo.os}</span>
                    <span>Uptime</span>
                    <span className="text-right text-hud-text">{sysInfo.uptime}</span>
                    <span>Trash</span>
                    <span className="text-right text-hud-text">{sysInfo.trash} items</span>
                  </div>
                </Framed>
              )}
              <AnimatePresence>
                {socket.panels.map((p) => (
                  <div key={p.id} className="w-full">
                    <PanelCard panel={p} onClose={socket.closePanel} />
                  </div>
                ))}
              </AnimatePresence>
            </div>
          </div>
        </div>

        {/* Bottom status strip */}
        <StatusStrip clock={clock} info={sysInfo} onCommand={handleSend}>
          <SysBar stat={socket.sysstat} history={socket.history} />
        </StatusStrip>
      </div>

      {/* Big centered viewer — Computer View (Tania-driven) or an opened tab */}
      <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
        <AnimatePresence>
          {bigScreen && (
            <TabView
              image={bigScreen.image}
              label={bigScreen.label}
              onMinimize={bigScreen.onMin}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Full conversation history (opened from the chat button) */}
      <ChatHistory
        open={historyOpen}
        messages={socket.messages}
        onClose={() => setHistoryOpen(false)}
      />

      {/* Error toast */}
      <AnimatePresence>
        {(socket.error || voice.error) && (
          <div className="absolute top-24 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
            <div className="rounded-sm border border-hud-amber/60 bg-black/85 px-4 py-2 text-xs text-hud-amber font-mono shadow-glowamber">
              ⚠ {socket.error ?? voice.error}
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Grain + vignette */}
      <div className="pointer-events-none absolute inset-0 hud-grain opacity-[0.08] z-10" />
      <div className="pointer-events-none absolute inset-0 hud-vignette z-10" />
    </div>
  );
}
