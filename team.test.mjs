import test from "node:test"
import assert from "node:assert/strict"
import { InvalidKeyError } from "./src/main/gemini.ts"
import { askTeam, PROVIDERS } from "./src/main/team.ts"

const question = [{ role: "user", text: "Why is it slow?" }]
const member = (name, ...answers) => {
  const asked = []
  const ask = async (instructions, messages) => {
    asked.push({ instructions, text: messages.at(-1).text })
    const answer = answers.shift()
    if (answer instanceof Error) throw answer
    return answer
  }
  return { id: name.toLowerCase(), name, ask, asked }
}

test("the AIs read each other's answers before one writes the final answer", async () => {
  const a = member("A", "answer A", "final")
  const b = member("B", "answer B", "A forgot the disk")
  const c = member("C", "answer C", "I agree")
  const steps = []
  const result = await askTeam([a, b, c], "RULES", question, (s) => steps.push(s))
  assert.equal(result.text, "final")
  assert.match(b.asked[1].text, /Why is it slow\?[\s\S]*answer A[\s\S]*answer C/)
  assert.doesNotMatch(b.asked[1].text, /answer B/)
  assert.match(a.asked[1].instructions, /^RULES/)
  assert.match(
    a.asked[1].text,
    /Why is it slow\?[\s\S]*answer A[\s\S]*answer B[\s\S]*A forgot the disk/,
  )
  assert.deepEqual(result.drafts[1], { name: "B", text: "answer B", comment: "A forgot the disk" })
  assert.equal(steps.length, 3)
})

test("the rest carries on when one fails", async () => {
  const bad = member("Bad", new InvalidKeyError("wrong key"))
  const a = member("A", "answer A", new Error("limit"))
  const b = member("B", "answer B", new Error("limit"), "final by B")
  const result = await askTeam([bad, a, b], "", question)
  assert.equal(result.text, "final by B")
  assert.deepEqual(result.failed, [{ id: "bad", name: "Bad", error: "wrong key", badKey: true }])

  // nobody can write the final answer: the first answer still counts
  const down = () => [new Error("x"), new Error("x")]
  const first = await askTeam(
    [member("A", "one", ...down()), member("B", "two", ...down())],
    "",
    question,
  )
  assert.equal(first.text, "one")
})

test("one AI answers alone, and a silent one isn't waited for forever", async () => {
  const alone = member("A", "just me")
  assert.equal((await askTeam([alone], "", question)).text, "just me")
  assert.equal(alone.asked.length, 1)
  const silent = { id: "s", name: "Silent", ask: () => new Promise(() => {}) }
  const result = await askTeam([silent, member("A", "just me")], "", question, undefined, 20)
  assert.equal(result.text, "just me")
  assert.match(result.failed[0].error, /too long/)
})

test("talks to the services that copy OpenAI", async (t) => {
  const { ask } = PROVIDERS.find((p) => p.id === "nvidia")
  const models = ["x/embed", "z-ai/glm-5.3-flash", "nvidia/nemotron-3.5-super-vl-120b-a12b"]
  const replies = [
    [200, { data: models.map((id) => ({ id })) }],
    [404, { detail: "gone" }],
    [200, { choices: [{ message: { content: "<think>hmm</think>\nYes." } }] }],
  ]
  const mock = t.mock.method(globalThis, "fetch", async () => {
    const [status, body] = replies.shift()
    return new Response(JSON.stringify(body), { status })
  })
  const chat = [{ role: "user", text: "a" }, { role: "model", text: "b" }, ...question]
  assert.equal(await ask("secret", "RULES", chat), "Yes.")
  const [url, options] = mock.mock.calls[2].arguments
  assert.doesNotMatch(url + options.body, /secret/)
  // the best one was gone, so the next one answered
  assert.equal(JSON.parse(mock.mock.calls[1].arguments[1].body).model, models[2])
  assert.equal(JSON.parse(options.body).model, models[1])
  assert.equal(options.headers.Authorization, "Bearer secret")
  assert.deepEqual(
    JSON.parse(options.body).messages.map((m) => m.role),
    ["system", "user", "assistant", "user"],
  )
  replies.push([401, {}])
  await assert.rejects(ask("k", "", question), InvalidKeyError)
  replies.push([403, { detail: "Authorization failed" }])
  await assert.rejects(ask("k", "", question), InvalidKeyError)
  replies.push([429, {}])
  await assert.rejects(ask("k", "", question), /NVIDIA's limit/)
  replies.push([500, {}], [500, {}])
  await assert.rejects(ask("k", "", question), /NVIDIA couldn't answer/)
})
