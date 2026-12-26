// The engine against a pretend Windows; windows.test.mjs runs it on the real one.
import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { Engine, isOn } from "./src/main/engine.ts"
import { advise, parseHardware } from "./src/main/hardware.ts"
import { fits, profiles } from "./src/main/profiles.ts"

const library = JSON.parse(fs.readFileSync("src/main/library.json", "utf8"))
const key = (op) => op.type + (op.path ?? "") + "\\" + op.name

function setup(start = {}, broken = () => false) {
  const world = structuredClone(start)
  const read = (op) => world[key(op)] ?? { available: true, exists: false, keyExists: false }
  const sync = async (ops, states) =>
    ops.map((op, i) => {
      if (states?.[i].available && !broken(op, states[i])) {
        if (states[i].exists) world[key(op)] = { ...states[i], keyExists: true }
        else delete world[key(op)]
      }
      return { state: structuredClone(read(op)) }
    })
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "engine-")), "history.json")
  return { world, file, engine: new Engine(file, sync) }
}
const op = (name, value, off) => ({ type: "registry", path: "HKCU\\Test", name, value, off })
const tweak = (id, ...ops) => ({ id, title: id, ops })

test("apply, then undo puts back the exact old value", async () => {
  const old = { available: true, exists: true, keyExists: true, kind: "String", value: "mine" }
  const { world, engine } = setup({ "registryHKCU\\Test\\a": old })
  const t = tweak("t", op("a", 1), op("b", "x"))
  assert.deepEqual(await engine.apply([t], "test"), { done: ["t"], failed: [] })
  assert.equal(isOn(t, (await engine.read([t]))[0]), true)
  // applying again must not save the new values as the old ones
  assert.deepEqual((await engine.apply([t], "again")).done, [])
  await engine.undo([t])
  assert.deepEqual(world, { "registryHKCU\\Test\\a": old })
  assert.equal((await engine.history())[0].changes[0].undone, true)
})

test("a change Windows doesn't keep is rolled back, and the others still work", async () => {
  const { world, engine } = setup({}, (o, s) => o.name === "stuck" && s.exists)
  const result = await engine.apply(
    [tweak("bad", op("fine", 1), op("stuck", 1)), tweak("good", op("c", 1))],
    "test",
  )
  assert.deepEqual(result.done, ["good"])
  assert.equal(result.failed[0].title, "bad")
  assert.deepEqual(Object.keys(world), ["registryHKCU\\Test\\c"])
  assert.deepEqual(
    (await engine.history())[0].changes.map((c) => c.id),
    ["good"],
  )
})

test("a profile is written in one go, and a crash of that puts everything back", async () => {
  let writes = 0
  const off = { available: true, exists: false, keyExists: false }
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "engine-")), "history.json")
  const engine = new Engine(file, async (ops, states) => {
    if (states?.length && ++writes === 1) throw new Error("PowerShell stopped")
    return ops.map((_, i) => ({ state: states?.[i] ?? off }))
  })
  const both = [tweak("a", op("a", 1)), tweak("b", op("b", 1))]
  const crashed = await engine.apply(both, "profile")
  assert.deepEqual(
    crashed.failed.map((f) => f.error),
    ["PowerShell stopped", "PowerShell stopped"],
  )
  assert.deepEqual(await engine.history(), [])
  assert.equal(writes, 2) // the try, then putting both back
  assert.deepEqual((await engine.apply(both, "profile")).done, ["a", "b"])
  assert.equal(writes, 3)
})

test("a whole session can be undone", async () => {
  const { world, engine } = setup()
  await engine.apply([tweak("a", op("a", 1)), tweak("b", op("b", 1))], "profile")
  const [session] = await engine.history()
  assert.equal(session.label, "profile")
  assert.deepEqual((await engine.undoSession(session.id)).done.sort(), ["a", "b"])
  assert.deepEqual(world, {})
})

