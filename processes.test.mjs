import test from "node:test"
import assert from "node:assert/strict"
import { groupProcesses, isSystemProcess } from "./src/main/processes.ts"

test("only normal apps can be ended", () => {
  for (const path of [
    null,
    "",
    "C:\\Windows\\explorer.exe",
    "c:\\WINDOWS\\System32\\svchost.exe",
    "\\??\\C:\\Windows\\system32\\winlogon.exe",
    "\\SystemRoot\\System32\\smss.exe",
    "C:\\ProgramData\\Microsoft\\Windows Defender\\Platform\\4.18\\MsMpEng.exe",
  ]) {
    assert.equal(isSystemProcess(path, "C:\\Windows"), true, String(path))
  }
  assert.equal(isSystemProcess("C:\\Program Files\\App\\app.exe", "C:\\Windows"), false)
  assert.equal(isSystemProcess("C:\\WindowsApps2\\app.exe", "C:\\Windows"), false)
})

test("groups by executable and works out CPU use between samples", () => {
  const proc = (ProcessId, CpuTime, ExecutablePath = "C:\\App\\app.exe") => ({
    Name: "app.exe",
    ProcessId,
    ExecutablePath,
    WorkingSetSize: 100,
    CpuTime,
  })
  const previous = {
    at: 0,
    times: new Map([
      [1, 0],
      [2, 5_000_000],
      [3, 99],
    ]),
  }
  // 1s on 2 cores = 20,000,000 units; pid 3 was reused (time went down), pid 4 is new
  const list = [proc(1, 5_000_000), proc(2, 10_000_000), proc(3, 1), proc(4, 9_000_000)]
  const [app, other] = groupProcesses([...list, proc(5, 0, "D:\\app.exe")], 1000, previous, 2)

  assert.deepEqual([app.name, app.count, app.memory, app.cpu], ["app", 4, 400, 50])
  assert.equal(other.count, 1)
  assert.equal(groupProcesses(list, 1000, null, 2)[0].cpu, 0)
})
