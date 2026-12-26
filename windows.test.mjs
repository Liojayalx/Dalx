// Changes real Windows settings, so it only runs on throwaway machines (npm run test:windows in CI).
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { runCheckup } from "./src/main/checkup.ts"
import { endProcess, listProcesses, runCommand } from "./src/main/processes.ts"
import { GPU_SENSORS, readHardware } from "./src/main/telemetry.ts"
import { listStartupApps, setStartupApp } from "./src/main/startup.ts"

if (process.platform !== "win32" || !process.env.CI) {
  console.error("This changes system settings. It only runs on Windows in CI.")
  process.exit(1)
}

const CV = "Software\\Microsoft\\Windows\\CurrentVersion"
const CONTROL = "HKLM:\\SYSTEM\\CurrentControlSet\\Control"
const ADS = `HKCU:\\${CV}\\ContentDeliveryManager`

// tweak: [key, value name, when applied, when undone (null = removed)]
const REGISTRY = {
  "align-taskbar-left": [[`HKCU:\\${CV}\\Explorer\\Advanced`, "TaskbarAl", 0, 1]],
  "detailed-bsod": [[`${CONTROL}\\CrashControl`, "DisplayParameters", 1, 0]],
  "disable-background-ms-store-apps": [
    [`HKCU:\\${CV}\\BackgroundAccessApplications`, "GlobalUserDisabled", 1, 0],
  ],
  "disable-core-isolation": [
    [`${CONTROL}\\DeviceGuard\\Scenarios\\HypervisorEnforcedCodeIntegrity`, "Enabled", 0, 1],
  ],
  "disable-fast-startup": [[`${CONTROL}\\Session Manager\\Power`, "HiberbootEnabled", 0, 1]],
  "disable-game-recording": [
    [`HKCU:\\${CV}\\GameDVR`, "AppCaptureEnabled", 0, 1],
    ["HKCU:\\System\\GameConfigStore", "GameDVR_Enabled", 0, 1],
  ],
  "disable-location-tracking": [
    [`HKLM:\\${CV}\\CapabilityAccessManager\\ConsentStore\\location`, "Value", "Deny", "Allow"],
  ],
  "disable-lockscreen-tips": [
    [ADS, "RotatingLockScreenOverlayEnabled", 0, 1],
    [ADS, "SubscribedContent-338387Enabled", 0, 1],
  ],
  "disable-mouse-acceleration": [
    ["HKCU:\\Control Panel\\Mouse", "MouseSpeed", "0", "1"],
    ["HKCU:\\Control Panel\\Mouse", "MouseThreshold1", "0", "6"],
    ["HKCU:\\Control Panel\\Mouse", "MouseThreshold2", "0", "10"],
  ],
  "disable-suggested-apps": [
    [ADS, "SilentInstalledAppsEnabled", 0, 1],
    [ADS, "SystemPaneSuggestionsEnabled", 0, 1],
    [ADS, "SoftLandingEnabled", 0, 1],
    [ADS, "SubscribedContent-338388Enabled", 0, 1],
    [ADS, "SubscribedContent-338389Enabled", 0, 1],
  ],
  "disable-update-sharing": [
    [
      "HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization",
      "DODownloadMode",
      0,
      null,
    ],
  ],
  "enable-end-task-right-click": [
    [`HKCU:\\${CV}\\Explorer\\Advanced\\TaskbarDeveloperSettings`, "TaskbarEndTask", 1, 0],
  ],
  "enable-game-mode": [["HKCU:\\Software\\Microsoft\\GameBar", "AutoGameModeEnabled", 1, 0]],
  "enable-hags": [[`${CONTROL}\\GraphicsDrivers`, "HwSchMode", 2, 1]],
  "enable-optimization-for-windowed-games": [
    [
      "HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences",
      "DirectXUserGlobalSettings",
      "VRROptimizeEnable=0;SwapEffectUpgradeEnable=1;",
      "VRROptimizeEnable=0;SwapEffectUpgradeEnable=0;",
    ],
  ],
  "hide-news-and-interests": [
    ["HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\Windows Feeds", "EnableFeeds", 0, null],
  ],
  "menu-show-delay-zero": [["HKCU:\\Control Panel\\Desktop", "MenuShowDelay", "0", "400"]],
  "reduce-visual-effects": [
    [`HKCU:\\${CV}\\Themes\\Personalize`, "EnableTransparency", 0, 1],
    [`HKCU:\\${CV}\\Explorer\\Advanced`, "TaskbarAnimations", 0, 1],
    ["HKCU:\\Control Panel\\Desktop\\WindowMetrics", "MinAnimate", "0", "1"],
  ],
  "set-time-utc": [[`${CONTROL}\\TimeZoneInformation`, "RealTimeIsUniversal", 1, 0]],
  "set-win32-priority-separation": [
    [`${CONTROL}\\PriorityControl`, "Win32PrioritySeparation", 38, 2],
  ],
}

// the same command the app uses
const runScript = (tweak, file) =>
  execFileSync(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      path.resolve("tweaks", tweak, `${file}.ps1`),
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
  )

const readValues = async (rows) =>
  JSON.parse(
    await runCommand(
      `ConvertTo-Json -Compress -InputObject @(${rows
        .map(
          ([key, name]) =>
            `$(try { [string](Get-ItemPropertyValue -LiteralPath '${key}' -Name '${name}') } catch { $null })`,
        )
        .join(", ")})`,
    ),
  )

