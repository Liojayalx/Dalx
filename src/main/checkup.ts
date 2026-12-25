import fs from "fs/promises"
import os from "os"
import { runCommand } from "./processes.ts"
import { listStartupApps } from "./startup.ts"

const GB = 1024 ** 3
const POWER_SAVER = "a1841308-3541-4fab-bc81-f71556f20b4a"

/** Everything the checkup looks at. null means Windows didn't tell us. */
export interface Facts {
  /** MSFT_PhysicalDisk values. MediaType: 3 = hard drive, 4 = SSD. HealthStatus: 0 = healthy */
  mediaType: number | null
  healthStatus: number | null
  diskTotal: number | null
  diskFree: number | null
  memoryTotal: number
  memoryFree: number
  startupCount: number | null
  uptimeSeconds: number
  powerPlan: string | null
}

export interface Check {
  id: string
  status: "bad" | "warn" | "good" | "unknown"
  title: string
  detail: string
}

const HARDWARE = `
$disk = $null
try {
  $number = (Get-Partition -DriveLetter $env:SystemDrive[0]).DiskNumber
  $physical = Get-PhysicalDisk | Where-Object DeviceId -eq $number | Select-Object -First 1
  # raw numbers, because the text versions can be translated
  if ($physical) { $disk = $physical.CimInstanceProperties }
} catch {}
$media = $null; $health = $null
if ($disk) { $media = $disk['MediaType'].Value; $health = $disk['HealthStatus'].Value }
ConvertTo-Json -Compress @{ mediaType = $media; healthStatus = $health; powerPlan = [string](powercfg /getactivescheme) }`

export function evaluate(f: Facts): Check[] {
  const checks: Check[] = []
  const add = (id: string, status: Check["status"], title: string, detail: string): void => {
    checks.push({ id, status, title, detail })
  }

  if (f.healthStatus === 1 || f.healthStatus === 2) {
    add(
      "health",
      "bad",
      "Your drive may be failing",
      "Windows reports a problem with it. Back up your files now, then replace the drive.",
    )
  } else if (f.healthStatus === 0) {
    add("health", "good", "Your drive is healthy", "Windows reports no problems with it.")
  } else {
    add("health", "unknown", "Drive health", "Windows didn't report the health of this drive.")
  }

  if (f.mediaType === 3) {
    add(
      "drive",
      "bad",
      "Windows is on a hard drive",
      "This is probably the main thing slowing your PC down. Moving Windows to an SSD helps more than any tweak.",
    )
  } else if (f.mediaType === 4) {
    add("drive", "good", "Windows is on an SSD", "That's the fast kind of drive.")
  } else {
    add("drive", "unknown", "Drive type", "Windows didn't say whether this is an SSD.")
  }

  if (f.diskFree === null || !f.diskTotal) {
    add("space", "unknown", "Free space", "Couldn't read how full your drive is.")
  } else {
    const percent = (f.diskFree / f.diskTotal) * 100
    const detail = `${(f.diskFree / GB).toFixed(0)} GB free of ${(f.diskTotal / GB).toFixed(0)} GB.`
    if (percent < 5) {
      add(
        "space",
        "bad",
        "Your drive is almost full",
        `${detail} Windows needs room for updates and temporary files.`,
      )
    } else if (percent < 15) {
      add("space", "warn", "Your drive is filling up", `${detail} Try to keep about 15% free.`)
    } else {
      add("space", "good", "You have enough free space", detail)
    }
  }

  // Windows reports a little less than what is installed, so 8 GB shows up as about 7.8
  const total = Math.ceil(f.memoryTotal / GB)
  const used = Math.round((1 - f.memoryFree / f.memoryTotal) * 100)
  if (f.memoryTotal < 5 * GB) {
    add(
      "memory",
      "bad",
      `Only ${total} GB of memory`,
      `${used}% is in use. Adding memory would help a lot; 8 GB or more is comfortable.`,
    )
  } else if (used >= 85) {
    add(
      "memory",
      "warn",
      "Your memory is nearly full",
      `${used}% of ${total} GB is in use. Close apps you don't need, or add memory if this happens often.`,
    )
  } else {
    add("memory", "good", "You have enough memory", `${used}% of ${total} GB is in use.`)
  }

  if (f.startupCount === null) {
    add("startup", "unknown", "Startup apps", "Couldn't read which apps open with Windows.")
  } else if (f.startupCount > 8) {
    add(
      "startup",
      "warn",
      `${f.startupCount} apps open when Windows starts`,
      "Turn off the ones you don't need right away to start up faster.",
    )
  } else {
    add(
      "startup",
      "good",
      "Not many startup apps",
      `${f.startupCount} ${f.startupCount === 1 ? "app opens" : "apps open"} when Windows starts.`,
    )
  }

  const days = Math.floor(f.uptimeSeconds / 86400)
  if (days >= 7) {
    add(
      "uptime",
      "warn",
      `No restart for ${days} days`,
      "Choose Restart, not Shut down. With Fast Startup on, shutting down doesn't fully reset Windows.",
    )
  } else {
    add("uptime", "good", "Restarted recently", "Your PC has been restarted in the last week.")
  }

  if (!f.powerPlan) {
    add("power", "unknown", "Power plan", "Couldn't read your power plan.")
  } else if (f.powerPlan.toLowerCase().includes(POWER_SAVER)) {
    add(
      "power",
      "warn",
      "Power saver is on",
      "It slows your PC down to save energy. Balanced is a better choice when plugged in.",
    )
  } else {
    add("power", "good", "Your power plan is fine", "It isn't holding your PC back.")
  }

  const order = { bad: 0, warn: 1, unknown: 2, good: 3 }
  return checks.sort((a, b) => order[a.status] - order[b.status])
}

export async function runCheckup(): Promise<Check[]> {
  // one failed lookup becomes an "unknown" result instead of failing the whole checkup
  const [hardware, disk, startup] = await Promise.all([
    runCommand(HARDWARE)
      .then(JSON.parse)
      .catch(() => null),
    fs.statfs(`${process.env.SystemDrive || "C:"}\\`).catch(() => null),
    listStartupApps().catch(() => null),
  ])

  return evaluate({
    mediaType: hardware?.mediaType ?? null,
    healthStatus: hardware?.healthStatus ?? null,
    powerPlan: hardware?.powerPlan || null,
    diskTotal: disk && disk.blocks * disk.bsize,
    diskFree: disk && disk.bavail * disk.bsize,
    memoryTotal: os.totalmem(),
    memoryFree: os.freemem(),
    startupCount: startup && startup.filter((app) => app.enabled).length,
    uptimeSeconds: os.uptime(),
  })
}
