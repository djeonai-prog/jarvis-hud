/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        hud: {
          bg: "#03060a",
          panel: "#06101a",
          cyan: "#19d2ff",
          cyandim: "#0b6e86",
          amber: "#ffb02e",
          amberdim: "#7a5410",
          grid: "#0e2230",
          text: "#bfe9f7",
          muted: "#5f8499",
        },
      },
      fontFamily: {
        display: ["Orbitron", "Rajdhani", "system-ui", "sans-serif"],
        head: ["Rajdhani", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glow: "0 0 20px rgba(25,210,255,0.35), inset 0 0 12px rgba(25,210,255,0.15)",
        glowamber:
          "0 0 20px rgba(255,176,46,0.35), inset 0 0 12px rgba(255,176,46,0.12)",
      },
      keyframes: {
        scan: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100%)" },
        },
        flicker: {
          "0%,100%": { opacity: "1" },
          "50%": { opacity: "0.82" },
        },
        sweep: {
          "0%": { transform: "rotate(0deg)" },
          "100%": { transform: "rotate(360deg)" },
        },
      },
      animation: {
        scan: "scan 7s linear infinite",
        flicker: "flicker 4s ease-in-out infinite",
        sweep: "sweep 12s linear infinite",
        "spin-slow": "sweep 2s linear infinite",
      },
    },
  },
  plugins: [],
};
