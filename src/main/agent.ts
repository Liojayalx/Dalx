import { NoToolsError, type Question, type Reply } from "./providers.ts"

export interface Schema {
  type: "object"
  properties: Record<
    string,
    {
      type: "string" | "boolean" | "array"
      description?: string
      enum?: string[]
      items?: { type: "string" }
    }
  >
  required?: string[]
}

/** What a change would do, made from the app's own data and never from the AI's words. */
export interface Proposal {
  title: string
  changes: { setting: string; from: string; to: string }[]
  downside: string
  restart: boolean
  undo: string
  apply: () => Promise<string>
}

export interface Tool {
  name: string
  /** shown to the user while it runs */
  label: string
  description: string
  parameters: Schema
  /** looks at something */
  read?: (args: any) => Promise<unknown>
  /** changes something, but only after the user said yes */
  propose?: (args: any) => Promise<Proposal>
}

export interface AgentEvents {
  onText?: (text: string) => void
  onTool?: (tool: { id: string; label: string; state: "running" | "done" | "failed" }) => void
  /** asks the user */
  approve: (proposal: Proposal, reason: string) => Promise<boolean>
}

const MAX_STEPS = 8
const MAX_RESULT = 6000
const TOOL_MS = 90_000

/** The AI can send anything, so its arguments are checked against what the tool asked for. */
export function checkArgs(schema: Schema, json: string): any {
  let args: any
  try {
    args = JSON.parse(json || "{}")
  } catch {
    throw new Error("The arguments aren't valid JSON")
  }
  if (!args || typeof args !== "object" || Array.isArray(args))
    throw new Error("Expected an object")
  for (const name of schema.required ?? []) {
    if (args[name] === undefined) throw new Error(`"${name}" is missing`)
  }
  for (const [name, value] of Object.entries(args)) {
    if (!Object.hasOwn(schema.properties, name)) throw new Error(`"${name}" isn't an argument`)
    const { type, enum: options } = schema.properties[name]
    const fits =
      type === "array"
        ? Array.isArray(value) && value.length <= 50 && value.every((v) => typeof v === "string")
        : typeof value === type
    if (!fits) throw new Error(`"${name}" must be ${type === "array" ? "a list of texts" : type}`)
    if (options && !options.includes(value as string)) {
      throw new Error(`"${name}" must be one of: ${options.join(", ")}`)
    }
  }
  return args
}

// everyone has these, so they give nothing away, and hiding them would garble the text
const GENERIC = /^(user|usuario|admin|administrator|owner|guest|pc|.{1,2})$/i

/** Hides the name of the user and the PC in paths and texts. */
export const redact = (text: string, names: string[]): string =>
  names
    .filter((name) => !GENERIC.test(name))
    .map((name) => name.replace(/[\\^$.*+?()[\]{}|/]/g, "\\$&"))
    .reduce(
      (t, name) =>
        t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${name}(?![\\p{L}\\p{N}])`, "giu"), "<name>"),
      text,
    )

const limit = <T>(work: Promise<T>, signal?: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("It took too long")), TOOL_MS)
    const stop = (): void => reject(signal!.reason)
    signal?.addEventListener("abort", stop)
    work.then(resolve, reject).finally(() => {
      clearTimeout(timer)
      signal?.removeEventListener("abort", stop)
    })
  })

/** Lets the AI look things up and propose changes until it has an answer. */
export async function runAgent({
  ask,
  messages,
  tools,
  names = [],
  signal,
  events,
}: {
  ask: (question: Question) => Promise<Reply>
  messages: any[]
  tools: Tool[]
  /** hidden from the AI */
  names?: string[]
  signal?: AbortSignal
  events: AgentEvents
}): Promise<{ text: string; tokens: number; model: string }> {
  const offered = tools.map(({ name, description, parameters, propose }) => ({
    type: "function",
    function: {
      name,
      description,
      parameters: propose
        ? {
            ...parameters,
            properties: {
              ...parameters.properties,
              reason: { type: "string", description: "Why, in one short sentence for the user" },
            },
            required: [...(parameters.required ?? []), "reason"],
          }
        : parameters,
    },
  }))
  const seen = new Set<string>()
  let tokens = 0

  const run = async (call: Reply["calls"][number]): Promise<string> => {
    const tool = tools.find((t) => t.name === call.name)
    if (!tool) return "There is no such tool."
    if (seen.has(call.name + call.args)) return "You already did this. Use the earlier result."
    seen.add(call.name + call.args)
    const show = (state: "running" | "done" | "failed"): void =>
      events.onTool?.({ id: call.id, label: tool.label, state })
    show("running")
    try {
      let result: unknown
      if (tool.propose) {
        const { reason = "", ...args } = JSON.parse(call.args)
        const proposal = await limit(
          tool.propose(checkArgs(tool.parameters, JSON.stringify(args))),
          signal,
        )
        const yes = await events.approve(proposal, String(reason).slice(0, 300))
        signal?.throwIfAborted()
        // a change isn't cut off halfway, so there is no limit here
        result = yes ? `The user agreed. ${await proposal.apply()}` : "The user said no. Don't propose it again."
      } else {
        result = await limit(tool.read!(checkArgs(tool.parameters, call.args)), signal)
      }
      show("done")
      const text = redact(typeof result === "string" ? result : JSON.stringify(result), names)
      return text.length > MAX_RESULT ? text.slice(0, MAX_RESULT) + "... (cut off)" : text
    } catch (error) {
      show("failed")
      signal?.throwIfAborted()
      return redact(`It didn't work: ${(error as Error).message}`.slice(0, 500), names)
    }
  }

  const history = [...messages]
  for (let step = 1; ; step++) {
    let reply: Reply
    try {
      reply = await ask({
        messages: history,
        tools: offered,
        mayCall: step < MAX_STEPS,
        signal,
        onText: events.onText,
      })
    } catch (error) {
      if (!(error instanceof NoToolsError) || step > 1) throw error
      reply = await ask({ messages: history, signal, onText: events.onText })
    }
    tokens += reply.tokens
    if (!reply.calls.length || step >= MAX_STEPS) {
      return { text: reply.text, tokens, model: reply.model }
    }
    history.push({ role: "assistant", content: reply.text, tool_calls: reply.raw })
    // looking is done at the same time, changes one after another
    const isChange = (name: string): boolean => !!tools.find((t) => t.name === name)?.propose
    const results = new Map<string, string>()
    await Promise.all(
      reply.calls
        .filter((c) => !isChange(c.name))
        .map(async (c) => results.set(c.id, await run(c))),
    )
    for (const c of reply.calls.filter((c) => isChange(c.name))) results.set(c.id, await run(c))
    for (const { id } of reply.calls) {
      history.push({ role: "tool", tool_call_id: id, content: results.get(id)! })
    }
  }
}
