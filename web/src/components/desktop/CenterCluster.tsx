import Reactor from "../Reactor.js";
import type { ReactorState, SysStat } from "../../types.js";
import type { ClockData } from "../../hooks/useDesktopData.js";

const NODES = ["E", "H", "P", "M", "D", "I"];

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function Readout({
  x,
  y,
  label,
  value,
  warn,
}: {
  x: number;
  y: number;
  label: string;
  value: string;
  warn?: boolean;
}) {
  return (
    <div
      className="absolute -translate-x-1/2 -translate-y-1/2 text-center pointer-events-none"
      style={{ left: `${x}%`, top: `${y}%` }}
    >
      <div className="font-head tracking-[0.2em] text-[9px] text-hud-muted uppercase">
        {label}
      </div>
      <div className={`font-display text-lg leading-none ${warn ? "text-hud-amber glow-amber" : "text-hud-cyan glow-cyan"}`}>
        {value}
      </div>
    </div>
  );
}

export function CenterCluster({
  state,
  stat,
  clock,
}: {
  state: ReactorState;
  stat: SysStat | null;
  clock: ClockData;
}) {
  return (
    <div className="relative h-[min(72vh,72vw)] w-[min(72vh,72vw)] animate-flicker">
      <Reactor state={state} />

      {/* Letter nodes around the rim */}
      {NODES.map((n, i) => {
        const p = polar(50, 50, 47, -90 + i * 60);
        return (
          <div
            key={n}
            className="absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border border-hud-cyan/40 bg-black/50 font-head text-xs text-hud-cyan/90 shadow-glow pointer-events-none"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
          >
            {n}
          </div>
        );
      })}

      {/* Real telemetry readouts at cardinal points */}
      <Readout x={50} y={9} label="Tania Core" value={state.toUpperCase()} warn={state === "acting"} />
      <Readout x={9} y={50} label="RAM" value={stat ? `${stat.ram.toFixed(0)}%` : "—"} warn={(stat?.ram ?? 0) > 85} />
      <Readout x={91} y={50} label="Disk" value={stat ? `${stat.disk.toFixed(0)}%` : "—"} warn={(stat?.disk ?? 0) > 85} />
      <Readout x={50} y={91} label="CPU" value={stat ? `${stat.cpu.toFixed(0)}%` : "—"} warn={(stat?.cpu ?? 0) > 85} />

      {/* Central system clock */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <div
          className="font-display text-2xl text-hud-text/90 tracking-widest"
          style={{ textShadow: "0 0 12px rgba(3,6,10,0.9)" }}
        >
          {clock.hm}
        </div>
        <div className="font-head text-[8px] tracking-[0.3em] text-hud-cyan/70 mt-0.5">
          SYSTEM TIME
        </div>
      </div>
    </div>
  );
}