test("every script is valid in Windows PowerShell", async () => {
  const errors = await runCommand(`
    Get-ChildItem tweaks, scripts -Recurse -Filter *.ps1 | ForEach-Object {
      $problems = $null
      [void][Management.Automation.Language.Parser]::ParseFile($_.FullName, [ref]$null, [ref]$problems)
      foreach ($problem in $problems) { $_.FullName + ': ' + $problem.Message }
    }`)
  assert.equal(errors.trim(), "")
})

for (const [tweak, rows] of Object.entries(REGISTRY)) {
  test(`${tweak} changes Windows and can be undone`, async () => {
    if (tweak === "enable-optimization-for-windowed-games") {
      const [[key, name]] = rows // another setting that must survive
      await runCommand(
        `New-Item '${key}' -Force | Out-Null; Set-ItemProperty '${key}' -Name '${name}' -Value 'VRROptimizeEnable=0;'`,
      )
    }
    const text = (value) => (value === null ? null : String(value))
    runScript(tweak, "apply")
    assert.deepEqual(
      await readValues(rows),
      rows.map((row) => text(row[2])),
      "after apply",
    )
    runScript(tweak, "unapply")
    assert.deepEqual(
      await readValues(rows),
      rows.map((row) => text(row[3])),
      "after undo",
    )
  })
}

test("ultimate performance plan switches on and back to balanced", () => {
  const active = () => execFileSync("powercfg", ["/getactivescheme"], { encoding: "utf8" })
  runScript("ultimate-performance-plan", "apply")
  assert.match(active(), /5ba2c1e0-7a9d-4c3e-9b1f-d00d1e5a7e01/i)
  runScript("ultimate-performance-plan", "apply") // twice must not fail or add a copy
  runScript("ultimate-performance-plan", "unapply")
  assert.match(active(), /381b4222-f694-41f0-9685-ff5bb260df2e/i)
})

test("Windows accepts every network command", () => {
  const failed = []
  for (const file of ["apply", "unapply"]) {
    const script = fs.readFileSync(`tweaks/optimize-network-settings/${file}.ps1`, "utf8")
    for (const [command] of script.matchAll(/^netsh .*$/gm)) {
      try {
        execFileSync("cmd.exe", ["/c", command.trim()], { encoding: "utf8", stdio: "pipe" })
      } catch (error) {
        failed.push(`${file}: ${command.trim()} -> ${error.stdout.trim()}`)
      }
    }
  }
  assert.deepEqual(failed, [])
})

test("a startup app can be switched off and on without losing its entry", async () => {
  const name = "Sparkle's [test] é"
  const run = `HKCU:\\${CV}\\Run`
  await runCommand(
    `if (-not (Test-Path '${run}')) { New-Item '${run}' -Force | Out-Null }
     New-ItemProperty -LiteralPath '${run}' -Name $env:ENTRY -Value 'C:\\x.exe' -Force | Out-Null`,
    { ENTRY: name },
  )
  const find = async () => (await listStartupApps()).find((app) => app.name === name)

  assert.deepEqual(await find(), {
    id: `user|${name}`,
    name,
    command: "C:\\x.exe",
    enabled: true,
  })
  await setStartupApp(null, { id: `user|${name}`, enabled: false })
  assert.equal((await find()).enabled, false)
  await setStartupApp(null, { id: `user|${name}`, enabled: true })
  assert.equal((await find()).enabled, true)
})

test("ends the chosen app and refuses Windows processes", async () => {
  const dir = fs.mkdtempSync(path.join(os.homedir(), "sparkle-test-"))
  const exe = path.join(dir, "victim.exe")
  fs.copyFileSync(process.execPath, exe)
  const victims = [1, 2].map(() => spawn(exe, ["-e", "setInterval(() => {}, 1000)"]))
  await Promise.all(victims.map((child) => once(child, "spawn")))

  const processes = await listProcesses()
  const victim = processes.find((p) => p.name === "victim")
  assert.equal(victim.count, 2)
  assert.equal(victim.system, false)
  assert.ok(victim.memory > 0)

  for (const name of ["svchost", "lsass", "csrss", "wininit", "services", "System"]) {
    const found = processes.filter((p) => p.name === name)
    assert.ok(found.length, `${name} is listed`)
    for (const p of found) {
      assert.equal(p.system, true, `${name} is protected`)
      await assert.rejects(endProcess(null, p.id), /Windows needs this process/)
    }
  }

  const exited = Promise.all(victims.map((child) => once(child, "exit")))
  await endProcess(null, victim.id)
  await exited
})

test("the checkup reads this PC", async () => {
  const checks = await runCheckup()
  console.log(checks)
  assert.equal(checks.length, 7)
  for (const id of ["space", "startup", "power", "memory", "uptime"]) {
    assert.notEqual(checks.find((check) => check.id === id).status, "unknown", id)
  }
})

test("the dashboard reads this PC", async () => {
  const hardware = await readHardware()
  console.log(hardware)
  assert.match(hardware.powerPlan, /381b4222/i)
  for (const [name, value] of Object.entries(hardware)) {
    assert.ok(value === null || typeof value !== "object", `${name} is not a plain value`)
  }
  assert.ok(hardware.cpuMhz > 500 && hardware.cpuMhz < 10000)
  assert.ok(hardware.download >= 0 && hardware.upload >= 0)
})

test("Windows accepts the graphics temperature request", async () => {
  const lines = (await runCommand(GPU_SENSORS + "\n[GpuSensors]::Read()")).trim().split(/\r?\n/)
  console.log("graphics sensors (status, temperature, fan):", lines)
  assert.match(lines[0], /^-?\d+ \d+ \d+$/)
  // these mean the request itself was wrong: invalid parameter, buffer too small, access violation
  for (const line of lines) assert.doesNotMatch(line, /^-(1073741811|1073741789|1073741819) /)
})
