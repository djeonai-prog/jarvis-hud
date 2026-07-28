export type PanelKind =
  | "ads_status"
  | "summary"
  | "chart"
  | "browser"
  | "metric";

export interface Panel {
  id: string;
  kind: PanelKind;
  title: string;
  data: unknown;
}

export type ReactorState =
  | "idle"
  | "thinking"
  | "listening"
  | "speaking"
  | "acting";

export type ActionStatus = "running" | "done" | "error";

export interface ActionEvent {
  id: string;
  kind: string;
  label: string;
  status: ActionStatus;
  detail?: string;
}

export type ScreenSource = "browser" | "desktop";

/** A HUD-control command Tania can issue to drive the interface itself. */
export type HudCommand =
  | { action: "computer_view"; mode: "big" | "side" | "hide" }
  | { action: "mute"; on: boolean }
  | { action: "live"; on: boolean }
  | { action: "wake"; on: boolean }
  | { action: "history"; open: boolean }
  | { action: "close_panels" }
  | { action: "clear" };

export interface SysStat {
  cpu: number;
  ram: number;
  ramUsedGb: number;
  ramTotalGb: number;
  disk: number;
  diskFreeGb: number;
  netDown: number;
  netUp: number;
  pingMs: number | null;
  load: number;
}

export type ClientMessage =
  | { type: "chat"; text: string }
  | { type: "voice_transcript"; text: string }
  | { type: "stop" };

export type ServerMessage =
  | { type: "token"; text: string }
  | { type: "message_done" }
  | { type: "panel"; panel: Panel }
  | { type: "panel_close"; id: string }
  | { type: "status"; state: ReactorState }
  | { type: "action"; action: ActionEvent }
  | { type: "action_update"; id: string; status: ActionStatus; detail?: string }
  | { type: "screen"; source: ScreenSource; image: string; label?: string }
  | { type: "sysstat"; stat: SysStat }
  | { type: "hud"; command: HudCommand }
  | { type: "error"; message: string };

export interface ChatMessage {
  id: string;
  role: "user" | "tania";
  text: string;
  streaming?: boolean;
}

export interface SeriesPoint {
  label: string;
  value: number;
}

export interface AdsStatusData {
  spend: number;
  currency: string;
  roas: number;
  impressions: number;
  clicks: number;
  ctr: number;
  conversions: number;
  series: SeriesPoint[];
  _mock?: boolean;
}

export interface SummaryData {
  markdown: string;
}

export interface ChartData {
  unit: string;
  chartType: "line" | "bar";
  series: SeriesPoint[];
  _mock?: boolean;
}

export interface BrowserData {
  url: string;
}

export interface MetricData {
  value: number;
  unit: string;
  delta: number;
  deltaLabel: string;
  _mock?: boolean;
}
