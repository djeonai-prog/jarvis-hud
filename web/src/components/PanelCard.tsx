import { motion } from "framer-motion";
import type {
  AdsStatusData,
  BrowserData,
  ChartData,
  MetricData,
  Panel,
  SummaryData,
} from "../types.js";
import { BarChart, LineChart, AMBER } from "./charts.js";
import { Markdown } from "./Markdown.js";

function fmt(n: number): string {
  if (Math.abs(n) >= 1000)
    return n.toLocaleString(undefined, { maximumFractionDigits: 0 });
  return n.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function PanelCard({
  panel,
  onClose,
}: {
  panel: Panel;
  onClose: (id: string) => void;
}) {
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 22, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.25 } }}
      transition={{ type: "spring", stiffness: 220, damping: 26 }}
      className="relative group"
    >
      <div className="relative overflow-hidden rounded-sm border border-hud-cyan/40 bg-hud-panel/80 backdrop-blur-sm shadow-glow">
        {/* corner brackets */}
        <Corner className="top-0 left-0" />
        <Corner className="top-0 right-0 rotate-90" />
        <Corner className="bottom-0 right-0 rotate-180" />
        <Corner className="bottom-0 left-0 -rotate-90" />

        {/* animated top border draw */}
        <div className="absolute top-0 left-0 h-[2px] w-full bg-gradient-to-r from-transparent via-hud-cyan to-transparent border-draw" />

        <header className="flex items-center justify-between px-4 py-2 border-b border-hud-cyan/20">
          <div className="flex items-center gap-2 min-w-0">
            <span className="h-1.5 w-1.5 rounded-full bg-hud-cyan animate-pulse" />
            <h3 className="font-head tracking-widest text-sm text-hud-cyan glow-cyan uppercase truncate">
              {panel.title}
            </h3>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] text-hud-muted uppercase">
              {panel.kind.replace("_", " ")}
            </span>
            <button
              onClick={() => onClose(panel.id)}
              className="text-hud-muted hover:text-hud-amber transition-colors text-xs leading-none"
              aria-label="close panel"
            >
              ✕
            </button>
          </div>
        </header>

        <div className="p-4">
          <PanelBody panel={panel} />
        </div>
      </div>
    </motion.div>
  );
}

function Corner({ className }: { className: string }) {
  return (
    <span
      className={`pointer-events-none absolute h-3 w-3 border-t border-l border-hud-cyan/70 ${className}`}
    />
  );
}

function PanelBody({ panel }: { panel: Panel }) {
  switch (panel.kind) {
    case "ads_status":
      return <AdsStatus data={panel.data as AdsStatusData} />;
    case "summary":
      return <Markdown source={(panel.data as SummaryData).markdown} />;
    case "chart":
      return <ChartPanel data={panel.data as ChartData} />;
    case "browser":
      return <BrowserPanel data={panel.data as BrowserData} />;
    case "metric":
      return <MetricPanel data={panel.data as MetricData} />;
    default:
      return <pre className="text-xs">{JSON.stringify(panel.data, null, 2)}</pre>;
  }
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[10px] uppercase tracking-widest text-hud-muted">
        {label}
      </span>
      <span className="font-display text-hud-text text-lg glow-cyan">{value}</span>
    </div>
  );
}

function AdsStatus({ data }: { data: AdsStatusData }) {
  return (
    <div className="space-y-3 min-w-[280px]">
      <div className="flex items-end justify-between">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-hud-muted">
            Spend
          </div>
          <div className="font-display text-3xl text-hud-amber glow-amber">
            {data.currency} {fmt(data.spend)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] uppercase tracking-widest text-hud-muted">
            ROAS
          </div>
          <div className="font-display text-2xl text-hud-cyan glow-cyan">
            {fmt(data.roas)}×
          </div>
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Impr." value={fmt(data.impressions)} />
        <Stat label="Clicks" value={fmt(data.clicks)} />
        <Stat label="CTR" value={`${fmt(data.ctr)}%`} />
      </div>
      <div>
        <div className="text-[10px] uppercase tracking-widest text-hud-muted mb-1">
          Daily spend
        </div>
        <BarChart series={data.series} />
      </div>
      <div className="flex justify-between text-xs">
        <span className="text-hud-muted">
          Conversions:{" "}
          <span className="text-hud-cyan">{fmt(data.conversions)}</span>
        </span>
        {data._mock && <span className="text-hud-amber/70">◌ mock</span>}
      </div>
    </div>
  );
}

function ChartPanel({ data }: { data: ChartData }) {
  return (
    <div className="space-y-2 min-w-[280px]">
      {data.unit && (
        <div className="text-[10px] uppercase tracking-widest text-hud-muted">
          {data.unit}
        </div>
      )}
      {data.chartType === "bar" ? (
        <BarChart series={data.series} height={120} color={AMBER} />
      ) : (
        <LineChart series={data.series} height={120} />
      )}
      {data._mock && (
        <div className="text-right text-xs text-hud-amber/70">◌ mock</div>
      )}
    </div>
  );
}

function BrowserPanel({ data }: { data: BrowserData }) {
  return (
    <div className="space-y-2 w-[460px] max-w-[78vw]">
      <div className="flex items-center gap-2 px-2 py-1 rounded-sm bg-black/40 border border-hud-cyan/20">
        <span className="h-2 w-2 rounded-full bg-hud-amber" />
        <span className="font-mono text-xs text-hud-muted truncate">
          {data.url}
        </span>
      </div>
      <div className="relative h-[300px] rounded-sm overflow-hidden border border-hud-cyan/20 bg-black">
        <iframe
          src={data.url}
          title="embedded"
          className="w-full h-full"
          sandbox="allow-scripts allow-same-origin allow-popups allow-forms"
          referrerPolicy="no-referrer"
        />
      </div>
      <a
        href={data.url}
        target="_blank"
        rel="noreferrer"
        className="block text-right text-[11px] text-hud-cyan hover:text-hud-amber"
      >
        open in new tab ↗
      </a>
    </div>
  );
}

function MetricPanel({ data }: { data: MetricData }) {
  const up = data.delta >= 0;
  return (
    <div className="min-w-[200px] text-center py-2">
      <div className="font-display text-5xl text-hud-cyan glow-cyan">
        {fmt(data.value)}
        {data.unit && <span className="text-2xl ml-1">{data.unit}</span>}
      </div>
      <div
        className={`mt-2 font-mono text-sm ${
          up ? "text-hud-cyan" : "text-hud-amber"
        }`}
      >
        {up ? "▲" : "▼"} {fmt(Math.abs(data.delta))}%{" "}
        <span className="text-hud-muted">{data.deltaLabel}</span>
      </div>
    </div>
  );
}
