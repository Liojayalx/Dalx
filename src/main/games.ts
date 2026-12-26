import { spawn, type ChildProcess } from "child_process"
import fs from "fs/promises"
import path from "path"
import { createInterface } from "readline"
import type { Engine } from "./engine.ts"
import { runCommand } from "./processes.ts"
import { custom } from "./system-tools.ts"

export interface Game {
  name: string
  store: string
  folder: string
}

// where each store writes down what it installed
const PLACES = `
function Read-Values($path, $name) { Get-ItemProperty $path -ErrorAction SilentlyContinue | ForEach-Object { $_.$name } | Where-Object { $_ } }
$apps = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*', 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'
ConvertTo-Json -Compress -Depth 4 @{
  steam = @(Read-Values 'HKLM:\\SOFTWARE\\WOW6432Node\\Valve\\Steam' 'InstallPath')
  gog = @(Get-ItemProperty 'HKLM:\\SOFTWARE\\WOW6432Node\\GOG.com\\Games\\*' -ErrorAction SilentlyContinue | ForEach-Object { @{ name = "$($_.gameName)"; folder = "$($_.path)" } })
  ubisoft = @(Read-Values 'HKLM:\\SOFTWARE\\WOW6432Node\\Ubisoft\\Launcher\\Installs\\*' 'InstallDir')
  apps = @(Get-ItemProperty $apps -ErrorAction SilentlyContinue | Where-Object { $_.InstallLocation -and $_.Publisher -match 'Electronic Arts|Blizzard|Riot Games' } | ForEach-Object { @{ name = "$($_.DisplayName)"; folder = "$($_.InstallLocation)"; publisher = "$($_.Publisher)" } })
  drives = @([IO.DriveInfo]::GetDrives() | Where-Object { $_.DriveType -eq 'Fixed' -and $_.IsReady } | ForEach-Object { $_.Name })
}`

