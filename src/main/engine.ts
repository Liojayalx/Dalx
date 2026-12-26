import { randomUUID } from "crypto"
import fs from "fs/promises"
import path from "path"
import { runCommand } from "./processes.ts"

/** One setting. `value` is what the tweak sets, `off` the Windows default (missing: not set at all). */
export interface Op {
  type: "registry" | "service" | "task" | "power"
  name: string
  path?: string
  value: string | number | boolean
  off?: string | number
}

/** What a setting is right now. `available: false` means this PC doesn't have it. */
export interface State {
  available: boolean
  exists: boolean
  value?: string | number | boolean | (string | number)[]
  kind?: string
  keyExists?: boolean
}

export interface LibraryTweak {
  id: string
  title: string
  category: string
  does: string
  downside: string
  verdict: "proven" | "situational" | "preference"
  after: "none" | "explorer" | "signout" | "restart"
  risk: "low" | "medium"
  ops: Op[]
  sources: { repo: string; file: string }[]
  projects: number
  win?: 10 | 11
  minBuild?: number
  needs?: string
}

export interface Change {
  id: string
  title: string
  ops: Op[]
  before: State[]
  undone?: boolean
}

export interface Session {
  id: string
  at: number
  label: string
  changes: Change[]
}

export interface ApplyResult {
  done: string[]
  failed: { title: string; error: string }[]
}

// reads every setting; with "states", it writes those first
const SYNC = `
$request = [Console]::In.ReadToEnd() | ConvertFrom-Json
function Open-Root($path) {
  $hive = if ($path.StartsWith('HKCU\\')) { 'CurrentUser' } else { 'LocalMachine' }
  [Microsoft.Win32.RegistryKey]::OpenBaseKey($hive, 'Registry64')
}
function Get-Plan { if ("$(powercfg /getactivescheme)" -match '[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}') { $Matches[0].ToLower() } }
function Read-State($op) {
  switch ($op.type) {
    'registry' {
      $key = (Open-Root $op.path).OpenSubKey($op.path.Substring(5))
      if (-not $key) { return @{ available = $true; exists = $false; keyExists = $false } }
      if ($key.GetValueNames() -notcontains $op.name) { return @{ available = $true; exists = $false; keyExists = $true } }
      $kind = "$($key.GetValueKind($op.name))"
      $value = $key.GetValue($op.name, $null, 'DoNotExpandEnvironmentNames')
      if ($kind -eq 'DWord') { $value = [BitConverter]::ToUInt32([BitConverter]::GetBytes([int]$value), 0) }
      return @{ available = $true; exists = $true; keyExists = $true; kind = $kind; value = $value }
    }
    'service' {
      $service = Get-CimInstance Win32_Service -Filter "Name='$($op.name)'"
      if (-not $service) { return @{ available = $false; exists = $false } }
      $mode = @{ Auto = 'auto'; Manual = 'demand'; Disabled = 'disabled' }[$service.StartMode]
      if ($mode -eq 'auto' -and $service.DelayedAutoStart) { $mode = 'delayed-auto' }
      return @{ available = [bool]$mode; exists = $true; value = $mode }
    }
    'task' {
      $at = $op.name.LastIndexOf('\\') + 1
      $task = Get-ScheduledTask -TaskPath $op.name.Substring(0, $at) -TaskName $op.name.Substring($at) -ErrorAction SilentlyContinue
      if (-not $task) { return @{ available = $false; exists = $false } }
      return @{ available = $true; exists = $true; value = ("$($task.State)" -ne 'Disabled') }
    }
    'power' {
      $offered = $op.value -eq (Get-Plan) -or "$(powercfg /list)" -match $op.value
      return @{ available = $offered; exists = $true; value = (Get-Plan) }
    }
  }
}
function Write-State($op, $state) {
  switch ($op.type) {
    'registry' {
      $root = Open-Root $op.path
      $sub = $op.path.Substring(5)
      if ($state.exists) {
        $value = $state.value
        switch ($state.kind) {
          'DWord' { $value = [BitConverter]::ToInt32([BitConverter]::GetBytes([uint32]$value), 0) }
          'QWord' { $value = [long]$value }
          'Binary' { $value = [byte[]]@($value) }
          'MultiString' { $value = [string[]]@($value) }
          default { $value = [string]$value }
        }
        $key = $root.CreateSubKey($sub)
        $key.SetValue($op.name, $value, $state.kind)
      } else {
        $key = $root.OpenSubKey($sub, $true)
        if (-not $key) { return }
        $key.DeleteValue($op.name, $false)
        # a key this app added goes too, unless something else uses it now
        if ($state.keyExists -eq $false -and $key.ValueCount -eq 0 -and $key.SubKeyCount -eq 0) { $root.DeleteSubKey($sub, $false) }
      }
    }
    'service' {
      sc.exe config $op.name start= $state.value | Out-Null
      if ($LASTEXITCODE) { throw "Windows didn't allow changing the service $($op.name) (error $LASTEXITCODE)" }
    }
    'task' {
      $at = $op.name.LastIndexOf('\\') + 1
      $target = @{ TaskPath = $op.name.Substring(0, $at); TaskName = $op.name.Substring($at) }
      if ($state.value) { Enable-ScheduledTask @target | Out-Null } else { Disable-ScheduledTask @target | Out-Null }
    }
    'power' {
      powercfg /setactive $state.value
      if ($LASTEXITCODE) { throw "Windows didn't accept the power plan" }
    }
  }
}
$i = 0
$result = @(foreach ($op in $request.ops) {
  $failure = $null
  if ($request.states) {
    $state = $request.states[$i]
    if ($state.available) { try { Write-State $op $state } catch { $failure = $_.Exception.Message } }
  }
  $i++
  try { $now = Read-State $op } catch { $now = @{ available = $false; exists = $false }; if (-not $failure) { $failure = $_.Exception.Message } }
  @{ state = $now; error = $failure }
})
ConvertTo-Json -InputObject $result -Depth 5 -Compress`

