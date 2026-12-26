import { execFile } from "child_process"
import { randomUUID } from "crypto"
import fs from "fs/promises"
import os from "os"
import path from "path"
import { readTelemetry } from "./telemetry.ts"

export interface Run {
  id: string
  at: number
  group: "before" | "after"
  app: string
  frames: number
  seconds: number
  averageFps: number
  low1: number
  low01: number | null
  frameTime: number
  deviation: number
  stutters: number
  limit: "GPU" | "CPU" | null
  displayLatency: number | null
  clickLatency: number | null
  chart: number[]
  cpu: number | null
  gpu: number | null
  memory: number | null
  temperature: number | null
}

const average = (values: number[]): number => values.reduce((a, b) => a + b, 0) / values.length
const median = (values: number[]): number => [...values].sort((a, b) => a - b)[values.length >> 1]

/** FPS of the slowest part of the frames: their average frame time, turned into FPS. */
const low = (slowestFirst: number[], part: number): number =>
  1000 / average(slowestFirst.slice(0, Math.max(1, Math.round(slowestFirst.length * part))))

/** Reads a PresentMon recording. Without a name, it takes the app that drew the most frames. */
export function parseCapture(
  csv: string,
  name?: string,
): Omit<Run, "id" | "at" | "group" | "cpu" | "gpu" | "memory" | "temperature"> {
  const [header, ...lines] = csv
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/)
  const columns = header.split(",")
  const column = (...names: string[]): number =>
    names.map((n) => columns.indexOf(n)).find((i) => i >= 0) ?? -1
  const app = column("Application")
  const chain = column("SwapChainAddress")
  const time = column("MsBetweenPresents", "FrameTime")
  if (app < 0 || time < 0) throw new Error("PresentMon gave a recording this app can't read")

  // a program can draw to several places at once; mixing them would make up frames
  const groups = new Map<string, string[][]>()
  for (const line of lines) {
    const row = line.split(",")
    const process = row[app]?.toLowerCase()
    if (!process || (name ? process !== name.toLowerCase() : process === "dwm.exe")) continue
    const key = `${process}|${row[chain]}`
    groups.set(key, [...(groups.get(key) ?? []), row])
  }
  const rows = [...groups.values()].sort((a, b) => b.length - a.length)[0] ?? []
  const numbers = (i: number): number[] =>
    i < 0 ? [] : rows.map((row) => parseFloat(row[i])).filter((n) => Number.isFinite(n) && n > 0)

  const times = numbers(time)
  if (times.length < 100) {
    throw new Error("Not enough frames. Start the game, make sure it's moving, and try again.")
  }
  const total = times.reduce((a, b) => a + b, 0)
  const slowest = [...times].sort((a, b) => b - a)
  const typical = median(times)
  const mean = average(times)
  const busy = numbers(column("MsGPUBusy", "GPUBusy"))
  const display = numbers(column("DisplayLatency", "MsUntilDisplayed"))
  const click = numbers(column("MsClickToPhotonLatency", "ClickToPhotonLatency"))
  const step = Math.ceil(times.length / 300)

  return {
    app: rows[0][app],
    frames: times.length,
    seconds: total / 1000,
    averageFps: 1000 / mean,
    low1: low(slowest, 0.01),
    // the slowest 0.1% of a short run is one or two frames, which says nothing
    low01: times.length >= 3000 ? low(slowest, 0.001) : null,
    frameTime: typical,
    deviation: Math.sqrt(average(times.map((t) => (t - mean) ** 2))),
    stutters: times.filter((t) => t > typical * 2.5 && t - typical > 8).length,
    limit: busy.length ? (median(busy) > typical * 0.9 ? "GPU" : "CPU") : null,
    displayLatency: display.length ? average(display) : null,
    clickLatency: click.length >= 5 ? average(click) : null,
    // the worst frame of each step, so spikes stay visible
    chart: Array.from({ length: Math.ceil(times.length / step) }, (_, i) =>
      Math.max(...times.slice(i * step, (i + 1) * step)),
    ),
  }
}

// 95% confidence, by degrees of freedom
const T_95 = [12.7, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23]

/** Did it get better? Only says so when the runs differ by more than they do among themselves. */
export function compare(
  before: number[],
  after: number[],
): { change: number; margin: number | null; clear: boolean } {
  const [a, b] = [average(before), average(after)]
  const change = ((b - a) / a) * 100
  if (before.length < 2 || after.length < 2) return { change, margin: null, clear: false }
  const spread = (values: number[], mean: number): number =>
    values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1) / values.length
  const [va, vb] = [spread(before, a), spread(after, b)]
  const freedom =
    (va + vb) ** 2 / (va ** 2 / (before.length - 1) + vb ** 2 / (after.length - 1)) || 1
  const t = T_95[Math.min(T_95.length, Math.max(1, Math.floor(freedom))) - 1]
  const margin = ((t * Math.sqrt(va + vb)) / a) * 100
  return { change, margin, clear: Math.abs(change) > margin }
}

let recording = false

export async function record(
  exe: string,
  { group, seconds, app }: { group: Run["group"]; seconds: number; app?: string },
): Promise<Run> {
  if (recording) throw new Error("A recording is already running")
  recording = true
  const file = path.join(os.tmpdir(), `nexus-x-${randomUUID()}.csv`)
  const samples: Awaited<ReturnType<typeof readTelemetry>>[] = []
  const timer = setInterval(() => {
    readTelemetry().then(
      (sample) => samples.push(sample),
      () => {},
    )
  }, 2000)
  try {
    const args = ["--output_file", file, "--timed", String(Math.min(120, Math.max(10, seconds)))]
    args.push("--terminate_after_timed", "--no_console_stats", "--stop_existing_session")
    args.push("--session_name", "NexusX")
    await new Promise<void>((resolve, reject) => {
      execFile(exe, args, { windowsHide: true, timeout: 150_000 }, (error, stdout, stderr) =>
        error ? reject(new Error(stderr.trim() || stdout.trim() || error.message)) : resolve(),
      )
    })
    const csv = await fs.readFile(file, "utf8").catch(() => {
      throw new Error("Nothing was drawn on screen while recording")
    })
    const mean = (pick: (s: (typeof samples)[0]) => number | null | undefined): number | null => {
      const values = samples.map(pick).filter((v): v is number => v != null)
      return values.length ? average(values) : null
    }
    return {
      id: randomUUID(),
      at: Date.now(),
      group,
      ...parseCapture(csv, app),
      cpu: mean((s) => s.cpuLoad),
      gpu: mean((s) => s.gpuLoad),
      memory: mean((s) => (s.memoryUsed / s.memoryTotal) * 100),
      temperature: mean((s) => s.gpuTemperature),
    }
  } finally {
    clearInterval(timer)
    recording = false
    await fs.rm(file, { force: true })
  }
}
