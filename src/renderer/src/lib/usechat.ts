import { useEffect, useState } from "react"
import log from "electron-log/renderer"
import { invoke } from "@/lib/electron"

export interface Message {
  role: "user" | "model"
  text: string
}

/** A conversation with Gemini. `about` goes along with every question. */
export function useChat(about: Record<string, unknown>) {
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [question, setQuestion] = useState("")
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState("")

  const checkKey = async (): Promise<void> => setHasKey(await invoke({ channel: "ai:has-key" }))
  useEffect(() => {
    checkKey()
  }, [])

  const saveKey = async (value: string): Promise<void> => {
    setError("")
    try {
      await invoke({ channel: "ai:set-key", payload: value })
      await checkKey()
    } catch (err) {
      setError("Couldn't save the key. See logs in Settings.")
      log.error("Failed to save the Gemini key:", err)
    }
  }

  const ask = async (text: string): Promise<void> => {
    if (!text.trim() || waiting) return
    const next: Message[] = [...messages, { role: "user", text: text.trim() }]
    setMessages(next)
    setQuestion("")
    setError("")
    setWaiting(true)
    try {
      const answer = await invoke({ channel: "ai:ask", payload: { ...about, messages: next } })
      setMessages([...next, { role: "model", text: answer }])
    } catch (err) {
      setMessages(messages)
      setQuestion(text)
      // Electron puts "Error invoking remote method 'ai:ask': Error: " in front
      setError(String(err).replace(/^.*?'ai:ask': (\w*Error: )?/, ""))
      await checkKey()
    } finally {
      setWaiting(false)
    }
  }

  return { hasKey, saveKey, messages, setMessages, question, setQuestion, waiting, error, ask }
}
