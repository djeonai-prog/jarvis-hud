import { motion } from "framer-motion";
import { Icon } from "../icons.js";

/**
 * Large, translucent "tab view" that pops up when Tania opens a page in the
 * browser. Distinct from the small Computer View monitor: this is the focal,
 * glassy preview of the live tab. Auto-hides on context switch (managed by the
 * parent); can be minimized manually.
 */
export function TabView({
  image,
  label,
  onMinimize,
}: {
  image: string;
  label?: string;
  onMinimize: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.82, filter: "blur(12px)" }}
      animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
      exit={{ opacity: 0, scale: 0.9, filter: "blur(10px)", transition: { duration: 0.25 } }}
      transition={{ type: "spring", stiffness: 200, damping: 24 }}
      className="pointer-events-auto w-[62vw] max-w-[1100px]"
    >
      <div className="relative rounded-md border border-hud-cyan/50 bg-hud-panel/55 backdrop-blur-md shadow-[0_0_60px_rgba(25,210,255,0.25)] overflow-hidden">
        {/* corner brackets */}
        <span className="pointer-events-none absolute top-0 left-0 h-5 w-5 border-t-2 border-l-2 border-hud-cyan/70" />
        <span className="pointer-events-none absolute top-0 right-0 h-5 w-5 border-t-2 border-r-2 border-hud-cyan/70" />
        <span className="pointer-events-none absolute bottom-0 left-0 h-5 w-5 border-b-2 border-l-2 border-hud-cyan/70" />
        <span className="pointer-events-none absolute bottom-0 right-0 h-5 w-5 border-b-2 border-r-2 border-hud-cyan/70" />
        <div className="absolute top-0 left-0 h-[2px] w-full bg-gradient-to-r from-transparent via-hud-cyan to-transparent border-draw" />

        <header className="flex items-center justify-between px-4 py-2 border-b border-hud-cyan/25 bg-black/30">
          <div className="flex items-center gap-2 min-w-0">
            <span className="flex items-center gap-1 rounded-sm bg-black/50 px-1.5 py-0.5">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
              <span className="font-mono text-[9px] text-red-400 tracking-widest">LIVE</span>
            </span>
            <h3 className="font-head tracking-[0.2em] text-sm text-hud-cyan glow-cyan uppercase">
              Tab View
            </h3>
            {label && (
              <span className="font-mono text-[11px] text-hud-muted truncate hidden sm:inline">
                — {label}
              </span>
            )}
          </div>
          <button
            onClick={onMinimize}
            title="Minimize tab view"
            className="flex h-6 w-6 items-center justify-center rounded-sm border border-hud-cyan/40 text-hud-cyan hover:bg-hud-cyan/15 transition-colors"
          >
            <Icon.minimize size={14} />
          </button>
        </header>

        <div className="relative bg-black/60">
          <img
            src={`data:image/jpeg;base64,${image}`}
            alt={label ?? "tab"}
            className="block w-full max-h-[64vh] object-contain"
          />
          <div className="pointer-events-none absolute inset-0 hud-scanlines opacity-15" />
        </div>
      </div>
    </motion.div>
  );
}
