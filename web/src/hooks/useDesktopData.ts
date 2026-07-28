import { useEffect, useState } from "react";

// ── Clock ──────────────────────────────────────────────────────────────────
export interface ClockData {
  time: string; // 18:30:58
  hm: string; // 18:30
  day: string; // FRIDAY
  dateNum: string; // 04
  month: string; // MARCH
  place: string;
}

export function useClock(): ClockData {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    time: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
    hm: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    day: now.toLocaleDateString("en-US", { weekday: "long" }).toUpperCase(),
    dateNum: pad(now.getDate()),
    month: now.toLocaleDateString("en-US", { month: "long" }).toUpperCase(),
    place: Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " "),
  };
}

// ── Now playing ──────────────────────────────────────────────────────────────
export interface NowPlaying {
  playing: boolean;
  app: string;
  title: string;
  artist: string;
}

export function useNowPlaying(): NowPlaying {
  const [np, setNp] = useState<NowPlaying>({ playing: false, app: "", title: "", artist: "" });
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const r = await fetch("/api/nowplaying");
        const d = (await r.json()) as NowPlaying;
        if (alive) setNp(d);
      } catch {
        /* ignore */
      }
    };
    void poll();
    const t = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return np;
}

// ── System info ──────────────────────────────────────────────────────────────
export interface SysInfo {
  host: string;
  os: string;
  uptime: string;
  trash: number;
}

export function useSysInfo(): SysInfo | null {
  const [info, setInfo] = useState<SysInfo | null>(null);
  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const r = await fetch("/api/sysinfo");
        const d = (await r.json()) as SysInfo;
        if (alive) setInfo(d);
      } catch {
        /* ignore */
      }
    };
    void poll();
    const t = setInterval(poll, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return info;
}

// ── Weather (open-meteo, no key; geo via ipapi) ──────────────────────────────
export interface Weather {
  tempC: number;
  code: number;
  label: string;
  place: string;
}

const WX: Record<number, string> = {
  0: "Clear",
  1: "Mostly Clear",
  2: "Partly Cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime Fog",
  51: "Drizzle",
  53: "Drizzle",
  55: "Drizzle",
  61: "Rain",
  63: "Rain",
  65: "Heavy Rain",
  71: "Snow",
  80: "Showers",
  81: "Showers",
  82: "Violent Showers",
  95: "Thunderstorm",
  96: "Thunderstorm",
  99: "Thunderstorm",
};

export function useWeather(): Weather | null {
  const [wx, setWx] = useState<Weather | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const geo = (await (await fetch("https://ipapi.co/json/")).json()) as {
          latitude: number;
          longitude: number;
          city?: string;
        };
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${geo.latitude}&longitude=${geo.longitude}&current=temperature_2m,weather_code`;
        const d = (await (await fetch(url)).json()) as {
          current: { temperature_2m: number; weather_code: number };
        };
        if (!alive) return;
        setWx({
          tempC: Math.round(d.current.temperature_2m),
          code: d.current.weather_code,
          label: WX[d.current.weather_code] ?? "—",
          place: geo.city ?? "",
        });
      } catch {
        /* offline / blocked — widget hides */
      }
    };
    void load();
    const t = setInterval(load, 600000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  return wx;
}
