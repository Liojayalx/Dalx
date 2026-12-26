export interface Message {
  role: "user" | "model"
  text: string
}

export interface Provider {
  id: string
  name: string
  /** where to make a key */
  keys: string
  url: string
  maxTokens: number
  /** best first; the first one the service has is used unless the user picked a model */
  wanted: RegExp[]
}

export interface ToolCall {
  id: string
  name: string
  args: string
}

export interface Reply {
  text: string
  calls: ToolCall[]
  /** the calls exactly as they came: Gemini needs its signature back */
  raw: any[]
  tokens: number
  model: string
}

export interface Question {
  /** in the format of OpenAI's API */
  messages: any[]
  tools?: any[]
  /** false: it may see the tools, but has to answer now */
  mayCall?: boolean
  model?: string
  signal?: AbortSignal
  /** gets everything written so far, each time there is more */
  onText?: (text: string) => void
}

export class InvalidKeyError extends Error {}
export class NoToolsError extends Error {}

// The first one with a key leads. Groq is last: its free plan allows the shortest questions.
export const PROVIDERS: Provider[] = [
  {
    id: "gemini",
    name: "Google Gemini",
    keys: "https://aistudio.google.com/apikey",
    url: "https://generativelanguage.googleapis.com/v1beta/openai",
    maxTokens: 4000,
    // Google is often too busy for a moment, so there is a second one. The aliases follow its newest models.
    wanted: [/^models\/gemini-flash-lite-latest$/, /^models\/gemini-flash-latest$/],
  },
  {
    id: "nvidia",
    name: "NVIDIA",
    keys: "https://build.nvidia.com/settings/api-keys",
    url: "https://integrate.api.nvidia.com/v1",
    maxTokens: 4000,
    wanted: [
      /nemotron-[\d.]+-super/,
      /\/glm-[\d.]+-flash/,
      /\/qwen[\d.]+-\d+b/,
      /nemotron-[\d.]+-ultra/,
    ],
  },
  {
    id: "openrouter",
    name: "OpenRouter",
    keys: "https://openrouter.ai/settings/keys",
    url: "https://openrouter.ai/api/v1",
    maxTokens: 4000,
    // picks a model that's free right now, so it never costs anything
    wanted: [/^openrouter\/free$/],
  },
  {
    id: "mistral",
    name: "Mistral",
    keys: "https://console.mistral.ai/api-keys",
    url: "https://api.mistral.ai/v1",
    maxTokens: 4000,
    wanted: [/^mistral-small-latest$/, /^mistral-medium-latest$/],
  },
  {
    id: "groq",
    name: "Groq",
    keys: "https://console.groq.com/keys",
    url: "https://api.groq.com/openai/v1",
    maxTokens: 2000,
    wanted: [/gpt-oss-120b/, /gpt-oss-20b/, /\/qwen/],
  },
]

/** Ollama, LM Studio, OmniRoute or anything else that copies OpenAI's API. */
export const ownServer = (url: string): Provider => ({
  id: "own",
  name: "Your own server",
  keys: "",
  url: url.replace(/\/+$/, ""),
  maxTokens: 4000,
  wanted: [/^(?!.*embed)/i],
})

const headers = (key: string): Record<string, string> =>
  key ? { Authorization: `Bearer ${key}` } : {}

// Google sends its errors in a list
const errorText = (body: any): string => {
  const first = Array.isArray(body) ? body[0] : body
  return String(first?.error?.message ?? first?.detail ?? first?.message ?? "")
}
// NVIDIA says it with a 403, Google with a 400
const isBadKey = (status: number, detail: string): boolean =>
  status === 401 || /authorization failed|api key (not valid|expired)|valid api key/i.test(detail)

const models = new Map<string, string[]>()

/** What the service has right now. Free models are replaced every few months, so no list is built in. */
export async function listModels(p: Provider, key: string): Promise<string[]> {
  const known = models.get(p.url)
  if (known) return known
  let response: Response
  try {
    response = await fetch(`${p.url}/models`, {
      headers: headers(key),
      signal: AbortSignal.timeout(10000),
    })
  } catch {
    throw new Error(`Couldn't reach ${p.name}. Check your internet connection.`)
  }
  const body = await response.json().catch(() => null)
  if (isBadKey(response.status, errorText(body))) {
    throw new InvalidKeyError(`${p.name} didn't accept that API key. Paste it again.`)
  }
  const ids: string[] = (body?.data ?? []).map((m: { id: string }) => m.id)
  if (!ids.length)
    throw new Error(`${p.name} didn't say which models it has. ${errorText(body)}`.trim())
  models.set(p.url, ids)
  return ids
}

/** Some models print their thinking first; that isn't part of the answer. */
export const withoutThinking = (text: string): string =>
  text.includes("</think>")
    ? text.slice(text.lastIndexOf("</think>") + 8).trimStart()
    : text.trimStart().startsWith("<think>")
      ? ""
      : text

