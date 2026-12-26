import fs from "fs/promises"
import os from "os"
import { spawn, type ChildProcess } from "child_process"
import { once } from "events"
import { createInterface, type Interface } from "readline"

/** Slower readings from Windows. null means this PC doesn't report it. */
export interface Hardware {
  gpuLoad: number | null
  gpuMemoryUsed: number | null
  gpuTemperature: number | null
  gpuFanRpm: number | null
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

// The reading Task Manager uses for graphics temperature. It works for every brand and needs no driver.
export const GPU_SENSORS = `
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class GpuSensors {
  [StructLayout(LayoutKind.Sequential)] struct AdapterList { public uint Count; public IntPtr Adapters; }
  [StructLayout(LayoutKind.Sequential)] struct Query { public uint Handle; public int Type; public IntPtr Data; public uint Size; }
  [StructLayout(LayoutKind.Sequential)] struct PerfData {
    public uint Index; public ulong MemoryClock, MaxMemoryClock, MaxMemoryClockOC, MemoryBandwidth, PcieBandwidth;
    public uint FanRpm, Power, Temperature; public byte PowerState;
  }
  [DllImport("gdi32.dll")] static extern int D3DKMTEnumAdapters2(ref AdapterList list);
  [DllImport("gdi32.dll")] static extern int D3DKMTQueryAdapterInfo(ref Query query);
  [DllImport("gdi32.dll")] static extern int D3DKMTCloseAdapter(ref uint handle);

  // one "status temperature fan" line per graphics card, the temperature in tenths of a degree
  public static string[] Read() {
    const int AdapterSize = 20; // handle, LUID (8 bytes), sources, flag
    var result = new List<string>();
    var list = new AdapterList();
    int status = D3DKMTEnumAdapters2(ref list);
    if (status != 0) throw new Exception("EnumAdapters2 " + status);
    list.Adapters = Marshal.AllocHGlobal((int)list.Count * AdapterSize);
    IntPtr data = Marshal.AllocHGlobal(Marshal.SizeOf(typeof(PerfData)));
    try {
      status = D3DKMTEnumAdapters2(ref list);
      if (status != 0) throw new Exception("EnumAdapters2 " + status);
      for (int i = 0; i < list.Count; i++) {
        uint handle = (uint)Marshal.ReadInt32(list.Adapters, i * AdapterSize);
        try {
          Marshal.StructureToPtr(new PerfData(), data, false);
          var query = new Query { Handle = handle, Type = 62, Data = data, Size = (uint)Marshal.SizeOf(typeof(PerfData)) };
          status = D3DKMTQueryAdapterInfo(ref query);
          var perf = (PerfData)Marshal.PtrToStructure(data, typeof(PerfData));
          result.Add(status + " " + perf.Temperature + " " + perf.FanRpm);
        } finally { D3DKMTCloseAdapter(ref handle); }
      }
    } finally { Marshal.FreeHGlobal(data); Marshal.FreeHGlobal(list.Adapters); }
    return result.ToArray();
  }
}
'@`

// CIM class names are the same in every Windows language, performance counter names are not
const HARDWARE = `
$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8
function Read-Safe([scriptblock]$read) { try { & $read } catch { $null } }
Read-Safe {${GPU_SENSORS}
}
$perf = 'Win32_PerfFormattedData_'
# answers each line it is sent, and stops when the app closes the pipe
while ($null -ne [Console]::In.ReadLine()) {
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
  ConvertTo-Json -Compress @{
    gpuLoad = $gpu
    gpuMemoryUsed = $vram
    gpuSensors = @(Read-Safe { [GpuSensors]::Read() })
    cpuMhz = $(if ($cpu.ProcessorFrequency) { [int]($cpu.ProcessorFrequency * $cpu.PercentProcessorPerformance / 100) })
    download = $net.BytesReceivedPersec
    upload = $net.BytesSentPersec
    powerPlan = [string](Read-Safe { powercfg /getactivescheme })
  }
}`

/** Temperature and fan speed of the warmest graphics card, from the lines GpuSensors.Read gives. */
export function readSensors(
  lines: (string | null)[],
): Pick<Hardware, "gpuTemperature" | "gpuFanRpm"> {
  const [warmest] = lines
    .map((line) => (line ?? "").split(" ").map(Number))
    // 0 means the card doesn't report it
    .filter(([status, temperature]) => status === 0 && temperature > 0 && temperature < 1500)
    .sort((a, b) => b[1] - a[1])
  return {
    gpuTemperature: warmest ? Math.round(warmest[1] / 10) : null,
    gpuFanRpm: warmest?.[2] || null,
  }
}

const TIMEOUT_MS = 30_000
const IDLE_MS = 10_000
let reader: { child: ChildProcess; lines: Interface; closed: AbortSignal } | null = null
let idle: NodeJS.Timeout

// one PowerShell stays open while the dashboard is, so it isn't started again for every reading
function openReader(): NonNullable<typeof reader> {
  const child = spawn("powershell.exe", ["-NoProfile", "-Command", HARDWARE], {
    windowsHide: true,
    stdio: ["pipe", "pipe", "ignore"],
  })
  const closed = new AbortController()
  const close = (): void => {
    if (reader?.child === child) reader = null
    closed.abort()
  }
  child.on("error", close).on("exit", close)
  child.stdin.on("error", close)
  return { child, lines: createInterface({ input: child.stdout }), closed: closed.signal }
}

export async function readHardware(): Promise<Hardware> {
  clearTimeout(idle)
  reader ??= openReader()
  const { child, lines, closed } = reader
  try {
    const answer = once(lines, "line", {
      signal: AbortSignal.any([closed, AbortSignal.timeout(TIMEOUT_MS)]),
    })
    child.stdin!.write("\n")
    const [line] = await answer
    // PowerShell 5 writes a missing value as {}
    const { gpuSensors, ...read } = JSON.parse(line, (key, value) =>
      key && typeof value === "object" && !Array.isArray(value) ? null : value,
    )
    return {
      ...read,
      ...readSensors(gpuSensors),
      gpuLoad: read.gpuLoad === null ? null : Math.min(100, read.gpuLoad),
    }
  } catch (error) {
    child.kill()
    throw error
  } finally {
    idle = setTimeout(() => child.stdin!.end(), IDLE_MS)
  }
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
