import { useEffect, useRef, useState } from "react"
import { Check, Pencil, Trash2, X } from "lucide-react"
import { toast } from "react-toastify"
import KeyForm from "@/components/keyform"
import { reason, Row, Rows, Section, Tag, useLoad } from "@/components/page"
import Button from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import Toggle from "@/components/ui/Toggle"
import { invoke } from "@/lib/electron"
import type { Service } from "@/lib/usechat"
import { listen, speak, stopListening, useVoice } from "@/lib/voice"
import useAi from "@/store/ai"
import modes from "../../../../modes.json"

const select =
  "max-w-64 bg-sparkle-card border border-sparkle-border rounded-lg px-3 py-1.5 text-sm text-sparkle-text focus:outline-hidden focus:border-sparkle-primary"

/** Runs something and shows what went wrong. */
async function act(channel: string, payload?: any): Promise<any> {
  try {
    return await invoke({ channel, payload })
  } catch (err) {
    toast.error(reason(err))
    return undefined
  }
}

export function Modes({ onPick }: { onPick: () => void }): React.ReactElement {
  const active = useAi((s) => s.mode)
  return (
    <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
      {modes.map((m) => (
        <button
          key={m.id}
          aria-pressed={m.id === active}
          onClick={() => {
            localStorage.setItem("ai-mode", m.id)
            useAi.setState({ mode: m.id })
            onPick()
          }}
          className={`metal-panel text-left p-4 rounded-xl border bg-sparkle-card cursor-pointer ${m.id === active ? "border-sparkle-primary!" : "border-sparkle-border"}`}
        >
          <span className="block font-display font-semibold">{m.name}</span>
          <span className="block text-sm text-sparkle-text-secondary">{m.about}</span>
          <span className="block text-xs text-sparkle-text-secondary mt-3">
            For example: &quot;{m.prompts[0]}&quot;
          </span>
        </button>
      ))}
    </div>
  )
}

function ServiceRow({ service }: { service: Service }): React.ReactElement {
  const { settings, set, refresh } = useAi()
  const [models, setModels] = useState<string[] | null>(null)
  const [result, setResult] = useState("")
  const chosen = settings?.models[service.id] ?? ""
  return (
    <Row
      title={service.name}
      detail={result || (chosen ? chosen : "Picks the best free model itself")}
    >
      <select
        aria-label={`Model of ${service.name}`}
        className={select}
        value={chosen}
        onPointerDown={() => !models && act("ai:models", service.id).then((m) => m && setModels(m))}
        onFocus={() => !models && act("ai:models", service.id).then((m) => m && setModels(m))}
        onChange={(e) => {
          setResult("")
          set({ models: { ...settings!.models, [service.id]: e.target.value } })
        }}
      >
        <option value="">Automatic</option>
        {[...new Set([...(chosen ? [chosen] : []), ...(models ?? [])])].map((id) => (
          <option key={id} value={id}>
            {id}
          </option>
        ))}
      </select>
      <Button
        variant="secondary"
        aria-label={`Test ${service.name}`}
        onClick={async () => {
          setResult("Asking it something...")
          try {
            const { model, ms } = await invoke({ channel: "ai:test", payload: service.id })
            setResult(`Works. ${model} answered in ${(ms / 1000).toFixed(1)} seconds.`)
          } catch (err) {
            setResult(reason(err))
            refresh() // a key that wasn't accepted is gone
          }
        }}
      >
        Test
      </Button>
    </Row>
  )
}

