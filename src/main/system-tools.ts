import type { LibraryTweak, Op } from "./engine.ts"
import { runCommand } from "./processes.ts"

export interface Service {
  name: string
  title: string
  about: string
  start: "auto" | "delayed-auto" | "demand" | "disabled"
  running: boolean
  neededBy: string[]
  microsoft: boolean
  locked: boolean
}

// Windows, sign-in, networking, updates or protection stop working without these
const LOCKED = new Set(
  `appinfo audioendpointbuilder audiosrv basefilteringengine bfe bits brokerinfrastructure coremessagingregistrar
  cryptsvc dcomlaunch deviceinstall dhcp dnscache dps eventlog eventsystem gpsvc installservice keyiso lsm
  lanmanworkstation mdcoresvc mpssvc netprofm nlasvc nsi plugplay power profsvc rpceptmapper rpcss samss schedule
  securityhealthservice sense sgrmbroker shellhwdetection staterepository systemeventsbroker textinputmanagementservice
  tiledatamodelsvc timebrokersvc trustedinstaller usermanager usosvc vaultsvc vss waasmedicsvc wcmsvc wdnissvc
  webthreatdefsvc windefend winmgmt wlansvc wscsvc wuauserv appxsvc clipsvc sppsvc camsvc`.split(
    /\s+/,
  ),
)

const SERVICES = `
$needed = @{}
$all = @(Get-Service)
foreach ($service in $all) { foreach ($other in $service.ServicesDependedOn) { $needed[$other.Name] += @($service.DisplayName) } }
ConvertTo-Json -Compress -Depth 3 -InputObject @(Get-CimInstance Win32_Service | ForEach-Object {
  @{ name = $_.Name; title = $_.DisplayName; about = "$($_.Description)"; start = $_.StartMode; delayed = [bool]$_.DelayedAutoStart
     running = ($_.State -eq 'Running'); neededBy = @($needed[$_.Name] | Where-Object { $_ }); path = "$($_.PathName)" }
})`

const MODES = { Auto: "auto", Manual: "demand", Disabled: "disabled" }

export const isLocked = (name: string): boolean => LOCKED.has(name.toLowerCase())

export async function listServices(): Promise<Service[]> {
  const services = JSON.parse(await runCommand(SERVICES))
  return services
    .filter((s) => MODES[s.start])
    .map(({ path, delayed, start, ...s }) => ({
      ...s,
      start: start === "Auto" && delayed ? "delayed-auto" : MODES[start],
      microsoft: /\\windows\\(system32|syswow64|servicing|microsoft\.net)\\/i.test(path),
      // per-user copies (name_1a2b3) come back with another name at every sign-in
      locked: isLocked(s.name) || /_[0-9a-f]{4,8}$/i.test(s.name),
    }))
    .sort((a, b) => a.title.localeCompare(b.title))
}

export interface Task {
  name: string
  title: string
  enabled: boolean
  runs: string
  last: string
}

// Windows' own tasks are left out: they belong to features, not to startup
const TASKS = `
ConvertTo-Json -Compress -InputObject @(Get-ScheduledTask | Where-Object { $_.TaskPath -notlike '\\Microsoft\\*' } | ForEach-Object {
  $info = try { $_ | Get-ScheduledTaskInfo } catch { $null }
  @{ name = $_.TaskPath + $_.TaskName; title = $_.TaskName; enabled = ("$($_.State)" -ne 'Disabled')
     runs = "$(@($_.Actions | ForEach-Object { $_.Execute }) -join ', ')"; last = $(if ($info.LastRunTime.Year -gt 2000) { $info.LastRunTime.ToString('yyyy-MM-dd') } else { '' }) }
})`

export async function listTasks(): Promise<Task[]> {
  const tasks: Task[] = JSON.parse(await runCommand(TASKS))
  return tasks.sort((a, b) => a.title.localeCompare(b.title))
}

/** A change made outside the library still goes through the engine, so it's checked and can be undone. */
export const custom = (id: string, title: string, op: Op): LibraryTweak => ({
  id,
  title,
  category: "Custom",
  does: "",
  downside: "",
  verdict: "preference",
  after: "none",
  risk: "medium",
  ops: [op],
  sources: [],
  projects: 0,
})

