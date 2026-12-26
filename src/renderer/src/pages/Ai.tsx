import { useEffect, useRef, useState } from "react"
import { BookOpen, Gamepad2, Send, SlidersHorizontal, Sparkles, Zap } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { useLoad } from "@/components/page"
import KeyForm from "@/components/keyform"
import TeamNotes from "@/components/teamnotes"
import RootDiv from "@/components/rootdiv"
import Button from "@/components/ui/button"
import Card from "@/components/ui/Card"
import Toggle from "@/components/ui/Toggle"
import type { LibraryTweak } from "@/lib/library"
import { useChat } from "@/lib/usechat"

const starters = [
  {
    icon: Zap,
    title: "Speed up my PC",
    ask: "What are the best things I can do to make this PC faster?",
  },
  {
    icon: SlidersHorizontal,
    title: "Recommend tweaks",
    ask: "Which tweaks from the Tweak Center would you turn on for me, and why?",
  },
  { icon: Gamepad2, title: "Fix a game", ask: "My game stutters. How do I find out why?" },
  {
    icon: BookOpen,
    title: "Explain a setting",
    ask: "What does hardware-accelerated GPU scheduling do, and should I use it?",
  },
]

function Ai() {
  const [shareSpecs, setShareSpecs] = useState(localStorage.getItem("ai-specs") === "true")
  const chat = useChat({ specs: shareSpecs })
  const { services, hasKey, messages, waiting, error, question } = chat
  const [showKeys, setShowKeys] = useState(false)
  const connected = services.filter((s) => s.connected).map((s) => s.name)
  const library = useLoad<{ tweaks: LibraryTweak[] }>("library:list")
  const navigate = useNavigate()
  const end = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "nearest" })
  }, [messages, waiting, error])

  // the assistant can't change anything; it names tweaks, and these buttons open them
  const mentioned = (text: string) =>
    (library.data?.tweaks ?? []).filter((t) => text.toLowerCase().includes(t.title.toLowerCase()))

  return (
    <RootDiv>
      {/* keeps the key and the chat out of analytics and session replays */}
      <div className="ph-no-capture sentry-block h-full flex flex-col gap-3 max-w-4xl mx-auto">
        {hasKey && !showKeys && (
          <div aria-live="polite" className="flex-1 min-h-0 overflow-y-auto space-y-4 text-sm pr-1">
            {!messages.length && (
              <div className="min-h-full grid content-center gap-8 text-center">
                <div>
                  <Sparkles
                    size={44}
                    strokeWidth={1.3}
                    className="mx-auto text-sparkle-primary mb-3"
                  />
                  <h2 className="font-display text-2xl font-bold">What do you want to know?</h2>
                  <p className="text-sparkle-text-secondary mt-1">
                    It knows the Tweak Center and can suggest tweaks, but never changes anything
                    itself.
                  </p>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {starters.map(({ icon: Icon, title, ask }) => (
                    <button
                      key={title}
                      onClick={() => chat.ask(ask)}
                      className="metal-panel text-left p-4 bg-sparkle-card border border-sparkle-border rounded-xl cursor-pointer hover:border-sparkle-primary! focus-visible:border-sparkle-primary!"
                    >
                      <Icon size={22} strokeWidth={1.6} className="text-sparkle-primary mb-5" />
                      <span className="block font-medium">{title}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m, i) =>
              m.role === "user" ? (
                <p
                  key={i}
                  className="ml-auto w-fit max-w-[80%] whitespace-pre-wrap break-words select-text rounded-xl rounded-br-sm px-4 py-2.5 bg-sparkle-primary/20 border border-sparkle-primary/40"
                >
                  {m.text}
                </p>
              ) : (
                <div key={i} className="flex gap-3">
                  <span className="page-icon size-9! shrink-0">
                    <Sparkles size={17} />
                  </span>
                  <div className="max-w-[85%] rounded-xl rounded-tl-sm px-4 py-3 bg-sparkle-card border border-sparkle-border">
                    <p className="whitespace-pre-wrap break-words select-text leading-relaxed">
                      {m.text}
                    </p>
                    <TeamNotes {...m} />
                    {mentioned(m.text).length > 0 && (
                      <div className="flex flex-wrap gap-2 mt-3">
                        {mentioned(m.text).map((t) => (
                          <Button
                            key={t.id}
                            variant="secondary"
                            onClick={() => navigate("/library", { state: { open: t.id } })}
                          >
                            {t.title}
                            {t.on && " (on)"}
                          </Button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ),
            )}
            {waiting && <p className="text-sparkle-text-secondary pl-12">{waiting}</p>}
            {messages.length > 0 && <div ref={end} />}
          </div>
        )}
        {(hasKey === false || showKeys) && (
          <Card className="p-6 max-w-xl w-full m-auto">
            <h2 className="font-display text-xl font-bold mb-2">Connect your AIs</h2>
            <KeyForm services={services} onSave={chat.saveKey} />
            {hasKey && (
              <Button className="mt-4 ml-auto" onClick={() => setShowKeys(false)}>
                Done
              </Button>
            )}
          </Card>
        )}
        {error && (
          <p role="alert" className="text-sm text-red-500">
            {error}
          </p>
        )}
        {hasKey && !showKeys && (
          <>
            <form
              className="flex items-center gap-2 p-2 pl-4 rounded-xl bg-sparkle-card border border-sparkle-border-secondary focus-within:border-sparkle-primary transition-colors"
              onSubmit={(e) => {
                e.preventDefault()
                chat.ask(question)
              }}
            >
              <input
                aria-label="Your question"
                placeholder="Ask anything about your PC"
                maxLength={1000}
                value={question}
                onChange={(e) => chat.setQuestion(e.target.value)}
                className="flex-1 bg-transparent text-sm focus:outline-hidden placeholder:text-sparkle-text-secondary"
              />
              <Button type="submit" aria-label="Send" disabled={!question.trim() || !!waiting}>
                <Send size={17} />
              </Button>
            </form>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-sparkle-text-secondary">
              <span className="flex items-center gap-2">
                <Toggle
                  aria-label="Send my PC's specs"
                  checked={shareSpecs}
                  onChange={(on) => {
                    localStorage.setItem("ai-specs", String(on))
                    setShareSpecs(on)
                  }}
                />
                Send my PC&apos;s specs
              </span>
              <span className="flex-1 min-w-52">
                Questions go to {connected.join(", ")}, so leave out personal information. AI can be
                wrong.
              </span>
              <button
                className="cursor-pointer hover:text-sparkle-text disabled:opacity-40"
                disabled={!messages.length || !!waiting}
                onClick={() => chat.setMessages([])}
              >
                New chat
              </button>
              <button
                className="cursor-pointer hover:text-sparkle-text"
                disabled={!!waiting}
                onClick={() => setShowKeys(true)}
              >
                AI keys ({connected.length} of {services.length})
              </button>
            </div>
          </>
        )}
      </div>
    </RootDiv>
  )
}

export default Ai
