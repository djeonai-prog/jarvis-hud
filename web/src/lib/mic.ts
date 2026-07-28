/**
 * Shared microphone selection. The Mac mini has no built-in mic, so the input
 * device (e.g. an iPhone via Continuity, or AirPods) must be chosen explicitly.
 * Both the wake-word and dictation hooks open the mic through getMicStream().
 */

const KEY = "tania.micId";
let currentMicId = (typeof localStorage !== "undefined" && localStorage.getItem(KEY)) || "";

export function getMicId(): string {
  return currentMicId;
}

export function setMicId(id: string): void {
  currentMicId = id;
  try {
    if (id) localStorage.setItem(KEY, id);
    else localStorage.removeItem(KEY);
  } catch {
    /* private mode */
  }
}

const BASE: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: true,
  noiseSuppression: true,
};

/** Open the chosen mic; fall back to the system default if it's unavailable. */
export async function getMicStream(): Promise<MediaStream> {
  if (currentMicId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: { ...BASE, deviceId: { exact: currentMicId } },
      });
    } catch {
      setMicId(""); // chosen device vanished — forget it and use default
    }
  }
  return navigator.mediaDevices.getUserMedia({ audio: BASE });
}

export async function listMicInputs(): Promise<MediaDeviceInfo[]> {
  const all = await navigator.mediaDevices.enumerateDevices();
  return all.filter((d) => d.kind === "audioinput");
}