export interface Driver {
  device: string
  maker: string
  version: string
  date: string
  type: string
  signed: boolean
}

const DRIVERS = `
ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_PnPSignedDriver | Where-Object { $_.DeviceName -and $_.DriverProviderName } | ForEach-Object {
  @{ device = $_.DeviceName; maker = $_.DriverProviderName; version = "$($_.DriverVersion)"; type = "$($_.DeviceClass)"
     date = $(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') } else { '' }); signed = [bool]$_.IsSigned }
})`

export async function listDrivers(): Promise<Driver[]> {
  const drivers: Driver[] = JSON.parse(await runCommand(DRIVERS))
  const seen = new Set<string>()
  return drivers
    .filter((d) => {
      const key = `${d.device}|${d.version}`
      return !seen.has(key) && seen.add(key)
    })
    .sort((a, b) => a.device.localeCompare(b.device))
}

/** Saves every driver that didn't come with Windows, so it can be put back after a reinstall. */
export async function backupDrivers(folder: string): Promise<number> {
  const out = await runCommand(
    `$before = @(Get-ChildItem -LiteralPath $env:TARGET -Directory).Count
pnputil /export-driver * $env:TARGET | Out-Null
if ($LASTEXITCODE) { throw "Windows couldn't save the drivers (error $LASTEXITCODE)" }
@(Get-ChildItem -LiteralPath $env:TARGET -Directory).Count - $before`,
    { TARGET: folder },
  )
  return Number(out)
}

export interface Crash {
  at: string
  kind: "bluescreen" | "poweroff" | "app"
  name: string
  detail: string
}

const CRASHES = `
$since = (Get-Date).AddDays(-30)
function Find-Events($filter) { try { Get-WinEvent -FilterHashtable $filter -MaxEvents 50 } catch { } }
$list = @()
$list += Find-Events @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-WER-SystemErrorReporting'; Id = 1001; StartTime = $since } | ForEach-Object { @{ at = $_.TimeCreated.ToString('s'); kind = 'bluescreen'; name = ''; detail = "$($_.Properties[0].Value)" } }
$list += Find-Events @{ LogName = 'System'; ProviderName = 'Microsoft-Windows-Kernel-Power'; Id = 41; StartTime = $since } | ForEach-Object { @{ at = $_.TimeCreated.ToString('s'); kind = 'poweroff'; name = ''; detail = '' } }
$list += Find-Events @{ LogName = 'Application'; ProviderName = 'Application Error'; Id = 1000; StartTime = $since } | ForEach-Object { @{ at = $_.TimeCreated.ToString('s'); kind = 'app'; name = "$($_.Properties[0].Value)"; detail = "$($_.Properties[3].Value) ($($_.Properties[6].Value))" } }
ConvertTo-Json -Compress -InputObject @($list | Where-Object { $_ })`

export async function listCrashes(): Promise<Crash[]> {
  const crashes: Crash[] = JSON.parse(await runCommand(CRASHES))
  return crashes.sort((a, b) => b.at.localeCompare(a.at))
}

// what each repair runs; the page asks before starting one that changes something
const REPAIRS = {
  check: 'Repair-WindowsImage -Online -CheckHealth | ForEach-Object { "$($_.ImageHealthState)" }',
  scan: 'Repair-WindowsImage -Online -ScanHealth | ForEach-Object { "$($_.ImageHealthState)" }',
  repair:
    'Repair-WindowsImage -Online -RestoreHealth | ForEach-Object { "$($_.ImageHealthState)" }',
  trim: "fsutil behavior set DisableDeleteNotify 0 | Out-Null; if ($LASTEXITCODE) { throw 'Windows did not accept it' }; Get-Volume -DriveLetter $env:SystemDrive[0] | Optimize-Volume -ReTrim; 'Done'",
}

export async function runRepair(id: string): Promise<string> {
  if (!Object.hasOwn(REPAIRS, id)) throw new Error("Unknown repair")
  return (await runCommand(REPAIRS[id])).trim()
}