export type Sync = (ops: Op[], states?: State[]) => Promise<{ state: State; error?: string }[]>

const syncWindows: Sync = async (ops, states) =>
  ops.length ? JSON.parse(await runCommand(SYNC, undefined, { ops, states })) : []

const same = (a: State["value"], b: State["value"]): boolean =>
  JSON.stringify(a)?.toLowerCase() === JSON.stringify(b)?.toLowerCase()

const matches = (state: State, wanted: State): boolean =>
  !wanted.available ||
  (state.exists === wanted.exists && (!wanted.exists || same(state.value, wanted.value)))

const on = (op: Op, now: State): State => ({
  available: now.available,
  exists: true,
  value: op.value,
  kind: typeof op.value === "number" ? "DWord" : "String",
})

// Balanced is what every Windows PC starts with
const DEFAULT_PLAN = "381b4222-f694-41f0-9685-ff5bb260df2e"
const DEFAULT_START = { DiagTrack: "auto", SysMain: "auto", WSearch: "delayed-auto" }

const off = (op: Op, now: State): State => {
  if (op.type === "registry") return { ...on(op, now), exists: op.off !== undefined, value: op.off }
  if (op.type === "service")
    return { ...on(op, now), value: DEFAULT_START[op.name] ?? "delayed-auto" }
  if (op.type === "task") return { ...on(op, now), value: true }
  return { ...on(op, now), value: DEFAULT_PLAN }
}

/** Is a tweak on? null means this PC has none of the things it changes. */
export function isOn(tweak: { ops: Op[] }, states: State[]): boolean | null {
  const usable = tweak.ops.flatMap((op, i) =>
    states[i].available ? [[op, states[i]] as const] : [],
  )
  return usable.length ? usable.every(([op, state]) => matches(state, on(op, state))) : null
}

const message = (error: unknown): string => (error instanceof Error ? error.message : String(error))

/** Changes settings and remembers what they were. Every change is checked, and put back if it didn't work. */
export class Engine {
  private file: string
  private sync: Sync
  private queue: Promise<unknown> = Promise.resolve()

  constructor(file: string, sync: Sync = syncWindows) {
    this.file = file
    this.sync = sync
  }

