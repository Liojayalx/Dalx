import test from "node:test"
import assert from "node:assert/strict"
import { checkArgs, redact, runAgent } from "./src/main/agent.ts"
import { NoToolsError } from "./src/main/providers.ts"

const call = (name, args = {}, id = name) => ({ id, name, args: JSON.stringify(args) })
const step = (...calls) => ({ text: "", calls, raw: calls, tokens: 1, model: "m" })
const done = (text = "done") => ({ text, calls: [], raw: [], tokens: 1, model: "m" })

/** An AI that follows a script; `asked` is what it was sent. */
const script = (...replies) => {
  const asked = []
  const ask = async (question) => {
    asked.push(structuredClone({ ...question, onText: undefined, signal: undefined }))
    const reply = replies.shift()
    if (reply instanceof Error) throw reply
    return reply
  }
  return { ask, asked }
}
const results = (asked) =>
  asked.at(-1).messages.flatMap((m) => (m.role === "tool" ? [m.content] : []))

const parameters = {
  type: "object",
  properties: { on: { type: "boolean" } },
  required: ["on"],
}
const look = {
  name: "look",
  label: "Looking",
  description: "",
  parameters: { type: "object", properties: {} },
  read: async () => ({ path: "C:\\Users\\Dana\\x" }),
}
const change = (applied, title = "Turn it on") => ({
  name: "change",
  label: "Changing",
  description: "",
  parameters,
  propose: async () => ({
    ...{ title, changes: [], downside: "", restart: false, undo: "" },
    apply: async () => applied.push(title) && "ok",
  }),
})
const run = (ai, tools, approve = async () => assert.fail("nobody should be asked"), more = {}) =>
  runAgent({ ask: ai.ask, messages: [], tools, names: ["Dana"], events: { approve }, ...more })

test("looks things up and hides the user's name", async () => {
  const ai = script(step(call("look")), done())
  const answer = await run(ai, [look])
  assert.deepEqual(answer, { text: "done", tokens: 2, model: "m" })
  assert.deepEqual(results(ai.asked), ['{"path":"C:\\\\Users\\\\<name>\\\\x"}'])
})

test("nothing changes until the user says yes", async () => {
  const applied = []
  const cards = []
  const answer = (yes) => async (card, why) => (cards.push([card.title, why]), yes)
  const ai = script(step(call("change", { on: true, reason: "faster" })), done())
  await run(ai, [change(applied)], answer(false))
  assert.deepEqual(applied, [])
  assert.deepEqual(cards, [["Turn it on", "faster"]])
  assert.match(results(ai.asked)[0], /said no/)

  await run(
    script(step(call("change", { on: true, reason: "" })), done()),
    [change(applied)],
    answer(true),
  )
  assert.deepEqual(applied, ["Turn it on"])
})

test("wrong arguments never reach a tool", async () => {
  const applied = []
  const ai = script(
    step(
      call("change", { on: "yes", reason: "" }, "1"),
      call("change", { on: true, script: "format c:", reason: "" }, "2"),
      call("run_powershell", { command: "x" }, "3"),
    ),
    done(),
  )
  await run(ai, [change(applied)])
  assert.deepEqual(applied, [])
  const said = results(ai.asked)
  assert.match(said[0], /"on" must be boolean/)
  assert.match(said[1], /"script" isn't an argument/)
  assert.match(said[2], /no such tool/)

  assert.throws(() => checkArgs(parameters, "{"), /JSON/)
  assert.throws(() => checkArgs(parameters, "{}"), /missing/)
  assert.throws(() => checkArgs(parameters, '{"on":true,"__proto__":{}}'), /isn't an argument/)
  const list = { type: "object", properties: { ids: { type: "array", items: { type: "string" } } } }
  assert.throws(() => checkArgs(list, '{"ids":[1]}'), /list of texts/)
})

test("a loop ends, and doing the same thing twice is pointless", async () => {
  const ai = script(...Array.from({ length: 8 }, () => step(call("look"))))
  await run(ai, [look])
  assert.equal(ai.asked.length, 8)
  assert.equal(ai.asked.at(-1).mayCall, false)
  assert.match(results(ai.asked)[1], /already did this/)
})

test("stopping while a card is open changes nothing", async () => {
  const applied = []
  const stop = new AbortController()
  const ai = script(step(call("change", { on: true, reason: "" })), done())
  const approve = async () => (stop.abort(), true)
  await assert.rejects(run(ai, [change(applied)], approve, { signal: stop.signal }), {
    name: "AbortError",
  })
  assert.deepEqual(applied, [])
})

test("a failing tool or an AI without tools doesn't end the answer", async () => {
  const broken = { ...look, read: async () => Promise.reject(new Error("C:\\Users\\Dana is gone")) }
  const ai = script(step(call("look")), done())
  assert.equal((await run(ai, [broken])).text, "done")
  assert.match(results(ai.asked)[0], /didn't work: C:\\Users\\<name> is gone/)
  const plain = script(new NoToolsError("no tools"), done("without"))
  assert.equal((await run(plain, [look])).text, "without")
  assert.equal(plain.asked[1].tools, undefined)
})

test("only whole names are hidden, and only when they say something", () => {
  assert.equal(
    redact("Dan, DANA-PC, Danish, user", ["dan", "DANA-PC", "user"]),
    "<name>, <name>, Danish, user",
  )
})