/** Puts the pieces of a streamed answer together. */
export function collect(onText?: (text: string) => void): {
  add: (line: string) => void
  reply: () => Omit<Reply, "model">
  /** false when the connection broke off before the AI was done */
  finished: () => boolean
} {
  let finished = false // nothing comes after this
  let ended = false // only the number of tokens can still come
  let text = ""
  let tokens = 0
  const raw: any[] = []
  return {
    add(line) {
      if (!line.startsWith("data:")) return
      const data = line.slice(5).trim()
      if (data === "[DONE]") finished = true
      if (!data || finished) return
      const piece = JSON.parse(data)
      if (piece.error) throw new Error(errorText(piece) || "The AI stopped halfway.")
      tokens = piece.usage?.total_tokens ?? piece.x_groq?.usage?.total_tokens ?? tokens
      const delta = piece.choices?.[0]?.delta
      if (piece.choices?.[0]?.finish_reason) ended = true
      if (delta?.content) {
        text += delta.content
        onText?.(withoutThinking(text))
      }
      for (const call of delta?.tool_calls ?? []) {
        // Google leaves the index out and sends every call whole
        const at = call.index ?? (call.id || !raw.length ? raw.length : raw.length - 1)
        const { index: _, ...rest } = call
        if (!raw[at]) raw[at] = { ...rest, type: "function", function: { ...rest.function } }
        else {
          const name = raw[at].function.name || rest.function?.name
          const args = (raw[at].function.arguments ?? "") + (rest.function?.arguments ?? "")
          raw[at] = { ...rest, ...raw[at], function: { name, arguments: args } }
        }
      }
    },
    finished: () => finished || ended,
    reply() {
      const calls = raw.filter(Boolean).map((c, i) => {
        c.id ||= `call_${i}` // some leave it out, but want it back
        return { id: c.id, name: String(c.function.name), args: c.function.arguments || "{}" }
      })
      return { text: withoutThinking(text).trim(), calls, raw: raw.filter(Boolean), tokens }
    },
  }
}

const QUIET_MS = 60_000 // big free models can take this long to start
const NEXT_MS = 20_000 // but not when there is another one to ask
const MAX_WAIT_S = 15
const BUSY_WAIT_S = 1

/** Asks one AI. Every service here copies OpenAI's API, so they only differ in address and models. */
export async function chat(p: Provider, key: string, q: Question): Promise<Reply> {
  const available = q.model ? [q.model] : await listModels(p, key)
  const wanted = q.model
    ? available
    : [...new Set(p.wanted.flatMap((pattern) => available.find((id) => pattern.test(id)) ?? []))]
  if (!wanted.length)
    throw new Error(`${p.name} has no model that NEXUS X knows. Pick one yourself.`)

  let problem = ""
  let waited = false
  for (let i = 0; i < wanted.length; i++) {
    const model = wanted[i]
    const quiet = new AbortController()
    const patience = i < wanted.length - 1 ? NEXT_MS : QUIET_MS
    let timer = setTimeout(() => quiet.abort(), patience)
    const answer = collect(q.onText)
    try {
      const response = await fetch(`${p.url}/chat/completions`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers(key) },
        body: JSON.stringify({
          model,
          max_tokens: p.maxTokens,
          stream: true,
          messages: q.messages,
          ...(q.tools?.length && {
            tools: q.tools,
            tool_choice: q.mayCall === false ? "none" : "auto",
          }),
        }),
        signal: AbortSignal.any([quiet.signal, ...(q.signal ? [q.signal] : [])]),
      })
      if (!response.ok) {
        const detail = errorText(await response.json().catch(() => null)).slice(0, 300)
        if (isBadKey(response.status, detail)) {
          throw new InvalidKeyError(`${p.name} didn't accept that API key. Paste it again.`)
        }
        // mostly over in a second, and the next model is often just as busy
        const busy = response.status >= 500
        const wait = busy ? BUSY_WAIT_S : Number(response.headers.get("retry-after"))
        if ((busy || response.status === 429) && wait > 0 && wait <= MAX_WAIT_S && !waited) {
          waited = true
          i--
          await new Promise((resolve) => setTimeout(resolve, wait * 1000))
          q.signal?.throwIfAborted()
          continue
        }
        if (response.status === 429) {
          throw new Error(`You've reached ${p.name}'s limit for now. Wait a bit and try again.`)
        }
        if (q.tools?.length && response.status < 500 && /tool|function/i.test(detail)) {
          throw new NoToolsError(detail)
        }
        // free models come and go, so the next one gets a try
        problem =
          response.status >= 500
            ? `${p.name} is too busy right now. Try again in a minute.`
            : `${p.name} couldn't answer (${response.status}). ${detail}`.trim()
        continue
      }
      let rest = ""
      const decoder = new TextDecoder()
      for await (const bytes of response.body!) {
        clearTimeout(timer)
        timer = setTimeout(() => quiet.abort(), patience)
        const lines = (rest + decoder.decode(bytes, { stream: true })).split("\n")
        rest = lines.pop()!
        lines.forEach(answer.add)
      }
      answer.add(rest)
      const reply = answer.reply()
      if (!answer.finished()) {
        // an answer that is cut in half can say the opposite
        problem = `${p.name} stopped in the middle of its answer. Try again.`
        continue
      }
      if (reply.text || reply.calls.length) return { ...reply, model }
      problem = `${p.name} sent an empty answer. Try asking it another way.`
    } catch (error) {
      q.signal?.throwIfAborted()
      if (quiet.signal.aborted) problem = `${p.name} took too long to answer.`
      else if (error instanceof TypeError) {
        problem = `Couldn't reach ${p.name}. Check your internet connection.`
      } else throw error
    } finally {
      clearTimeout(timer)
    }
  }
  throw new Error(problem)
}

export const system = (content: string): any => ({ role: "system", content })
export const toWire = (messages: Message[]): any[] =>
  messages.map(({ role, text }) => ({
    role: role === "model" ? "assistant" : "user",
    content: text,
  }))
