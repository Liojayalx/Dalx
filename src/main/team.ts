import { askGemini, InvalidKeyError, type Message } from "./gemini.ts"

type Ask = (key: string, instructions: string, messages: Message[]) => Promise<string>

export interface Provider {
  id: string
  name: string
  /** where to make a key */
  keys: string
  ask: Ask
}

export interface Member {
  id: string
  name: string
  ask: (instructions: string, messages: Message[]) => Promise<string>
}

export interface TeamAnswer {
  text: string
  /** what each AI said on its own, and about the others */
  drafts: { name: string; text: string; comment?: string }[]
  failed: { id: string; name: string; error: string; badKey: boolean }[]
}

/**
 * Most AI services copy OpenAI's API, so they only differ in address and models. Free models are replaced every few
 * months, so `wanted` is matched, best first, against what the service has right now.
 */
const openAi = (name: string, url: string, maxTokens: number, wanted: RegExp[]): Ask => {
  let found: string[] | undefined
  const findModels = async (key: string): Promise<string[]> => {
    if (found) return found
    let response: Response
    try {
      response = await fetch(`${url}/models`, {
        headers: { Authorization: `Bearer ${key}` },
        signal: AbortSignal.timeout(10000),
      })
    } catch {
      throw new Error(`Couldn't reach ${name}. Check your internet connection.`)
    }
    if (response.status === 401) {
      throw new InvalidKeyError(`${name} didn't accept that API key. Paste it again.`)
    }
    const ids: string[] = ((await response.json().catch(() => null))?.data ?? []).map(
      (m: { id: string }) => m.id,
    )
    const models = wanted.flatMap((pattern) => ids.find((id) => pattern.test(id)) ?? [])
    if (!models.length) throw new Error(`${name} has no free model that NEXUS X can use right now.`)
    return (found = models)
  }
  return async (key, instructions, messages) => {
    let problem = `${name} is too busy right now. Try again in a minute.`
    for (const model of await findModels(key)) {
      let response: Response
      let body: any
      try {
        response = await fetch(`${url}/chat/completions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model,
            max_tokens: maxTokens,
            messages: [
              { role: "system", content: instructions },
              ...messages.map(({ role, text }) => ({
                role: role === "model" ? "assistant" : "user",
                content: text,
              })),
            ],
          }),
          signal: AbortSignal.timeout(25000),
        })
        body = await response.json().catch(() => null)
      } catch (error) {
        if ((error as Error).name !== "TimeoutError") {
          problem = `Couldn't reach ${name}. Check your internet connection.`
        }
        continue
      }
      const detail = String(body?.error?.message ?? body?.detail ?? "")
      // NVIDIA says it with a 403
      if (response.status === 401 || /authorization failed/i.test(detail)) {
        throw new InvalidKeyError(`${name} didn't accept that API key. Paste it again.`)
      }
      if (response.status === 429) {
        throw new Error(`You've reached ${name}'s limit for now. Wait a bit and try again.`)
      }
      // some models print their thinking first
      const answer = String(body?.choices?.[0]?.message?.content ?? "")
        .replace(/^[\s\S]*<\/think>/, "")
        .trim()
      if (response.ok && answer) return answer
      // free models come and go, so the next one gets a try
      problem = `${name} couldn't answer (${response.status}). ${detail}`.trim()
    }
    throw new Error(problem)
  }
}

