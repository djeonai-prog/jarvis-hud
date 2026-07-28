/** Static cinematic chrome — corner brackets only. The top bar, rails and
 * status line are now owned by the desktop layout (TopBar / StatusStrip). */
export function HudFrame() {
  return (
    <div className="pointer-events-none fixed inset-0 z-[15]">
      <Bracket className="top-2 left-2" />
      <Bracket className="top-2 right-2 rotate-90" />
      <Bracket className="bottom-2 right-2 rotate-180" />
      <Bracket className="bottom-2 left-2 -rotate-90" />
    </div>
  );
}

function Bracket({ className }: { className: string }) {
  return (
    <span
      className={`absolute h-6 w-6 border-t-2 border-l-2 border-hud-cyan/40 ${className}`}
    />
  );
}
