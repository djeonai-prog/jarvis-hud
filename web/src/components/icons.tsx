import type { ReactNode, SVGProps } from "react";

/**
 * Thin-line HUD icon set (stroke = currentColor). Sized via font/`size` prop.
 * No emoji anywhere in the UI — these match the Stark/JARVIS aesthetic.
 */
type P = SVGProps<SVGSVGElement> & { size?: number };

function Svg({ size = 20, children, ...rest }: P & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      {children}
    </svg>
  );
}

export const Icon = {
  globe: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.5 2.5 2.5 15.5 0 18M12 3c-2.5 2.5-2.5 15.5 0 18" />
    </Svg>
  ),
  compass: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5 13 13l-4.5 2.5L11 11z" />
    </Svg>
  ),
  music: (p: P) => (
    <Svg {...p}>
      <path d="M9 18V6l10-2v12" />
      <circle cx="6" cy="18" r="2.5" />
      <circle cx="16" cy="16" r="2.5" />
    </Svg>
  ),
  folder: (p: P) => (
    <Svg {...p}>
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Svg>
  ),
  note: (p: P) => (
    <Svg {...p}>
      <path d="M6 3h9l5 5v13H6z" />
      <path d="M15 3v5h5M9 12h7M9 16h7" />
    </Svg>
  ),
  mail: (p: P) => (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </Svg>
  ),
  chat: (p: P) => (
    <Svg {...p}>
      <path d="M4 5h16v11H8l-4 3z" />
      <path d="M8 9h8M8 12h5" />
    </Svg>
  ),
  terminal: (p: P) => (
    <Svg {...p}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="m7 9 3 3-3 3M13 15h4" />
    </Svg>
  ),
  download: (p: P) => (
    <Svg {...p}>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4M5 21h14" />
    </Svg>
  ),
  image: (p: P) => (
    <Svg {...p}>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="8.5" cy="9.5" r="1.5" />
      <path d="m3 17 5-5 4 4 3-3 6 6" />
    </Svg>
  ),
  document: (p: P) => (
    <Svg {...p}>
      <path d="M6 3h9l5 5v13H6z" />
      <path d="M15 3v5h5M9 13h6M9 17h6" />
    </Svg>
  ),
  calendar: (p: P) => (
    <Svg {...p}>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 9h18M8 3v4M16 3v4" />
    </Svg>
  ),
  camera: (p: P) => (
    <Svg {...p}>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="3.2" />
    </Svg>
  ),
  gear: (p: P) => (
    <Svg {...p}>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" />
    </Svg>
  ),
  lock: (p: P) => (
    <Svg {...p}>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </Svg>
  ),
  power: (p: P) => (
    <Svg {...p}>
      <path d="M12 3v8" />
      <path d="M7 6a8 8 0 1 0 10 0" />
    </Svg>
  ),
  mic: (p: P) => (
    <Svg {...p}>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M6 11a6 6 0 0 0 12 0M12 17v4" />
    </Svg>
  ),
  stop: (p: P) => (
    <Svg {...p}>
      <rect x="6" y="6" width="12" height="12" rx="1.5" />
    </Svg>
  ),
  speaker: (p: P) => (
    <Svg {...p}>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M16 9a4 4 0 0 1 0 6M18.5 7a7 7 0 0 1 0 10" />
    </Svg>
  ),
  speakerOff: (p: P) => (
    <Svg {...p}>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="m16 10 4 4M20 10l-4 4" />
    </Svg>
  ),
  minimize: (p: P) => (
    <Svg {...p}>
      <path d="M6 18h12" />
    </Svg>
  ),
  expand: (p: P) => (
    <Svg {...p}>
      <path d="M4 9V4h5M20 15v5h-5M20 9V4h-5M4 15v5h5" />
    </Svg>
  ),
  close: (p: P) => (
    <Svg {...p}>
      <path d="M6 6l12 12M18 6 6 18" />
    </Svg>
  ),
  cpu: (p: P) => (
    <Svg {...p}>
      <rect x="7" y="7" width="10" height="10" rx="1" />
      <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
    </Svg>
  ),
  signal: (p: P) => (
    <Svg {...p}>
      <path d="M4 20v-4M9 20v-8M14 20v-12M19 20V5" />
    </Svg>
  ),
};

export type IconName = keyof typeof Icon;
