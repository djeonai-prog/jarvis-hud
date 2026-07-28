import { useState } from "react";
import type { SysStat } from "../types.js";

function fmtBps(bps: number): string {
  if (bps >= 1024 * 1024) return `${(bps / 1024 / 1024).toFixed(1)}M`;
  if (bps >= 1024) return `${(bps / 1024).toFixed(0)}K`;
  return `${Math.round(bps)}B`;
}

/** Tiny inline SVG sparkline. */
function Spark({ data, color }: { data: number[]; color: string }) {
  if (data.length < 2) return <svg width={48} height={16} />;
  const max = Math.max(...data, 1);
  const pts = data
    .map((v, i) => `${(i / (data.length - 1)) * 48},${16 - (v / max) * 14 - 1}`)
    .join(" ");
  return (
    <svg width={48} height={16} className="opacity-80">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1} />
    </svg>
  );
}

function barColor(pct: number): string {
  if (pct >= 85) return "text-hud-amber";
  if (pct >= 60) return "text-yellow-300";
  return "text-hud-cyan";
}

function Cell({
  label,
  value,
  sub,
  pct,
  spark,
  sparkColor = "#19d2ff",
  expanded,
}: {
  label: string;
  value: string;
  sub?: string;
  pct?: number;
  spark?: number[];
  sparkColor?: string;
  expanded?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <button
      onClick={() => setOpen((o) => !o)}
      className="group relative flex items-center gap-2 px-3 py-1 hover:bg-hud-cyan/10 transition-colors"
    >
      <div className="flex flex-col items-start leading-none">
        <span className="font-head text-[9px] tracking-widest text-hud-muted uppercase">
          {label}
        </span>
        <span
          className={`font-mono text-[12px] ${pct !== undefined ? barColor(pct) : "text-hud-cyan"}`}
        >
          {value}
          {sub && <span className="text-hud-muted/70 ml-1 text-[10px]">{sub}</span>}
        </span>
      </div>
      {spark && <Spark data={spark} color={sparkColor} />}
      {open && expanded && (
        <div className="absolute bottom-full mb-1 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-sm border border-hud-cyan/40 bg-black/90 px-2 py-1 font-mono text-[10px] text-hud-text shadow-glow z-50">
          {expanded}
        </div>
      )}
    </button>
  );
}

/** Ambient, interactive machine telemetry pinned to the bottom edge. */
export function SysBar({
  stat,
  history,
}: {
  stat: SysStat | null;
  history: { cpu: number[]; net: number[] };
}) {
  if (!stat) return null;
  const pingColor =
    stat.pingMs == null ? "text-hud-muted" : stat.pingMs < 60 ? "text-hud-cyan" : "text-hud-amber";
  return (
    <div className="pointer-events-auto flex items-stretch divide-x divide-hud-cyan/15 rounded-sm border border-hud-cyan/20 bg-black/55 backdrop-blur-sm">
      <Cell
        label="CPU"
        value={`${stat.cpu.toFixed(0)}%`}
        pct={stat.cpu}
        spark={history.cpu}
        expanded={`Load avg ${stat.load.toFixed(2)} · ${stat.cpu.toFixed(1)}% busy`}
      />
      <Cell
        label="RAM"
        value={`${stat.ram.toFixed(0)}%`}
        pct={stat.ram}
        expanded={`${stat.ramUsedGb.toFixed(1)} / ${stat.ramTotalGb.toFixed(0)} GB used`}
      />
      <Cell
        label="DISK"
        value={`${stat.disk.toFixed(0)}%`}
        pct={stat.disk}
        expanded={`${stat.diskFreeGb.toFixed(0)} GB free on /`}
      />
      <Cell
        label="NET"
        value={`↓${fmtBps(stat.netDown)}`}
        sub={`↑${fmtBps(stat.netUp)}`}
        spark={history.net}
        sparkColor="#ffb02e"
        expanded={`Down ${fmtBps(stat.netDown)}/s · Up ${fmtBps(stat.netUp)}/s`}
      />
      <div className="flex items-center gap-2 px-3 py-1">
        <div className="flex flex-col items-start leading-none">
          <span className="font-head text-[9px] tracking-widest text-hud-muted uppercase">
            Ping
          </span>
          <span className={`font-mono text-[12px] ${pingColor}`}>
            {stat.pingMs == null ? "—" : `${stat.pingMs.toFixed(0)}ms`}
          </span>
        </div>
      </div>
    </div>
  );
}
