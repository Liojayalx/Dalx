import { useEffect, useState } from "react"
import { AlertTriangle, ArrowDown, Search } from "lucide-react"
import { useLocation } from "react-router-dom"
import { toast } from "react-toastify"
import log from "electron-log/renderer"
import RootDiv from "@/components/rootdiv"
import StartupApps from "@/components/startupapps"
import Button from "@/components/ui/button"
import Card from "@/components/ui/Card"
import Modal from "@/components/ui/modal"
import { LargeInput } from "@/components/ui/input"
import { invoke } from "@/lib/electron"

interface AppProcess {
  id: string
  name: string
  count: number
  cpu: number
  memory: number
  system: boolean
}

type SortKey = "name" | "cpu" | "memory"

const REFRESH_MS = 3000

const columns: { key: SortKey; label: string }[] = [
  { key: "name", label: "Name" },
  { key: "cpu", label: "CPU" },
  { key: "memory", label: "Memory" },
]

const formatMemory = (bytes: number) => {
  const mb = bytes / 1024 / 1024
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(0)} MB`
}

// only for this run of the app: yesterday's list would be wrong
let lastList: AppProcess[] | null = null

function RunningApps() {
  const [processes, setProcesses] = useState<AppProcess[] | null>(lastList)
  const [error, setError] = useState(false)
  const [search, setSearch] = useState("")
  const [sortKey, setSortKey] = useState<SortKey>("memory")
  const [selected, setSelected] = useState<AppProcess | null>(null)
  const [modalOpen, setModalOpen] = useState(false)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let active = true

    const refresh = async () => {
      if (!document.hidden) {
        try {
          const list = await invoke({ channel: "processes:list" })
          if (!active) return
          setProcesses(list)
          lastList = list
          setError(false)
        } catch (err) {
          if (!active) return
          setError(true)
          log.error("Failed to list processes:", err)
        }
      }
      timer = setTimeout(refresh, REFRESH_MS)
    }

    refresh()
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  const endTask = async (app: AppProcess) => {
    setModalOpen(false)
    try {
      await invoke({ channel: "processes:end", payload: app.id })
      setProcesses((prev) => prev && prev.filter((p) => p.id !== app.id))
      toast.success(`Ended ${app.name}`)
    } catch (err) {
      toast.error(`Couldn't end ${app.name}`)
      log.error(`Failed to end ${app.name}:`, err)
    }
  }

  const visible = (processes ?? [])
    .filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => (sortKey === "name" ? a.name.localeCompare(b.name) : b[sortKey] - a[sortKey]))

  return (
    <>
      <Modal open={modalOpen} onClose={() => setModalOpen(false)}>
        <div className="bg-sparkle-card border border-sparkle-border rounded-2xl p-6 shadow-xl max-w-lg w-full mx-4">
          <h3 className="text-xl font-semibold text-sparkle-text mb-3">End {selected?.name}?</h3>
          <p className="text-sparkle-text-secondary text-sm mb-6">
            {selected && selected.count > 1
              ? `This closes all ${selected.count} of its processes. `
              : ""}
            Anything you haven&apos;t saved in it will be lost.
          </p>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => selected && endTask(selected)}>
              End task
            </Button>
          </div>
        </div>
      </Modal>
      <div className="space-y-4">
        <LargeInput
          icon={Search}
          placeholder="Search processes..."
          aria-label="Search processes"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {error && (
          <p role="alert" className="flex items-center gap-2 text-sm text-red-500">
            <AlertTriangle size={16} /> Couldn&apos;t read the running processes. Trying again...
          </p>
        )}
        <Card className="overflow-hidden">
          <table className="w-full table-fixed text-sm text-sparkle-text">
            <thead>
              <tr className="border-b border-sparkle-border text-sparkle-text-secondary">
                {columns.map(({ key, label }) => (
                  <th
                    key={key}
                    aria-sort={
                      sortKey !== key ? "none" : key === "name" ? "ascending" : "descending"
                    }
                    className={`px-5 py-3 font-medium ${key === "name" ? "text-left" : "w-28 text-right"}`}
                  >
                    <button
                      className="inline-flex items-center gap-1 hover:text-sparkle-text"
                      onClick={() => setSortKey(key)}
                    >
                      {label}
                      <ArrowDown size={14} className={sortKey === key ? "" : "invisible"} />
                    </button>
                  </th>
                ))}
                <th className="w-32">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => (
                <tr key={p.id} className="h-12 border-b border-sparkle-border last:border-0">
                  <td className="px-5 truncate" title={p.id}>
                    {p.name}
                    {p.count > 1 && (
                      <span className="text-sparkle-text-secondary"> ({p.count})</span>
                    )}
                  </td>
                  <td className="px-5 text-right tabular-nums">{p.cpu.toFixed(1)}%</td>
                  <td className="px-5 text-right tabular-nums">{formatMemory(p.memory)}</td>
                  <td className="px-5">
                    {p.system ? (
                      <span
                        className="block text-right text-xs text-sparkle-text-secondary"
                        title="Needed by Windows or NEXUS X, so it can't be ended here"
                      >
                        Protected
                      </span>
                    ) : (
                      <Button
                        variant="secondary"
                        className="ml-auto whitespace-nowrap"
                        aria-label={`End ${p.name}`}
                        onClick={() => {
                          setSelected(p)
                          setModalOpen(true)
                        }}
                      >
                        End task
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length === 0 && !error && (
            <p className="p-8 text-center text-sparkle-text-secondary">
              {processes ? "No processes match your search" : "Loading processes..."}
            </p>
          )}
        </Card>
      </div>
    </>
  )
}

const views = { running: "Running apps", startup: "Startup apps" }

function Processes() {
  const [view, setView] = useState<keyof typeof views>(useLocation().state?.view ?? "running")

  return (
    <RootDiv>
      <div className="max-w-[1800px] mx-auto space-y-4">
        <div className="flex gap-2">
          {Object.entries(views).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={view === id}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 active:scale-95 border ${
                view === id
                  ? "bg-sparkle-primary text-white border-sparkle-border"
                  : "bg-sparkle-card/50 text-sparkle-text-secondary hover:bg-sparkle-border border-sparkle-border-secondary"
              }`}
              onClick={() => setView(id as keyof typeof views)}
            >
              {label}
            </button>
          ))}
        </div>
        {view === "running" ? <RunningApps /> : <StartupApps />}
      </div>
    </RootDiv>
  )
}

export default Processes
