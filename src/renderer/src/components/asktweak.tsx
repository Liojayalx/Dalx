import { useEffect, useRef, useState } from "react"
import { Send } from "lucide-react"
import Button from "@/components/ui/button"
import Modal from "@/components/ui/modal"
import { Input } from "@/components/ui/input"
import KeyForm from "@/components/keyform"
import TeamNotes from "@/components/teamnotes"
import { useChat } from "@/lib/usechat"
import { Tweak } from "@/types/index"

const suggestions = ["What does this do?", "Is it safe?", "Will I notice a difference?"]

export default function AskTweak({ tweak, onClose }: { tweak: Tweak; onClose: () => void }) {
  const { services, hasKey, saveKey, messages, question, setQuestion, waiting, error, ask } =
    useChat({ name: tweak.name })
  const [showKeys, setShowKeys] = useState(false)
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" })
  }, [messages, waiting, error])

  return (
    <Modal open onClose={onClose}>
      {/* keeps the key and the chat out of analytics and session replays */}
      <div className="ph-no-capture sentry-block bg-sparkle-card border border-sparkle-border rounded-2xl p-6 shadow-xl w-[560px] max-w-[90vw]">
        <h3 className="text-xl font-semibold text-sparkle-text">Ask about {tweak.title}</h3>
        <p className="text-xs text-sparkle-text-secondary mt-1 mb-4">
          Your questions go to the AIs you connect, so don&apos;t include personal information. AI
          can be wrong.
        </p>

        {(hasKey === false || showKeys) && (
          <div className="max-h-[60vh] overflow-y-auto">
            <KeyForm services={services} onSave={saveKey} />
            <div className="flex justify-end mt-4">
              <Button variant="secondary" onClick={() => (hasKey ? setShowKeys(false) : onClose())}>
                {hasKey ? "Done" : "Cancel"}
              </Button>
            </div>
          </div>
        )}

        {hasKey && !showKeys && (
          <>
            <div
              aria-live="polite"
              className="max-h-[45vh] overflow-y-auto custom-scrollbar space-y-3 mb-4 text-sm"
            >
              {messages.length === 0 && (
                <div className="flex flex-wrap gap-2">
                  {suggestions.map((s) => (
                    <Button key={s} variant="outline" disabled={!!waiting} onClick={() => ask(s)}>
                      {s}
                    </Button>
                  ))}
                </div>
              )}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`rounded-lg px-3 py-2 text-sparkle-text ${
                    m.role === "user" ? "bg-sparkle-primary/20 ml-10" : "bg-sparkle-accent mr-10"
                  }`}
                >
                  <p className="whitespace-pre-wrap break-words select-text">{m.text}</p>
                  <TeamNotes {...m} />
                </div>
              ))}
              {waiting && <p className="text-sparkle-text-secondary">{waiting}</p>}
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
              <Button type="submit" aria-label="Send" disabled={!question.trim() || !!waiting}>
                <Send size={16} />
              </Button>
            </form>
            <div className="flex justify-between mt-4">
              <Button variant="secondary" disabled={!!waiting} onClick={() => setShowKeys(true)}>
                AI keys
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
