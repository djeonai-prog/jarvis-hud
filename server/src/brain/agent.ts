import { randomUUID } from "node:crypto";
import { config } from "../config.js";
import { streamBrain, type ChatTurn } from "./index.js";
import { parsePanels } from "../panels/index.js";
import { dispatch, isKnownTool, isHudTool, buildHud } from "../tools/index.js";
import type {
  ActionDirective,
  ActionStatus,
  HudCommand,
  Panel,
  ScreenSource,
} from "../types.js";

export interface AgentCallbacks {
  onToken: (text: string) => void;
  onPanel: (panel: Panel) => void;
  onAction: (a: { id: string; kind: string; label: string }) => void;
  onActionUpdate: (id: string, status: ActionStatus, detail?: string) => void;
  onScreen: (source: ScreenSource, image: string, label?: string) => void;
  onHud: (command: HudCommand) => void;
}

/**
 * Streaming filter that shows the assistant's prose but hides the
 * ```action / ```panel fenced blocks (which are machine directives, not text
 * for Djeon). Tania is instructed to put those blocks at the end of a reply,
 * so visible text = everything before the first such block.
 */
class ReplyStream {
  private raw = "";
  private emitted = 0;
  constructor(private onVisible: (t: string) => void) {}

  feed(chunk: string): void {
    this.raw += chunk;
    this.flush(false);
  }

  end(): void {
    this.flush(true);
  }

  private flush(final: boolean): void {
    const blockIdx = this.raw.search(/```(?:action|panel)\b/i);
    let visible = blockIdx >= 0 ? this.raw.slice(0, blockIdx) : this.raw;
    if (blockIdx < 0 && !final) visible = holdPartialFence(visible);
    if (visible.length > this.emitted) {
      this.onVisible(visible.slice(this.emitted));
      this.emitted = visible.length;
    }
  }
}

/** Hold back a trailing partial fence marker so we never flash ```ac… */
function holdPartialFence(s: string): string {
  const m = s.match(/```[a-z]*$/i) ?? s.match(/`{1,2}$/);
  return m ? s.slice(0, s.length - m[0].length) : s;
}

const ACTION_RE = /```action\s*([\s\S]*?)```/gi;

function parseActions(reply: string): ActionDirective[] {
  const out: ActionDirective[] = [];
  let m: RegExpExecArray | null;
  ACTION_RE.lastIndex = 0;
  while ((m = ACTION_RE.exec(reply)) !== null) {
    const body = m[1]?.trim();
    if (!body) continue;
    try {
      const o = JSON.parse(body) as ActionDirective;
      if (o && typeof o.tool === "string" && isKnownTool(o.tool)) {
        out.push({ tool: o.tool, args: o.args && typeof o.args === "object" ? o.args : {} });
      }
    } catch {
      /* malformed directive — skip */
    }
  }
  return out;
}

function labelFor(a: ActionDirective): string {
  const v = (k: string): string => String((a.args ?? {})[k] ?? "");
  switch (a.tool) {
    case "browser.goto": return `Open ${v("url")}`;
    case "browser.click": return `Click "${v("target") || v("text") || v("selector")}"`;
    case "browser.type": return `Type "${v("text")}"`;
    case "browser.press": return `Press ${v("key") || "Enter"}`;
    case "browser.scroll": return "Scroll page";
    case "browser.read": return "Read page";
    case "browser.back": return "Go back";
    case "desktop.open_app": return `Launch ${v("name")}`;
    case "desktop.click": return `Click (${v("x")}, ${v("y")})`;
    case "desktop.type": return `Type "${v("text")}"`;
    case "desktop.key": return `Press ${v("combo") || v("key")}`;
    case "desktop.screenshot": return "Screenshot screen";
    case "hud.computer_view": return `Computer view: ${v("mode") || "big"}`;
    case "hud.mute": return "Toggle voice";
    case "hud.live": return "Toggle Live mode";
    case "hud.wake": return "Toggle wake word";
    case "hud.history": return "Toggle history";
    case "hud.close_panels": return "Close panels";
    case "hud.clear": return "Clear HUD";
    default: return a.tool;
  }
}

/**
 * Run the brain as an agent: stream a reply, execute any ```action blocks it
 * emitted, feed the results back, and loop until the model stops acting (or we
 * hit the step limit / an abort). A single growing chat bubble narrates across
 * steps — `message_done` is sent by the caller once this resolves.
 */
export async function runBrainAgent(
  history: ChatTurn[],
  cb: AgentCallbacks,
  signal: AbortSignal,
): Promise<void> {
  for (let step = 0; step < config.maxAgentSteps; step++) {
    if (signal.aborted) return;

    const stream = new ReplyStream(cb.onToken);
    let full = "";
    if (step > 0) cb.onToken("\n");
    await streamBrain(history, {
      signal,
      onToken: (t) => {
        full += t;
        stream.feed(t);
      },
    });
    stream.end();
    history.push({ role: "assistant", content: full });

    // Surface any panels the brain attached.
    for (const panel of parsePanels(full).panels) cb.onPanel(panel);

    const actions = parseActions(full);
    if (actions.length === 0) return; // final reply — no more work

    const observations: string[] = [];
    for (const act of actions) {
      if (signal.aborted) return;
      const id = randomUUID();
      const label = labelFor(act);
      cb.onAction({ id, kind: act.tool, label });

      // HUD-control tools drive the browser UI rather than running on the server.
      if (isHudTool(act.tool)) {
        const built = buildHud(act.tool, act.args ?? {});
        if (built) {
          cb.onHud(built.command);
          cb.onActionUpdate(id, "done", built.result);
          observations.push(`[${act.tool}] OK: ${built.result}`);
        } else {
          cb.onActionUpdate(id, "error", "unknown hud command");
          observations.push(`[${act.tool}] ERROR: unknown hud command`);
        }
        continue;
      }

      const res = await dispatch(act.tool, act.args ?? {});
      cb.onActionUpdate(id, res.ok ? "done" : "error", res.result.slice(0, 140));
      if (res.screenshot && res.source) cb.onScreen(res.source, res.screenshot, label);
      observations.push(`[${act.tool}] ${res.ok ? "OK" : "ERROR"}: ${res.result}`);
    }

    history.push({
      role: "user",
      content:
        `Observation (results of the actions you just requested):\n${observations.join("\n")}\n\n` +
        `If the task needs more steps, emit the next \`\`\`action block. ` +
        `If it's complete, give your final short reply to Djeon with no action block.`,
    });
  }

  cb.onToken("\n\n— paused after reaching the action-step limit. Say “continue” to resume.");
}
