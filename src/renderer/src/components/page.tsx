import { useCallback, useEffect, useState } from "react"
import log from "electron-log/renderer"
import { toast } from "react-toastify"
import RootDiv from "@/components/rootdiv"
import Card from "@/components/ui/Card"
import { invoke } from "@/lib/electron"

/** Electron puts its own words in front of errors from the main process. */
export const reason = (error: any): string =>
  String(error?.message ?? error).replace(
    /^Error invoking remote method '[^']*': (\w*Error: )?/,
    "",
  )

/** Loads something from the main process, and again with reload(). */
export function useLoad<T>(channel: string): {
  data: T | null
  error: string | null
  loading: boolean
  reload: (payload?: any) => Promise<void>
} {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const reload = useCallback(
    async (payload?: any) => {
      setLoading(true)
      try {
        setData(await invoke({ channel, payload }))
        setError(null)
      } catch (err) {
        log.error(`${channel} failed:`, err)
        setError(reason(err))
      } finally {
        setLoading(false)
      }
    },
    [channel],
  )
  useEffect(() => {
    reload()
  }, [reload])
  return { data, error, loading, reload }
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

export function Page({
  title,
  about,
  actions,
  children,
}: {
  title: string
  about: React.ReactNode
  actions?: React.ReactNode
  children: React.ReactNode
}): React.ReactElement {
  return (
    <RootDiv>
      <div className="max-w-[1800px] mx-auto space-y-4 pb-4">
        <Card className="flex items-center justify-between gap-4 p-5">
          <div>
            <h1 className="text-2xl font-bold text-sparkle-text">{title}</h1>
            <p role="status" className="text-sm text-sparkle-text-secondary">
              {about}
            </p>
          </div>
          <div className="flex gap-2 shrink-0">{actions}</div>
        </Card>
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
          <h2 className="font-semibold text-sparkle-text">{title}</h2>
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
    good: "border-green-500/50 text-green-500",
    warn: "border-amber-500/50 text-amber-500",
    bad: "border-red-500/50 text-red-500",
  }
  return (
    <span className={`text-xs px-2 py-0.5 rounded-full border whitespace-nowrap ${tones[tone]}`}>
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
          className={`px-3 py-1.5 rounded-lg text-sm border cursor-pointer ${tab === active ? "bg-sparkle-primary border-sparkle-primary text-sparkle-bg font-medium" : "bg-sparkle-card border-sparkle-border text-sparkle-text-secondary hover:text-sparkle-text"}`}
        >
          {tab}
        </button>
      ))}
    </div>
  )
}