export function Models(): React.ReactElement {
  const { services, settings, set, refresh } = useAi()
  const connected = services.filter((s) => s.connected)
  const own = services.find((s) => s.id === "own")
  const [url, setUrl] = useState(settings?.ownUrl ?? "")
  const [key, setKey] = useState("")
  return (
    <>
      {connected.length > 0 && (
        <Section
          title="Who answers"
          about="Together takes longer and uses more of your free limits. Only the ones that answer get your question."
        >
          <Rows>
            <Row title="Answered by">
              <select
                aria-label="Who answers"
                className={select}
                value={
                  connected.some((s) => s.id === settings?.provider) ? settings!.provider : "team"
                }
                onChange={(e) => set({ provider: e.target.value })}
              >
                <option value="team">
                  {connected.length > 1 ? "All of them together" : connected[0].name}
                </option>
                {connected.length > 1 &&
                  connected.map((s) => (
                    <option key={s.id} value={s.id}>
                      Only {s.name}
                    </option>
                  ))}
              </select>
            </Row>
            {connected.map((s) => (
              <ServiceRow key={s.id} service={s} />
            ))}
          </Rows>
        </Section>
      )}
      <Section title="Free AIs">
        <KeyForm
          services={services}
          onSave={async (id, key) => {
            await act("ai:set-key", { id, key })
            await refresh()
          }}
        />
      </Section>
      <Section
        title="Your own server"
        about="For models on your PC with Ollama (http://localhost:11434/v1) or LM Studio (http://localhost:1234/v1), and for OmniRoute or anything else that copies OpenAI's API. NEXUS X doesn't install or download any of them."
      >
        <form
          className="flex flex-wrap gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            if (key.trim() || !url.trim()) {
              await act("ai:set-key", { id: "own", key: url.trim() ? key.trim() : "" })
              setKey("")
            }
            await set({ ownUrl: url.trim() })
            if (!useAi.getState().error) toast.success(url.trim() ? "Saved" : "Removed")
          }}
        >
          <div className="flex-1 min-w-60">
            <Input
              aria-label="Address of your server"
              placeholder="http://localhost:11434/v1"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>
          <div className="w-52">
            <Input
              type="password"
              aria-label="Key of your server"
              placeholder="Key, if it needs one"
              value={key}
              onChange={(e) => setKey(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={!url.trim() && !own?.connected}>
            {url.trim() ? "Save" : "Remove"}
          </Button>
        </form>
      </Section>
    </>
  )
}

export function MemoryPanel(): React.ReactElement {
  const { settings, set } = useAi()
  const facts = useLoad<{ id: string; text: string }[]>("memory:list")
  const [text, setText] = useState("")
  const [search, setSearch] = useState("")
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const change = async (channel: string, payload?: any): Promise<void> => {
    await act(channel, payload)
    await facts.reload()
  }
  const list = facts.data ?? []
  return (
    <Section
      title="Memory"
      about="Short facts it knows in every conversation, like which games you play. They stay on this PC, but while this is on they are sent to the AI with every question. Passwords and keys are refused."
      action={
        <Toggle
          aria-label="Use the memory"
          checked={!!settings?.memory}
          onChange={(memory) => set({ memory })}
        />
      }
    >
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) change("memory:add", text)
          setText("")
        }}
      >
        <Input
          aria-label="Something to remember"
          placeholder="I play Fortnite on a 144 Hz screen"
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <Button type="submit" disabled={!text.trim()}>
          Add
        </Button>
      </form>
      {list.length > 8 && (
        <div className="mt-3">
          <Input
            aria-label="Search the memory"
            placeholder="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      )}
      <Rows>
        {list
          .filter((f) => f.text.toLowerCase().includes(search.toLowerCase()))
          .map((f) =>
            editing?.id === f.id ? (
              <form
                key={f.id}
                className="flex gap-2 py-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  change("memory:edit", editing)
                  setEditing(null)
                }}
              >
                <Input
                  aria-label="Change it"
                  maxLength={300}
                  value={editing.text}
                  onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                />
                <Button type="submit" aria-label="Save">
                  <Check size={15} />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  aria-label="Cancel"
                  onClick={() => setEditing(null)}
                >
                  <X size={15} />
                </Button>
              </form>
            ) : (
              <Row key={f.id} title={f.text}>
                <Button
                  variant="secondary"
                  aria-label={`Change: ${f.text}`}
                  onClick={() => setEditing(f)}
                >
                  <Pencil size={14} />
                </Button>
                <Button
                  variant="secondary"
                  aria-label={`Forget: ${f.text}`}
                  onClick={() => change("memory:remove", f.id)}
                >
                  <Trash2 size={14} />
                </Button>
              </Row>
            ),
          )}
      </Rows>
      {!list.length && (
        <p className="text-sm text-sparkle-text-secondary mt-3">
          {facts.error ?? 'Nothing yet. You can also say "remember that..." in a chat.'}
        </p>
      )}
      <div className="flex flex-wrap gap-2 mt-3">
        <input
          ref={picker}
          type="file"
          hidden
          accept=".json"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ""
            if (!file) return
            try {
              await change("memory:import", JSON.parse(await file.text()))
            } catch {
              toast.error("That isn't a NEXUS AI memory file")
            }
          }}
        />
        <Button variant="secondary" onClick={() => picker.current?.click()}>
          Import
        </Button>
        <Button variant="secondary" disabled={!list.length} onClick={() => act("memory:export")}>
          Export
        </Button>
        <Clear
          label="Forget everything"
          disabled={!list.length && !facts.error}
          onYes={() => change("memory:clear")}
        />
      </div>
    </Section>
  )
}

