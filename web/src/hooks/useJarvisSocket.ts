import { useCallback, useEffect, useRef, useState } from "react";
import type {
  ActionEvent,
  ChatMessage,
  HudCommand,
  Panel,
  ReactorState,
  ScreenSource,
  ServerMessage,
  SysStat,
} from "../types.js";

export interface ScreenFrame {
  source: ScreenSource;
  image: string;
  label?: string;
}

function wsUrl(): string {
  const proto = location.protocol === "https:" ? "wss" : "ws";
  return `${proto}://${location.host}/ws`;
}

let idSeq = 0;
const nextId = () => `m${Date.now()}_${idSeq++}`;

export interface JarvisSocket {
  connected: boolean;
  status: ReactorState;
  messages: ChatMessage[];
  panels: Panel[];
  actions: ActionEvent[];
  screen: ScreenFrame | null;
  sysstat: SysStat | null;
  /** Recent CPU/RAM/net history for sparklines. */
  history: { cpu: number[]; net: number[] };
  error: string | null;
  send: (text: string) => void;
  stop: () => void;
  setMute: (muted: boolean) => void;
  closePanel: (id: string) => void;
  setStatus: (s: ReactorState) => void;
  /** Text of the most recently completed Tania reply (for TTS). */
  lastReply: string | null;
}

export function useJarvisSocket(
  opts: { onHud?: (command: HudCommand) => void } = {},
): JarvisSocket {
  const onHudRef = useRef(opts.onHud);
  onHudRef.current = opts.onHud;

  const [connected, setConnected] = useState(false);
  const [status, setStatusState] = useState<ReactorState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [panels, setPanels] = useState<Panel[]>([]);
  const [actions, setActions] = useState<ActionEvent[]>([]);
  const [screen, setScreen] = useState<ScreenFrame | null>(null);
  const [sysstat, setSysstat] = useState<SysStat | null>(null);
  const [history, setHistory] = useState<{ cpu: number[]; net: number[] }>({
    cpu: [],
    net: [],
  });
  const [lastReply, setLastReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamingIdRef = useRef<string | null>(null);
  const reconnectRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shouldRun = useRef(true);

  const connect = useCallback(() => {
    if (!shouldRun.current) return;
    const ws = new WebSocket(wsUrl());
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setError(null);
    };

    ws.onclose = () => {
      setConnected(false);
      setStatusState("idle");
      if (shouldRun.current) {
        reconnectRef.current = setTimeout(connect, 1500);
      }
    };

    ws.onerror = () => {
      ws.close();
    };

    ws.onmessage = (ev) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data) as ServerMessage;
      } catch {
        return;
      }
      handle(msg);
    };
  }, []);

  const handle = useCallback((msg: ServerMessage) => {
    switch (msg.type) {
      case "status":
        setStatusState(msg.state);
        break;
      case "token": {
        setMessages((prev) => {
          const id = streamingIdRef.current;
          if (id) {
            return prev.map((m) =>
              m.id === id ? { ...m, text: m.text + msg.text } : m,
            );
          }
          const newId = nextId();
          streamingIdRef.current = newId;
          return [
            ...prev,
            { id: newId, role: "tania", text: msg.text, streaming: true },
          ];
        });
        break;
      }
      case "message_done": {
        const id = streamingIdRef.current;
        if (id) {
          setMessages((prev) => {
            const done = prev.map((m) =>
              m.id === id ? { ...m, streaming: false } : m,
            );
            const final = done.find((m) => m.id === id);
            if (final?.text.trim()) setLastReply(final.text.trim());
            return done;
          });
        }
        streamingIdRef.current = null;
        break;
      }
      case "panel":
        setPanels((prev) => [...prev.filter((p) => p.id !== msg.panel.id), msg.panel]);
        break;
      case "panel_close":
        setPanels((prev) => prev.filter((p) => p.id !== msg.id));
        break;
      case "action":
        setActions((prev) => [...prev, msg.action].slice(-40));
        break;
      case "action_update":
        setActions((prev) =>
          prev.map((a) =>
            a.id === msg.id ? { ...a, status: msg.status, detail: msg.detail } : a,
          ),
        );
        break;
      case "screen":
        setScreen({ source: msg.source, image: msg.image, label: msg.label });
        break;
      case "sysstat":
        setSysstat(msg.stat);
        setHistory((prev) => ({
          cpu: [...prev.cpu, msg.stat.cpu].slice(-40),
          net: [...prev.net, msg.stat.netDown + msg.stat.netUp].slice(-40),
        }));
        break;
      case "hud":
        onHudRef.current?.(msg.command);
        break;
      case "error":
        setError(msg.message);
        break;
    }
  }, []);

  useEffect(() => {
    shouldRun.current = true;
    connect();
    return () => {
      shouldRun.current = false;
      if (reconnectRef.current) clearTimeout(reconnectRef.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setError("Link to Tania is down — reconnecting…");
      return;
    }
    setMessages((prev) => [
      ...prev,
      { id: nextId(), role: "user", text: trimmed },
    ]);
    // Fresh action log + computer view for each new command.
    setActions([]);
    setScreen(null);
    setError(null);
    ws.send(JSON.stringify({ type: "chat", text: trimmed }));
  }, []);

  const stop = useCallback(() => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "stop" }));
    }
  }, []);

  // Toggle Tania's server-side voice (macOS `say`). Sent over the socket so the
  // server knows whether to speak finished replies.
  const setMute = useCallback((muted: boolean) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: "mute", muted }));
    }
  }, []);

  const closePanel = useCallback((id: string) => {
    setPanels((prev) => prev.filter((p) => p.id !== id));
  }, []);

  return {
    connected,
    status,
    messages,
    panels,
    actions,
    screen,
    sysstat,
    history,
    error,
    send,
    stop,
    setMute,
    closePanel,
    setStatus: setStatusState,
    lastReply,
  };
}
