import { config } from "../config.js";
import { SYSTEM_PROMPT } from "./systemPrompt.js";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export interface StreamCallbacks {
  onToken: (text: string) => void;
  signal?: AbortSignal;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (config.brainApiKey) {
    headers["Authorization"] = `Bearer ${config.brainApiKey}`;
    headers["x-api-key"] = config.brainApiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else {
    headers["anthropic-version"] = "2023-06-01";
  }
  return headers;
}

/**
 * Stream a completion from the local brain proxy.
 * Tries the Anthropic-style /v1/messages endpoint first; if it 404s,
 * falls back to the OpenAI-style /v1/chat/completions endpoint.
 */
export async function streamBrain(
  history: ChatTurn[],
  cb: StreamCallbacks,
): Promise<void> {
  const anthropicOk = await tryAnthropicStream(history, cb);
  if (anthropicOk) return;
  await openAIStream(history, cb);
}

async function readSSE(
  body: ReadableStream<Uint8Array>,
  onEvent: (data: string) => void,
): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx: number;
    // SSE events are separated by a blank line.
    while ((idx = buffer.indexOf("\n\n")) !== -1) {
      const rawEvent = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      for (const line of rawEvent.split("\n")) {
        const trimmed = line.trimStart();
        if (trimmed.startsWith("data:")) {
          onEvent(trimmed.slice(5).trim());
        }
      }
    }
  }
}

/** Returns true if the Anthropic endpoint handled the request, false on 404. */
async function tryAnthropicStream(
  history: ChatTurn[],
  cb: StreamCallbacks,
): Promise<boolean> {
  const url = `${config.brainBaseUrl}/messages`;
  const messages = history.map((t) => ({ role: t.role, content: t.content }));
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: authHeaders(),
      signal: cb.signal,
      body: JSON.stringify({
        model: config.brainModel,
        system: SYSTEM_PROMPT,
        max_tokens: 2048,
        stream: true,
        messages,
      }),
    });
  } catch (err) {
    // Network error reaching the Anthropic-style path — let caller fall back.
    void err;
    return false;
  }

  if (res.status === 404) return false;
  if (!res.ok || !res.body) {
    const detail = await safeText(res);
    throw new Error(`Brain (anthropic) error ${res.status}: ${detail}`);
  }

  await readSSE(res.body, (data) => {
    if (!data || data === "[DONE]") return;
    try {
      const evt = JSON.parse(data) as {
        type?: string;
        delta?: { type?: string; text?: string };
      };
      if (
        evt.type === "content_block_delta" &&
        evt.delta?.type === "text_delta" &&
        typeof evt.delta.text === "string"
      ) {
        cb.onToken(evt.delta.text);
      }
    } catch {
      /* ignore keepalive / non-JSON lines */
    }
  });
  return true;
}

async function openAIStream(
  history: ChatTurn[],
  cb: StreamCallbacks,
): Promise<void> {
  const url = `${config.brainBaseUrl}/chat/completions`;
  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.map((t) => ({ role: t.role, content: t.content })),
  ];
  const res = await fetch(url, {
    method: "POST",
    headers: authHeaders(),
    signal: cb.signal,
    body: JSON.stringify({
      model: config.brainModel,
      stream: true,
      messages,
    }),
  });

  if (!res.ok || !res.body) {
    const detail = await safeText(res);
    throw new Error(`Brain (openai) error ${res.status}: ${detail}`);
  }

  await readSSE(res.body, (data) => {
    if (!data || data === "[DONE]") return;
    try {
      const evt = JSON.parse(data) as {
        choices?: { delta?: { content?: string } }[];
      };
      const piece = evt.choices?.[0]?.delta?.content;
      if (typeof piece === "string" && piece.length) cb.onToken(piece);
    } catch {
      /* ignore */
    }
  });
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 500);
  } catch {
    return "<no body>";
  }
}
