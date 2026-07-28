import type { ClockData, SysInfo } from "../../hooks/useDesktopData.js";

const MENU = [
  "GENERAL",
  "BROWSER",
  "DESKTOP",
  "MEDIA",
  "SYSTEM",
  "FILES",
  "NETWORK",
  "CUSTOM",
];

const MENU_CMD: Record<string, string> = {
  BROWSER: "Open a new browser tab",
  DESKTOP: "Take a screenshot of my screen",
  MEDIA: "Open Spotify",
  SYSTEM: "Give me a quick system status: cpu, ram and disk",
  FILES: "Open Finder",
  NETWORK: "What's my current internet status?",
};

export function TopBar({
  info,
  connected,
  clock,
  onCommand,
}: {
  info: SysInfo | null;
  connected: boolean;
  clock: ClockData;
  onCommand: (text: string) => void;
}) {
  return (
    <div className="relative z-40 flex items-start justify-between px-5 pt-3 pointer-events-auto">
      {/* Brand */}
      <div className="font-mono text-[10px] leading-tight text-hud-cyan/80">
        <div className="font-head tracking-[0.3em] text-hud-cyan glow-cyan text-sm">
          TANIA <span className="text-hud-muted">@ {info?.host ?? "MASTER-PC"}</span>
        </div>
        <div className="text-hud-muted">{info?.os ?? "macOS"} · HERMES CORE</div>
        <div className={connected ? "text-hud-cyan" : "text-hud-amber"}>
          SHIELD LINK {connected ? "ONLINE" : "RECONNECTING"} · UP {info?.uptime ?? "—"}
        </div>
      </div>

      {/* Center menu */}
      <nav className="hidden md:flex items-center gap-1 pt-1">
        {MENU.map((m) => (
          <button
            key={m}
            onClick={() => MENU_CMD[m] && onCommand(MENU_CMD[m])}
            className="px-2.5 py-1 font-head tracking-widest text-[11px] text-hud-muted hover:text-hud-cyan border-b border-transparent hover:border-hud-cyan/60 transition-colors"
          >
            {m}
          </button>
        ))}
      </nav>

      {/* Date block */}
      <div className="flex items-start gap-3">
        <div className="text-right font-head leading-none pt-1">
          <div className="text-hud-cyan/80 tracking-widest text-[11px]">{clock.day}</div>
          <div className="text-hud-muted tracking-[0.3em] text-[10px]">{clock.month}</div>
          <div className="font-mono text-hud-cyan text-sm mt-1">{clock.time}</div>
        </div>
        <div className="font-display text-5xl leading-none text-hud-cyan glow-cyan">
          {clock.dateNum}
        </div>
      </div>
    </div>
  );
}
