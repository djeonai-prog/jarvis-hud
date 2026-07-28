// Shared WebSocket protocol + panel types (client <-> server).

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

/** A panel directive as emitted by the brain inside a ```panel fenced block. */
export interface PanelDirective {
  kind: PanelKind;
  title?: string;
  data?: unknown;
}

export type ReactorState =
  | "idle"
  | "thinking"
  | "listening"
  | "speaking"
  | "acting";

/** A single GUI action Tania performs (browser or desktop). */
export type ActionStatus = "running" | "done" | "error";

export interface ActionEvent {
  id: string;
  /** Tool name, e.g. "browser.goto" or "desktop.click". */
  kind: string;
  /** Human-readable label for the HUD log. */
  label: string;
  status: ActionStatus;
  /** Short result/error detail once finished. */
  detail?: string;
}

/** An action directive emitted by the brain inside a ```action fenced block. */
export interface ActionDirective {
  tool: string;
  args?: Record<string, unknown>;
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

// client -> server
export type ClientMessage =
  | { type: "chat"; text: string }
  | { type: "voice_transcript"; text: string }
  | { type: "stop" }
  | { type: "mute"; muted: boolean };

// server -> client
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
