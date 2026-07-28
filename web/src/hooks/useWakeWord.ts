import { useCallback, useEffect, useRef, useState } from "react";
import { OpenWakeWord } from "../lib/openwakeword.js";
import { downsample } from "../lib/audio.js";
import { getMicStream } from "../lib/mic.js";

export type WakeState = "off" | "loading" | "armed" | "paused" | "unavailable";

const THRESHOLD = 0.5;
const RELEASE = 0.3; // score must fall below this before re-triggering
const COOLDOWN_MS = 1500;

/**
 * Always-on wake word ("Hey Jarvis") via an in-browser openWakeWord port —
 * fully local, no API key. Loads three small ONNX models, captures the mic,
 * and fires onWake when the keyword is detected. Pause to free the mic during
 * dictation, then resume.
 */
export function useWakeWord(onWake: () => void) {
  const [state, setState] = useState<WakeState>("off");
  const detectorRef = useRef<OpenWakeWord | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const procRef = useRef<ScriptProcessorNode | null>(null);
  const inbox = useRef<number[]>([]);
  const draining = useRef(false);
  const armed = useRef(false);
  const cooldownUntil = useRef(0);
  const gateOpen = useRef(true); // closed after a hit until score releases
  const onWakeRef = useRef(onWake);
  onWakeRef.current = onWake;

  const drain = useCallback(async () => {
    if (draining.current) return;
    draining.current = true;
    try {
      while (armed.current && inbox.current.length >= 1280) {
        const take = inbox.current.splice(0, inbox.current.length);
        const score = await detectorRef.current?.push(Float32Array.from(take));
        if (score == null) continue;
        if (score < RELEASE) gateOpen.current = true;
        if (
          score >= THRESHOLD &&
          gateOpen.current &&
          Date.now() > cooldownUntil.current
        ) {
          gateOpen.current = false;
          cooldownUntil.current = Date.now() + COOLDOWN_MS;
          onWakeRef.current();
        }
      }
    } finally {
      draining.current = false;
    }
  }, []);

  const startMic = useCallback(async () => {
    const stream = await getMicStream();
    streamRef.current = stream;
    const ctx = new AudioContext();
    ctxRef.current = ctx;
    const source = ctx.createMediaStreamSource(stream);
    const proc = ctx.createScriptProcessor(4096, 1, 1);
    procRef.current = proc;
    proc.onaudioprocess = (e) => {
      const down = downsample(e.inputBuffer.getChannelData(0), ctx.sampleRate, 16000);
      for (let i = 0; i < down.length; i++) inbox.current.push(down[i]);
      void drain();
    };
    source.connect(proc);
    proc.connect(ctx.destination);
  }, [drain]);

  const stopMic = useCallback(() => {
    armed.current = false;
    procRef.current?.disconnect();
    procRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    void ctxRef.current?.close();
    ctxRef.current = null;
    inbox.current = [];
  }, []);

  const start = useCallback(async () => {
    if (armed.current || state === "loading") return;
    setState("loading");
    try {
      if (!detectorRef.current) detectorRef.current = new OpenWakeWord("/oww");
      await detectorRef.current.load();
      detectorRef.current.reset();
      armed.current = true;
      gateOpen.current = true;
      await startMic();
      setState("armed");
    } catch {
      setState("unavailable");
    }
  }, [state, startMic]);

  const stop = useCallback(() => {
    stopMic();
    setState("off");
  }, [stopMic]);

  const pause = useCallback(async () => {
    stopMic();
    setState((s) => (s === "armed" ? "paused" : s));
  }, [stopMic]);

  const resume = useCallback(async () => {
    if (!detectorRef.current) return;
    detectorRef.current.reset();
    armed.current = true;
    gateOpen.current = true;
    try {
      await startMic();
      setState("armed");
    } catch {
      setState("unavailable");
    }
  }, [startMic]);

  useEffect(() => () => stopMic(), [stopMic]);

  return { state, keyword: "Hey Jarvis", start, stop, pause, resume };
}