/** Asks once more before it deletes. */
function Clear({
  label,
  disabled,
  onYes,
}: {
  label: string
  disabled?: boolean
  onYes: () => void
}) {
  const [sure, setSure] = useState(false)
  return (
    <Button
      variant={sure ? "danger" : "secondary"}
      disabled={disabled}
      onBlur={() => setSure(false)}
      onClick={() => {
        if (sure) onYes()
        setSure(!sure)
      }}
    >
      {sure ? "Really delete?" : label}
    </Button>
  )
}

export function VoicePanel(): React.ReactElement {
  const voice = useVoice()
  const connected = useAi((s) => s.services).filter((s) => s.connected)
  const [voices, setVoices] = useState(speechSynthesis.getVoices())
  const [mics, setMics] = useState<MediaDeviceInfo[]>([])
  const [heard, setHeard] = useState("")
  useEffect(() => {
    // Windows hands out its voices a moment later
    const update = (): void => setVoices(speechSynthesis.getVoices())
    speechSynthesis.addEventListener("voiceschanged", update)
    navigator.mediaDevices
      .enumerateDevices()
      .then((all) => setMics(all.filter((d) => d.kind === "audioinput")))
      .catch(() => {})
    return () => {
      speechSynthesis.removeEventListener("voiceschanged", update)
      stopListening(false)
    }
  }, [])
  const listener = ["groq", "gemini"].map((id) => connected.find((s) => s.id === id)).find(Boolean)
  return (
    <>
      <Section
        title="Talking"
        about={
          listener
            ? `Click the microphone or press Ctrl + Space on this page. It's only on while it's red, and the recording goes to ${listener.name} to be written down.`
            : "Talking needs a Google Gemini or Groq key, because one of them writes down what you say."
        }
      >
        <Rows>
          <Row title="Microphone" detail={!mics.length ? "None found" : undefined}>
            <select
              aria-label="Microphone"
              className={select}
              value={voice.mic}
              onChange={(e) => voice.change({ mic: e.target.value })}
            >
              <option value="">The one Windows uses</option>
              {mics
                .filter((m) => m.deviceId !== "default" && m.deviceId !== "communications")
                .map((m) => (
                  <option key={m.deviceId} value={m.deviceId}>
                    {m.label || "Microphone"}
                  </option>
                ))}
            </select>
          </Row>
          <Row
            title="Try it"
            detail={voice.error || heard || "Say something and see what it understands."}
          >
            <Button
              variant="secondary"
              disabled={!listener || voice.state === "understanding"}
              onClick={async () => {
                if (voice.state === "listening") return stopListening()
                setHeard((await listen()) || "It didn't hear anything.")
              }}
            >
              {voice.state === "listening" ? "Stop" : "Record"}
            </Button>
          </Row>
          <Row
            title="Keep the conversation going"
            detail="It listens again after it has read an answer aloud, until you say nothing."
          >
            <Toggle
              aria-label="Keep the conversation going"
              checked={voice.conversation}
              onChange={(conversation) => voice.change({ conversation })}
            />
          </Row>
        </Rows>
      </Section>
      <Section title="Reading aloud" about="With the voices in Windows. Nothing is sent for this.">
        <Rows>
          <Row title="Read answers aloud when I talk">
            <Toggle
              aria-label="Read answers aloud when I talk"
              checked={voice.speak}
              onChange={(speak) => voice.change({ speak })}
            />
          </Row>
          <Row
            title="Voice"
            detail={!voices.length ? "Windows has no voices installed" : undefined}
          >
            <select
              aria-label="Voice"
              className={select}
              value={voice.voice}
              onChange={(e) => voice.change({ voice: e.target.value })}
            >
              <option value="">The one Windows uses</option>
              {voices.map((v) => (
                <option key={v.voiceURI} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
          </Row>
          <Row title="Speed">
            <input
              type="range"
              aria-label="Speed"
              min={0.6}
              max={1.8}
              step={0.1}
              value={voice.rate}
              onChange={(e) => voice.change({ rate: Number(e.target.value) })}
              className="accent-sparkle-primary"
            />
            <Button
              variant="secondary"
              disabled={!voices.length}
              onClick={() => speak("Hi, I'm NEXUS AI. This is how I sound.")}
            >
              Listen
            </Button>
          </Row>
        </Rows>
      </Section>
    </>
  )
}

interface Action {
  at: number
  title: string
  reason: string
  allowed: boolean
  result?: string
  changes: { setting: string; from: string; to: string }[]
}

export function Activity(): React.ReactElement {
  const tools = useLoad<{ label: string; about: string; changes: boolean }[]>("ai:tools")
  const actions = useLoad<Action[]>("ai:actions")
  return (
    <>
      <Section
        title="What it asked to change"
        about="Everything the AI wanted to change, and what you answered. Changes to settings can be undone in Restore."
      >
        {!actions.data?.length && (
          <p className="text-sm text-sparkle-text-secondary">Nothing so far.</p>
        )}
        <Rows>
          {actions.data?.map((a, i) => (
            <Row
              key={i}
              title={a.title}
              detail={
                <>
                  {new Date(a.at).toLocaleString()}
                  {a.reason && `. Reason: ${a.reason}`}
                  {a.result && <span className="block">{a.result}</span>}
                </>
              }
            >
              <Tag tone={a.allowed ? "good" : ""}>{a.allowed ? "You said yes" : "You said no"}</Tag>
            </Row>
          ))}
        </Rows>
      </Section>
      <Section
        title="What it can do"
        about="Only this. It can't run commands or scripts, open files on its own, or turn off security."
      >
        <Rows>
          {tools.data?.map((t) => (
            <Row key={t.label} title={t.label} detail={t.about}>
              <Tag tone={t.changes ? "warn" : ""}>
                {t.changes ? "Asks you first" : "Only looks"}
              </Tag>
            </Row>
          ))}
        </Rows>
      </Section>
    </>
  )
}

export function AiSettingsPanel(): React.ReactElement {
  const { settings, set, refresh, newChat } = useAi()
  const [custom, setCustom] = useState(settings?.custom ?? "")
  if (!settings) return <></>
  return (
    <Section title="Settings">
      <Rows>
        <Row
          title="NEXUS AI"
          detail="Off means that nothing is sent to any AI. The rest of NEXUS X works without it."
        >
          <Toggle aria-label="NEXUS AI" checked={settings.on} onChange={(on) => set({ on })} />
        </Row>
        <Row
          title="Let it look at my PC"
          detail="Hardware, readings, apps, services, crashes and settings, when a question needs them. Your user name and the PC's name are taken out. It's needed for changes too."
        >
          <Toggle
            aria-label="Let it look at my PC"
            checked={settings.mayLook}
            onChange={(mayLook) => set({ mayLook })}
          />
        </Row>
        <Row title="Keep conversations">
          <select
            aria-label="Keep conversations"
            className={select}
            value={settings.keepDays}
            onChange={async (e) => {
              await set({ keepDays: Number(e.target.value) })
              refresh()
            }}
          >
            <option value={0}>Until I delete them</option>
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
          <Clear
            label="Delete all"
            onYes={async () => {
              newChat()
              await act("chats:clear")
              refresh()
            }}
          />
        </Row>
        <div className="py-3 space-y-2">
          <label htmlFor="ai-custom" className="text-sm font-medium block">
            Something it should always keep in mind
          </label>
          <textarea
            id="ai-custom"
            rows={3}
            maxLength={1000}
            placeholder="Explain things like I'm new to PCs."
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            onBlur={() => custom !== settings.custom && set({ custom })}
            className="w-full bg-sparkle-card border border-sparkle-border rounded-lg px-3 py-2 text-sm focus:outline-hidden focus:border-sparkle-primary"
          />
        </div>
      </Rows>
    </Section>
  )
}
