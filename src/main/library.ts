import { app, dialog, ipcMain } from "electron"
import Store from "electron-store"
import fs from "fs/promises"
import path from "path"
import data from "./library.json"
import { compare, record, type Run } from "./benchmark.ts"
import { Engine, isOn, type LibraryTweak } from "./engine.ts"
import { findGames, GameMode } from "./games.ts"
import { advise, readHardwareInfo, type HardwareInfo } from "./hardware.ts"
import { checkConnection, testDns, testSpeed } from "./network.ts"
import { fits, profiles } from "./profiles.ts"
import {
  backupDrivers,
  custom,
  isLocked,
  listCrashes,
  listDrivers,
  listServices,
  listTasks,
  runRepair,
} from "./system-tools.ts"

const store = new Store()
export const engine = new Engine(path.join(app.getPath("userData"), "history.json"))
export const all = data.tweaks as LibraryTweak[]
export const rejected = data.rejected

// the page only sends ids, so nothing outside the library can be changed
const pick = (ids: unknown): LibraryTweak[] => {
  if (!Array.isArray(ids)) throw new Error("Expected a list of tweaks")
  return all.filter((tweak) => ids.includes(tweak.id))
}

// the tweaks still work when the hardware can't be read
export const hardware = (): Promise<HardwareInfo | null> => readHardwareInfo().catch(() => null)

export const usable = async (info: HardwareInfo | null | Promise<HardwareInfo | null>) => {
  // both are slow, so they run at the same time
  const [pc, states] = await Promise.all([info, engine.read(all)])
  return all
    .map((tweak, i) => ({ ...tweak, on: isOn(tweak, states[i]) }))
    .filter((t): t is LibraryTweak & { on: boolean } => t.on !== null && fits(t, pc))
}

/** What the AI assistant may know. Serial numbers and names of the user aren't in any of it. */
export async function assistantFacts(withSpecs: boolean) {
  const info = await hardware()
  const tweaks = await usable(info).catch(() => all.map((tweak) => ({ ...tweak, on: false })))
  const specs =
    withSpecs && info
      ? [
          `${info.windows}, ${info.laptop ? "laptop" : "desktop"}`,
          `CPU ${info.cpu.name}`,
          `graphics ${info.gpus.map((g) => g.name).join(" and ")}`,
          `memory ${info.memory.map((m) => `${Math.round((m.size ?? 0) / 1024 ** 3)} GB at ${m.speed} MT/s`).join(" + ")}`,
          `drives ${info.disks.map((d) => `${d.name} (${d.type})`).join(", ")}`,
          `screens ${info.displays.map((d) => `${d.width}x${d.height} at ${d.hz} Hz of ${d.maxHz}`).join(", ")}`,
        ].join("; ")
      : null
  return { tweaks, rejected: data.rejected, specs }
}

ipcMain.handle("library:list", async () => {
  const tweaks = await usable(hardware())
  return { tweaks, rejected: data.rejected, profiles: profiles(tweaks, await hardware()) }
})
// what can be said without asking Windows anything
ipcMain.handle("library:quick", () => {
  const tweaks = all.filter((tweak) => fits(tweak, null)).map((tweak) => ({ ...tweak, on: null }))
  return { tweaks, rejected: data.rejected, profiles: profiles(tweaks, null) }
})
ipcMain.handle("library:apply", (_event, { ids, label }) => engine.apply(pick(ids), String(label)))
ipcMain.handle("library:undo", (_event, ids) => engine.undo(pick(ids)))
ipcMain.handle("history:list", async () => (await engine.history()).reverse())
ipcMain.handle("history:undo", (_event, id) => engine.undoSession(String(id)))
ipcMain.handle("hardware:info", async (_event, refresh) => {
  const info = await readHardwareInfo(!!refresh)
  return { info, advice: advise(info) }
})

