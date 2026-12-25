import { useEffect, useRef, useState } from "react"
import { Send } from "lucide-react"
import log from "electron-log/renderer"
import Button from "@/components/ui/button"
import Modal from "@/components/ui/modal"
import { Input } from "@/components/ui/input"
import { invoke } from "@/lib/electron"
import { Tweak } from "@/types/index"

interface Message {
  role: "user" | "model"
  text: string
}

const suggestions = ["What does this do?", "Is it safe?", "Will I notice a difference?"]

export default function AskTweak({ tweak, onClose }: { tweak: Tweak; onClose: () => void }) {
  const [hasKey, setHasKey] = useState<boolean | null>(null)
  const [key, setKey] = useState("")
  const [question, setQuestion] = useState("")
  const [messages, setMessages] = useState<Message[]>([])
  const [waiting, setWaiting] = useState(false)
  const [error, setError] = useState("")
  const end = useRef<HTMLDivElement>(null)

  const checkKey = async () => setHasKey(await invoke({ channel: "ai:has-key" }))

  useEffect(() => {
    checkKey()
  }, [])

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" })
  }, [messages, waiting, error])

  const saveKey = async (value: string) => {
    setError("")
    try {
      await invoke({ channel: "ai:set-key", payload: value })
      setKey("")
      await checkKey()
    } catch (err) {
      setError("Couldn't save the key. See logs in Settings.")
      log.error("Failed to save the Gemini key:", err)
    }
  }

  const ask = async (text: string) => {
    if (!text.trim() || waiting) return
    const next: Message[] = [...messages, { role: "user", text: text.trim() }]
    setMessages(next)
    setQuestion("")
    setError("")
    setWaiting(true)
    try {
      const answer = await invoke({
        channel: "ai:ask",
        payload: { name: tweak.name, messages: next },
      })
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

  return (
    <Modal open onClose={onClose}>
      {/* keeps the key and the chat out of analytics and session replays */}
      <div className="ph-no-capture sentry-block bg-sparkle-card border border-sparkle-border rounded-2xl p-6 shadow-xl w-[560px] max-w-[90vw]">
        <h3 className="text-xl font-semibold text-sparkle-text">Ask about {tweak.title}</h3>
        <p className="text-xs text-sparkle-text-secondary mt-1 mb-4">
          Google Gemini answers. Your questions are sent to Google, so don&apos;t include personal
          information. AI can be wrong.
        </p>

        {hasKey === false && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault()
              if (key.trim()) saveKey(key.trim())
            }}
          >
            <p className="text-sm text-sparkle-text-secondary">
              You need your own Gemini API key, which is free to create. Sign in to{" "}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="text-sparkle-primary underline"
              >
                Google AI Studio
              </a>
              , create a key and paste it here. It&apos;s stored encrypted on this PC.
            </p>
            <Input
              type="password"
              aria-label="Gemini API key"
              placeholder="Paste your API key"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={!key.trim()}>
                Save key
              </Button>
            </div>
          </form>
        )}

        {hasKey && (
          <>
            <div
              aria-live="polite"
              className="max-h-[45vh] overflow-y-auto custom-scrollbar space-y-3 mb-4 text-sm"
            >
              {messages.length === 0 && (
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <Button key={s} variant="outline" disabled={waiting} onClick={() => ask(s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              )}
              {messages.map((m, i) => (
                <p
                  key={i}
                  className={`whitespace-pre-wrap break-words select-text rounded-lg px-3 py-2 text-sparkle-text ${
                    m.role === "user" ? "bg-sparkle-primary/20 ml-10" : "bg-sparkle-accent mr-10"
                  }`}
                >
                  {m.text}
                </p>
              ))}
              {waiting && <p className="text-sparkle-text-secondary">Thinking...</p>}
              <div ref={end} />
            </div>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                ask(question)
              }}
            >
              <div className="flex-1">
                <Input
                  aria-label="Your question"
                  placeholder="Ask a question"
                  maxLength={1000}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                />
              </div>
              <Button type="submit" aria-label="Send" disabled={!question.trim() || waiting}>
                <Send size={16} />
              </Button>
            </form>
            <div className="flex justify-between mt-4">
              <Button variant="secondary" disabled={waiting} onClick={() => saveKey("")}>
                Remove API key
              </Button>
              <Button variant="secondary" onClick={onClose}>
                Close
              </Button>
            </div>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-500 mt-3">
            {error}
          </p>
        )}
      </div>
    </Modal>
  )
}
