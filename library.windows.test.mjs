// Changes real Windows settings, so it only runs on throwaway machines (npm run test:library in CI).
import test from "node:test"
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import data from "./src/main/library.json" with { type: "json" }
import { Engine, isOn } from "./src/main/engine.ts"
import { findGames, GameMode } from "./src/main/games.ts"
import { advise, readHardwareInfo } from "./src/main/hardware.ts"
import { checkConnection, testDns } from "./src/main/network.ts"
import { runCommand } from "./src/main/processes.ts"
import * as tools from "./src/main/system-tools.ts"

if (process.platform !== "win32" || !process.env.CI) {
  console.error("This changes system settings. It only runs on Windows in CI.")
  process.exit(1)
}

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "nexus-x-"))
const engine = new Engine(path.join(folder, "history.json"))

test("how long the slow answers take", async () => {
  for (const [name, read] of Object.entries({
    "PowerShell alone": () => runCommand("1"),
    "all tweaks": () => engine.read(data.tweaks),
    hardware: () => readHardwareInfo(true),
    services: tools.listServices,
    tasks: tools.listTasks,
    drivers: tools.listDrivers,
    crashes: tools.listCrashes,
  })) {
    const start = performance.now()
    await read()
    console.log(`time: ${name} ${Math.round(performance.now() - start)} ms`)
  }
})

test("every library tweak turns on, is seen as on, and goes back exactly", async () => {
  const before = await engine.read(data.tweaks)
  const off = data.tweaks.filter((t, i) => isOn(t, before[i]) === false)
  const missing = data.tweaks.filter((t, i) => isOn(t, before[i]) === null)
  console.log(
    `${off.length} to turn on, already on: ${data.tweaks.length - off.length - missing.length}`,
  )
  console.log("not on this machine:", missing.map((t) => t.id).join(", ") || "none")

  const { done, failed } = await engine.apply(off, "All")
  const after = await engine.read(data.tweaks)
  const [session] = await engine.history()
  const undone = await engine.undoSession(session.id)
  const restored = await engine.read(data.tweaks)

  assert.deepEqual(failed, [])
  assert.equal(done.length, off.length)
  data.tweaks.forEach((t, i) => {
    // only one power plan can be active, so these replace each other
    if (t.ops[0].type !== "power") assert.notEqual(isOn(t, after[i]), false, `${t.id} isn't on`)
  })
  assert.deepEqual(undone.failed, [])
  data.tweaks.forEach((t, i) => assert.deepEqual(restored[i], before[i], `${t.id} left something`))
})

test("services: only the safe ones can be changed, and undo works", async () => {
  const services = await tools.listServices()
  assert.ok(services.length > 50)
  assert.ok(services.find((s) => s.name === "RpcSs").locked)
  assert.ok(services.find((s) => s.name === "RpcSs").neededBy.length > 3)
  const spooler = services.find((s) => s.name === "Spooler")
  const value = spooler.start === "demand" ? "auto" : "demand"
  const op = { type: "service", name: "Spooler", value }
  const change = tools.custom("service:Spooler", "Print Spooler", op)
  assert.deepEqual((await engine.apply([change], "Services")).failed, [])
  assert.equal((await tools.listServices()).find((s) => s.name === "Spooler").start, value)
  await engine.undo([change])
  assert.equal((await tools.listServices()).find((s) => s.name === "Spooler").start, spooler.start)
})

test("scheduled tasks turn off and on", async () => {
  await runCommand(
    `$action = New-ScheduledTaskAction -Execute 'cmd.exe'; Register-ScheduledTask -TaskName 'Nexus X test' -Action $action | Out-Null`,
  )
  const task = async () => (await tools.listTasks()).find((t) => t.title === "Nexus X test")
  assert.equal((await task()).enabled, true)
  const op = { type: "task", name: (await task()).name, value: false }
  const change = tools.custom("task:test", "Test", op)
  assert.deepEqual((await engine.apply([change], "Tasks")).failed, [])
  assert.equal((await task()).enabled, false)
  await engine.undo([change])
  assert.equal((await task()).enabled, true)
})

