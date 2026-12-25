import { runCommand } from "./processes.ts"

const CURRENT_VERSION = "Software\\Microsoft\\Windows\\CurrentVersion"
const APPROVED = `${CURRENT_VERSION}\\Explorer\\StartupApproved`

// Where Windows looks for startup apps, and where it stores whether each one is switched on.
const SOURCES = {
  user: { run: `HKCU:\\${CURRENT_VERSION}\\Run`, approved: `HKCU:\\${APPROVED}\\Run` },
  machine: { run: `HKLM:\\${CURRENT_VERSION}\\Run`, approved: `HKLM:\\${APPROVED}\\Run` },
  machine32: {
    run: "HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run",
    approved: `HKLM:\\${APPROVED}\\Run32`,
  },
  userFolder: { folder: "Startup", approved: `HKCU:\\${APPROVED}\\StartupFolder` },
  machineFolder: { folder: "CommonStartup", approved: `HKLM:\\${APPROVED}\\StartupFolder` },
}

type Source = keyof typeof SOURCES

interface RawEntry {
  Source: Source
  Name: string
  Command: string
  Flag: number | null
}

export interface StartupApp {
  id: string
  name: string
  command: string
  enabled: boolean
}

const LIST = `
function Read-Entries($source, $run, $folder, $approved) {
  $flags = Get-Item -LiteralPath $approved -ErrorAction SilentlyContinue
  $entries = @()
  if ($run) {
    $key = Get-Item -LiteralPath $run -ErrorAction SilentlyContinue
    if ($key) {
      $entries = $key.GetValueNames() | Where-Object { $_ } | ForEach-Object { @{ Name = $_; Command = [string]$key.GetValue($_) } }
    }
  } elseif ($folder -and (Test-Path -LiteralPath $folder)) {
    $entries = Get-ChildItem -LiteralPath $folder -File | Where-Object Name -ne 'desktop.ini' | ForEach-Object { @{ Name = $_.Name; Command = $_.FullName } }
  }
  foreach ($entry in $entries) {
    $flag = $null
    if ($flags) { $flag = @($flags.GetValue($entry.Name))[0] }
    [pscustomobject]@{ Source = $source; Name = $entry.Name; Command = $entry.Command; Flag = $flag }
  }
}
$apps = @(
${Object.entries(SOURCES)
  .map(([id, s]) => {
    const run = "run" in s ? `'${s.run}'` : "$null"
    const folder = "folder" in s ? `([Environment]::GetFolderPath('${s.folder}'))` : "$null"
    return `  Read-Entries '${id}' ${run} ${folder} '${s.approved}'`
  })
  .join("\n")}
)
ConvertTo-Json -InputObject $apps -Compress`

// Windows marks a switched off app with an odd first byte; no value at all means it is on.
export const isEnabled = (flag: number | null): boolean => !flag || flag % 2 === 0

/** The 12 bytes Task Manager writes: a state, then the time it was switched off (FILETIME). */
export function approvedBytes(enabled: boolean, now = Date.now()): number[] {
  const bytes = Buffer.alloc(12)
  bytes[0] = enabled ? 2 : 3
  if (!enabled) bytes.writeBigUInt64LE(BigInt(now + 11_644_473_600_000) * 10_000n, 4)
  return [...bytes]
}

const entryId = (e: RawEntry): string => `${e.Source}|${e.Name}`

const queryEntries = async (): Promise<RawEntry[]> => JSON.parse(await runCommand(LIST))

export async function listStartupApps(): Promise<StartupApp[]> {
  return (await queryEntries()).map((e) => ({
    id: entryId(e),
    name: e.Name.replace(/\.(lnk|url)$/i, ""),
    command: e.Command,
    enabled: isEnabled(e.Flag),
  }))
}

export async function setStartupApp(
  _event: unknown,
  { id, enabled }: { id: string; enabled: boolean },
): Promise<void> {
  const entry = (await queryEntries()).find((e) => entryId(e) === id)
  if (!entry) throw new Error("This startup app no longer exists")

  // Only the on/off flag changes. The entry itself is never deleted, so this can always be undone.
  const key = SOURCES[entry.Source].approved
  await runCommand(
    `
if (-not (Test-Path -LiteralPath '${key}')) { New-Item -Path '${key}' -Force | Out-Null }
New-ItemProperty -LiteralPath '${key}' -Name $env:STARTUP_ENTRY -PropertyType Binary -Value ([byte[]](${approvedBytes(enabled).join(",")})) -Force | Out-Null`,
    { STARTUP_ENTRY: entry.Name },
  )
}
