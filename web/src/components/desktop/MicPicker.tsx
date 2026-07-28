import { useCallback, useEffect, useState } from "react";
import { Icon } from "../icons.js";
import { getMicId, setMicId, listMicInputs } from "../../lib/mic.js";

/**
 * Microphone selector. The Mac mini has no built-in mic, so the user picks the
 * input here — e.g. an iPhone via Continuity, or AirPods. Device labels only
 * appear after mic permission is granted once ("enable").
 */
export function MicPicker({ onChange }: { onChange?: () => void }) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [sel, setSel] = useState(getMicId());

  const refresh = useCallback(async () => {
    try {
      setDevices(await listMicInputs());
    } catch {
      /* enumerate not available */
    }
  }, []);

  useEffect(() => {
    void refresh();
    const md = navigator.mediaDevices;
    md?.addEventListener?.("devicechange", refresh);
    return () => md?.removeEventListener?.("devicechange", refresh);
  }, [refresh]);

  const prime = useCallback(async () => {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      s.getTracks().forEach((t) => t.stop());
    } catch {
      /* denied */
    }
    void refresh();
  }, [refresh]);

  const change = (id: string) => {
    setSel(id);
    setMicId(id);
    onChange?.();
  };

  const hasLabels = devices.some((d) => d.label);

  return (
    <div className="flex items-center gap-1.5 rounded-full border border-hud-cyan/40 bg-black/40 px-2 py-1 text-hud-cyan">
      <Icon.mic size={13} />
      <select
        value={sel}
        onChange={(e) => change(e.target.value)}
        onFocus={refresh}
        title="Choose microphone input"
        className="max-w-[140px] bg-transparent font-head text-[10px] uppercase tracking-widest text-hud-cyan outline-none cursor-pointer [&>option]:bg-hud-bg [&>option]:text-hud-text"
      >
        <option value="">Default input</option>
        {devices.map((d, i) => (
          <option key={d.deviceId} value={d.deviceId}>
            {d.label || `Microphone ${i + 1}`}
          </option>
        ))}
      </select>
      {!hasLabels && (
        <button
          onClick={prime}
          title="Grant mic access to list devices"
          className="font-head text-[9px] uppercase tracking-widest text-hud-amber hover:text-hud-cyan"
        >
          enable
        </button>
      )}
    </div>
  );
}
