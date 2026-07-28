#!/usr/bin/env python3
"""Local Whisper STT server for the JARVIS HUD.

Loads faster-whisper once and exposes POST /transcribe (WAV body -> {"text": ...}).
Used instead of the browser Web Speech API, which does not work inside Electron
(Google locks it to real Chrome). Runs on 127.0.0.1; the Node server proxies to
it at /api/stt.

Env: WHISPER_MODEL (default "small"), WHISPER_LANG (default "id"),
     WHISPER_PORT (default 9121), WHISPER_COMPUTE (default "int8").
"""
import json
import os
import sys
import tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from faster_whisper import WhisperModel

MODEL_SIZE = os.environ.get("WHISPER_MODEL", "small")
LANG = os.environ.get("WHISPER_LANG", "id") or None
PORT = int(os.environ.get("WHISPER_PORT", "9121"))
COMPUTE = os.environ.get("WHISPER_COMPUTE", "int8")

print(f"[whisper] loading model '{MODEL_SIZE}' ({COMPUTE})…", flush=True)
model = WhisperModel(MODEL_SIZE, device="cpu", compute_type=COMPUTE)
print(f"[whisper] ready on 127.0.0.1:{PORT} (lang={LANG or 'auto'})", flush=True)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):  # silence per-request logging
        pass

    def _json(self, code, obj):
        body = json.dumps(obj).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        if self.path == "/health":
            self._json(200, {"ok": True, "model": MODEL_SIZE})
        else:
            self._json(404, {"error": "not found"})

    def do_POST(self):
        if self.path != "/transcribe":
            self._json(404, {"error": "not found"})
            return
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0:
            self._json(400, {"error": "empty body"})
            return
        audio = self.rfile.read(length)
        tmp = tempfile.NamedTemporaryFile(suffix=".wav", delete=False)
        try:
            tmp.write(audio)
            tmp.close()
            segments, info = model.transcribe(
                tmp.name,
                language=LANG,
                beam_size=1,
                vad_filter=True,
                condition_on_previous_text=False,
            )
            text = "".join(s.text for s in segments).strip()
            self._json(200, {"text": text, "language": info.language})
        except Exception as e:  # noqa: BLE001
            self._json(500, {"error": str(e)})
        finally:
            try:
                os.unlink(tmp.name)
            except OSError:
                pass


if __name__ == "__main__":
    try:
        ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
    except KeyboardInterrupt:
        sys.exit(0)
