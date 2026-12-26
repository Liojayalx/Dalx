import { InvalidKeyError, type Message } from "./providers.ts"

export interface Member {
  id: string
  name: string
  ask: (instructions: string, messages: Message[]) => Promise<string>
  /** it may wait for the user, so the others can't give up on it */
  patient?: boolean
}

export interface TeamAnswer {
  text: string
  /** what each AI said on its own, and about the others */
  drafts: { name: string; text: string; comment?: string }[]
  failed: { id: string; name: string; error: string; badKey: boolean }[]
}

/** marks the last step, where everything comes together */
export const NOTES = "Notes from the other AIs:"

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
    if (member.patient) return answer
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
    text: `${question}\n\n${NOTES}\n\n${notes}`,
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
