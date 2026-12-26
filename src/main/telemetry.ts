import fs from "fs/promises"
import os from "os"
import { runCommand } from "./processes.ts"

/** Slower readings from Windows. null means this PC doesn't report it. */
export interface Hardware {
  gpuLoad: number | null
  gpuMemoryUsed: number | null
  gpuTemperature: number | null
  gpuFan: number | null
  cpuMhz: number | null
  download: number | null
  upload: number | null
  powerPlan: string | null
}

export interface Telemetry extends Partial<Hardware> {
  cpuLoad: number
  memoryTotal: number
  memoryUsed: number
  diskTotal: number | null
  diskUsed: number | null
  uptimeSeconds: number
}

// CIM class names are the same in every Windows language, performance counter names are not
const HARDWARE = `
function Read-Safe([scriptblock]$read) { try { & $read } catch { $null } }
$perf = 'Win32_PerfFormattedData_'
$gpu = Read-Safe {
  # every program has its own entry; add them up for each graphics card and use the busiest card
  $sums = @{}
  Get-CimInstance ($perf + 'GPUPerformanceCounters_GPUEngine') -Filter "Name LIKE '%engtype[_]3D%'" | ForEach-Object {
    if ($_.Name -match 'luid_\\w+?_phys') { $sums[$Matches[0]] += [double]$_.UtilizationPercentage }
  }
  if ($sums.Count) { ($sums.Values | Measure-Object -Maximum).Maximum }
}
$vram = Read-Safe { (Get-CimInstance ($perf + 'GPUPerformanceCounters_GPUAdapterMemory') | Measure-Object DedicatedUsage -Maximum).Maximum }
$cpu = Read-Safe { Get-CimInstance ($perf + 'Counters_ProcessorInformation') -Filter "Name='_Total'" }
$net = Read-Safe { Get-CimInstance ($perf + 'Tcpip_NetworkInterface') | Sort-Object BytesTotalPersec -Descending | Select-Object -First 1 }
$nvidia = Read-Safe { @((nvidia-smi --query-gpu=temperature.gpu,fan.speed --format=csv,noheader,nounits) -split '\\r?\\n')[0] -split ',\\s*' }
ConvertTo-Json -Compress @{
  gpuLoad = $gpu
  gpuMemoryUsed = $vram
  gpuTemperature = $(if ($nvidia) { $nvidia[0] -as [int] })
  gpuFan = $(if ($nvidia) { $nvidia[1] -as [int] })
  cpuMhz = $(if ($cpu.ProcessorFrequency) { [int]($cpu.ProcessorFrequency * $cpu.PercentProcessorPerformance / 100) })
  download = $net.BytesReceivedPersec
  upload = $net.BytesSentPersec
  powerPlan = [string](Read-Safe { powercfg /getactivescheme })
}`

export async function readHardware(): Promise<Hardware> {
  // PowerShell 5 writes a missing value as {}
  const read = JSON.parse(await runCommand(HARDWARE), (key, value) =>
    key && typeof value === "object" ? null : value,
  )
  return { ...read, gpuLoad: read.gpuLoad === null ? null : Math.min(100, read.gpuLoad) }
}

type CpuTimes = os.CpuInfo["times"]

/** How busy the CPU was between two readings of os.cpus(), in percent. */
export function cpuLoad(before: { times: CpuTimes }[], after: { times: CpuTimes }[]): number {
  const add = (cpus: { times: CpuTimes }[]): { idle: number; total: number } => ({
    idle: cpus.reduce((sum, { times }) => sum + times.idle, 0),
    total: cpus.reduce((sum, { times }) => sum + Object.values(times).reduce((a, b) => a + b), 0),
  })
  const [a, b] = [add(before), add(after)]
  const total = b.total - a.total
  return total > 0 ? (1 - (b.idle - a.idle) / total) * 100 : 0
}

const HARDWARE_MS = 4000
let lastCpus = os.cpus()
let hardware: Partial<Hardware> = {}
let hardwareAt = 0
let reading = false

/** Answers right away. The slow readings are refreshed in the background, one at a time. */
export async function readTelemetry(): Promise<Telemetry> {
  if (!reading && Date.now() - hardwareAt > HARDWARE_MS) {
    reading = true
    readHardware()
      .catch(() => ({}))
      .then((result) => {
        hardware = result
        hardwareAt = Date.now()
        reading = false
      })
  }

  const cpus = os.cpus()
  const load = cpuLoad(lastCpus, cpus)
  lastCpus = cpus
  const disk = await fs.statfs(`${process.env.SystemDrive || "C:"}\\`).catch(() => null)
  return {
    ...hardware,
    cpuLoad: load,
    memoryTotal: os.totalmem(),
    memoryUsed: os.totalmem() - os.freemem(),
    diskTotal: disk && disk.blocks * disk.bsize,
    diskUsed: disk && (disk.blocks - disk.bfree) * disk.bsize,
    uptimeSeconds: os.uptime(),
  }
}
