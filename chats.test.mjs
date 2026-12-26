import test from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs/promises"
import os from "node:os"
import path from "node:path"
import { Chats, Memory } from "./src/main/chats.ts"

const folder = await fs.mkdtemp(path.join(os.tmpdir(), "nexus-chats-"))
test.after(() => fs.rm(folder, { recursive: true }))

test("conversations can be found, renamed and deleted", async () => {
  const chats = new Chats(path.join(folder, "chats"))
  assert.deepEqual(await chats.list(), [])
  const old = chats.start("general", "Why is it slow?\nmore")
  assert.equal(old.title, "Why is it slow?")
  old.messages.push({ role: "user", text: "The DISK is full" })
  old.at = Date.now() - 40 * 86_400_000
  await chats.save(old)
  const recent = chats.start("gaming", "FPS")
  await chats.save(recent)
  await fs.writeFile(path.join(folder, "chats", "damaged.json"), "{")

  assert.deepEqual(
    (await chats.list()).map((c) => c.title),
    ["FPS", "Why is it slow?"],
  )
  assert.equal((await chats.list("disk"))[0].id, old.id)
  await chats.rename(recent.id, "  Games ")
  assert.equal((await chats.read(recent.id)).title, "Games")
  // too old ones go away by themselves, but only when the user chose that
  assert.equal((await chats.list("", 30)).length, 1)
  assert.equal((await chats.list()).length, 1)
  await chats.remove(recent.id)
  assert.equal((await chats.list()).length, 0)
  await assert.rejects(async () => chats.read("../memory"), /Unknown conversation/)
  assert.throws(() => chats.remove("..\\..\\config"), /Unknown conversation/)
})

test("the memory keeps facts, but no secrets", async () => {
  const memory = new Memory(path.join(folder, "memory.json"))
  await memory.add(["Plays Fortnite", "Plays Fortnite", " "])
  const [fact] = await memory.list()
  assert.equal((await memory.list()).length, 1)
  await assert.rejects(memory.add(["my key is nvapi-abcdefghijklmnop"]), /aren't remembered/)
  await assert.rejects(memory.edit(fact.id, "password: hunter2"), /aren't remembered/)
  await memory.edit(fact.id, "Plays Valorant")
  assert.equal((await memory.list())[0].text, "Plays Valorant")
  await memory.remove(fact.id)
  assert.deepEqual(await memory.list(), [])
  await fs.writeFile(path.join(folder, "memory.json"), "{")
  await assert.rejects(memory.add(["x"]), /damaged/) // rather than losing what was there
  await memory.clear()
  assert.deepEqual(await memory.list(), [])
})
