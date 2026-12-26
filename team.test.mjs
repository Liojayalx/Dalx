import test from "node:test"
import assert from "node:assert/strict"
import { InvalidKeyError } from "./src/main/providers.ts"
import { askTeam } from "./src/main/team.ts"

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
  // one that asks the user something is allowed to take its time
  const slow = async () => (await new Promise((r) => setTimeout(r, 60)), "slow")
  const patient = { id: "p", name: "P", patient: true, ask: slow }
  assert.equal((await askTeam([patient], "", question, undefined, 20)).text, "slow")
})
