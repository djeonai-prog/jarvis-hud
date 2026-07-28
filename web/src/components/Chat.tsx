import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { ChatMessage, ReactorState } from "../types.js";
import type { VoiceState } from "../hooks/useVoice.js";
import { Icon } from "./icons.js";

const HIDE_AFTER = 8000; // ms of quiet before the floating bubbles fade away
const RECENT = 5; // how many latest bubbles to float

/** A single transparent chat bubble — no box, just a soft glowing blob. */
function Bubble({ m }: { m: ChatMessage }) {
  const isUser = m.role === "user";
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 14, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.98 }}
      transition={{ duration: 0.25, ease: "easeOut" }}
      className={`flex ${isUser ? "justify-end" : "justify-start"}`}
    >
      <div
        className={`max-w-[88%] rounded-2xl px-3.5 py-2 backdrop-blur-md ${
          isUser
            ? "bg-hud-amber/10 text-hud-amber drop-shadow-[0_0_8px_rgba(255,176,46,0.25)]"
            : "bg-hud-cyan/10 text-hud-text drop-shadow-[0_0_10px_rgba(25,210,255,0.3)]"
        }`}
      >
        <div
          className={`mb-0.5 font-head text-[9px] uppercase tracking-widest opacity-50 ${
            isUser ? "text-right" : ""
          }`}
        >
          {isUser ? "Djeon" : "Tania"}
        </div>
        <div className="whitespace-pre-wrap text-sm leading-relaxed">
          {m.text}
          {m.streaming && (
            <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-hud-cyan align-middle" />
          )}
        </div>
      </div>
    </motion.div>
  );
}

/**
 * Floating, transparent chat. Bubbles pop up as you speak and Tania replies,
 * then fade after a few seconds of quiet — no panel, no box. Full history lives
 * behind a button (ChatHistory overlay).
 */
export function Chat({
  messages,
  voiceState,
  connected,
  onSend,
  onToggleVoice,
  onActivity,
  onOpenHistory,
}: {
  messages: ChatMessage[];
  status: ReactorState;
  voiceState: VoiceState;
  connected: boolean;
  onSend: (text: string) => void;
  onToggleVoice: () => void;
  onActivity?: () => void;
  onOpenHistory: () => void;
}) {
  const [draft, setDraft] = useState("");
  const [shown, setShown] = useState(true);
  const hovering = useRef(false);
  const lastChange = useRef(Date.now());

  // Any new/updated message re-shows the bubbles and restarts the fade timer.
  useEffect(() => {
    lastChange.current = Date.now();
    setShown(true);
  }, [messages]);

  useEffect(() => {
    const t = setInterval(() => {
      if (hovering.current) return;
      if (Date.now() - lastChange.current > HIDE_AFTER) setShown(false);
    }, 1000);
    return () => clearInterval(t);
  }, []);

  const submit = () => {
    if (!draft.trim()) return;
    onSend(draft);
    setDraft("");
  };

  const voiceOn = voiceState !== "off";
  const recent = messages.slice(-RECENT);

  return (
    <div
      className="flex h-full w-full flex-col justify-end gap-2 pointer-events-none"
      onMouseEnter={() => {
        hovering.current = true;
        setShown(true);
      }}
      onMouseLeave={() => {
        hovering.current = false;
        lastChange.current = Date.now();
      }}
    >
      {/* Floating bubble stack (bottom-aligned) */}
      <div className="flex flex-col justify-end gap-2 overflow-hidden">
        <AnimatePresence initial={false}>
          {shown &&
            recent.map((m) => (
              <div key={m.id} className="pointer-events-auto">
                <Bubble m={m} />
              </div>
            ))}
        </AnimatePresence>
      </div>

      {/* Borderless input row: history · mic · transparent field */}
      <div className="pointer-events-auto flex items-center gap-2">
        <button
          onClick={onOpenHistory}
          title="Show full history"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-hud-muted transition-colors hover:text-hud-cyan"
        >
          <Icon.chat size={15} />
        </button>
        <button
          onClick={onToggleVoice}
          title="Toggle voice"
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all ${
            voiceOn
              ? "text-hud-amber drop-shadow-[0_0_8px_rgba(255,176,46,0.5)] animate-pulse"
              : "text-hud-cyan/70 hover:text-hud-cyan"
          }`}
        >
          {voiceState === "connecting" ? "…" : voiceOn ? "■" : "🎤"}
        </button>
        <input
          value={draft}
          onFocus={onActivity}
          onChange={(e) => {
            setDraft(e.target.value);
            onActivity?.();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder={connected ? "Speak to Tania…" : "Reconnecting…"}
          className="flex-1 border-b border-hud-cyan/20 bg-transparent px-1 py-1.5 font-mono text-sm text-hud-text placeholder:text-hud-muted/50 outline-none focus:border-hud-cyan/50"
        />
      </div>
    </div>
  );
}

/** Full conversation history as a transparent overlay, opened on demand. */
export function ChatHistory({
  open,
  messages,
  onClose,
}: {
  open: boolean;
  messages: ChatMessage[];
  onClose: () => void;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open)
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [open, messages]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.97, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 10 }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80vh] w-[min(560px,92vw)] flex-col"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="font-head text-xs uppercase tracking-widest text-hud-cyan">
                Conversation history
              </span>
              <button
                onClick={onClose}
                className="flex h-7 w-7 items-center justify-center rounded-full text-hud-muted hover:text-hud-cyan"
              >
                ✕
              </button>
            </div>
            <div
              ref={scrollRef}
              className="hud-scroll flex flex-col gap-2 overflow-y-auto pr-1"
            >
              {messages.length === 0 ? (
                <div className="py-10 text-center font-mono text-xs text-hud-muted">
                  No messages yet.
                </div>
              ) : (
                messages.map((m) => <Bubble key={m.id} m={m} />)
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
