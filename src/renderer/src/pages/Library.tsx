import { useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import { ChevronDown, Download, Upload } from "lucide-react"
import { Page, Search, Tabs, Tag } from "@/components/page"
import Button from "@/components/ui/button"
import Card from "@/components/ui/Card"
import Toggle from "@/components/ui/Toggle"
import { type Op, type Source, useLibrary } from "@/lib/library"

const verdicts = {
  proven: { label: "Does what it says", tone: "good" },
  situational: { label: "Depends on your PC", tone: "warn" },
  preference: { label: "Personal taste", tone: "" },
} as const

const afters = {
  explorer: "Shows after File Explorer restarts",
  signout: "Shows after you sign out",
  restart: "Needs a restart",
}

const setting = (op: Op): string => {
  if (op.type === "registry") return `${op.path}\\${op.name} = ${op.value}`
  if (op.type === "service") return `Service ${op.name} = ${op.value}`
  if (op.type === "task") return `Scheduled task ${op.name} = off`
  return `Power plan ${op.value}`
}

function Sources({ sources, projects }: { sources: Source[]; projects: number }) {
  if (!sources.length) return null
  return (
    <p>
      <span className="text-sparkle-text">Found in the code of</span>{" "}
      {sources.map((s, i) => (
        <span key={s.repo}>
          {i > 0 && ", "}
          <a
            href={`https://github.com/${s.repo}/blob/HEAD/${encodeURI(s.file)}`}
            target="_blank"
            rel="noreferrer"
            className="text-sparkle-primary hover:underline"
          >
            {s.repo}
          </a>
        </span>
      ))}
      {projects > sources.length && ` and ${projects - sources.length} more`}
    </p>
  )
}

const OFF_LIMITS = "Not worth it"

function Library() {
  const { data, tweaks, error, busy, change } = useLibrary()
  const [tab, setTab] = useState("All")
  const [search, setSearch] = useState("")
  const [open, setOpen] = useState<string | null>(useLocation().state?.open ?? null)
  const navigate = useNavigate()

  const importFile = async (file?: File) => {
    if (!file) return
    try {
      const { tweaks: ids } = JSON.parse(await file.text())
      const known = tweaks.filter((t) => ids.includes(t.id)).map((t) => t.id)
      navigate("/optimizer", {
        state: { id: "file", name: file.name, about: "The tweaks from your file.", tweaks: known },
      })
    } catch {
      toast.error("That file isn't a NEXUS X tweak list")
    }
  }

  const exportFile = () => {
    const on = tweaks.filter((t) => t.on).map((t) => t.id)
    const link = document.createElement("a")
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify({ tweaks: on }, null, 2)], { type: "application/json" }),
    )
    link.download = "nexus-x-tweaks.json"
    link.click()
    URL.revokeObjectURL(link.href)
  }

  const words = search.toLowerCase()
  const found = (text: string) => text.toLowerCase().includes(words)
  const shown = tweaks.filter(
    (t) =>
      (tab === "All" || t.category === tab || (tab === "On" && t.on)) && found(t.title + t.does),
  )
  const rejected = (data?.rejected ?? []).filter((r) => found(r.title + r.why))

  const checking = !tweaks.length || tweaks.some((t) => t.on === null)
  let about = "Loading..."
  if (error) about = `That didn't work: ${error}`
  else if (data) {
    about = checking
      ? `${tweaks.length} tweaks for this PC. Checking which ones are on...`
      : `${tweaks.length} tweaks for this PC, ${tweaks.filter((t) => t.on).length} on.`
  }

  return (
    <Page
      about={about}
      actions={
        <>
          <Button variant="secondary" className="gap-2" onClick={exportFile} disabled={checking}>
            <Download size={16} /> Export
          </Button>
          <label className="metal-button inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-lg border border-sparkle-secondary text-sparkle-text cursor-pointer focus-within:border-sparkle-primary">
            <Upload size={16} /> Import
            <input
              type="file"
              accept=".json"
              className="sr-only"
              onChange={(e) => {
                importFile(e.target.files?.[0])
                e.target.value = ""
              }}
            />
          </label>
        </>
      }
    >
      {data && (
        <>
          <Search value={search} onChange={setSearch} label="Search the library" />
          <Tabs
            tabs={["All", "On", ...new Set(tweaks.map((t) => t.category)), OFF_LIMITS]}
            active={tab}
            onChange={setTab}
          />
        </>
      )}

      {data && tab !== OFF_LIMITS && (
        <Card className="divide-y divide-sparkle-border hover:border-sparkle-border">
          {shown.map((t) => (
            <div key={t.id} className="px-5 py-3">
              <div className="flex items-center gap-4">
                <button
                  aria-expanded={open === t.id}
                  onClick={() => setOpen(open === t.id ? null : t.id)}
                  className="flex-1 min-w-0 text-left cursor-pointer flex items-center gap-3"
                >
                  <ChevronDown
                    size={16}
                    className={`shrink-0 text-sparkle-text-secondary transition-transform ${open === t.id ? "" : "-rotate-90"}`}
                  />
                  <span className="min-w-0">
                    <span className="block text-sm font-medium text-sparkle-text">{t.title}</span>
                    <span className="block text-xs text-sparkle-text-secondary">{t.does}</span>
                  </span>
                </button>
                {t.risk === "medium" && <Tag tone="warn">Read first</Tag>}
                <Tag tone={verdicts[t.verdict].tone}>{verdicts[t.verdict].label}</Tag>
                <Toggle
                  checked={!!t.on}
                  disabled={busy || t.on === null}
                  onChange={(on) => change([t.id], on, t.title)}
                  aria-label={t.title}
                />
              </div>
              {open === t.id && (
                <div className="mt-3 ml-7 space-y-2 text-sm text-sparkle-text-secondary">
                  <p>
                    <span className="text-sparkle-text">Downside:</span> {t.downside}
                  </p>
                  {t.after !== "none" && <p>{afters[t.after]}.</p>}
                  <div className="space-y-1">
                    {t.ops.map((op) => (
                      <code key={setting(op)} className="block text-xs break-all">
                        {setting(op)}
                      </code>
                    ))}
                  </div>
                  <Sources sources={t.sources} projects={t.projects} />
                </div>
              )}
            </div>
          ))}
          {!shown.length && (
            <p className="p-5 text-sm text-sparkle-text-secondary">Nothing found here.</p>
          )}
        </Card>
      )}

      {data && (tab === OFF_LIMITS || (search && rejected.length > 0)) && (
        <Card className="p-5 hover:border-sparkle-border">
          <h2 className="font-semibold text-sparkle-text">Popular tweaks NEXUS X won&apos;t do</h2>
          <p className="text-sm text-sparkle-text-secondary mb-2">
            Other optimizers have code for these. They don&apos;t help, or they cost too much.
          </p>
          <div className="divide-y divide-sparkle-border">
            {rejected.map((r) => (
              <div key={r.title} className="py-3 text-sm text-sparkle-text-secondary space-y-1">
                <div className="flex items-center gap-3">
                  <h3 className="font-medium text-sparkle-text">{r.title}</h3>
                  <Tag tone={["unsafe", "harmful"].includes(r.verdict) ? "bad" : "warn"}>
                    {r.verdict}
                  </Tag>
                </div>
                <p>{r.why}</p>
                <div className="text-xs">
                  <Sources sources={r.sources} projects={r.projects} />
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </Page>
  )
}

export default Library
