import { create } from "zustand"
import log from "electron-log/renderer"
import { reason } from "@/components/page"
import { invoke } from "@/lib/electron"
import type { Service } from "@/lib/usechat"

export interface ToolUse {
  id: string
  label: string
  state: string
}

export interface ChatMessage {
  role: "user" | "model"
  text: string
  files?: { name: string; text: string }[]
  image?: boolean
  by?: string
  tokens?: number
  stopped?: boolean
  tools?: ToolUse[]
  drafts?: { name: string; text: string; comment?: string }[]
  failed?: { id: string; name: string; error: string }[]
}

export interface ChatInfo {
  id: string
  title: string
  at: number
  mode: string
}

export interface ApprovalCard {
  id: string
  reason: string
  title: string
  changes: { setting: string; from: string; to: string }[]
  downside: string
  restart: boolean
  undo: string
}

export interface AiSettings {
  on: boolean
  provider: string
  models: Record<string, string>
  mayLook: boolean
  memory: boolean
  keepDays: number
  custom: string
  ownUrl: string
}

export interface Attachment {
  name: string
  text?: string
  image?: string
}

interface AiState {
  services: Service[]
  settings: AiSettings | null
  chats: ChatInfo[]
  search: string
  chat: (ChatInfo & { messages: ChatMessage[] }) | null
  mode: string
  question: string
  attachments: Attachment[]
  /** what is happening right now; empty when nothing is */
  waiting: string
  /** the answer so far */
  writing: string
  tools: ToolUse[]
  card: ApprovalCard | null
  error: string
  refresh: () => Promise<void>
  set: (change: Partial<AiSettings>) => Promise<void>
  findChats: (search: string) => Promise<void>
  open: (id: string) => Promise<void>
  newChat: () => void
  /** answers true when there is an answer */
  send: (text: string, again?: boolean) => Promise<boolean>
  answerCard: (yes: boolean) => void
}

// lives outside the page, so an answer keeps coming while another page is open
const useAi = create<AiState>((set, get) => {
  /** Shows what went wrong instead of throwing. */
  const attempt = async (work: () => Promise<void>): Promise<void> => {
    try {
      await work()
    } catch (err) {
      log.error("NEXUS AI:", err)
      set({ error: reason(err) })
    }
  }
  return {
    services: [],
    settings: null,
    chats: [],
    search: "",
    chat: null,
    mode: localStorage.getItem("ai-mode") ?? "general",
    question: "",
    attachments: [],
    waiting: "",
    writing: "",
    tools: [],
    card: null,
    error: "",
    refresh: () =>
      attempt(async () => {
        const [services, settings, chats] = await Promise.all([
          invoke({ channel: "ai:services" }),
          invoke({ channel: "ai:settings" }),
          invoke({ channel: "chats:list", payload: get().search }),
        ])
        set({ services, settings, chats })
      }),
    set: (change) =>
      attempt(async () => {
        set({ settings: await invoke({ channel: "ai:set", payload: change }), error: "" })
        set({ services: await invoke({ channel: "ai:services" }) })
      }),
    findChats: (search) =>
      attempt(async () => {
        set({ search })
        const chats = await invoke({ channel: "chats:list", payload: search })
        if (get().search === search) set({ chats })
      }),
    open: (id) =>
      attempt(async () => {
        if (get().waiting) return
        const chat = await invoke({ channel: "chats:read", payload: id })
        set({ chat, mode: chat.mode, error: "" })
      }),
    newChat: () => {
      if (!get().waiting) set({ chat: null, error: "", attachments: [] })
    },
    send: async (text, again = false) => {
      const { chat, mode, attachments, waiting } = get()
      if (waiting || (!again && !text.trim())) return false
      const files = attachments
        .filter((a) => a.text != null)
        .map(({ name, text }) => ({ name, text }))
      const image = attachments.find((a) => a.image)?.image
      const before = chat?.messages ?? []
      const messages: ChatMessage[] = again
        ? before.slice(0, before.findLastIndex((m) => m.role === "user") + 1)
        : [...before, { role: "user", text, files: files as any, image: !!image }]
      set({
        chat: { ...(chat ?? { id: "", title: "", at: 0, mode }), messages },
        ...{
          question: "",
          attachments: [],
          waiting: "Thinking...",
          writing: "",
          tools: [],
          error: "",
        },
      })
      try {
        const saved = await invoke({
          channel: "ai:send",
          payload: { chatId: chat?.id || undefined, mode, text, files, image, again },
        })
        set({ chat: saved })
        return !saved.messages.at(-1).stopped
      } catch (err) {
        log.error("NEXUS AI:", err)
        // gives the question back, so nothing has to be typed again
        set({ chat, question: again ? "" : text, attachments, error: reason(err) })
        return false
      } finally {
        set({ waiting: "", writing: "", tools: [], card: null })
        const error = get().error
        await get().refresh() // a key that wasn't accepted is gone
        if (error) set({ error })
      }
    },
    answerCard: (yes) => {
      const { card } = get()
      if (card) invoke({ channel: "ai:approve", payload: { id: card.id, yes } })
      set({ card: null })
    },
  }
})

window.electron.ipcRenderer.on("ai:event", (_event, { type, ...data }: any) => {
  if (type === "text") useAi.setState({ writing: data.text })
  else if (type === "tools") useAi.setState({ tools: data.tools })
  else if (type === "step") useAi.setState({ waiting: data.text })
  else if (type === "approve") useAi.setState({ card: data })
  else if (type === "answered") {
    useAi.setState((s) => (s.card?.id === data.id ? { card: null } : {}))
  }
})

export default useAi
