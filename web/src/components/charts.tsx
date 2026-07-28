import type { SeriesPoint } from "../types.js";

const CYAN = "#19d2ff";
const AMBER = "#ffb02e";

export function BarChart({
  series,
  height = 90,
  color = CYAN,
}: {
  series: SeriesPoint[];
  height?: number;
  color?: string;
}) {
  const max = Math.max(1, ...series.map((s) => s.value));
  const barW = 100 / Math.max(1, series.length);
  return (
    <svg
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      className="w-full"
      style={{ height }}
    >
      {series.map((s, i) => {
        const h = (s.value / max) * (height - 16);
        const x = i * barW + barW * 0.18;
        const w = barW * 0.64;
        return (
          <g key={i}>
            <rect
              x={x}
              y={height - h - 12}
              width={w}
              height={h}
              fill={color}
              opacity={0.85}
              rx={0.6}
            />
            <rect
              x={x}
              y={height - h - 12}
              width={w}
              height={1.5}
              fill="#ffffff"
              opacity={0.8}
            />
            <text
              x={x + w / 2}
              y={height - 3}
              fontSize={4.5}
              fill="#5f8499"
              textAnchor="middle"
            >
              {s.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function LineChart({
  series,
  height = 90,
  color = CYAN,
}: {
  series: SeriesPoint[];
  height?: number;
  color?: string;
}) {
  const max = Math.max(1, ...series.map((s) => s.value));
  const min = Math.min(0, ...series.map((s) => s.value));
  const range = max - min || 1;
  const stepX = 100 / Math.max(1, series.length - 1);
  const pts = series.map((s, i) => {
    const x = i * stepX;
    const y = height - 12 - ((s.value - min) / range) * (height - 20);
    return [x, y] as const;
  });
  const path = pts
    .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
    .join(" ");
  const area =
    pts.length > 0
      ? `${path} L${pts[pts.length - 1][0].toFixed(2)},${height - 12} L0,${
          height - 12
        } Z`
      : "";
  return (
    <svg
      viewBox={`0 0 100 ${height}`}
      preserveAspectRatio="none"
      className="w-full"
      style={{ height }}
    >
      <defs>
        <linearGradient id="lc-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.35} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      {area && <path d={area} fill="url(#lc-fill)" />}
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={1.2}
        vectorEffect="non-scaling-stroke"
      />
      {pts.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={1.1} fill="#fff" />
      ))}
      {series.map((s, i) => (
        <text
          key={i}
          x={i * stepX}
          y={height - 3}
          fontSize={4.5}
          fill="#5f8499"
          textAnchor={i === 0 ? "start" : i === series.length - 1 ? "end" : "middle"}
        >
          {s.label}
        </text>
      ))}
    </svg>
  );
}

export { CYAN, AMBER };
