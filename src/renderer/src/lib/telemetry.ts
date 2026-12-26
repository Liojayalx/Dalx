import { useEffect, useState } from "react"
import log from "electron-log/renderer"
import { invoke } from "@/lib/electron"

const REFRESH_MS = 2000
export const KEEP_MS = 5 * 60 * 1000

export interface Sample {
  at: number
  reading: any
}

// kept while the app is open, so switching pages doesn't clear the charts
let samples: Sample[] = []

/** Live readings, refreshed only while a page that shows them is open and visible. */
export function useTelemetry(): { now: any; samples: Sample[] } {
  const [, redraw] = useState(0)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let active = true
    const refresh = async (): Promise<void> => {
      if (!document.hidden) {
        try {
          const reading = await invoke({ channel: "telemetry:read" })
          const at = Date.now()
          samples = [...samples.filter((s) => at - s.at < KEEP_MS), { at, reading }]
          if (active) redraw(at)
        } catch (err) {
          log.error("Failed to read telemetry:", err)
        }
      }
      if (active) timer = setTimeout(refresh, REFRESH_MS)
    }
    refresh()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])
  return { now: samples.at(-1)?.reading ?? null, samples }
}

export const gigabytes = (bytes?: number | null): string =>
  bytes ? `${(bytes / 1024 ** 3).toFixed(1)} GB` : "Unknown"

export const speed = (bytes?: number | null): string => {
  if (bytes == null) return "Unknown"
  const mbps = (bytes * 8) / 1e6
  return mbps < 1 ? `${Math.round(mbps * 1000)} Kbps` : `${mbps.toFixed(1)} Mbps`
}

export const share = (used?: number | null, total?: number | null): number | null =>
  used != null && total ? (used / total) * 100 : null