  /** Two changes at once could each remember the other's half-done work. */
  private alone<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work)
    this.queue = result.catch(() => {})
    return result
  }

  async history(): Promise<Session[]> {
    try {
      return JSON.parse(await fs.readFile(this.file, "utf8"))
    } catch (error: any) {
      if (error.code === "ENOENT") return []
      throw new Error("The history file is damaged, so nothing was changed", { cause: error })
    }
  }

  private async save(sessions: Session[]): Promise<void> {
    await fs.mkdir(path.dirname(this.file), { recursive: true })
    await fs.writeFile(this.file + ".new", JSON.stringify(sessions))
    await fs.rename(this.file + ".new", this.file)
  }

  /** The state of each tweak, in one go. */
  async read(tweaks: { ops: Op[] }[]): Promise<State[][]> {
    const states = (await this.sync(tweaks.flatMap((t) => t.ops))).map((r) => r.state)
    return tweaks.map((t) => states.splice(0, t.ops.length))
  }

  apply(tweaks: LibraryTweak[], label: string): Promise<ApplyResult> {
    return this.alone(async () => {
      const sessions = await this.history()
      const before = await this.read(tweaks)
      const todo = tweaks
        .map((tweak, i) => ({ tweak, before: before[i] }))
        .filter(({ tweak, before }) => isOn(tweak, before) === false)
      const result: ApplyResult = { done: [], failed: [] }
      if (!todo.length) return result

      const session: Session = {
        id: randomUUID(),
        at: Date.now(),
        label,
        changes: todo.map(({ tweak, before }) => ({
          id: tweak.id,
          title: tweak.title,
          ops: tweak.ops,
          before,
        })),
      }
      // saved first: if the PC loses power halfway, everything can still be undone
      sessions.push(session)
      await this.save(sessions)

      const errors = await this.write(
        session.changes.map(({ ops, before }) => ({
          ops,
          wanted: ops.map((op, i) => on(op, before[i])),
        })),
      )
      const broken = session.changes.filter((change, i) => {
        const error = errors[i]
        if (error) result.failed.push({ title: change.title, error })
        else result.done.push(change.title)
        return error
      })
      const stuck = await this.write(broken.map(({ ops, before }) => ({ ops, wanted: before })))
      // one that couldn't be put back stays in the history, so undo can be tried again
      broken.forEach((change, i) => (change.undone = !stuck[i]))
      session.changes = session.changes.filter((change) => !change.undone)
      await this.save(sessions.filter((s) => s.changes.length))
      return result
    })
  }

  /** Writes everything in one go, because starting PowerShell is the slow part. Gives each one's error, or null. */
  private async write(changes: { ops: Op[]; wanted: State[] }[]): Promise<(string | null)[]> {
    let after: Awaited<ReturnType<Sync>>
    try {
      after = await this.sync(
        changes.flatMap((c) => c.ops),
        changes.flatMap((c) => c.wanted),
      )
    } catch (error) {
      return changes.map(() => message(error))
    }
    return changes.map(({ ops, wanted }) => {
      const mine = after.splice(0, ops.length)
      const error = mine.find((r) => r.error)?.error
      if (error) return error
      return mine.every((r, i) => matches(r.state, wanted[i]))
        ? null
        : "Windows didn't keep the change. A policy or another program may control it."
    })
  }

  /** Puts back what was there before. Without a record, it goes back to the Windows default. */
  undo(tweaks: LibraryTweak[]): Promise<ApplyResult> {
    return this.alone(async () => {
      const sessions = await this.history()
      const result: ApplyResult = { done: [], failed: [] }
      const now = await this.read(tweaks)
      const changes = tweaks.map((tweak) =>
        sessions.flatMap((s) => s.changes).filter((c) => c.id === tweak.id && !c.undone),
      )
      const errors = await this.write(
        tweaks.map(({ ops }, i) => {
          const first = changes[i][0]
          return first
            ? { ops: first.ops, wanted: first.before }
            : { ops, wanted: ops.map((op, j) => off(op, now[i][j])) }
        }),
      )
      tweaks.forEach(({ title }, i) => {
        const error = errors[i]
        if (error) result.failed.push({ title, error })
        else {
          changes[i].forEach((c) => (c.undone = true))
          result.done.push(title)
        }
      })
      await this.save(sessions)
      return result
    })
  }

  undoSession(id: string): Promise<ApplyResult> {
    return this.alone(async () => {
      const sessions = await this.history()
      const session = sessions.find((s) => s.id === id)
      if (!session) throw new Error("That change is no longer in the history")
      const result: ApplyResult = { done: [], failed: [] }
      const changes = session.changes.filter((c) => !c.undone).reverse()
      const errors = await this.write(changes.map(({ ops, before }) => ({ ops, wanted: before })))
      changes.forEach((change, i) => {
        const error = errors[i]
        if (error) result.failed.push({ title: change.title, error })
        else {
          change.undone = true
          result.done.push(change.title)
        }
      })
      await this.save(sessions)
      return result
    })
  }
}
