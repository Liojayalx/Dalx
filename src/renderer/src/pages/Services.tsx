import { useState } from "react"
import { toast } from "react-toastify"
import { Page, reason, report, Row, Search, Tabs, Tag, useLoad } from "@/components/page"
import Card from "@/components/ui/Card"
import Toggle from "@/components/ui/Toggle"
import { invoke } from "@/lib/electron"

const modes = {
  auto: "Starts with Windows",
  "delayed-auto": "Starts a bit later",
  demand: "Starts when needed",
  disabled: "Never starts",
}

function Services() {
  const services = useLoad<any[]>("services:list")
  const tasks = useLoad<any[]>("tasks:list")
  const [tab, setTab] = useState("From other companies")
  const [search, setSearch] = useState("")
  const [busy, setBusy] = useState(false)
  const showTasks = tab === "Scheduled tasks"

  const change = async (channel: string, payload: any, list: typeof services) => {
    setBusy(true)
    try {
      report(await invoke({ channel, payload }), "changed")
    } catch (err) {
      toast.error(reason(err))
    }
    await list.reload()
    setBusy(false)
  }

  const found = (text: string) => text.toLowerCase().includes(search.toLowerCase())
  const shown = (services.data ?? []).filter(
    (s) =>
      (tab === "All" || (tab === "Running" ? s.running : !s.microsoft)) &&
      found(s.title + s.name + s.about),
  )
  const list = showTasks ? tasks : services

  return (
    <Page
      title="Services"
      about={
        list.error ??
        (list.data
          ? "Programs that run without a window. Idle ones use almost nothing, so only change what you recognize."
          : "Reading the list...")
      }
    >
      <Search value={search} onChange={setSearch} label="Search services and tasks" />
      <Tabs
        tabs={["From other companies", "Running", "All", "Scheduled tasks"]}
        active={tab}
        onChange={setTab}
      />
      {list.data && (
        <Card className="px-5 divide-y divide-sparkle-border hover:border-sparkle-border">
          {!showTasks &&
            shown.map((s) => (
              <Row
                key={s.name}
                title={s.title}
                detail={
                  <>
                    {s.about || s.name}
                    {s.neededBy.length > 0 && (
                      <span className="block text-amber-500">
                        Needed by {s.neededBy.slice(0, 4).join(", ")}
                        {s.neededBy.length > 4 && ` and ${s.neededBy.length - 4} more`}
                      </span>
                    )}
                  </>
                }
              >
                {s.running && <Tag tone="good">Running</Tag>}
                {s.locked ? (
                  <Tag>Windows needs it</Tag>
                ) : (
                  <select
                    aria-label={`When ${s.title} starts`}
                    value={s.start}
                    disabled={busy}
                    onChange={(e) =>
                      change("services:set", { name: s.name, start: e.target.value }, services)
                    }
                    className="bg-sparkle-bg border border-sparkle-border rounded-lg px-2 py-1.5 text-sm text-sparkle-text"
                  >
                    {Object.entries(modes).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                )}
              </Row>
            ))}
          {showTasks &&
            (tasks.data ?? [])
              .filter((t) => found(t.title + t.runs))
              .map((t) => (
                <Row
                  key={t.name}
                  title={t.title}
                  detail={`${t.runs || "Unknown program"}${t.last ? `, last ran ${t.last}` : ""}`}
                >
                  <Toggle
                    aria-label={t.title}
                    checked={t.enabled}
                    disabled={busy}
                    onChange={(enabled) => change("tasks:set", { name: t.name, enabled }, tasks)}
                  />
                </Row>
              ))}
          {(showTasks ? !tasks.data?.length : !shown.length) && (
            <p className="py-5 text-sm text-sparkle-text-secondary">Nothing here.</p>
          )}
        </Card>
      )}
      <p className="text-xs text-sparkle-text-secondary">
        Changes to services count from the next restart. You can undo them in History.
      </p>
    </Page>
  )
}

export default Services
