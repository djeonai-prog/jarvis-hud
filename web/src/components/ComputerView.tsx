import { motion } from "framer-motion";
import type { ScreenFrame } from "../hooks/useJarvisSocket.js";

/** Live "what Tania sees" view — streams browser/desktop screenshots. */
export function ComputerView({ frame }: { frame: ScreenFrame }) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      className="rounded-sm border border-hud-cyan/40 bg-hud-panel/80 backdrop-blur-sm shadow-glow overflow-hidden"
    >
      <header className="flex items-center justify-between px-3 py-1.5 border-b border-hud-cyan/20">
        <div className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full bg-hud-cyan animate-pulse" />
          <h3 className="font-head tracking-widest text-[11px] text-hud-cyan glow-cyan uppercase">
            Computer View
          </h3>
        </div>
        <span className="font-mono text-[10px] uppercase tracking-widest text-hud-muted">
          {frame.source}
        </span>
      </header>
      <div className="relative bg-black">
        <img
          src={`data:image/jpeg;base64,${frame.image}`}
          alt={frame.label ?? "screen"}
          className="block w-full max-h-[360px] object-contain"
        />
        {/* LIVE badge */}
        <div className="absolute top-2 right-2 flex items-center gap-1 rounded-sm bg-black/60 px-1.5 py-0.5">
          <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
          <span className="font-mono text-[9px] text-red-400 tracking-widest">LIVE</span>
        </div>
        {/* scanline sweep over the live frame */}
        <div className="pointer-events-none absolute inset-0 hud-scanlines opacity-20" />
        {frame.label && (
          <div className="absolute bottom-0 left-0 right-0 px-3 py-1 bg-gradient-to-t from-black/80 to-transparent">
            <span className="font-mono text-[10px] text-hud-cyan/90">▸ {frame.label}</span>
          </div>
        )}
      </div>
    </motion.div>
  );
}
