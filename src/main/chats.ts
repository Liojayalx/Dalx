import { randomUUID } from "crypto"
import fs from "fs/promises"
import path from "path"
import type { Message } from "./providers.ts"

export interface ChatMessage extends Message {
  files?: { name: string; text: string }[]
  /** the picture itself isn't kept */
  image?: boolean
  by?: string
  tokens?: number
  stopped?: boolean
  tools?: { id: string; label: string; state: string }[]
  drafts?: { name: string; text: string; comment?: string }[]
  failed?: { id: string; name: string; error: string }[]
}

export interface Chat {
  id: string
  title: string
  at: number
  mode: string
  messages: ChatMessage[]
}

export type ChatInfo = Omit<Chat, "messages">

const write = async (file: string, value: unknown): Promise<void> => {
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(file + ".new", JSON.stringify(value))
  await fs.rename(file + ".new", file)
}

/** Conversations, one file each. */
export class Chats {
  private folder: string
  constructor(folder: string) {
    this.folder = folder
  }

  // the id comes from the page, so it must not be able to point anywhere else
  private file(id: string): string {
    if (!/^[0-9a-f-]{36}$/.test(id)) throw new Error("Unknown conversation")
    return path.join(this.folder, `${id}.json`)
  }

  private async all(): Promise<Chat[]> {
    const names = await fs.readdir(this.folder).catch(() => [])
    const chats = await Promise.all(
      names
        .filter((name) => name.endsWith(".json"))
        // one damaged file doesn't hide the others
        .map((name) => this.read(name.slice(0, -5)).catch(() => null)),
    )
    return chats.filter((c): c is Chat => !!c).sort((a, b) => b.at - a.at)
  }

  /** Newest first. Older ones than `keepDays` are deleted; 0 keeps everything. */
  async list(search = "", keepDays = 0): Promise<ChatInfo[]> {
    const words = search.toLowerCase()
    const found: ChatInfo[] = []
    for (const { messages, ...info } of await this.all()) {
      if (keepDays && Date.now() - info.at > keepDays * 86_400_000) await this.remove(info.id)
      else if (
        [info.title, ...messages.map((m) => m.text)].some((t) => t.toLowerCase().includes(words))
      )
        found.push(info)
    }
    return found
  }

  async read(id: string): Promise<Chat> {
    return JSON.parse(await fs.readFile(this.file(id), "utf8"))
  }

  start(mode: string, text: string): Chat {
    const line = text.trim().split("\n")[0]
    const title = line.length > 48 ? `${line.slice(0, 47)}…` : line || "New chat"
    return { id: randomUUID(), title, at: Date.now(), mode, messages: [] }
  }

  save = (chat: Chat): Promise<void> => write(this.file(chat.id), chat)

  async rename(id: string, title: string): Promise<void> {
    await this.save({ ...(await this.read(id)), title: title.trim().slice(0, 80) || "New chat" })
  }

  remove = (id: string): Promise<void> => fs.rm(this.file(id), { force: true })
}

export interface Fact {
  id: string
  text: string
  at: number
}

// passwords and keys have no place in something that is sent along with every question
const SECRET =
  /\b(AIza|AQ\.|nvapi-|sk-|gsk_|ghp_)[\w-]{10,}|(password|passwort|contraseña|pin)\s*(is|:|=)/i

/** Short facts the assistant remembers between conversations. */
export class Memory {
  private file: string
  constructor(file: string) {
    this.file = file
  }

  async list(): Promise<Fact[]> {
    try {
      return JSON.parse(await fs.readFile(this.file, "utf8"))
    } catch (error: any) {
      if (error.code === "ENOENT") return []
      throw new Error("The memory file is damaged", { cause: error })
    }
  }

  async add(texts: string[]): Promise<void> {
    const facts = await this.list()
    for (const text of texts.map((t) => String(t).trim().slice(0, 300))) {
      if (SECRET.test(text)) throw new Error("Passwords and keys aren't remembered")
      if (text && !facts.some((f) => f.text === text)) {
        facts.push({ id: randomUUID(), text, at: Date.now() })
      }
    }
    if (facts.length > 100) throw new Error("The memory is full. Delete something first.")
    await write(this.file, facts)
  }

  async edit(id: string, text: string): Promise<void> {
    if (SECRET.test(text)) throw new Error("Passwords and keys aren't remembered")
    const facts = await this.list()
    await write(
      this.file,
      facts.map((f) =>
        f.id === id && text.trim() ? { ...f, text: text.trim().slice(0, 300) } : f,
      ),
    )
  }

  async remove(id: string): Promise<void> {
    await write(
      this.file,
      (await this.list()).filter((f) => f.id !== id),
    )
  }

  clear = (): Promise<void> => fs.rm(this.file, { force: true })
}