// services and scheduled tasks
ipcMain.handle("services:list", listServices)
export const findService = async (name: string, start: string) => {
  const service = (await listServices()).find((s) => s.name === name)
  if (!service || service.locked || isLocked(name)) throw new Error("This service can't be changed")
  if (!["auto", "delayed-auto", "demand", "disabled"].includes(start))
    throw new Error("Unknown mode")
  const op = { type: "service", name, value: start } as const
  return { service, change: custom(`service:${name}:${start}`, service.title, op) }
}
ipcMain.handle("services:set", async (_event, { name, start }) =>
  engine.apply([(await findService(name, start)).change], "Services"),
)
ipcMain.handle("tasks:list", listTasks)
ipcMain.handle("tasks:set", async (_event, { name, enabled }) => {
  const task = (await listTasks()).find((t) => t.name === name)
  if (!task) throw new Error("That task is gone")
  const op = { type: "task", name, value: !!enabled } as const
  return engine.apply([custom(`task:${name}:${!!enabled}`, task.title, op)], "Scheduled tasks")
})

ipcMain.handle("drivers:list", listDrivers)
ipcMain.handle("drivers:backup", async () => {
  const { filePaths } = await dialog.showOpenDialog({
    title: "Where should the drivers be saved?",
    properties: ["openDirectory", "createDirectory"],
  })
  return filePaths[0] ? { folder: filePaths[0], count: await backupDrivers(filePaths[0]) } : null
})

ipcMain.handle("repair:crashes", listCrashes)
ipcMain.handle("repair:run", (_event, id) => runRepair(String(id)))

ipcMain.handle("network:check", checkConnection)
ipcMain.handle("network:speed", testSpeed)
ipcMain.handle("network:dns", testDns)

// games
const gameMode = new GameMode(engine, async () => {
  const info = await hardware()
  return !!info && !info.onBattery // on battery, the fast plan drains it for little gain
})
const watchGames = async (): Promise<void> => {
  if (store.get("game-mode")) await gameMode.start(await findGames())
  else gameMode.stop()
}
app.whenReady().then(() =>
  gameMode
    .restore()
    .then(watchGames)
    .catch((error) => console.error("Game mode didn't start:", error)),
)
app.on("before-quit", (event) => {
  if (!gameMode.playing) return gameMode.stop()
  // the power plan goes back before the app closes
  event.preventDefault()
  gameMode.playing = null
  gameMode.stop()
  gameMode
    .restore()
    .catch((error) => console.error("Game mode couldn't put the power plan back:", error))
    .finally(() => app.quit())
})

ipcMain.handle("games:list", findGames)
ipcMain.handle("games:mode", () => ({
  on: !!store.get("game-mode"),
  running: gameMode.running,
  playing: gameMode.playing,
  exe: gameMode.exe,
  lowered: gameMode.lowered,
}))
ipcMain.handle("games:set-mode", async (_event, on) => {
  store.set("game-mode", !!on)
  await watchGames()
})

// benchmarks
const runsFile = path.join(app.getPath("userData"), "benchmarks.json")
const readRuns = async (): Promise<Run[]> =>
  JSON.parse(await fs.readFile(runsFile, "utf8").catch(() => "[]"))
const presentMon = app.isPackaged
  ? path.join(process.resourcesPath, "PresentMon.exe")
  : path.resolve("resources/PresentMon.exe")

export const listBenchmarks = async () => {
  const runs = await readRuns()
  const apps = [...new Set(runs.map((r) => r.app))]
  return apps.map((name) => {
    const mine = runs.filter((r) => r.app === name)
    const values = (group: Run["group"], key: "averageFps" | "low1"): number[] =>
      mine.filter((r) => r.group === group).map((r) => r[key])
    const both = ["before", "after"].every((g) => mine.some((r) => r.group === g))
    return {
      app: name,
      runs: mine,
      average: both ? compare(values("before", "averageFps"), values("after", "averageFps")) : null,
      low1: both ? compare(values("before", "low1"), values("after", "low1")) : null,
    }
  })
}
ipcMain.handle("benchmark:list", listBenchmarks)
ipcMain.handle("benchmark:record", async (_event, { group, seconds, app: name }) => {
  const run = await record(presentMon, {
    group: group === "after" ? "after" : "before",
    seconds: Number(seconds) || 30,
    app: typeof name === "string" && name ? name : undefined,
  })
  await fs.writeFile(runsFile, JSON.stringify([...(await readRuns()), run]))
  return run
})
ipcMain.handle("benchmark:delete", async (_event, name) => {
  await fs.writeFile(runsFile, JSON.stringify((await readRuns()).filter((r) => r.app !== name)))
})
