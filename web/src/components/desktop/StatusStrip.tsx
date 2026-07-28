import type { ReactNode } from "react";
import { Icon } from "../icons.js";
import type { ClockData, SysInfo } from "../../hooks/useDesktopData.js";

export function StatusStrip({
  clock,
  info,
  onCommand,
  children,
}: {
  clock: ClockData;
  info: SysInfo | null;
  onCommand: (text: string) => void;
  children?: ReactNode; // telemetry (SysBar)
}) {
  return (
    <div className="flex items-center justify-between gap-4 border-t border-hud-cyan/15 bg-black/50 px-5 py-1.5 backdrop-blur-sm pointer-events-auto">
      {/* Left: safe system controls */}
      <div className="flex items-center gap-4 font-head tracking-widest text-[10px]">
        <button
          onClick={() => onCommand("Lock my screen")}
          className="flex items-center gap-1.5 text-hud-muted hover:text-hud-cyan transition-colors"
        >
          <Icon.lock size={13} /> LOCK
        </button>
        <button
          onClick={() => onCommand("Open System Settings")}
          className="flex items-center gap-1.5 text-hud-muted hover:text-hud-cyan transition-colors"
        >
          <Icon.gear size={13} /> SETTINGS
        </button>
        <span className="text-hud-cyan/40">
          TRASH <span className="text-hud-cyan">{info?.trash ?? 0}</span>
        </span>
      </div>

      {/* Center: live telemetry */}
      <div className="flex-1 flex justify-center">{children}</div>

      {/* Right: clock + identity */}
      <div className="flex items-center gap-4 font-mono text-[10px] text-hud-muted">
        <span className="text-hud-cyan/70">{clock.place}</span>
        <span className="font-display text-base text-hud-cyan glow-cyan tracking-widest">
          {clock.time}
        </span>
        <span className="hidden lg:inline">
          {info?.host ?? "MASTER-PC"} · {info?.os ?? "macOS"}
        </span>
      </div>
    </div>
  );
}
