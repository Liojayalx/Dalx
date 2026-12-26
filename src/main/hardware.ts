import os from "os"
import { runCommand } from "./processes.ts"

export interface Disk {
  name: string
  type: string
  bus: string
  size: number
  health: string
  temperature: number | null
  wear: number | null
  hours: number | null
}

export interface HardwareInfo {
  build: number
  windows: string
  laptop: boolean
  onBattery: boolean
  cpu: { name: string; cores: number; threads: number; hybrid: boolean }
  gpus: { name: string; driver: string; driverDate: string; memory: number | null }[]
  displays: { name: string; width: number; height: number; hz: number; maxHz: number }[]
  memory: { size: number; speed: number; ratedSpeed: number; slot: string; maker: string }[]
  memorySlots: number | null
  disks: Disk[]
  systemDiskType: string | null
  trim: boolean | null
  board: string
  bios: string
  biosDate: string
  network: { name: string; description: string; speed: number; wifi: boolean; driver: string }[]
  problems: { name: string; code: number }[]
  commit: { used: number; limit: number }
}

// every part is read on its own, so one that fails is left empty instead of losing the rest
const QUERY = `
function Read-Safe([scriptblock]$read) { try { & $read } catch { $null } }
function Get-Day($date) { if ($date) { $date.ToString('yyyy-MM-dd') } else { '' } }
$displays = Read-Safe {
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
public static class Displays {
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Device {
    public int Size;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Name;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Text;
    public int Flags;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Id;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 128)] public string Key;
  }
  [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct Mode {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Device;
    public short Spec, DriverVersion, Size, DriverExtra; public int Fields;
    public int X, Y, Orientation, FixedOutput;
    public short Color, Duplex, YResolution, TTOption, Collate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 32)] public string Form;
    public short LogPixels; public int Bits, Width, Height, DisplayFlags, Hz;
    public int A, B, C, D, E, F, G, H;
  }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplayDevices(string name, int index, ref Device device, int flags);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool EnumDisplaySettings(string name, int index, ref Mode mode);
  // "name|width|height|Hz now|highest Hz at this resolution"
  public static string[] Read() {
    var result = new List<string>();
    var device = new Device(); device.Size = Marshal.SizeOf(typeof(Device));
    for (int i = 0; EnumDisplayDevices(null, i, ref device, 0); i++) {
      if ((device.Flags & 1) == 0) continue;
      var now = new Mode(); now.Size = (short)Marshal.SizeOf(typeof(Mode));
      if (!EnumDisplaySettings(device.Name, -1, ref now)) continue;
      int best = now.Hz;
      var mode = new Mode(); mode.Size = now.Size;
      for (int m = 0; EnumDisplaySettings(device.Name, m, ref mode); m++)
        if (mode.Width == now.Width && mode.Height == now.Height && mode.Hz > best) best = mode.Hz;
      var screen = new Device(); screen.Size = device.Size;
      EnumDisplayDevices(device.Name, 0, ref screen, 0);
      result.Add(screen.Text + "|" + now.Width + "|" + now.Height + "|" + now.Hz + "|" + best);
    }
    return result.ToArray();
  }
}
'@
[Displays]::Read()
}
$os = Read-Safe { Get-CimInstance Win32_OperatingSystem }
$cpu = Read-Safe { Get-CimInstance Win32_Processor | Select-Object -First 1 }
$battery = Read-Safe { Get-CimInstance Win32_Battery | Select-Object -First 1 }
$chassis = Read-Safe { (Get-CimInstance Win32_SystemEnclosure).ChassisTypes }
$board = Read-Safe { Get-CimInstance Win32_BaseBoard }
$bios = Read-Safe { Get-CimInstance Win32_BIOS }
$perf = Read-Safe { Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory }
$disks = Read-Safe { @(Get-PhysicalDisk | ForEach-Object {
  $disk = $_
  $wear = Read-Safe { $disk | Get-StorageReliabilityCounter }
  @{ name = $disk.FriendlyName; type = "$($disk.MediaType)"; bus = "$($disk.BusType)"; size = $disk.Size; health = "$($disk.HealthStatus)"
     temperature = $wear.Temperature; wear = $wear.Wear; hours = $wear.PowerOnHours }
}) }
ConvertTo-Json -Compress -Depth 5 @{
  build = [int]$os.BuildNumber
  windows = "$($os.Caption)"
  laptop = [bool]($battery -or ($chassis | Where-Object { $_ -in 8, 9, 10, 14, 30, 31, 32 }))
  onBattery = [bool]($battery -and $battery.BatteryStatus -eq 1)
  cpu = @{ name = "$($cpu.Name)".Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors }
  gpus = @(Read-Safe { Get-CimInstance Win32_VideoController | ForEach-Object {
    @{ name = $_.Name; driver = $_.DriverVersion; driverDate = (Get-Day $_.DriverDate) } } })
  displays = @($displays)
  memory = @(Read-Safe { Get-CimInstance Win32_PhysicalMemory | ForEach-Object {
    @{ size = $_.Capacity; speed = $_.ConfiguredClockSpeed; ratedSpeed = $_.Speed; slot = $_.DeviceLocator; maker = "$($_.Manufacturer) $($_.PartNumber)".Trim() } } })
  memorySlots = (Read-Safe { (Get-CimInstance Win32_PhysicalMemoryArray | Measure-Object MemoryDevices -Sum).Sum })
  disks = @($disks)
  systemDiskType = "$(Read-Safe { (Get-Partition -DriveLetter $env:SystemDrive[0] | Get-Disk | Get-PhysicalDisk).MediaType })"
  trim = (Read-Safe { "$(fsutil behavior query DisableDeleteNotify)" -match 'NTFS\\s\\w+\\s*=\\s*0' })
  board = "$($board.Manufacturer) $($board.Product)".Trim()
  bios = "$($bios.SMBIOSBIOSVersion)"
  biosDate = (Get-Day $bios.ReleaseDate)
  network = @(Read-Safe { Get-NetAdapter -Physical | Where-Object Status -eq 'Up' | ForEach-Object {
    @{ name = $_.Name; description = $_.InterfaceDescription; speed = $_.ReceiveLinkSpeed; wifi = ("$($_.NdisPhysicalMedium)" -eq '9' -or "$($_.PhysicalMediaType)" -match '802.11'); driver = "$($_.DriverVersion)" } } })
  problems = @(Read-Safe { Get-CimInstance Win32_PnPEntity -Filter 'ConfigManagerErrorCode <> 0 AND ConfigManagerErrorCode <> 22 AND ConfigManagerErrorCode <> 45' | ForEach-Object {
    @{ name = "$($_.Name)"; code = $_.ConfigManagerErrorCode } } })
  commit = @{ used = $perf.CommittedBytes; limit = $perf.CommitLimit }
}`

