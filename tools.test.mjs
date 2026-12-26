import test from "node:test"
import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import fs from "node:fs"
import { compare, parseCapture } from "./src/main/benchmark.ts"
import { steamValues } from "./src/main/games.ts"
import { summarize } from "./src/main/network.ts"
import { isLocked } from "./src/main/system-tools.ts"

const HEADER =
  "Application,ProcessID,SwapChainAddress,MsBetweenPresents,MsUntilDisplayed,MsGPUBusy,MsClickToPhotonLatency"
const csv = (rows) => "\uFEFF" + [HEADER, ...rows].join("\r\n") + "\r\n"

test("FPS numbers come from the frames of the game", () => {
  const frames = Array.from(
    { length: 1000 },
    (_, i) => `game.exe,1,0xA,${i % 100 ? 10 : 50},20,9.5,NA`,
  )
  const others = Array.from({ length: 200 }, () => "dwm.exe,2,0xB,16,1,1,NA")
  const overlay = Array.from({ length: 150 }, () => "game.exe,1,0xC,33,1,1,NA")
  const run = parseCapture(csv([...others, ...overlay, ...frames]))
  assert.equal(run.app, "game.exe")
  assert.equal(run.frames, 1000)
  assert.equal(run.averageFps.toFixed(2), (1000 / 10.4).toFixed(2))
  assert.equal(run.low1, 20) // the slowest 1% are the ten 50 ms frames
  assert.equal(run.low01, null) // too short to say
  assert.equal(run.stutters, 10)
  assert.equal(run.limit, "GPU")
  assert.equal(run.displayLatency, 20)
  assert.equal(run.clickLatency, null) // nobody clicked, so nothing is shown
  assert.equal(Math.max(...run.chart), 50)
})

test("a recording without a game is an error, not a made-up result", () => {
  assert.throws(() => parseCapture(csv(["game.exe,1,0xA,10,20,9,NA"])), /Not enough frames/)
  assert.throws(() => parseCapture("hello"), /can't read/)
})

test("before and after only differ when the runs agree", () => {
  assert.equal(compare([100, 101, 99], [110, 111, 109]).clear, true)
  assert.equal(compare([100, 120, 90], [105, 125, 92]).clear, false)
  assert.deepEqual(compare([100], [150]), { change: 50, margin: null, clear: false })
})

test("ping, jitter and loss", () => {
  assert.deepEqual(summarize([10, 14, null, 12]), {
    sent: 4,
    lost: 1,
    average: 12,
    jitter: 3,
    worst: 14,
  })
  assert.equal(summarize([null]).average, null)
})

test("Steam's files", () => {
  const vdf =
    '"libraryfolders"\n{\n "0"\n {\n  "path"  "D:\\\\Games\\\\Steam"\n  "apps" { "730" "1" }\n } }'
  assert.deepEqual(steamValues(vdf, "path"), ["D:\\Games\\Steam"])
})

test("services that protect or start Windows are locked", () => {
  for (const name of ["WinDefend", "mpssvc", "wuauserv", "RpcSs", "BFE", "Dhcp"])
    assert.ok(isLocked(name))
  assert.ok(!isLocked("Fax"))
})

test("PresentMon is the exact file Intel released as 2.4.1", () => {
  const hash = createHash("sha256")
    .update(fs.readFileSync("resources/PresentMon.exe"))
    .digest("hex")
  assert.equal(hash, "d74183e7ae630f72cd3690be0373ecbfdc6cbb86578148aab8fa2a7166068f34")
})
