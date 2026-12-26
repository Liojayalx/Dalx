// Google is often too busy for a moment, so these are tried in order. The aliases follow its newest models.
const MODELS = ["gemini-flash-lite-latest", "gemini-flash-lite-latest", "gemini-flash-latest"]

export interface Message {
  role: "user" | "model"
  text: string
}

export class InvalidKeyError extends Error {}

export const tweakInstructions = (tweak: Record<string, any>, windows: number): string => `
You answer questions about one tweak in NEXUS X, an app that changes Windows settings.
The user runs Windows ${windows} and is not a programmer.

- Answer from the tweak's scripts below. If they contradict its description, trust the scripts.
- Be honest: say when the benefit is small or unproven, and name real downsides and risks.
- If you are not sure, say so. Never invent settings or performance numbers.
- You can't change anything on the PC. Tweaks are turned on and off with the switch in NEXUS X.
- Only discuss this tweak and closely related Windows topics.
- Keep it short, in plain words, in the language of the question. Plain text only, no Markdown.

Name: ${tweak.title}
Description: ${tweak.deepDescription || tweak.description}
Warning: ${tweak.warning || "none"}
Can be undone in NEXUS X: ${tweak.reversible === false ? "no" : "yes"}
Needs a restart: ${tweak.restart ? "yes" : "no"}

Script that turns it on:
${tweak.psapply || "(none, it runs a separate program)"}

Script that turns it off:
${tweak.psunapply || "(none)"}`

interface Suggestion {
  title: string
  does: string
  downside: string
  on: boolean
}

export const generalInstructions = (
  windows: number,
  tweaks: Suggestion[],
  rejected: { title: string; why: string }[],
  specs: string | null,
): string => `
You are the assistant in NEXUS X, an app that tunes Windows. You answer questions about Windows, PC hardware, games and
the tweaks in this app. The user runs Windows ${windows} and is not a programmer.

- When a tweak from the list fits, name it with its exact title in English, so the app can show a button for it.
- Only suggest tweaks from the list. Never suggest anything from the "leave alone" list, or turning off security.
- Be honest: most tweaks don't raise FPS. Never invent settings, readings or performance numbers.
- You can't see or change anything on the PC beyond what's written here.
- Politely turn down questions that have nothing to do with computers or games.
- Keep it short, in plain words, in the language of the question. Plain text only, no Markdown.

PC: ${specs ?? "the user chose not to share it, so ask when it matters"}

Tweaks in the app:
${tweaks.map((t) => `- ${t.title}${t.on ? " (already on)" : ""}: ${t.does} Downside: ${t.downside}`).join("\n")}

Leave alone:
${rejected.map((r) => `- ${r.title}: ${r.why}`).join("\n")}`

export async function askGemini(
  key: string,
  instructions: string,
  messages: Message[],
): Promise<string> {
  const request = JSON.stringify({
    systemInstruction: { parts: [{ text: instructions }] },
    contents: messages.map(({ role, text }) => ({ role, parts: [{ text }] })),
  })
  let response: Response | undefined
  let body: any
  let timedOut = false
  for (const model of MODELS) {
    try {
      response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: request,
          signal: AbortSignal.timeout(20000),
        },
      )
      body = await response.json()
      if (response.status < 500) break
    } catch (error) {
      if ((error as Error).name === "TimeoutError") timedOut = true
    }
  }
  if (!response && !timedOut) {
    throw new Error("Couldn't reach Gemini. Check your internet connection.")
  }
  if (!response || response.status >= 500) {
    throw new Error("Gemini is too busy right now. Try again in a minute.")
  }

  if (!response.ok) {
    const message = body?.error?.message ?? ""
    if (response.status === 401 || /api key (not valid|expired)/i.test(message)) {
      throw new InvalidKeyError("Google didn't accept that API key. Paste it again.")
    }
    if (response.status === 429) {
      throw new Error("You've reached Gemini's limit for now. Wait a bit and try again.")
    }
    throw new Error(`Gemini couldn't answer (${response.status}). ${message}`)
  }

  const answer = (body?.candidates?.[0]?.content?.parts ?? [])
    .filter((part) => !part.thought)
    .map((part) => part.text ?? "")
    .join("")
    .trim()
  if (!answer) throw new Error("Gemini didn't answer that. Try asking it another way.")
  return answer
}