/** Parses what the query printed. PowerShell 5 writes a missing value as {} and an empty list as [null]. */
export function parseHardware(json: string): HardwareInfo {
  const clean = (value: any): any => {
    if (Array.isArray(value)) return value.map(clean).filter((v) => v !== null)
    if (value && typeof value === "object") {
      const entries = Object.entries(value).map(([k, v]) => [k, clean(v)])
      return entries.length ? Object.fromEntries(entries) : null
    }
    return value ?? null
  }
  const info = clean(JSON.parse(json))
  for (const list of ["gpus", "displays", "memory", "disks", "network", "problems"]) {
    info[list] ??= []
  }
  info.displays = info.displays.map((line: string) => {
    const [name, width, height, hz, maxHz] = line.split("|")
    return { name: name || "Display", width: +width, height: +height, hz: +hz, maxHz: +maxHz }
  })
  info.cpu ??= { name: os.cpus()[0]?.model ?? "Unknown", cores: 0, threads: os.cpus().length }
  // only CPUs with two kinds of cores have a thread count that is neither 1x nor 2x the core count
  info.cpu.hybrid = info.cpu.threads > info.cpu.cores && info.cpu.threads < info.cpu.cores * 2
  info.commit ??= { used: 0, limit: 0 }
  info.systemDiskType ||= null
  return info
}

let cached: Promise<HardwareInfo> | null = null

export function readHardwareInfo(refresh = false): Promise<HardwareInfo> {
  if (refresh || !cached) {
    cached = runCommand(QUERY).then(parseHardware)
    cached.catch(() => (cached = null))
  }
  return cached!
}

export interface Advice {
  id: string
  title: string
  why: string
  benefit: string
  confidence: "High" | "Medium"
  downside: string
  restart: boolean
  reversible: boolean
  page?: string
}

const GB = 1024 ** 3
const YEAR_MS = 365 * 24 * 60 * 60 * 1000

