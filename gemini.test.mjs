import test from "node:test"
import assert from "node:assert/strict"
import { askGemini, InvalidKeyError } from "./src/main/gemini.ts"

const tweak = { title: "Test Tweak", description: "d", psapply: "APPLY-SCRIPT", psunapply: "UNDO" }
const question = [{ role: "user", text: "Is it safe?" }]
const reply = (t, status, body) =>
  t.mock.method(globalThis, "fetch", async () => new Response(JSON.stringify(body), { status }))

test("sends the tweak's scripts and returns only the answer", async (t) => {
  const mock = reply(t, 200, {
    candidates: [
      {
        content: {
          parts: [{ text: "hmm", thought: true }, { text: "Yes, " }, { text: "it is.\n" }],
        },
      },
    ],
  })
  assert.equal(await askGemini("secret", tweak, 10, question), "Yes, it is.")

  const [url, options] = mock.mock.calls[0].arguments
  assert.doesNotMatch(url, /secret/)
  assert.equal(options.headers["x-goog-api-key"], "secret")
  const body = JSON.parse(options.body)
  assert.match(body.systemInstruction.parts[0].text, /Windows 10[\s\S]*APPLY-SCRIPT[\s\S]*UNDO/)
  assert.deepEqual(body.contents, [{ role: "user", parts: [{ text: "Is it safe?" }] }])
})

test("explains what went wrong", async (t) => {
  const ask = () => askGemini("k", tweak, 10, question)
  // copied from Google's real answer to a wrong key
  reply(t, 400, { error: { message: "API key not valid. Please pass a valid API key." } })
  await assert.rejects(ask, InvalidKeyError)
  reply(t, 429, { error: { message: "quota" } })
  await assert.rejects(ask, /limit/)
  reply(t, 200, { promptFeedback: { blockReason: "SAFETY" } })
  await assert.rejects(ask, /another way/)
  t.mock.method(globalThis, "fetch", async () => {
    throw new TypeError("fetch failed")
  })
  await assert.rejects(ask, /internet/)
})

test("tries again when Google is busy", async (t) => {
  const answers = [503, 200]
  const mock = t.mock.method(globalThis, "fetch", async () => {
    const status = answers.shift()
    const body = { candidates: [{ content: { parts: [{ text: "ok" }] } }] }
    return new Response(JSON.stringify(status === 200 ? body : {}), { status })
  })
  assert.equal(await askGemini("k", tweak, 10, question), "ok")
  assert.equal(mock.mock.callCount(), 2)

  reply(t, 503, {})
  await assert.rejects(askGemini("k", tweak, 10, question), /busy/)
  t.mock.method(globalThis, "fetch", async () => {
    throw new DOMException("slow", "TimeoutError")
  })
  await assert.rejects(askGemini("k", tweak, 10, question), /busy/)
})
