import { AnimatePresence, motion } from "framer-motion";
import type { ActionEvent } from "../types.js";

const ICON: Record<ActionEvent["status"], string> = {
  running: "◌",
  done: "✓",
  error: "✕",
};

const COLOR: Record<ActionEvent["status"], string> = {
  running: "text-hud-cyan",
  done: "text-hud-cyan/70",
  error: "text-hud-amber",
};

/** Live feed of the GUI actions Tania is taking. */
export function ActionLog({ actions }: { actions: ActionEvent[] }) {
  if (actions.length === 0) return null;
  return (
    <div className="rounded-sm border border-hud-cyan/30 bg-hud-panel/70 backdrop-blur-sm shadow-glow">
      <header className="flex items-center gap-2 px-3 py-1.5 border-b border-hud-cyan/20">
        <span className="h-1.5 w-1.5 rounded-full bg-hud-cyan animate-pulse" />
        <h3 className="font-head tracking-widest text-[11px] text-hud-cyan glow-cyan uppercase">
          Action Stream
        </h3>
      </header>
      <div className="hud-scroll max-h-[200px] overflow-y-auto p-2 space-y-1">
        <AnimatePresence initial={false}>
          {actions.map((a) => (
            <motion.div
              key={a.id}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              className="flex items-start gap-2 font-mono text-[11px] leading-snug"
            >
              <span
                className={`${COLOR[a.status]} ${
                  a.status === "running" ? "animate-spin-slow" : ""
                }`}
              >
                {ICON[a.status]}
              </span>
              <div className="min-w-0 flex-1">
                <span className="text-hud-text">{a.label}</span>
                {a.detail && a.status !== "running" && (
                  <span className="block text-hud-muted/70 truncate">{a.detail}</span>
                )}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
