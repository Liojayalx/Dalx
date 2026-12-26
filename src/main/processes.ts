import { execFile } from "child_process"
import os from "os"
import { promisify } from "util"

const execFileAsync = promisify(execFile)

export interface RawProcess {
  Name: string
  ProcessId: number
  ExecutablePath: string | null
  WorkingSetSize: number
  /** CPU time used since the process started, in 100ns units */
  CpuTime: number
}

export interface AppProcess {
  id: string
  name: string
  count: number
  cpu: number
  memory: number
  system: boolean
}

export interface CpuSample {
  at: number
  times: Map<number, number>
}

const QUERY = `
Get-CimInstance Win32_Process -Property Name,ProcessId,ExecutablePath,WorkingSetSize,KernelModeTime,UserModeTime |
  Where-Object ProcessId -ne 0 |
  Select-Object Name,ProcessId,ExecutablePath,WorkingSetSize,@{n='CpuTime';e={$_.KernelModeTime + $_.UserModeTime}} |
  ConvertTo-Json -Compress`

// Ending a Windows process can crash the PC, so anything not clearly a normal app is off limits.
export function isSystemProcess(
  exePath: string | null,
  windowsDir = process.env.SystemRoot || "C:\\Windows",
): boolean {
  if (!exePath || !/^[a-z]:\\/i.test(exePath)) return true
  const path = exePath.toLowerCase()
  return (
    path.startsWith(`${windowsDir.toLowerCase()}\\`) ||
    path.includes("\\windows defender") ||
    path === process.execPath.toLowerCase()
  )
}

const processId = (p: RawProcess): string => (p.ExecutablePath || p.Name).toLowerCase()

export function groupProcesses(
  processes: RawProcess[],
  at: number,
  previous: CpuSample | null,
  cores = os.cpus().length,
): AppProcess[] {
  const apps = new Map<string, AppProcess>()
  const capacity = previous ? (at - previous.at) * 10_000 * cores : 0

  for (const p of processes) {
    const id = processId(p)
    const app = apps.get(id) ?? {
      id,
      name: p.Name.replace(/\.exe$/i, ""),
      count: 0,
      cpu: 0,
      memory: 0,
      system: isSystemProcess(p.ExecutablePath),
    }
    const before = previous?.times.get(p.ProcessId)
    app.count++
    app.memory += p.WorkingSetSize
    if (before !== undefined && capacity > 0) {
      app.cpu += (Math.max(0, p.CpuTime - before) / capacity) * 100
    }
    apps.set(id, app)
  }
  return [...apps.values()]
}

/** Runs a short command and returns its output. Pass untrusted text through env or input, not the script. */
export async function runCommand(
  script: string,
  env?: Record<string, string>,
  input?: unknown,
): Promise<string> {
  const setup =
    "$ErrorActionPreference = 'Stop'; [Console]::OutputEncoding = [Text.Encoding]::UTF8\n"
  const running = execFileAsync("powershell.exe", ["-NoProfile", "-Command", setup + script], {
    windowsHide: true,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, ...env },
  })
  if (input !== undefined) {
    // plain ASCII, because PowerShell reads its input in the PC's old code page
    const json = JSON.stringify(input).replace(
      /[\u0080-\uffff]/g,
      (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
    )
    running.child.stdin!.on("error", () => {}) // it closed early; its own error is the useful one
    running.child.stdin!.end(json)
  }
  return (await running).stdout
}

async function queryProcesses(): Promise<RawProcess[]> {
  return [JSON.parse(await runCommand(QUERY))].flat()
}

let previousSample: CpuSample | null = null

export async function listProcesses(): Promise<AppProcess[]> {
  const processes = await queryProcesses()
  const at = Date.now()
  const apps = groupProcesses(processes, at, previousSample)
  previousSample = { at, times: new Map(processes.map((p) => [p.ProcessId, p.CpuTime])) }
  return apps
}

export async function endProcess(_event: unknown, id: string): Promise<void> {
  // look the processes up again: a pid from an old list may now belong to something else
  const targets = (await queryProcesses()).filter((p) => processId(p) === id)
  if (targets.some((p) => isSystemProcess(p.ExecutablePath))) {
    throw new Error("Windows needs this process, so it can't be ended")
  }
  for (const p of targets) {
    try {
      process.kill(p.ProcessId)
    } catch (error: any) {
      if (error.code !== "ESRCH") throw error // ESRCH: it already closed with its parent
    }
  }
}
