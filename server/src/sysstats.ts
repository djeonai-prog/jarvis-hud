import { cpus, totalmem, freemem, loadavg } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export interface SysStat {
  cpu: number; // 0..100 (% busy across cores)
  ram: number; // 0..100 (% used)
  ramUsedGb: number;
  ramTotalGb: number;
  disk: number; // 0..100 (% used on /)
  diskFreeGb: number;
  netDown: number; // bytes/sec
  netUp: number; // bytes/sec
  pingMs: number | null;
  load: number; // 1-min load average
}

function cpuTotals(): { idle: number; total: number } {
  let idle = 0;
  let total = 0;
  for (const c of cpus()) {
    for (const t of Object.values(c.times)) total += t;
    idle += c.times.idle;
  }
  return { idle, total };
}

async function netCounters(iface: string): Promise<{ rx: number; tx: number } | null> {
  try {
    // netstat -ibn: columns include Ibytes / Obytes for each interface row.
    const { stdout } = await run("netstat", ["-ibn"], { timeout: 4000 });
    for (const line of stdout.split("\n")) {
      const cols = line.trim().split(/\s+/);
      if (cols[0] !== iface) continue;
      // Find the Link# row (has full byte counters). Look for numeric Ibytes/Obytes.
      // Layout: Name Mtu Network Address Ipkts Ierrs Ibytes Opkts Oerrs Obytes Coll
      const nums = cols.filter((c) => /^\d+$/.test(c)).map(Number);
      if (nums.length >= 5) {
        // Heuristic: Ibytes and Obytes are the larger counters on the Link row.
        const rx = nums[2];
        const tx = nums[5] ?? nums[nums.length - 2];
        if (Number.isFinite(rx) && Number.isFinite(tx)) return { rx, tx };
      }
    }
  } catch {
    /* ignore */
  }
  return null;
}

async function defaultIface(): Promise<string> {
  try {
    const { stdout } = await run("route", ["-n", "get", "default"], { timeout: 3000 });
    const m = stdout.match(/interface:\s*(\w+)/);
    return m?.[1] ?? "en0";
  } catch {
    return "en0";
  }
}

async function diskUsage(): Promise<{ pct: number; freeGb: number }> {
  try {
    const { stdout } = await run("df", ["-k", "/"], { timeout: 4000 });
    const line = stdout.trim().split("\n").at(-1) ?? "";
    const cols = line.split(/\s+/);
    const avail = Number(cols[3]); // KB
    const capacity = Number((cols[4] ?? "0").replace("%", ""));
    return { pct: capacity, freeGb: avail / 1024 / 1024 };
  } catch {
    return { pct: 0, freeGb: 0 };
  }
}

async function pingMs(): Promise<number | null> {
  try {
    const { stdout } = await run("ping", ["-c", "1", "-t", "1", "1.1.1.1"], {
      timeout: 3000,
    });
    const m = stdout.match(/time[=<]([\d.]+)\s*ms/);
    return m ? Number(m[1]) : null;
  } catch {
    return null;
  }
}

/**
 * Stream live machine telemetry. Calls `onSample` every `intervalMs`. Returns a
 * stop function. CPU/RAM are cheap every tick; disk/ping are throttled.
 */
export function startSysStats(
  onSample: (s: SysStat) => void,
  intervalMs = 1500,
): () => void {
  let prevCpu = cpuTotals();
  let iface = "en0";
  let prevNet: { rx: number; tx: number } | null = null;
  let prevNetAt = Date.now();
  let lastDisk = { pct: 0, freeGb: 0 };
  let lastPing: number | null = null;
  let tick = 0;
  let stopped = false;

  void defaultIface().then(async (i) => {
    iface = i;
    prevNet = await netCounters(iface);
    prevNetAt = Date.now();
  });

  const sample = async () => {
    if (stopped) return;
    // CPU
    const now = cpuTotals();
    const idleDiff = now.idle - prevCpu.idle;
    const totalDiff = now.total - prevCpu.total;
    prevCpu = now;
    const cpu = totalDiff > 0 ? Math.max(0, Math.min(100, 100 - (100 * idleDiff) / totalDiff)) : 0;

    // RAM
    const total = totalmem();
    const used = total - freemem();
    const ram = (used / total) * 100;

    // Net throughput (bytes/sec)
    let netDown = 0;
    let netUp = 0;
    const net = await netCounters(iface);
    const dt = (Date.now() - prevNetAt) / 1000;
    if (net && prevNet && dt > 0) {
      netDown = Math.max(0, (net.rx - prevNet.rx) / dt);
      netUp = Math.max(0, (net.tx - prevNet.tx) / dt);
    }
    if (net) {
      prevNet = net;
      prevNetAt = Date.now();
    }

    // Disk every 8 ticks, ping every 4 ticks (cheaper cadence).
    if (tick % 8 === 0) lastDisk = await diskUsage();
    if (tick % 4 === 0) lastPing = await pingMs();
    tick++;

    onSample({
      cpu,
      ram,
      ramUsedGb: used / 1024 ** 3,
      ramTotalGb: total / 1024 ** 3,
      disk: lastDisk.pct,
      diskFreeGb: lastDisk.freeGb,
      netDown,
      netUp,
      pingMs: lastPing,
      load: loadavg()[0],
    });
  };

  const timer = setInterval(() => void sample(), intervalMs);
  void sample();
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
