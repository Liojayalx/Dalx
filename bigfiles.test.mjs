import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { findBigFiles } from "./src/main/bigfiles.ts"

test("finds the largest files first and leaves app data alone", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "bigfiles-"))
  t.after(() => fs.rmSync(root, { recursive: true }))
  const write = (file, kb) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), Buffer.alloc(kb * 1024, 1))
  }
  write("Videos/deep/big.mp4", 300)
  write("medium.zip", 200)
  write("small.txt", 1)
  write("AppData/app.db", 500)
  write(".cache/blob", 500)
  write("Documents/AppData/mine.iso", 150) // only the real AppData is skipped
  fs.symlinkSync(path.join(root, "Videos"), path.join(root, "link"), "junction")

  const found = await findBigFiles(root, 100 * 1024)
  assert.deepEqual(
    found.map((file) => file.name),
    ["big.mp4", "medium.zip", "mine.iso"],
  )
  assert.deepEqual(await findBigFiles(path.join(root, "missing")), [])
})
