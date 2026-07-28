import type { ReactNode } from "react";
import { Icon } from "../icons.js";
import type { NowPlaying, Weather } from "../../hooks/useDesktopData.js";

/** Bracketed mini panel matching the reference's framed boxes. */
export function Framed({
  title,
  children,
  className = "",
}: {
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`relative rounded-sm border border-hud-cyan/25 bg-hud-panel/60 backdrop-blur-sm ${className}`}
    >
      <div className="flex items-center gap-1.5 px-2.5 py-1 border-b border-hud-cyan/15">
        <span className="h-1 w-1 rounded-full bg-hud-cyan" />
        <span className="font-head tracking-[0.2em] text-[9px] text-hud-cyan/80 uppercase">
          {title}
        </span>
      </div>
      <div className="p-2.5">{children}</div>
    </div>
  );
}

export function NowPlayingWidget({ np }: { np: NowPlaying }) {
  return (
    <Framed title="Now Playing">
      <div className="flex items-center gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border ${
            np.playing
              ? "border-hud-cyan/60 text-hud-cyan animate-pulse"
              : "border-hud-muted/40 text-hud-muted"
          }`}
        >
          <Icon.music size={18} />
        </div>
        <div className="min-w-0">
          {np.title ? (
            <>
              <div className="font-mono text-xs text-hud-text truncate">{np.title}</div>
              <div className="font-mono text-[10px] text-hud-muted truncate">
                {np.artist || np.app}
              </div>
              <div className="font-head text-[9px] tracking-widest text-hud-cyan/70 mt-0.5">
                {np.playing ? "▶ PLAYING" : "❚❚ PAUSED"} · {np.app.toUpperCase()}
              </div>
            </>
          ) : (
            <div className="font-mono text-[10px] text-hud-muted">No media playing</div>
          )}
        </div>
      </div>
    </Framed>
  );
}

export function WeatherWidget({ wx }: { wx: Weather }) {
  return (
    <div className="pointer-events-auto flex items-center gap-3 rounded-sm border border-hud-cyan/20 bg-black/40 px-3 py-2 backdrop-blur-sm">
      <div className="font-display text-3xl text-hud-cyan glow-cyan leading-none">
        {wx.tempC}°
      </div>
      <div className="leading-tight">
        <div className="font-head tracking-widest text-[11px] text-hud-text uppercase">
          {wx.label}
        </div>
        <div className="font-mono text-[10px] text-hud-muted">{wx.place || "—"}</div>
      </div>
    </div>
  );
}
