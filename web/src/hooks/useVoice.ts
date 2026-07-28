import { useCallback, useRef, useState } from "react";
import { downsample, floatTo16BitPCM } from "../lib/audio.js";
import { getMicStream } from "../lib/mic.js";

/**
 * Voice INPUT for Tania via a LOCAL Whisper server (faster-whisper, proxied at
 * /api/stt). Replaces the browser Web Speech API, which only works in real
 * Chrome — inside Electron it fails with "network". This captures the mic,
 * detects utterances with a simple energy VAD (speech onset + trailing
 * silence), encodes each utterance to 16 kHz WAV, and posts it for transcription.
 * Works identically in Chrome and the Electron overlay.
 */

const TARGET_SR = 16000;
const SILENCE_MS = 700; // trailing silence that ends an utterance
const MIN_SPEECH_MS = 250; // ignore blips shorter than this
const MAX_UTTER_MS = 15000; // force-flush very long utterances
const ONSET_FRAMES = 2; // consecutive loud frames to start capturing

export type VoiceState = "off" | "connecting" | "listening";

export interface VoiceCallbacks {
  onUtterance?: (text: string) => void;
  onPartial?: (text: string) => void;
  onStateChange?: (s: VoiceState) => void;
}

// Encode mono Float32 PCM (-1..1) at 16 kHz into a WAV blob.
function encodeWav(samples: Float32Array): Blob {
  const pcm = floatTo16BitPCM(samples);
  const buf = new ArrayBuffer(44 + pcm.byteLength);
  const view = new DataView(buf);
  const wr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  wr(0, "RIFF");
  view.setUint32(4, 36 + pcm.byteLength, true);
  wr(8, "WAVE");
  wr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SR, true);
  view.setUint32(28, TARGET_SR * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  wr(36, "data");
  view.setUint32(40, pcm.byteLength, true);
  new Uint8Array(buf, 44).set(new Uint8Array(pcm));
  return new Blob([buf], { type: "audio/wav" });
}

export function useVoice(cb: VoiceCallbacks) {
  const [state, setStateRaw] = useState<VoiceState>("off");
  const [error, setError] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const singleTurnRef = useRef(false);
  const holdRef = useRef(false);
  const wantOnRef = useRef(false);

  // VAD / capture state
  const speakingRef = useRef(false);
  const bufRef = useRef<number[]>([]);
  const silenceMsRef = useRef(0);
  const speechMsRef = useRef(0);
  const loudRunRef = useRef(0);
  const noiseRef = useRef(0.005);

  const setState = useCallback(
    (s: VoiceState) => {
      setStateRaw(s);
      cb.onStateChange?.(s);
    },
    [cb],
  );

  const resetVad = () => {
    speakingRef.current = false;
    bufRef.current = [];
    silenceMsRef.current = 0;
    speechMsRef.current = 0;
    loudRunRef.current = 0;
  };

  const transcribe = useCallback(
    async (samples: Float32Array) => {
      try {
        const res = await fetch("/api/stt", {
          method: "POST",
          headers: { "Content-Type": "audio/wav" },
          body: encodeWav(samples),
        });
        const body = (await res.json()) as { text?: string; error?: string };
        if (!res.ok) {
          setError(body.error ?? "Transcription failed.");
          return;
        }
        const text = (body.text ?? "").trim();
        if (text) cb.onUtterance?.(text);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [cb],
  );

  const flush = useCallback(() => {
    const buf = bufRef.current;
    const durMs = (buf.length / TARGET_SR) * 1000;
    resetVad();
    if (durMs >= MIN_SPEECH_MS) void transcribe(Float32Array.from(buf));
    if (singleTurnRef.current) wantOnRef.current = false;
  }, [transcribe]);

  const stop = useCallback(() => {
    wantOnRef.current = false;
    holdRef.current = false;
    procRef.current?.disconnect();
    procRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close();
    ctxRef.current = null;
    resetVad();
    setState("off");
  }, [setState]);

  const start = useCallback(
    async (opts?: { singleTurn?: boolean }) => {
      if (streamRef.current) return;
      singleTurnRef.current = opts?.singleTurn ?? false;
      setError(null);
      setState("connecting");
      try {
        const stream = await getMicStream();
        streamRef.current = stream;
        const ctx = new AudioContext();
        ctxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        procRef.current = proc;
        wantOnRef.current = true;
        resetVad();

        proc.onaudioprocess = (e) => {
          if (holdRef.current || !wantOnRef.current) return;
          const input = e.inputBuffer.getChannelData(0);
          const down = downsample(input, ctx.sampleRate, TARGET_SR);
          const frameMs = (down.length / TARGET_SR) * 1000;

          // RMS energy of this frame.
          let sum = 0;
          for (let i = 0; i < down.length; i++) sum += down[i] * down[i];
          const rms = Math.sqrt(sum / down.length);

          const threshold = Math.max(0.012, noiseRef.current * 3);
          const loud = rms > threshold;
          if (!loud) noiseRef.current = noiseRef.current * 0.95 + rms * 0.05;

          if (!speakingRef.current) {
            // Waiting for speech onset.
            loudRunRef.current = loud ? loudRunRef.current + 1 : 0;
            if (loudRunRef.current >= ONSET_FRAMES) {
              speakingRef.current = true;
              speechMsRef.current = 0;
              silenceMsRef.current = 0;
              setState("listening");
            }
            return;
          }

          // Capturing an utterance.
          for (let i = 0; i < down.length; i++) bufRef.current.push(down[i]);
          speechMsRef.current += frameMs;
          silenceMsRef.current = loud ? 0 : silenceMsRef.current + frameMs;

          if (
            silenceMsRef.current >= SILENCE_MS ||
            speechMsRef.current >= MAX_UTTER_MS
          ) {
            flush();
            if (!wantOnRef.current) {
              // single-turn finished — wind the mic down
              stop();
            }
          }
        };

        source.connect(proc);
        proc.connect(ctx.destination);
        setState("listening");
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
        stop();
      }
    },
    [flush, setState, stop],
  );

  const toggle = useCallback(() => {
    if (state === "off") void start();
    else stop();
  }, [state, start, stop]);

  // Half-duplex gate: hold(true) suspends capture while Tania speaks; hold(false)
  // resumes. Discards any half-captured buffer so her voice isn't transcribed.
  const hold = useCallback((h: boolean) => {
    holdRef.current = h;
    if (h) resetVad();
  }, []);

  return { state, error, start, stop, toggle, hold };
}
