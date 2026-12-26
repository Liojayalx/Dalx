import { useEffect, useState } from "react"
import log from "electron-log/renderer"
import { invoke } from "@/lib/electron"

export interface Message {
  role: "user" | "model"
  text: string
  drafts?: { name: string; text: string; comment?: string }[]
  failed?: { id: string; name: string; error: string }[]
}

export interface Service {
  id: string
  name: string
  /** the page where a key is made */
  keys: string
  connected: boolean
}

/** A conversation with every connected AI. `about` goes along with every question. */
export function useChat(about: Record<string, unknown>) {
  const [services, setServices] = useState<Service[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState("")
  const [waiting, setWaiting] = useState("") // what the AIs are doing right now
  const [error, setError] = useState("")

  const checkKeys = async (): Promise<void> => setServices(await invoke({ channel: "ai:services" }))
  useEffect(() => {
    checkKeys()
    return window.electron.ipcRenderer.on("ai:step", (_event, step: string) =>
      setWaiting((now) => now && step),
    )
  }, [])

  const saveKey = async (id: string, key: string): Promise<void> => {
    setError("")
    try {
      await invoke({ channel: "ai:set-key", payload: { id, key } })
      await checkKeys()
    } catch (err) {
      setError("Couldn't save the key. See logs in Settings.")
      log.error("Failed to save an AI key:", err)
    }
  }

  const ask = async (text: string): Promise<void> => {
    if (!text.trim() || waiting) return
    const next: Message[] = [...messages, { role: "user", text: text.trim() }]
    setMessages(next)
    setQuestion("")
    setError("")
    setWaiting("Thinking...")
    try {
      const answer = await invoke({ channel: "ai:ask", payload: { ...about, messages: next } })
      setMessages([...next, { role: "model", ...answer }])
    } catch (err) {
      setMessages(messages)
      setQuestion(text)
      // Electron puts "Error invoking remote method 'ai:ask': Error: " in front
      setError(String(err).replace(/^.*?'ai:ask': (\w*Error: )?/, ""))
    } finally {
      setWaiting("")
      await checkKeys() // one that wasn't accepted is gone
    }
  }

  // null: not known yet
  const hasKey = services.length ? services.some((s) => s.connected) : null
  return {
    services,
    hasKey,
    saveKey,
    messages,
    setMessages,
    question,
    setQuestion,
    waiting,
    error,
    ask,
  }
}
