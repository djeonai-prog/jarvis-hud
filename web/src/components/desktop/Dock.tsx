import { Icon, type IconName } from "../icons.js";

interface DockItem {
  label: string;
  icon: IconName;
  cmd: string;
}

const ITEMS: DockItem[] = [
  { label: "Downloads", icon: "download", cmd: "Open the Downloads folder in Finder" },
  { label: "Music", icon: "music", cmd: "Open Spotify" },
  { label: "Photos", icon: "image", cmd: "Open Photos" },
  { label: "Documents", icon: "document", cmd: "Open the Documents folder in Finder" },
  { label: "Calendar", icon: "calendar", cmd: "Open Calendar" },
  { label: "Screenshot", icon: "camera", cmd: "Take a screenshot of my screen" },
];

export function Dock({
  onCommand,
  disabled,
}: {
  onCommand: (text: string) => void;
  disabled: boolean;
}) {
  return (
    <div className="flex items-end gap-5 pointer-events-auto">
      {ITEMS.map((it) => {
        const Glyph = Icon[it.icon];
        return (
          <button
            key={it.label}
            onClick={() => onCommand(it.cmd)}
            disabled={disabled}
            className="group flex flex-col items-center gap-1 disabled:opacity-40"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-full border border-hud-cyan/40 bg-black/40 text-hud-cyan shadow-glow transition-all group-hover:border-hud-cyan group-hover:bg-hud-cyan/15 group-hover:-translate-y-1">
              <Glyph size={20} />
            </span>
            <span className="font-head tracking-widest text-[9px] text-hud-muted group-hover:text-hud-cyan">
              {it.label.toUpperCase()}
            </span>
          </button>
        );
      })}
    </div>
  );
}
