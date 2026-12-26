import { useEffect, useRef, useState } from "react"
import {
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  LoaderCircle,
  Mic,
  Paperclip,
  RotateCw,
  Send,
  Square,
  TriangleAlert,
  Volume2,
  X,
} from "lucide-react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import { useLoad } from "@/components/page"
import TeamNotes from "@/components/teamnotes"
import Button from "@/components/ui/button"
import Toggle from "@/components/ui/Toggle"
import { invoke } from "@/lib/electron"
import type { LibraryTweak } from "@/lib/library"
import { listen, silence, speak, stopListening, useVoice } from "@/lib/voice"
import useAi, { type Attachment, type ChatMessage, type ToolUse } from "@/store/ai"
import modes from "../../../../modes.json"
import Approval from "./approval"
import Answer from "./markdown"
import Orb from "./orb"

const MAX_TEXT = 60_000

/** Pictures are made smaller, so they fit into a question. */
async function shrink(file: File): Promise<string> {
  const picture = await createImageBitmap(file)
  const scale = Math.min(1, 1280 / Math.max(picture.width, picture.height))
  const canvas = document.createElement("canvas")
  canvas.width = picture.width * scale
  canvas.height = picture.height * scale
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL("image/jpeg", 0.85)
}

async function readFile(file: File): Promise<Attachment> {
  if (file.type.startsWith("image/")) return { name: file.name, image: await shrink(file) }
  if (file.size > 20_000_000) throw new Error("That file is too big")
  const text = await file.text()
  if (text.includes("\0")) throw new Error("Only text files and pictures can be read")
  // the end of a log is where the error is
  return { name: file.name, text: text.slice(-MAX_TEXT) }
}

function Tools({ tools }: { tools: ToolUse[] }): React.ReactElement {
  const icons = {
    running: <LoaderCircle size={13} className="animate-spin" />,
    done: <Check size={13} className="text-green-500" />,
    failed: <TriangleAlert size={13} className="text-amber-500" />,
  }
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-sparkle-text-secondary">
      {tools.map((t) => (
        <li key={t.id} className="flex items-center gap-1.5">
          {icons[t.state]} {t.label}
          {t.state === "failed" && " (didn't work)"}
        </li>
      ))}
    </ul>
  )
}

const iconButton =
  "p-1.5 rounded-md cursor-pointer hover:text-sparkle-text hover:bg-sparkle-accent focus-visible:text-sparkle-primary"

