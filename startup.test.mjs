import test from "node:test"
import assert from "node:assert/strict"
import { approvedBytes, isEnabled } from "./src/main/startup.ts"

test("reads the on/off flag the way Windows does", () => {
  for (const on of [null, 0, 2, 6]) assert.equal(isEnabled(on), true, String(on))
  for (const off of [1, 3, 7]) assert.equal(isEnabled(off), false, String(off))
})

test("writes a value Windows reads back correctly", () => {
  const on = approvedBytes(true)
  const off = approvedBytes(false, Date.UTC(2020, 0, 1))
  assert.deepEqual(on, [2, ...Array(11).fill(0)])
  assert.equal(off.length, 12)
  assert.equal(isEnabled(off[0]), false)
  // 2020-01-01 as FILETIME
  assert.equal(Buffer.from(off).readBigUInt64LE(4), 132223104000000000n)
})
