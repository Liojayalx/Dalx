import test from "node:test"
import assert from "node:assert/strict"
import {
  chat,
  collect,
  InvalidKeyError,
  NoToolsError,
  ownServer,
  PROVIDERS,
  withoutThinking,
} from "./src/main/providers.ts"
import {
  agentInstructions,
  generalInstructions,
  tweakInstructions,
} from "./src/main/instructions.ts"

const messages = [{ role: "user", content: "Is it safe?" }]
const json = (status, body, headers) => new Response(JSON.stringify(body), { status, headers })
const stream = (...pieces) =>
  new Response(pieces.map((p) => `data: ${JSON.stringify(p)}\n\n`).join("") + "data: [DONE]\n\n")
const say = (content) => ({ choices: [{ delta: { content } }] })
// every test needs its own address, because the models of a service are remembered
let count = 0
const service = (id) => ({ ...PROVIDERS.find((p) => p.id === id), url: `https://test${count++}` })
const answers = (t, ...replies) =>
  t.mock.method(globalThis, "fetch", async () => {
    const next = replies.shift()
    if (next instanceof Error) throw next
    return next
  }).mock
const models = (...ids) => json(200, { data: ids.map((id) => ({ id })) })

test("streams an answer, and keeps the key out of the address and the text", async (t) => {
  const nemotron = "nvidia/nemotron-3.5-super-vl-120b-a12b"
  const mock = answers(
    t,
    models("x/embed", "z-ai/glm-5.3-flash", nemotron),
    json(404, { detail: "gone" }), // the best one was taken away, so the next one gets a try
    stream(say("<think>hm"), say("m</think>\nYes, "), say("it is."), {
      usage: { total_tokens: 9 },
    }),
  )
  const seen = []
  const reply = await chat(service("nvidia"), "secret", { messages, onText: (x) => seen.push(x) })
  assert.deepEqual(
    [reply.text, reply.tokens, reply.model],
    ["Yes, it is.", 9, "z-ai/glm-5.3-flash"],
  )
  assert.deepEqual(seen, ["", "Yes, ", "Yes, it is."])
  const [url, options] = mock.calls[2].arguments
  assert.doesNotMatch(url + options.body, /secret/)
  assert.equal(options.headers.Authorization, "Bearer secret")
  assert.equal(JSON.parse(mock.calls[1].arguments[1].body).model, nemotron)
})

test("puts tool calls together the way Google and the others send them", () => {
  const signature = { google: { thought_signature: "abc" } }
  const google = collect()
  const whole = { id: "1", function: { name: "look", arguments: "{}" }, extra_content: signature }
  google.add(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [whole] } }] })}`)
  google.add(
    `data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [{ ...whole, id: "2" }] } }] })}`,
  )
  assert.deepEqual(
    google.reply().calls.map((c) => c.id),
    ["1", "2"],
  )
  assert.deepEqual(google.reply().raw[0].extra_content, signature)

  const others = collect()
  for (const call of [
    { index: 0, id: "a", function: { name: "look", arguments: '{"a' } },
    { index: 0, function: { arguments: '":1}' } },
    { index: 1, function: { name: "go" } },
  ]) {
    others.add(`data: ${JSON.stringify({ choices: [{ delta: { tool_calls: [call] } }] })}`)
  }
  assert.deepEqual(others.reply().calls, [
    { id: "a", name: "look", args: '{"a":1}' },
    { id: "call_1", name: "go", args: "{}" },
  ])
})

test("explains what went wrong", async (t) => {
  const model = "models/gemini-flash-lite-latest"
  const ask = (question = {}) => chat(service("gemini"), "k", { messages, ...question })
  // copied from Google's real answer to a wrong key
  answers(t, json(400, [{ error: { message: "Please pass a valid API key." } }]))
  await assert.rejects(ask(), InvalidKeyError)
  answers(t, models(model), json(403, { detail: "Authorization failed" }))
  await assert.rejects(ask(), InvalidKeyError)
  answers(t, models(model), json(429, {}))
  await assert.rejects(ask(), /Google Gemini's limit/)
  answers(t, models(model), json(503, {}), json(503, {}))
  await assert.rejects(ask(), /busy/)
  answers(t, models(model), json(503, {}), stream(say("ok")))
  assert.equal((await ask()).text, "ok")
  // half an answer doesn't count; an overloaded Google really does this
  answers(
    t,
    models(model),
    new Response(`data: ${JSON.stringify(say("I can'"))}\n\n[{"error":{}}]`),
  )
  await assert.rejects(ask(), /stopped in the middle/)
  answers(t, models(model), stream())
  await assert.rejects(ask(), /another way/)
  answers(t, new TypeError("fetch failed"))
  await assert.rejects(ask(), /internet/)
  answers(t, models("something-else"))
  await assert.rejects(ask(), /Pick one/)
  answers(t, json(400, { error: { message: "this model doesn't support tools" } }))
  await assert.rejects(ask({ model: "m", tools: [{}] }), NoToolsError)
})

test("waits when the limit is over in a moment, and can be stopped", async (t) => {
  answers(t, json(429, {}, { "retry-after": "0.01" }), stream(say("ok")))
  assert.equal((await chat(service("groq"), "k", { messages, model: "m" })).text, "ok")
  t.mock.method(globalThis, "fetch", (_url, { signal }) => {
    return new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason)))
  })
  const stop = new AbortController()
  const asked = chat(service("groq"), "k", { messages, model: "m", signal: stop.signal })
  stop.abort()
  await assert.rejects(asked, { name: "AbortError" })
})

test("your own server needs no key", async (t) => {
  const mock = answers(t, models("nomic-embed-text", "llama3"), stream(say("hi")))
  const own = ownServer("http://localhost:1/v1/")
  assert.equal((await chat(own, "", { messages })).model, "llama3")
  assert.equal(mock.calls[1].arguments[0], "http://localhost:1/v1/chat/completions")
  assert.equal(mock.calls[1].arguments[1].headers.Authorization, undefined)
})

test("thinking isn't part of the answer", () => {
  assert.equal(withoutThinking("<think>a"), "")
  assert.equal(withoutThinking("<think>a</think>\nb"), "b")
  assert.equal(withoutThinking("b"), "b")
})

test("the AI knows the tweaks, and the PC only when that's allowed", () => {
  const tweaks = [{ title: "Tweak A", does: "x", downside: "y", on: true }]
  const rejected = [{ title: "Turn off Defender", why: "unsafe" }]
  const text = generalInstructions(11, tweaks, rejected, null)
  assert.match(text, /Tweak A \(already on\)[\s\S]*Leave alone:[\s\S]*Turn off Defender/)
  assert.match(text, /chose not to share/)
  assert.match(generalInstructions(11, tweaks, rejected, "RTX 4070"), /PC: RTX 4070/)
  const tweak = { title: "T", description: "d", psapply: "APPLY-SCRIPT", psunapply: "UNDO" }
  assert.match(tweakInstructions(tweak, 10), /Windows 10[\s\S]*APPLY-SCRIPT[\s\S]*UNDO/)
  const o = { windows: 11, focus: "F", mayLook: false, facts: ["likes FPS games"], custom: "" }
  assert.match(agentInstructions(o), /can't see this PC[\s\S]*- likes FPS games/)
})