/** Reads "key" "value" pairs from Steam's files. */
export function steamValues(text: string, key: string): string[] {
  return [...text.matchAll(/"([^"]+)"\s+"((?:[^"\\]|\\.)*)"/g)]
    .filter(([, k]) => k.toLowerCase() === key)
    .map(([, , value]) => value.replace(/\\\\/g, "\\"))
}

const files = (folder: string): Promise<string[]> => fs.readdir(folder).catch(() => [])
const text = (file: string): Promise<string> => fs.readFile(file, "utf8").catch(() => "")

// tools that live in the Steam library but aren't games
const NOT_GAMES = /redistributable|proton|steam linux runtime|steamvr|dedicated server/i

export async function findGames(): Promise<Game[]> {
  const places = JSON.parse(await runCommand(PLACES))
  const games: Game[] = []
  const add = (name: string, store: string, folder: string): void => {
    if (name && folder) games.push({ name, store, folder: path.win32.normalize(folder + "\\") })
  }

  for (const steam of places.steam) {
    const libraries = steamValues(await text(`${steam}\\steamapps\\libraryfolders.vdf`), "path")
    for (const library of new Set([steam, ...libraries].map((l) => path.win32.normalize(l)))) {
      const apps = `${library}\\steamapps`
      for (const file of (await files(apps)).filter((f) => /^appmanifest_\d+\.acf$/.test(f))) {
        const manifest = await text(`${apps}\\${file}`)
        const [name] = steamValues(manifest, "name")
        const [folder] = steamValues(manifest, "installdir")
        if (name && folder && !NOT_GAMES.test(name))
          add(name, "Steam", `${apps}\\common\\${folder}`)
      }
    }
  }
  const epic = `${process.env.ProgramData}\\Epic\\EpicGamesLauncher\\Data\\Manifests`
  for (const file of (await files(epic)).filter((f) => f.endsWith(".item"))) {
    try {
      const item = JSON.parse(await text(`${epic}\\${file}`))
      if (item.AppCategories?.includes("games"))
        add(item.DisplayName, "Epic Games", item.InstallLocation)
    } catch {
      // a half-written file from a running download
    }
  }
  for (const game of places.gog) add(game.name, "GOG", game.folder)
  for (const folder of places.ubisoft) {
    add(path.win32.basename(path.win32.normalize(folder)), "Ubisoft", folder)
  }
  for (const { name, folder, publisher } of places.apps) {
    if (/^(ea app|battle\.net|riot client)$/i.test(name)) continue
    add(
      name,
      /blizzard/i.test(publisher) ? "Battle.net" : /riot/i.test(publisher) ? "Riot" : "EA",
      folder,
    )
  }
  for (const drive of places.drives) {
    for (const folder of await files(`${drive}XboxGames`)) {
      if (folder !== "GameSave") add(folder, "Xbox", `${drive}XboxGames\\${folder}`)
    }
  }
  const local = process.env.LOCALAPPDATA
  for (const launcher of ["Roblox", "Bloxstrap", "Fishstrap"]) {
    const versions = `${local}\\${launcher}\\Versions`
    if ((await files(versions)).length) add("Roblox", launcher, versions)
  }
  const seen = new Set<string>()
  return games
    .filter((g) => !seen.has(g.folder.toLowerCase()) && seen.add(g.folder.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name))
}

// Lowers these while a game runs. Chat apps are left alone, so calls keep working.
const BACKGROUND = [
  "chrome",
  "msedge",
  "firefox",
  "opera",
  "brave",
  "vivaldi",
  "OneDrive",
  "Dropbox",
]

// The game itself is never touched: some anti-cheats see that as tampering.
// Priorities are remembered per process, so only what was lowered is put back.
const WATCH = `
# [Console]::In can't wait in the background, a reader of its own can
$in = New-Object IO.StreamReader ([Console]::OpenStandardInput())
$request = $in.ReadLine() | ConvertFrom-Json
$lowered = @{}
$playing = $null
function Restore-Apps { foreach ($id in @($lowered.Keys)) { try { $p = Get-Process -Id $id; if ($p.StartTime -eq $lowered[$id]) { $p.PriorityClass = 'Normal' } } catch {} ; $lowered.Remove($id) } }
$stop = $in.ReadLineAsync()
while (-not $stop.IsCompleted) {
  $game = $null
  foreach ($p in Get-Process) {
    if (-not $p.MainWindowHandle -or -not $p.Path) { continue }
    foreach ($g in $request.games) { if ($p.Path.StartsWith($g.folder, 'OrdinalIgnoreCase')) { $game = @{ name = $g.name; exe = "$($p.ProcessName).exe" }; break } }
    if ($game) { break }
  }
  if ($game) {
    foreach ($p in Get-Process -Name $request.background -ErrorAction SilentlyContinue) {
      try { if ("$($p.PriorityClass)" -eq 'Normal' -and -not $lowered.ContainsKey($p.Id)) { $p.PriorityClass = 'BelowNormal'; $lowered[$p.Id] = $p.StartTime } } catch {}
    }
  } elseif ($lowered.Count) { Restore-Apps }
  if ("$($game.name)" -ne "$playing") { $playing = "$($game.name)"; ConvertTo-Json -Compress @{ playing = $playing; exe = "$($game.exe)"; lowered = $lowered.Count } }
  [void]$stop.Wait(5000)
}
Restore-Apps`

const HIGH_PERFORMANCE = "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c"
const GAME_PLAN = custom("game-mode-plan", "High performance while playing", {
  type: "power",
  name: "active",
  value: HIGH_PERFORMANCE,
})

/** Watches for games, and puts everything back when they close. */
export class GameMode {
  playing: string | null = null
  exe: string | null = null
  lowered = 0
  private child: ChildProcess | null = null
  private engine: Engine
  private fastPlan: () => Promise<boolean>

  constructor(engine: Engine, fastPlan: () => Promise<boolean>) {
    this.engine = engine
    this.fastPlan = fastPlan
  }

  get running(): boolean {
    return !!this.child
  }

  /** After a crash or power cut during a game, the plan from before is still in the history. */
  async restore(): Promise<void> {
    const changed = (await this.engine.history())
      .flatMap((s) => s.changes)
      .some((c) => c.id === GAME_PLAN.id && !c.undone)
    if (changed) await this.engine.undo([GAME_PLAN])
  }

  async start(games: Game[]): Promise<void> {
    this.stop()
    await this.restore()
    const child = spawn("powershell.exe", ["-NoProfile", "-Command", WATCH], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    })
    this.child = child
    child.stdin!.on("error", () => {})
    child.stdin!.write(
      JSON.stringify({ games, background: BACKGROUND }).replace(
        /[\u0080-\uffff]/g,
        (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0"),
      ) + "\n",
    )
    const close = (): void => {
      if (this.child === child) this.child = null
      this.changed("", "", 0)
    }
    child.on("error", close).on("exit", close)
    createInterface({ input: child.stdout! }).on("line", (line) => {
      try {
        const { playing, exe, lowered } = JSON.parse(line)
        this.changed(playing, exe, lowered)
      } catch {
        // not one of our lines
      }
    })
  }

  private async changed(playing: string, exe: string, lowered: number): Promise<void> {
    const started = !!playing && !this.playing
    const ended = !playing && !!this.playing
    this.playing = playing || null
    this.exe = exe || null
    this.lowered = lowered
    try {
      if (started && (await this.fastPlan())) await this.engine.apply([GAME_PLAN], "Game mode")
      if (ended) await this.restore()
    } catch (error) {
      console.error("Game mode couldn't change the power plan:", error)
    }
  }

  stop(): void {
    this.child?.stdin?.end("\n")
    this.child = null
  }
}