// The first one that answers writes the final text. Groq is last: its free plan allows the shortest questions.
export const PROVIDERS: Provider[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    keys: "https://aistudio.google.com/apikey",
    ask: askGemini,
  },
  {
    id: "nvidia",
    name: "NVIDIA",
    keys: "https://build.nvidia.com/settings/api-keys",
    ask: openAi("NVIDIA", "https://integrate.api.nvidia.com/v1", 4000, [
      /nemotron-[\d.]+-super/,
      /\/glm-[\d.]+-flash/,
      /\/qwen[\d.]+-\d+b/,
      /nemotron-[\d.]+-ultra/,
    ]),
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    keys: "https://openrouter.ai/settings/keys",
    // picks a model that's free right now, so it never costs anything
    ask: openAi("OpenRouter", "https://openrouter.ai/api/v1", 4000, [/^openrouter\/free$/]),
  },
  {
    id: "mistral",
    name: "Mistral",
    keys: "https://console.mistral.ai/api-keys",
    ask: openAi("Mistral", "https://api.mistral.ai/v1", 4000, [
      /^mistral-small-latest$/,
      /^mistral-medium-latest$/,
    ]),
  },
  {
    id: "groq",
    name: "Groq",
    keys: "https://console.groq.com/keys",
    ask: openAi("Groq", "https://api.groq.com/openai/v1", 2000, [
      /gpt-oss-120b/,
      /gpt-oss-20b/,
      /\/qwen/,
    ]),
  },
]

const REVIEW = `
Several AIs answered a question about a Windows PC. You are one of them. Read the others' answers.
In at most two short sentences, say what is wrong, risky or missing in them. If nothing is, say that you agree.
Turning off security, and promised FPS numbers, are always wrong. Plain text only, in the language of the question.`

const COMBINE = `

Other AIs answered this question too, and commented on each other. Their notes come after the question.
Write the one best answer from them. Follow the rules above, even where the notes don't. Leave out what is wrong, and when
they disagree on something important, say so. Don't describe the notes or name the AIs.`

/** Everyone answers at once, reads the others' answers, and then one of them writes the final answer. */
export async function askTeam(
  team: Member[],
  instructions: string,
  messages: Message[],
  onStep: (step: string) => void = () => {},
  patience = 45000,
): Promise<TeamAnswer> {
  const failed: TeamAnswer["failed"] = []
  const soon = (member: Member, answer: Promise<string>): Promise<string> => {
    let timer: ReturnType<typeof setTimeout>
    const late = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${member.name} took too long.`)), patience)
    })
    return Promise.race([answer, late]).finally(() => clearTimeout(timer))
  }

  onStep(team.length > 1 ? `${team.length} AIs are answering...` : "Thinking...")
  const answers = await Promise.all(
    team.map(async (member) => {
      try {
        const text = await soon(member, member.ask(instructions, messages))
        return [{ member, text, comment: undefined as string | undefined }]
      } catch (error) {
        const { id, name } = member
        const badKey = error instanceof InvalidKeyError
        failed.push({ id, name, error: (error as Error).message, badKey })
        return []
      }
    }),
  ).then((all) => all.flat())
  const drafts = (): TeamAnswer["drafts"] =>
    answers.map(({ member, text, comment }) => ({ name: member.name, text, comment }))
  if (answers.length < 2) return { text: answers[0]?.text ?? "", drafts: drafts(), failed }

  const question = messages[messages.length - 1].text
  onStep("They're checking each other's answers...")
  await Promise.all(
    // the first one reads everything in the last step anyway
    answers.slice(1).map(async (mine) => {
      const others = answers.filter((a) => a !== mine)
      const text = `Question: ${question}\n\n${others.map((a) => `${a.member.name}:\n${a.text}`).join("\n\n")}`
      // a missing comment is no loss: the answers are what counts
      mine.comment = await soon(
        mine.member,
        mine.member.ask(REVIEW, [{ role: "user", text }]),
      ).catch(() => undefined)
    }),
  )

  onStep("Writing the final answer...")
  const notes = answers
    .map(
      ({ member, text, comment }) =>
        `${member.name} answered:\n${text}${comment ? `\n${member.name} about the others: ${comment}` : ""}`,
    )
    .join("\n\n")
  const last: Message = {
    role: "user",
    text: `${question}\n\nNotes from the other AIs:\n\n${notes}`,
  }
  for (const { member } of answers) {
    try {
      const asked = member.ask(instructions + COMBINE, [...messages.slice(0, -1), last])
      return { text: await soon(member, asked), drafts: drafts(), failed }
    } catch {
      // the next one can write it too
    }
  }
  return { text: answers[0].text, drafts: drafts(), failed }
}