function Reply({
  message: m,
  tweaks,
  onAgain,
}: {
  message: ChatMessage
  tweaks: LibraryTweak[]
  onAgain?: () => void
}): React.ReactElement {
  const navigate = useNavigate()
  const text = m.text.toLowerCase()
  const mentioned = tweaks.filter((t) => text.includes(t.title.toLowerCase()))
  return (
    <div className="space-y-2">
      {m.tools && <Tools tools={m.tools} />}
      <Answer text={m.text} />
      <TeamNotes {...m} />
      {mentioned.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {mentioned.map((t) => (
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
      <div className="flex items-center gap-1 text-xs text-sparkle-text-secondary -ml-1.5">
        <button
          title="Copy"
          aria-label="Copy the answer"
          className={iconButton}
          onClick={async () => {
            await navigator.clipboard.writeText(m.text)
            toast.success("Copied")
          }}
        >
          <Copy size={14} />
        </button>
        <button
          title="Read aloud"
          aria-label="Read the answer aloud"
          className={iconButton}
          onClick={() => speak(m.text)}
        >
          <Volume2 size={14} />
        </button>
        {onAgain && (
          <button
            title="Answer again"
            aria-label="Answer again"
            className={iconButton}
            onClick={onAgain}
          >
            <RotateCw size={14} />
          </button>
        )}
        <span className="ml-1">
          {m.stopped && "Stopped. "}
          {m.by}
          {!!m.tokens && `, ${m.tokens.toLocaleString()} tokens`}
        </span>
      </div>
    </div>
  )
}

export default function ChatView(): React.ReactElement {
  const ai = useAi()
  const { chat, waiting, writing, tools, card, settings, question, attachments, services } = ai
  const voice = useVoice()
  const library = useLoad<{ tweaks: LibraryTweak[] }>("library:list")
  const mode = modes.find((m) => m.id === ai.mode) ?? modes[0]
  const end = useRef<HTMLDivElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  const [dropping, setDropping] = useState(false)
  const messages = chat?.messages ?? []
  const connected = services.filter((s) => s.connected)
  const used =
    settings?.provider !== "team" && connected.some((s) => s.id === settings?.provider)
      ? connected.filter((s) => s.id === settings?.provider)
      : connected

  useEffect(() => {
    if (messages.length) end.current?.scrollIntoView({ block: "nearest" })
  }, [messages.length, waiting, writing, tools, card, ai.error])
  useEffect(() => {
    box.current!.style.height = "auto"
    box.current!.style.height = `${Math.min(box.current!.scrollHeight, 160)}px`
  }, [question])
  // leaving the page switches the microphone off
  useEffect(() => () => stopListening(false), [])

  const talk = async (): Promise<void> => {
    if (useVoice.getState().state === "listening") return stopListening()
    if (useVoice.getState().state === "speaking") return silence()
    if (waiting) return
    let again = true
    while (again) {
      const said = await listen()
      if (!said || !(await ai.send(said))) return
      const { speak: aloud, conversation } = useVoice.getState()
      const answer = useAi.getState().chat?.messages.at(-1)?.text ?? ""
      again = aloud && (await speak(answer)) && conversation
    }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent): void => {
      if (!e.ctrlKey || e.code !== "Space" || e.repeat) return
      e.preventDefault()
      talk()
    }
    window.addEventListener("keydown", key)
    return () => window.removeEventListener("keydown", key)
  })

  const attach = async (files: Iterable<File>): Promise<void> => {
    try {
      const added = await Promise.all([...files].slice(0, 5).map(readFile))
      const all = [...attachments, ...added]
      const picture = all.filter((a) => a.image).at(-1) // one per question
      useAi.setState({ attachments: all.filter((a) => !a.image || a === picture).slice(-5) })
    } catch (err: any) {
      toast.error(`Couldn't read that: ${err.message}`)
    }
  }

  const voiceText = {
    idle: "Talk to NEXUS AI",
    listening: "Listening... Stop talking, or click, to send",
    understanding: "Working out what you said...",
    speaking: "Reading aloud. Click to stop",
  }[voice.state]

  return (
    <div
      className={`flex-1 min-h-0 flex flex-col gap-3 rounded-xl ${dropping ? "outline-2 outline-dashed outline-sparkle-primary" : ""}`}
      onDragOver={(e) => {
        e.preventDefault()
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDropping(false)
        attach(e.dataTransfer.files)
      }}
    >
      <div aria-live="polite" className="flex-1 min-h-0 overflow-y-auto space-y-5 text-sm pr-1">
        {!messages.length && (
          <div className="min-h-full grid content-center gap-5 text-center py-2">
            <Orb busy={voice.state !== "idle"} />
            <div>
              <h2 className="font-display text-2xl font-bold">How can I help you today?</h2>
              <p className="text-sparkle-text-secondary mt-1">
                {mode.name}. {mode.about}.
              </p>
            </div>
            <button
              onClick={talk}
              className={`mx-auto flex items-center gap-3 rounded-full border px-5 py-2.5 cursor-pointer transition-colors ${voice.state === "listening" ? "border-red-500 text-red-400" : "border-sparkle-primary/60 hover:border-sparkle-primary"}`}
            >
              <Mic
                size={18}
                className={voice.state === "listening" ? "" : "text-sparkle-primary"}
              />
              {voiceText}
              {voice.state === "idle" && (
                <kbd className="text-xs text-sparkle-text-secondary">Ctrl + Space</kbd>
              )}
            </button>
            <div className="flex flex-wrap justify-center gap-2 max-w-2xl mx-auto">
              {mode.prompts.map((p) => (
                <Button key={p} variant="secondary" onClick={() => ai.send(p)}>
                  {p}
                </Button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) =>
          m.role === "user" ? (
            <div
              key={i}
              className="ml-auto w-fit max-w-[80%] rounded-xl rounded-br-sm px-4 py-2.5 bg-sparkle-primary/20 border border-sparkle-primary/40"
            >
              <p className="whitespace-pre-wrap break-words select-text">{m.text}</p>
              {(m.image || !!m.files?.length) && (
                <p className="text-xs text-sparkle-text-secondary mt-1">
                  With{" "}
                  {[...(m.files ?? []).map((f) => f.name), ...(m.image ? ["a picture"] : [])].join(
                    ", ",
                  )}
                </p>
              )}
            </div>
          ) : (
            <Reply
              key={i}
              message={m}
              tweaks={library.data?.tweaks ?? []}
              onAgain={!waiting && i === messages.length - 1 ? () => ai.send("", true) : undefined}
            />
          ),
        )}
        {waiting && (
          <div className="space-y-3">
            {tools.length > 0 && <Tools tools={tools} />}
            {writing && <Answer text={writing} />}
            {card ? (
              <Approval />
            ) : (
              !writing && (
                <p className="flex items-center gap-2 text-sparkle-text-secondary">
                  <LoaderCircle size={15} className="animate-spin" /> {waiting}
                </p>
              )
            )}
          </div>
        )}
        {messages.length > 0 && <div ref={end} />}
      </div>

      {(ai.error || voice.error) && (
        <p role="alert" className="text-sm text-red-500">
          {ai.error || voice.error}
        </p>
      )}
      {attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-xs">
          {attachments.map((a, i) => (
            <li
              key={i}
              className="flex items-center gap-2 rounded-lg border border-sparkle-border bg-sparkle-card px-2.5 py-1.5"
            >
              {a.image ? <ImageIcon size={14} /> : <FileText size={14} />} {a.name}
              <button
                aria-label={`Remove ${a.name}`}
                className="cursor-pointer hover:text-sparkle-primary"
                onClick={() => useAi.setState({ attachments: attachments.filter((x) => x !== a) })}
              >
                <X size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="flex items-end gap-1 p-2 rounded-xl bg-sparkle-card border border-sparkle-border-secondary focus-within:border-sparkle-primary transition-colors"
        onSubmit={(e) => {
          e.preventDefault()
          ai.send(question)
        }}
      >
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept="image/png,image/jpeg,image/webp,.txt,.log,.csv,.json,.xml,.ini,.cfg,.md,.reg"
          onChange={(e) => {
            attach(e.target.files ?? [])
            e.target.value = ""
          }}
        />
        <button
          type="button"
          title="Add a text file or picture"
          aria-label="Add a text file or picture"
          className={`${iconButton} text-sparkle-text-secondary`}
          onClick={() => picker.current?.click()}
        >
          <Paperclip size={18} />
        </button>
        <textarea
          ref={box}
          rows={1}
          aria-label="Your question"
          placeholder={voice.state === "idle" ? "Ask anything about your PC" : voiceText}
          maxLength={8000}
          value={question}
          onChange={(e) => useAi.setState({ question: e.target.value })}
          onKeyDown={(e) => {
            if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return
            e.preventDefault()
            ai.send(question)
          }}
          className="flex-1 bg-transparent text-sm py-1.5 px-1 resize-none focus:outline-hidden placeholder:text-sparkle-text-secondary"
        />
        <button
          type="button"
          title={`${voiceText} (Ctrl + Space)`}
          aria-label={voiceText}
          className={`${iconButton} ${voice.state === "listening" ? "text-red-500 animate-pulse" : "text-sparkle-text-secondary"}`}
          onClick={talk}
        >
          {voice.state === "speaking" ? <Square size={18} /> : <Mic size={18} />}
        </button>
        {waiting ? (
          <Button type="button" aria-label="Stop" onClick={() => invoke({ channel: "ai:stop" })}>
            <Square size={17} />
          </Button>
        ) : (
          <Button type="submit" aria-label="Send" disabled={!question.trim()}>
            <Send size={17} />
          </Button>
        )}
      </form>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-sparkle-text-secondary">
        <span className="flex items-center gap-2">
          <Toggle
            aria-label="Let it look at my PC"
            checked={!!settings?.mayLook}
            onChange={(mayLook) => ai.set({ mayLook })}
          />
          Let it look at my PC
        </span>
        <span className="flex-1 min-w-52">
          Questions{settings?.mayLook ? " and what it finds" : ""} go to{" "}
          {used.map((s) => s.name).join(", ")}. AI can be wrong.
        </span>
      </div>
    </div>
  )
}
