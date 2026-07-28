import { Icon, type IconName } from "../icons.js";

interface App {
  label: string;
  icon: IconName;
  app: string;
}

const APPS: App[] = [
  { label: "CHROME", icon: "globe", app: "Google Chrome" },
  { label: "SAFARI", icon: "compass", app: "Safari" },
  { label: "SPOTIFY", icon: "music", app: "Spotify" },
  { label: "FINDER", icon: "folder", app: "Finder" },
  { label: "NOTES", icon: "note", app: "Notes" },
  { label: "MAIL", icon: "mail", app: "Mail" },
  { label: "MESSAGES", icon: "chat", app: "Messages" },
  { label: "TERMINAL", icon: "terminal", app: "Terminal" },
];

export function SideRail({ onLaunch }: { onLaunch: (app: string) => void }) {
  return (
    <div className="flex items-center gap-3 pointer-events-auto">
      <div className="font-head tracking-[0.4em] text-[9px] text-hud-muted/70 [writing-mode:vertical-rl] rotate-180">
        APP&nbsp;LAUNCHER
      </div>
      <div className="flex flex-col gap-2.5">
        {APPS.map((a) => {
          const Glyph = Icon[a.icon];
          return (
            <button
              key={a.label}
              onClick={() => onLaunch(`Open ${a.app}`)}
              title={`Open ${a.app}`}
              className="group flex items-center gap-2"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full border border-hud-cyan/40 bg-black/40 text-hud-cyan shadow-glow transition-all group-hover:border-hud-cyan group-hover:bg-hud-cyan/15 group-hover:scale-110">
                <Glyph size={16} />
              </span>
              <span className="font-head tracking-widest text-[10px] text-hud-muted opacity-0 group-hover:opacity-100 transition-opacity">
                {a.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
