import { randomUUID } from "node:crypto";
import type { Panel, PanelDirective, PanelKind } from "../types.js";

const KNOWN_KINDS: PanelKind[] = [
  "ads_status",
  "summary",
  "chart",
  "browser",
  "metric",
];

const DEFAULT_TITLES: Record<PanelKind, string> = {
  ads_status: "Meta Ads",
  summary: "Summary",
  chart: "Chart",
  browser: "Browser",
  metric: "Metric",
};

export interface ParseResult {
  /** The reply text with all ```panel blocks stripped out. */
  cleanText: string;
  /** Fully-hydrated panels ready to send to the client. */
  panels: Panel[];
}

// Matches fenced blocks tagged ```panel ... ```
const PANEL_BLOCK_RE = /```panel\s*([\s\S]*?)```/gi;

/**
 * Extract ```panel directives from a complete assistant reply,
 * strip them from the visible text, and hydrate each into a Panel
 * (filling in mock data where the brain omitted fields).
 */
export function parsePanels(reply: string): ParseResult {
  const panels: Panel[] = [];
  let match: RegExpExecArray | null;
  PANEL_BLOCK_RE.lastIndex = 0;
  while ((match = PANEL_BLOCK_RE.exec(reply)) !== null) {
    const body = match[1]?.trim();
    if (!body) continue;
    const directive = safeParseDirective(body);
    if (directive) panels.push(hydratePanel(directive));
  }
  const cleanText = reply.replace(PANEL_BLOCK_RE, "").replace(/\n{3,}/g, "\n\n").trim();
  return { cleanText, panels };
}

function safeParseDirective(body: string): PanelDirective | null {
  try {
    const obj = JSON.parse(body) as PanelDirective;
    if (obj && typeof obj.kind === "string" && KNOWN_KINDS.includes(obj.kind)) {
      return obj;
    }
  } catch {
    /* malformed JSON from the model — skip */
  }
  return null;
}

/** Fill in any missing fields with clearly-stubbed mock data. */
export function hydratePanel(d: PanelDirective): Panel {
  const kind = d.kind;
  const title = d.title ?? DEFAULT_TITLES[kind];
  const data = hydrateData(kind, d.data);
  return { id: randomUUID(), kind, title, data };
}

function hydrateData(kind: PanelKind, data: unknown): unknown {
  const d = (data && typeof data === "object" ? data : {}) as Record<string, unknown>;
  switch (kind) {
    case "ads_status":
      return mockAdsStatus(d);
    case "summary":
      return mockSummary(d);
    case "chart":
      return mockChart(d);
    case "browser":
      return mockBrowser(d);
    case "metric":
      return mockMetric(d);
  }
}

// ---------------------------------------------------------------------------
// MOCK DATA GENERATORS — stubbed sources. Replace with real integrations later.
// See server/src/panels/README.md for the data-source boundary.
// ---------------------------------------------------------------------------

interface Point {
  label: string;
  value: number;
}

function ensureSeries(input: unknown, n = 7): Point[] {
  if (Array.isArray(input) && input.length) {
    return input
      .map((p) => {
        const o = (p ?? {}) as Record<string, unknown>;
        return {
          label: String(o.label ?? ""),
          value: Number(o.value ?? 0),
        };
      })
      .filter((p) => p.label !== "");
  }
  const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  return Array.from({ length: n }, (_, i) => ({
    label: days[i % days.length],
    value: Math.round(80 + Math.random() * 180),
  }));
}

function num(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function mockAdsStatus(d: Record<string, unknown>) {
  const series = ensureSeries(d.series);
  return {
    spend: num(d.spend, 1284.5),
    currency: typeof d.currency === "string" ? d.currency : "USD",
    roas: num(d.roas, 2.8),
    impressions: num(d.impressions, 98230),
    clicks: num(d.clicks, 2310),
    ctr: num(d.ctr, 2.35),
    conversions: num(d.conversions, 42),
    series,
    _mock: d.spend === undefined,
  };
}

function mockSummary(d: Record<string, unknown>) {
  const markdown =
    typeof d.markdown === "string" && d.markdown.trim()
      ? d.markdown
      : "## Summary\n\n- _No content supplied by the brain — this is mock data._\n- All systems nominal.\n- Awaiting Djeon's next directive.";
  return { markdown };
}

function mockChart(d: Record<string, unknown>) {
  const series = ensureSeries(d.series);
  const chartType =
    d.chartType === "bar" || d.chartType === "line" ? d.chartType : "line";
  return {
    unit: typeof d.unit === "string" ? d.unit : "",
    chartType,
    series,
    _mock: d.series === undefined,
  };
}

function mockBrowser(d: Record<string, unknown>) {
  const url =
    typeof d.url === "string" && /^https?:\/\//.test(d.url)
      ? d.url
      : "https://www.wikipedia.org";
  return { url };
}

function mockMetric(d: Record<string, unknown>) {
  return {
    value: num(d.value, 12840),
    unit: typeof d.unit === "string" ? d.unit : "",
    delta: num(d.delta, 3.2),
    deltaLabel:
      typeof d.deltaLabel === "string" ? d.deltaLabel : "vs last period",
    _mock: d.value === undefined,
  };
}

/** Build a demo panel directly (used by the /api/demo helper). */
export function demoPanel(kind: PanelKind): Panel {
  return hydratePanel({ kind });
}
