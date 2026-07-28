import * as ort from "onnxruntime-web";

// Serve the WASM runtime locally (public/ort) — fully offline, no CDN.
ort.env.wasm.wasmPaths = "/ort/";
ort.env.wasm.numThreads = 1;

/**
 * Browser port of openWakeWord's streaming detector (dscripka/openWakeWord).
 * Pipeline: 16 kHz int16-scaled audio → melspectrogram.onnx → embedding_model.onnx
 * → wakeword model. Faithful to the Python AudioFeatures streaming logic:
 *  - process in 1280-sample (80 ms) blocks
 *  - melspec on the last (1280 + 480) samples → 8 mel frames/block (transform x/10+2)
 *  - one 76-frame, step-8 embedding per block
 *  - wakeword score from the last 16 embeddings
 */

const CHUNK = 1280;
const LOOKBACK = 480; // 160 * 3, recovers the melspec edge frames
const MEL_WINDOW = 76;
const EMB_DIM = 96;
const WW_FRAMES = 16;
const MEL_MAX = 970; // 10 * 97
const FEAT_MAX = 120;

export class OpenWakeWord {
  private mel!: ort.InferenceSession;
  private emb!: ort.InferenceSession;
  private ww!: ort.InferenceSession;
  private ready = false;

  private raw: number[] = []; // int16-scaled samples (lookback retained)
  private pending: number[] = []; // samples not yet formed into a 1280 block
  private melBuf: Float32Array[] = []; // 32-bin mel frames
  private feat: Float32Array[] = []; // 96-d embeddings

  constructor(private base = "/oww") {
    this.seed();
  }

  /** Prime the buffers: 76 mel frames of ones + 16 silence embeddings, so the
   *  wakeword model has a full window immediately (matches openWakeWord). */
  private seed(): void {
    this.melBuf = [];
    this.feat = [];
    for (let i = 0; i < MEL_WINDOW; i++) this.melBuf.push(new Float32Array(32).fill(1));
    for (let i = 0; i < WW_FRAMES; i++) this.feat.push(new Float32Array(EMB_DIM));
  }

  async load(): Promise<void> {
    if (this.ready) return;
    const opt: ort.InferenceSession.SessionOptions = {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    };
    [this.mel, this.emb, this.ww] = await Promise.all([
      ort.InferenceSession.create(`${this.base}/melspectrogram.onnx`, opt),
      ort.InferenceSession.create(`${this.base}/embedding_model.onnx`, opt),
      ort.InferenceSession.create(`${this.base}/hey_jarvis_v0.1.onnx`, opt),
    ]);
    this.ready = true;
  }

  reset(): void {
    this.raw = [];
    this.pending = [];
    this.seed();
  }

  /** Feed mono 16 kHz float (-1..1). Returns the latest wakeword score, or null. */
  async push(samples: Float32Array): Promise<number | null> {
    if (!this.ready) return null;
    // openWakeWord trained on int16-range audio.
    for (let i = 0; i < samples.length; i++) this.pending.push(samples[i] * 32767);

    let score: number | null = null;
    while (this.pending.length >= CHUNK) {
      const block = this.pending.splice(0, CHUNK);
      score = await this.processBlock(block);
    }
    return score;
  }

  private async processBlock(block: number[]): Promise<number | null> {
    // Keep a rolling raw buffer for melspec lookback context.
    this.raw.push(...block);
    if (this.raw.length > CHUNK + LOOKBACK) {
      this.raw.splice(0, this.raw.length - (CHUNK + LOOKBACK));
    }
    // melspec window = lookback + this block (front-padded with zeros early on).
    const need = CHUNK + LOOKBACK;
    const win = new Float32Array(need);
    const off = need - this.raw.length;
    for (let i = 0; i < this.raw.length; i++) win[Math.max(0, off) + i] = this.raw[i];

    const melOut = await this.mel.run({
      input: new ort.Tensor("float32", win, [1, need]),
    });
    const m = melOut[this.mel.outputNames[0]];
    const frames = m.dims[2] as number; // [1,1,frames,32]
    const data = m.data as Float32Array;
    for (let f = 0; f < frames; f++) {
      const frame = new Float32Array(32);
      for (let b = 0; b < 32; b++) frame[b] = data[f * 32 + b] / 10 + 2;
      this.melBuf.push(frame);
    }
    if (this.melBuf.length > MEL_MAX) this.melBuf.splice(0, this.melBuf.length - MEL_MAX);

    // One embedding from the most recent 76 mel frames.
    const window = this.melBuf.slice(-MEL_WINDOW);
    if (window.length < MEL_WINDOW) return null;
    const embIn = new Float32Array(MEL_WINDOW * 32);
    for (let i = 0; i < MEL_WINDOW; i++) embIn.set(window[i], i * 32);
    const embOut = await this.emb.run({
      input_1: new ort.Tensor("float32", embIn, [1, MEL_WINDOW, 32, 1]),
    });
    const e = embOut[this.emb.outputNames[0]].data as Float32Array; // 96
    this.feat.push(Float32Array.from(e.slice(0, EMB_DIM)));
    if (this.feat.length > FEAT_MAX) this.feat.splice(0, this.feat.length - FEAT_MAX);

    // Wakeword score from the last 16 embeddings.
    if (this.feat.length < WW_FRAMES) return null;
    const wwIn = new Float32Array(WW_FRAMES * EMB_DIM);
    const last = this.feat.slice(-WW_FRAMES);
    for (let i = 0; i < WW_FRAMES; i++) wwIn.set(last[i], i * EMB_DIM);
    const wwOut = await this.ww.run({
      "x.1": new ort.Tensor("float32", wwIn, [1, WW_FRAMES, EMB_DIM]),
    });
    return (wwOut[this.ww.outputNames[0]].data as Float32Array)[0];
  }
}