/** What this PC would really gain from, worst first. Nothing is suggested without a reading behind it. */
export function advise(info: HardwareInfo, now = Date.now()): Advice[] {
  const advice: Advice[] = []
  const add = (item: Omit<Advice, "restart" | "reversible"> & Partial<Advice>): void => {
    advice.push({ restart: false, reversible: true, ...item })
  }

  for (const disk of info.disks) {
    if (disk.health && !["Healthy", "Unknown", "0"].includes(disk.health)) {
      add({
        id: `disk-${disk.name}`,
        title: `Back up your files: ${disk.name} may be failing`,
        why: `Windows reports its health as "${disk.health}".`,
        benefit: "You keep your files if the drive dies.",
        confidence: "High",
        downside: "You may need a new drive.",
      })
    } else if (disk.wear !== null && disk.wear >= 90) {
      add({
        id: `wear-${disk.name}`,
        title: `Plan to replace ${disk.name}`,
        why: `It has used about ${disk.wear}% of the writing it was built for.`,
        benefit: "You replace it before it fails.",
        confidence: "Medium",
        downside: "Many drives keep working longer than this.",
      })
    }
  }
  for (const problem of info.problems) {
    add({
      id: `device-${problem.name}`,
      title: `Fix the driver for ${problem.name || "an unknown device"}`,
      why: `Windows says this device isn't working (code ${problem.code}).`,
      benefit: "The device works again.",
      confidence: "High",
      downside: "Get the driver only from the PC or device maker.",
      restart: true,
      page: "/drivers",
    })
  }
  for (const display of info.displays) {
    // 59 and 60 Hz are the same setting with different rounding
    if (display.maxHz > display.hz + 1) {
      add({
        id: `hz-${display.name}`,
        title: `Run ${display.name} at ${display.maxHz} Hz`,
        why: `It's set to ${display.hz} Hz, and it supports ${display.maxHz} Hz at this resolution.`,
        benefit: "Smoother movement and less delay in games and on the desktop.",
        confidence: "High",
        downside: info.laptop ? "Uses more battery." : "The graphics card works a little harder.",
      })
    }
  }
  const slow = info.memory.find((m) => m.speed && m.ratedSpeed && m.speed < m.ratedSpeed * 0.95)
  if (slow) {
    add({
      id: "memory-speed",
      title: "Turn on XMP or EXPO for your memory",
      why: `It runs at ${slow.speed} MT/s and is rated for ${slow.ratedSpeed} MT/s.`,
      benefit: "Usually more FPS when the CPU is the limit. How much depends on the game.",
      confidence: "Medium",
      downside: "It's a BIOS setting. If the PC becomes unstable, turn it off again.",
      restart: true,
    })
  }
  if (info.memory.length === 1 && (info.memorySlots ?? 0) > 1) {
    add({
      id: "memory-single",
      title: "Add a second, matching memory stick",
      why: "There is one stick, so memory runs in single channel.",
      benefit: "More FPS in many games, most of all with graphics built into the CPU.",
      confidence: "High",
      downside: "Costs money.",
    })
  }
  const total = info.memory.reduce((sum, m) => sum + m.size, 0)
  if (total && total < 7.5 * GB) {
    add({
      id: "memory-size",
      title: "Upgrade to 16 GB of memory",
      why: `This PC has ${Math.round(total / GB)} GB, and many games and browsers want more.`,
      benefit: "Far fewer slowdowns with several apps open.",
      confidence: "High",
      downside: "Costs money. Some laptops can't be upgraded.",
    })
  }
  if (info.commit.limit && info.commit.used / info.commit.limit > 0.9) {
    add({
      id: "memory-pressure",
      title: "Close some apps: memory is almost full",
      why: `Apps have reserved ${Math.round((info.commit.used / info.commit.limit) * 100)}% of what Windows can give.`,
      benefit: "Avoids freezes and crashes.",
      confidence: "High",
      downside: "Save your work first.",
      page: "/processes",
    })
  }
  if (info.systemDiskType === "HDD") {
    add({
      id: "ssd",
      title: "Move Windows to an SSD",
      why: "Windows is on a hard drive.",
      benefit: "The biggest speed-up an older PC can get: faster starts, apps and game loading.",
      confidence: "High",
      downside: "Costs money, and Windows has to be moved or installed again.",
    })
  }
  if (info.trim === false && info.disks.some((d) => d.type === "SSD")) {
    add({
      id: "trim",
      title: "Turn SSD TRIM back on",
      why: "TRIM is off. It tells the SSD which space is free.",
      benefit: "Keeps the SSD fast over time.",
      confidence: "High",
      downside: "None for a normal SSD.",
      page: "/repair",
    })
  }
  for (const gpu of info.gpus) {
    const age = now - Date.parse(gpu.driverDate)
    if (/nvidia|amd|radeon|intel/i.test(gpu.name) && age > 1.5 * YEAR_MS) {
      add({
        id: `driver-${gpu.name}`,
        title: `Update the driver for ${gpu.name}`,
        why: `It's from ${gpu.driverDate}.`,
        benefit: "Fixes for newer games. Older cards may already have their last driver.",
        confidence: "Medium",
        downside: "Now and then a new driver has its own bugs.",
        restart: true,
        page: "/drivers",
      })
    }
  }
  const wifi = info.network.length > 0 && info.network.every((n) => n.wifi)
  if (wifi) {
    add({
      id: "ethernet",
      title: "Use a network cable for online games",
      why: "This PC is only connected over Wi-Fi.",
      benefit: "Steadier ping and fewer lag spikes.",
      confidence: "High",
      downside: "You need a cable to the router.",
      page: "/network",
    })
  }
  return advice
}
