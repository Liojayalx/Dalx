import { useCallback, useEffect, useRef, useState } from "react"
import log from "electron-log/renderer"
import { toast } from "react-toastify"
import RootDiv from "@/components/rootdiv"
import Card from "@/components/ui/Card"
import { invoke } from "@/lib/electron"
import { lastSeen, remember } from "@/lib/lastseen"

/** Electron puts its own words in front of errors from the main process. */
export const reason = (error: any): string =>
  String(error?.message ?? error).replace(
    /^Error invoking remote method '[^']*': (\w*Error: )?/,
    "",
  )

/** Asks the main process, and keeps the answer for the next time a page opens. */
export async function load(channel: string, payload?: any): Promise<any> {
  const value = await invoke({ channel, payload })
  remember(channel, value)
  return value
}

/** Shows what was there last time, loads it fresh, and again with reload(). */
export function useLoad<T>(channel: string): {
  data: T | null
  error: string | null
  loading: boolean
  reload: (payload?: any) => Promise<void>
  /** shows a value right away; answers still on their way are ignored */
  show: (value: T) => void
} {
  const [data, setData] = useState<T | null>(() => lastSeen<T>(channel))
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const latest = useRef(0)
  const reload = useCallback(
    async (payload?: any) => {
      const request = ++latest.current
      setLoading(true)
      try {
        const value = await load(channel, payload)
        if (request !== latest.current) return
        setData(value)
        setError(null)
      } catch (err) {
        log.error(`${channel} failed:`, err)
        if (request === latest.current) setError(reason(err))
      } finally {
        if (request === latest.current) setLoading(false)
      }
    },
    [channel],
  )
  const show = useCallback((value: T) => {
    latest.current++
    setData(value)
  }, [])
  useEffect(() => {
    reload()
  }, [reload])
  return { data, error, loading, reload, show }
}

/** Says what happened after changing settings. */
export function report(
  { done, failed }: { done: string[]; failed: { title: string; error: string }[] },
  verb: string,
): void {
  if (done.length)
    toast.success(done.length === 1 ? `${done[0]}: ${verb}` : `${done.length} ${verb}`)
  for (const f of failed) toast.error(`${f.title}: ${f.error}`)
  if (!done.length && !failed.length) toast.info("Nothing to change")
}

/** The title comes from lib/sections; `about` says what this page found. */
export function Page({
  about,
  actions,
  children,
}: {
  about?: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}): React.ReactElement {
  return (
    <RootDiv>
      <div className="max-w-[1800px] mx-auto space-y-3 pb-1">
        {(about || actions) && (
          <div className="flex flex-wrap items-center justify-between gap-3 min-h-9">
            <p role="status" className="text-sm text-sparkle-text-secondary">
              {about}
            </p>
            <div className="flex gap-2 shrink-0">{actions}</div>
          </div>
        )}
        {children}
      </div>
    </RootDiv>
  )
}

export function Section({
  title,
  about,
  action,
  children,
}: {
  title: string
  about?: React.ReactNode
  action?: React.ReactNode
  children?: React.ReactNode
}): React.ReactElement {
  return (
    <Card className="p-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display font-semibold tracking-wide text-sparkle-text">{title}</h2>
          {about && <p className="text-sm text-sparkle-text-secondary">{about}</p>}
        </div>
        {action}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </Card>
  )
}

export function Rows({ children }: { children: React.ReactNode }): React.ReactElement {
  return <div className="divide-y divide-sparkle-border">{children}</div>
}

export function Row({
  title,
  detail,
  children,
}: {
  title: React.ReactNode
  detail?: React.ReactNode
  children?: React.ReactNode
}): React.ReactElement {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium text-sparkle-text break-words">{title}</p>
        {detail && <p className="text-xs text-sparkle-text-secondary break-words">{detail}</p>}
      </div>
      {children}
    </div>
  )
}

export function Tag({
  children,
  tone = "",
}: {
  children: React.ReactNode
  tone?: "" | "good" | "warn" | "bad"
}): React.ReactElement {
  const tones = {
    "": "border-sparkle-border-secondary text-sparkle-text-secondary",
    good: "border-green-500/40 bg-green-500/10 text-green-500",
    warn: "border-amber-500/40 bg-amber-500/10 text-amber-500",
    bad: "border-red-500/40 bg-red-500/10 text-red-500",
  }
  return (
    <span
      className={`text-[11px] font-medium px-2 py-0.5 rounded-md border whitespace-nowrap ${tones[tone]}`}
    >
      {children}
    </span>
  )
}

export function Search({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}): React.ReactElement {
  return (
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={label}
      aria-label={label}
      className="w-full bg-sparkle-card border border-sparkle-border rounded-lg px-4 py-2 text-sm text-sparkle-text placeholder:text-sparkle-text-secondary focus:outline-hidden focus:border-sparkle-primary"
    />
  )
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: string[]
  active: string
  onChange: (tab: string) => void
}): React.ReactElement {
  return (
    <div className="flex flex-wrap gap-2">
      {tabs.map((tab) => (
        <button
          key={tab}
          aria-pressed={tab === active}
          onClick={() => onChange(tab)}
          className={`px-3.5 py-1.5 rounded-lg text-[13px] font-medium border cursor-pointer transition-colors focus-visible:border-sparkle-text! ${tab === active ? "tab-active bg-sparkle-primary border-sparkle-primary text-white" : "bg-sparkle-card border-sparkle-border text-sparkle-text-secondary hover:text-sparkle-text"}`}
        >
          {tab}
        </button>
      ))}
    </div>
  )
}