test("hardware, drivers, crashes and Windows' health can be read", async () => {
  const info = await readHardwareInfo(true)
  console.log(
    JSON.stringify(info),
    advise(info).map((a) => a.id),
  )
  assert.ok(info.cpu.name && info.cpu.cores > 0 && info.build > 17000)
  assert.ok(info.disks.length)
  const drivers = await tools.listDrivers()
  assert.ok(drivers.length > 10 && drivers.every((d) => d.device && d.maker))
  const crashes = await tools.listCrashes()
  console.log("crashes:", crashes.slice(0, 5))
  assert.ok(Array.isArray(crashes))
  assert.match(await tools.runRepair("check"), /^(Healthy|Repairable|NonRepairable)$/)
})

test("drivers are saved in the chosen folder", async () => {
  const target = path.join(folder, "drivers é")
  fs.mkdirSync(target)
  const count = await tools.backupDrivers(target)
  console.log("drivers saved:", count)
  assert.equal(count, fs.readdirSync(target).length)
})

test("network tests answer", async () => {
  // these machines block ping, so only the shape can be checked
  const pings = await checkConnection()
  console.log(pings)
  assert.equal(pings.length, 3)
  assert.ok(pings.every((p) => p.sent > 5))
  const dns = await testDns()
  console.log(dns)
  assert.ok(dns.some((d) => d.time > 0))
})

test("PresentMon runs on this Windows", () => {
  const file = path.join(folder, "frames.csv")
  const args = ["--output_file", file, "--timed", "3", "--terminate_after_timed"]
  args.push("--no_console_stats", "--stop_existing_session", "--session_name", "NexusX")
  execFileSync(path.resolve("resources/PresentMon.exe"), args, { timeout: 60_000 })
  // nothing may have been drawn on a machine without a screen
  if (fs.existsSync(file)) console.log(fs.readFileSync(file, "utf8").split("\n", 1)[0])
})

test("game mode notices a game, and puts everything back when it closes", async () => {
  assert.ok(Array.isArray(await findGames()))
  const plan = async () => (await runCommand("powercfg /getactivescheme")).match(/[0-9a-f-]{36}/)[0]
  await runCommand("powercfg /setactive 381b4222-f694-41f0-9685-ff5bb260df2e")
  const before = await plan()
  const until = async (check, what) => {
    for (let i = 0; i < 40; i++) {
      if (await check()) return
      await sleep(1000)
    }
    assert.fail(what)
  }

  // two copies of a small program that opens a window: one is the "game", one a "browser"
  const source = path.join(folder, "window.cs")
  fs.writeFileSync(
    source,
    "class P { static void Main() { System.Windows.Forms.Application.Run(new System.Windows.Forms.Form()); } }",
  )
  const exe = path.join(folder, "Game", "game.exe")
  fs.mkdirSync(path.dirname(exe))
  const csc = "C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
  execFileSync(csc, [
    "/nologo",
    "/target:winexe",
    `/out:${exe}`,
    "/r:System.Windows.Forms.dll",
    source,
  ])
  const browserExe = path.join(folder, "vivaldi.exe")
  fs.copyFileSync(exe, browserExe)
  const browser = spawn(browserExe, { stdio: "ignore" })
  const game = spawn(exe, { stdio: "ignore" })
  const priority = async (p) =>
    (await runCommand(`"$((Get-Process -Id ${p.pid}).PriorityClass)"`)).trim()

  // programs start with the priority of what started them, and CI doesn't run at normal priority
  await runCommand(
    `Get-Process -Id ${game.pid}, ${browser.pid} | ForEach-Object { $_.PriorityClass = 'Normal' }`,
  )

  const mode = new GameMode(engine, async () => true)
  try {
    await mode.start([{ name: "Test game", store: "Test", folder: path.dirname(exe) + "\\" }])
    await until(() => mode.playing === "Test game", "the game wasn't noticed")
    await until(async () => (await plan()) !== before, "the power plan didn't change")
    assert.equal(await priority(browser), "BelowNormal")
    assert.equal(await priority(game), "Normal") // the game is never touched
    game.kill()
    await until(async () => (await plan()) === before, "the power plan didn't go back")
    assert.equal(mode.playing, null)
    assert.equal(await priority(browser), "Normal")
  } finally {
    game.kill()
    browser.kill()
    mode.stop()
  }
})
