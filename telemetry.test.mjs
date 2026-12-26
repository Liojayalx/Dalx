import test from "node:test"
import assert from "node:assert/strict"
import { cpuLoad, readSensors } from "./src/main/telemetry.ts"

const cpu = (user, idle) => ({ times: { user, nice: 0, sys: 0, idle, irq: 0 } })

test("works out CPU load between two readings", () => {
  assert.equal(cpuLoad([cpu(100, 100), cpu(0, 0)], [cpu(150, 150), cpu(50, 50)]), 50)
  assert.equal(cpuLoad([cpu(5, 5)], [cpu(5, 5)]), 0)
})

test("the warmest graphics card gives the temperature and fan speed", () => {
  assert.deepEqual(readSensors(["0 412 0", "0 655 1480", "-1073741637 900 9"]), {
    gpuTemperature: 66,
    gpuFanRpm: 1480,
  })
  // no graphics card reports anything, as in a virtual machine
  assert.deepEqual(readSensors(["0 0 0", null]), { gpuTemperature: null, gpuFanRpm: null })
  assert.deepEqual(readSensors([]), { gpuTemperature: null, gpuFanRpm: null })
})
