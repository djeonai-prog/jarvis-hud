# Brain connector

The "brain" is a local OpenAI/Anthropic-compatible proxy ("claude-local") at
`http://127.0.0.1:3456/v1`, model **`claude-opus-4-8`**.

## Streaming strategy

`streamBrain(history, { onToken })` in `index.ts`:

1. Tries the **Anthropic-style** `POST /v1/messages` with `stream:true`.
   - Parses SSE `content_block_delta` → `delta.text_delta` events.
   - If the endpoint returns **404** (or is unreachable), it falls back.
2. Falls back to the **OpenAI-style** `POST /v1/chat/completions` with `stream:true`.
   - Parses SSE `choices[0].delta.content`.

Both paths emit incremental text via `onToken`, which the WS layer forwards to
the client as `{type:"token", text}` messages.

Configuration (see `../config.ts`, overridable via env):

- `BRAIN_BASE_URL` (default `http://127.0.0.1:3456/v1`)
- `BRAIN_MODEL` (default `claude-opus-4-8`)
- `BRAIN_API_KEY` (optional; the local proxy is usually unauthenticated)

## System prompt — Tania

`systemPrompt.ts` makes the assistant **Tania**, Djeon's witty bilingual
(Indonesian/English) PA. It documents the panel directive contract for the model.

## Panel directives

To drive the HUD, Tania appends fenced blocks tagged ` ```panel ` to her reply,
each containing one JSON object:

\`\`\`panel
{"kind":"ads_status","title":"Meta Ads — Today","data":{ ... }}
\`\`\`

The server (`../panels/index.ts`) parses these blocks out of the **completed**
reply, strips them from the visible text, hydrates each into a `Panel`, and emits
`{type:"panel", panel}` over the WebSocket. See `../panels/README.md`.
