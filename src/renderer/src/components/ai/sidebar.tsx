import { useState } from "react"
import { Download, MessageSquarePlus, Pencil, Trash2 } from "lucide-react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import { reason, Search } from "@/components/page"
import Button from "@/components/ui/button"
import { invoke } from "@/lib/electron"
import { gigabytes, share, useTelemetry } from "@/lib/telemetry"
import useAi from "@/store/ai"
import modes from "../../../../modes.json"

export function Conversations(): React.ReactElement {
  const { chats, search, findChats, chat, open, newChat, waiting, refresh } = useAi()
  const [editing, setEditing] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const change = async (channel: string, payload: any): Promise<void> => {
    try {
      await invoke({ channel, payload })
      if (channel === "chats:remove" && payload === chat?.id) newChat()
      await refresh()
    } catch (err) {
      toast.error(reason(err))
    }
  }
  const small = "p-1 cursor-pointer text-sparkle-text-secondary hover:text-sparkle-primary"
  return (
    <aside className="hidden lg:flex w-56 shrink-0 flex-col gap-3 min-h-0">
      <Button className="justify-center gap-2" disabled={!!waiting} onClick={newChat}>
        <MessageSquarePlus size={16} /> New chat
      </Button>
      <Search value={search} onChange={findChats} label="Search conversations" />
      <ul className="flex-1 min-h-0 overflow-y-auto no-scrollbar space-y-0.5 text-sm">
        {!chats.length && (
          <li className="text-xs text-sparkle-text-secondary px-2">
            {search
              ? "Nothing found."
              : "Your conversations will show up here. They stay on this PC."}
          </li>
        )}
        {chats.map((c) => (
          <li
            key={c.id}
            className={`group flex items-center rounded-lg pr-1 ${c.id === chat?.id ? "bg-sparkle-primary/20" : "hover:bg-sparkle-accent/60"}`}
          >
            {editing === c.id ? (
              <input
                autoFocus
                aria-label="New name"
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                onBlur={() => setEditing(null)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setEditing(null)
                  if (e.key !== "Enter") return
                  setEditing(null)
                  change("chats:rename", { id: c.id, title })
                }}
                className="flex-1 min-w-0 m-1 px-2 py-1 rounded-md bg-sparkle-bg border border-sparkle-primary outline-hidden"
              />
            ) : (
              <>
                <button
                  className="flex-1 min-w-0 text-left truncate px-2.5 py-2 cursor-pointer"
                  title={c.title}
                  disabled={!!waiting}
                  onClick={() => open(c.id)}
                >
                  {c.title}
                </button>
                <span className="hidden group-hover:flex group-focus-within:flex">
                  <button
                    title="Rename"
                    aria-label={`Rename ${c.title}`}
                    className={small}
                    onClick={() => {
                      setTitle(c.title)
                      setEditing(c.id)
                    }}
                  >
                    <Pencil size={13} />
                  </button>
                  <button
                    title="Save as a file"
                    aria-label={`Save ${c.title} as a file`}
                    className={small}
                    onClick={() => change("chats:export", c.id)}
                  >
                    <Download size={13} />
                  </button>
                  <button
                    title="Delete"
                    aria-label={`Delete ${c.title}`}
                    className={small}
                    disabled={!!waiting}
                    onClick={() => change("chats:remove", c.id)}
                  >
                    <Trash2 size={13} />
                  </button>
                </span>
              </>
            )}
          </li>
        ))}
      </ul>
    </aside>
  )
}

function Meter({ label, value, text }: { label: string; value: number | null; text: string }) {
  return (
    <div>
      <div className="flex justify-between text-xs">
        <span className="text-sparkle-text-secondary">{label}</span>
        <span className="tabular-nums">{text}</span>
      </div>
      <div className="h-1 mt-1 rounded-full bg-sparkle-accent overflow-hidden">
        <div
          className="h-full bg-sparkle-primary transition-[width] duration-700"
          style={{ width: `${value ?? 0}%` }}
        />
      </div>
    </div>
  )
}

const percent = (value?: number | null): string =>
  value == null ? "Unknown" : `${Math.round(value)}%`

export function Overview({ onMode }: { onMode: () => void }): React.ReactElement {
  const { now: t } = useTelemetry()
  const { services, settings, mode } = useAi()
  const navigate = useNavigate()
  const memory = share(t?.memoryUsed, t?.memoryTotal)
  const disk = share(t?.diskUsed, t?.diskTotal)
  const active = modes.find((m) => m.id === mode) ?? modes[0]
  const connected = services.filter((s) => s.connected)
  const one = connected.find((s) => s.id === settings?.provider)
  const panel = "metal-panel rounded-xl border border-sparkle-border bg-sparkle-card p-4 space-y-3"
  const title = "text-[11px] uppercase tracking-wider text-sparkle-text-secondary"
  return (
    <aside className="hidden xl:flex w-60 shrink-0 flex-col gap-3 min-h-0 overflow-y-auto no-scrollbar text-sm">
      <section className={panel}>
        <h2 className={title}>System overview</h2>
        <Meter label="CPU" value={t?.cpuLoad} text={t ? percent(t.cpuLoad) : "Reading"} />
        <Meter label="Graphics" value={t?.gpuLoad} text={t ? percent(t.gpuLoad) : "Reading"} />
        <Meter
          label="Memory"
          value={memory}
          text={t ? `${gigabytes(t.memoryUsed)} of ${gigabytes(t.memoryTotal)}` : "Reading"}
        />
        <Meter label="Windows drive" value={disk} text={t ? percent(disk) : "Reading"} />
        <button
          className="text-xs text-sparkle-primary cursor-pointer hover:underline"
          onClick={() => navigate("/telemetry")}
        >
          All readings
        </button>
      </section>
      <section className={panel}>
        <h2 className={title}>Active mode</h2>
        <div>
          <p className="font-medium">{active.name}</p>
          <p className="text-xs text-sparkle-text-secondary">{active.about}</p>
        </div>
        <Button variant="secondary" onClick={onMode}>
          Change mode
        </Button>
      </section>
      <section className={panel}>
        <h2 className={title}>AI status</h2>
        <ul className="space-y-1.5 text-xs">
          {(one ? [one] : connected).map((s) => (
            <li key={s.id} className="flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-green-500" /> {s.name}
            </li>
          ))}
        </ul>
        <p className="text-xs text-sparkle-text-secondary">
          {settings?.mayLook ? "Can look at your PC" : "Can't see your PC"}
          {settings?.memory ? ", remembers facts" : ""}. Changes always need your yes.
        </p>
      </section>
    </aside>
  )
}