test("something another program turned on goes back to the Windows default", async () => {
  const on = (value) => ({ available: true, exists: true, keyExists: true, kind: "DWord", value })
  const { world, engine } = setup({
    "registryHKCU\\Test\\a": on(0),
    "registryHKCU\\Test\\b": on(0),
  })
  await engine.undo([tweak("a", op("a", 0, 1)), tweak("b", op("b", 0))])
  assert.equal(world["registryHKCU\\Test\\a"].value, 1)
  assert.equal(world["registryHKCU\\Test\\b"], undefined)
})

test("a damaged history stops changes instead of being overwritten", async () => {
  const { world, file, engine } = setup()
  fs.writeFileSync(file, "{broken")
  await assert.rejects(engine.apply([tweak("a", op("a", 1))], "x"), /damaged/)
  assert.deepEqual(world, {})
  assert.equal(fs.readFileSync(file, "utf8"), "{broken")
})

test("missing services are skipped, and a tweak with nothing to change is unavailable", () => {
  const gone = { available: false, exists: false }
  const service = { type: "service", name: "X", value: "disabled" }
  assert.equal(isOn({ ops: [service] }, [gone]), null)
  assert.equal(
    isOn({ ops: [service, op("a", 1)] }, [gone, { available: true, exists: true, value: 1 }]),
    true,
  )
})

test("the library is complete, has no conflicts and never lowers security", () => {
  const seen = new Map()
  const ids = new Set()
  for (const t of library.tweaks) {
    assert.ok(!ids.has(t.id), `duplicate ${t.id}`)
    ids.add(t.id)
    assert.ok(t.title && t.does && t.downside && t.category && t.ops.length, t.id)
    assert.ok(t.sources.length, `${t.id} has no source`)
    for (const o of t.ops) {
      if (o.type === "registry") assert.match(o.path, /^HK(CU|LM)\\/)
      assert.doesNotMatch(
        key(o),
        /Defender|DeviceGuard|FeatureSettings|EnableLUA|SmartScreen|WinDefend|mpssvc|wuauserv|NoAutoUpdate/i,
        t.id,
      )
      if (o.type === "power") continue
      assert.ok(!seen.has(key(o)), `${t.id} and ${seen.get(key(o))} change the same setting`)
      seen.set(key(o), t.id)
    }
  }
  for (const r of library.rejected) assert.ok(r.title && r.why && r.verdict)
  const pc = { build: 19045, laptop: true, cpu: { threads: 4 }, memory: [], systemDiskType: "HDD" }
  const usable = library.tweaks.filter((t) => fits(t, pc))
  assert.ok(!usable.some((t) => t.win === 11) && usable.some((t) => t.id === "sysmain-off"))
  for (const p of profiles(library.tweaks, pc)) {
    assert.ok(p.tweaks.length, p.id)
  }
  assert.ok(!profiles(usable, { ...pc, laptop: false }).some((p) => p.id === "battery"))
})

test("advice comes only from what the PC reports", () => {
  const empty = parseHardware(
    '{"build":19045,"gpus":[null],"cpu":{},"commit":{"used":{},"limit":{}},"trim":{}}',
  )
  assert.deepEqual(empty.gpus, [])
  assert.deepEqual(advise(empty), [])
  const info = parseHardware(
    JSON.stringify({
      build: 22631,
      cpu: { name: "Intel Core i7-13700K", cores: 16, threads: 24 },
      displays: ["XG27|2560|1440|60|165", "Office|1920|1080|59|60"],
      memory: [{ size: 8 * 1024 ** 3, speed: 2133, ratedSpeed: 3600 }],
      memorySlots: 4,
      disks: [{ name: "Old", type: "HDD", health: "Warning", wear: null }],
      systemDiskType: "HDD",
      gpus: [{ name: "NVIDIA GeForce GTX 1060", driverDate: "2022-01-01" }],
      network: [{ name: "Wi-Fi", wifi: true }],
    }),
  )
  assert.equal(info.cpu.hybrid, true)
  assert.deepEqual(
    advise(info, Date.parse("2026-01-01")).map((a) => a.id),
    [
      "disk-Old",
      "hz-XG27",
      "memory-speed",
      "memory-single",
      "ssd",
      "driver-NVIDIA GeForce GTX 1060",
      "ethernet",
    ],
  )
})
