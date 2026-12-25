import test from "node:test"
import assert from "node:assert/strict"
import { evaluate } from "./src/main/checkup.ts"

const GB = 1024 ** 3
const healthy = {
  mediaType: 4,
  healthStatus: 0,
  diskTotal: 500 * GB,
  diskFree: 200 * GB,
  memoryTotal: 15.8 * GB,
  memoryFree: 8 * GB,
  startupCount: 3,
  uptimeSeconds: 3600,
  powerPlan: "GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)",
}
const status = (id, changes) =>
  evaluate({ ...healthy, ...changes }).find((check) => check.id === id).status

test("a healthy PC has no problems", () => {
  assert.deepEqual([...new Set(evaluate(healthy).map((c) => c.status))], ["good"])
})

test("finds each problem", () => {
  for (const [id, expected, changes] of [
    ["drive", "bad", { mediaType: 3 }],
    ["health", "bad", { healthStatus: 1 }],
    ["space", "bad", { diskFree: 10 * GB }],
    ["space", "warn", { diskFree: 50 * GB }],
    ["memory", "bad", { memoryTotal: 3.9 * GB, memoryFree: 2 * GB }],
    ["memory", "good", { memoryTotal: 7.8 * GB, memoryFree: 3 * GB }],
    ["memory", "warn", { memoryFree: 1 * GB }],
    ["startup", "warn", { startupCount: 9 }],
    ["uptime", "warn", { uptimeSeconds: 7 * 86400 }],
    ["power", "warn", { powerPlan: "GUID: A1841308-3541-4fab-bc81-f71556f20b4a (Economizador)" }],
  ]) {
    assert.equal(status(id, changes), expected, `${id} ${JSON.stringify(changes)}`)
  }
})

test("missing information is unknown, never a problem or a pass", () => {
  assert.equal(status("drive", { mediaType: 0 }), "unknown")
  assert.equal(status("health", { healthStatus: 5 }), "unknown")
  assert.equal(status("space", { diskTotal: null, diskFree: null }), "unknown")
  assert.equal(status("startup", { startupCount: null }), "unknown")
  assert.equal(status("power", { powerPlan: null }), "unknown")
})

test("puts the worst problem first", () => {
  assert.equal(evaluate({ ...healthy, startupCount: 20, mediaType: 3 })[0].id, "drive")
})
