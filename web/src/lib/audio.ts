// Audio helpers for the Gemini Live duplex stream.
// Input to Gemini: 16-bit PCM, 16 kHz, mono. Output from Gemini: 24 kHz PCM.

export function floatTo16BitPCM(input: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

/** Downsample a Float32 buffer from `inRate` to `outRate` (simple averaging). */
export function downsample(
  input: Float32Array,
  inRate: number,
  outRate: number,
): Float32Array {
  if (outRate >= inRate) return input;
  const ratio = inRate / outRate;
  const newLen = Math.round(input.length / ratio);
  const out = new Float32Array(newLen);
  let offsetOut = 0;
  let offsetIn = 0;
  while (offsetOut < newLen) {
    const nextIn = Math.round((offsetOut + 1) * ratio);
    let sum = 0;
    let count = 0;
    for (let i = offsetIn; i < nextIn && i < input.length; i++) {
      sum += input[i];
      count++;
    }
    out[offsetOut] = count > 0 ? sum / count : 0;
    offsetOut++;
    offsetIn = nextIn;
  }
  return out;
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = "";
  const bytes = new Uint8Array(buffer);
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

export function base64ToInt16(b64: string): Int16Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer);
}

/** Streaming player for 24 kHz PCM16 chunks from Gemini. */
export class PcmPlayer {
  private ctx: AudioContext;
  private nextTime = 0;
  private readonly rate: number;
  onStart?: () => void;
  onIdle?: () => void;
  private active = 0;

  constructor(rate = 24000) {
    this.rate = rate;
    this.ctx = new AudioContext({ sampleRate: rate });
  }

  resume() {
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  push(pcm: Int16Array) {
    if (pcm.length === 0) return;
    const buf = this.ctx.createBuffer(1, pcm.length, this.rate);
    const channel = buf.getChannelData(0);
    for (let i = 0; i < pcm.length; i++) channel[i] = pcm[i] / 0x8000;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);

    const now = this.ctx.currentTime;
    if (this.nextTime < now) this.nextTime = now + 0.02;
    if (this.active === 0) this.onStart?.();
    this.active++;
    src.onended = () => {
      this.active--;
      if (this.active === 0) this.onIdle?.();
    };
    src.start(this.nextTime);
    this.nextTime += buf.duration;
  }

  async close() {
    try {
      await this.ctx.close();
    } catch {
      /* ignore */
    }
  }
}
