import { useEffect, useState } from "react"
import { AlertTriangle } from "lucide-react"
import { toast } from "react-toastify"
import log from "electron-log/renderer"
import Card from "@/components/ui/Card"
import Toggle from "@/components/ui/Toggle"
import { invoke } from "@/lib/electron"
import { lastSeen, remember } from "@/lib/lastseen"

interface StartupApp {
  id: string
  name: string
  command: string
  enabled: boolean
}

export default function StartupApps() {
  const [apps, setApps] = useState<StartupApp[] | null>(() => lastSeen("startup"))
  const [error, setError] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)

  useEffect(() => {
    invoke({ channel: "startup:list" })
      .then((list: StartupApp[]) => {
        setApps(list.sort((a, b) => a.name.localeCompare(b.name)))
        remember("startup", list)
      })
      .catch((err) => {
        setError(true)
        log.error("Failed to list startup apps:", err)
      })
  }, [])

  const toggle = async ({ id, name, enabled }: StartupApp) => {
    setSaving(id)
    try {
      await invoke({ channel: "startup:set", payload: { id, enabled: !enabled } })
      setApps((prev) => prev && prev.map((a) => (a.id === id ? { ...a, enabled: !enabled } : a)))
      toast.success(`${name} ${enabled ? "won't" : "will"} open when Windows starts`)
    } catch (err) {
      toast.error(`Couldn't change ${name}`)
      log.error(`Failed to change startup app ${name}:`, err)
    } finally {
      setSaving(null)
    }
  }

  if (error) {
    return (
      <p role="alert" className="flex items-center gap-2 text-sm text-red-500">
        <AlertTriangle size={16} /> Couldn&apos;t read the startup apps. See logs in Settings.
      </p>
    )
  }

  return (
    <>
      <p className="text-sm text-sparkle-text-secondary">
        Turn off apps you don&apos;t need as soon as Windows starts. They stay installed, and you
        can turn them back on any time.
      </p>
      <Card className="overflow-hidden divide-y divide-sparkle-border">
        {apps?.map((app) => (
          <div key={app.id} className="flex items-center justify-between gap-4 px-5 py-3">
            <div className="min-w-0">
              <p className="text-sm font-medium text-sparkle-text truncate">{app.name}</p>
              <p className="text-xs text-sparkle-text-secondary truncate" title={app.command}>
                {app.command}
              </p>
            </div>
            <Toggle
              checked={app.enabled}
              onChange={() => toggle(app)}
              disabled={saving !== null}
              aria-label={`Open ${app.name} when Windows starts`}
            />
          </div>
        ))}
        {!apps?.length && (
          <p className="p-8 text-center text-sm text-sparkle-text-secondary">
            {apps ? "No apps open when Windows starts" : "Loading startup apps..."}
          </p>
        )}
      </Card>
    </>
  )
}
