import { useState } from "react"
import { useNavigate } from "react-router-dom"
import { toast } from "react-toastify"
import { Page, reason, Row, Rows, Section, Tag, useLoad } from "@/components/page"
import Button from "@/components/ui/button"
import Modal from "@/components/ui/modal"
import { invoke } from "@/lib/electron"

interface Job {
  id: string
  title: string
  about: string
  time: string
  changes?: string
}

const jobs: Job[] = [
  {
    id: "check",
    title: "Quick check of Windows' files",
    about: "Has Windows already noticed damage?",
    time: "A few seconds",
  },
  {
    id: "scan",
    title: "Full check of Windows' files",
    about: "Looks through everything for damage.",
    time: "5 to 20 minutes",
  },
  {
    id: "repair",
    title: "Repair Windows' files",
    about: "Downloads good copies of damaged files from Windows Update.",
    time: "10 to 40 minutes",
    changes: "Windows replaces its own damaged files. Your files and apps aren't touched.",
  },
  {
    id: "trim",
    title: "Turn on TRIM and tidy the drive",
    about: "Keeps an SSD fast. Windows normally does this every week.",
    time: "Up to a minute",
    changes: "TRIM is turned on for all drives, and the Windows drive is trimmed now.",
  },
]

const answers = {
  Healthy: "No damage found.",
  Repairable: "Damage found. Run the repair below.",
  NonRepairable: "Damage found that Windows can't repair. You may need to reinstall Windows.",
}

const kinds = {
  bluescreen: { title: "Blue screen", tone: "bad" },
  poweroff: { title: "Turned off without shutting down", tone: "warn" },
  app: { title: "App crash", tone: "" },
} as const

function Repair() {
  const crashes = useLoad<any[]>("repair:crashes")
  const [running, setRunning] = useState<string | null>(null)
  const [results, setResults] = useState<Record<string, string>>({})
  const [confirm, setConfirm] = useState<Job | null>(null)
  const navigate = useNavigate()

  const run = async (job: Job) => {
    setConfirm(null)
    setRunning(job.id)
    try {
      const answer = await invoke({ channel: "repair:run", payload: job.id })
      setResults((old) => ({ ...old, [job.id]: answers[answer] ?? answer }))
    } catch (err) {
      toast.error(reason(err))
    } finally {
      setRunning(null)
    }
  }

  // several crashes of one app are one problem
  const apps = new Map<string, any[]>()
  for (const c of crashes.data ?? []) {
    if (c.kind === "app") apps.set(c.name, [...(apps.get(c.name) ?? []), c])
  }
  const serious = (crashes.data ?? []).filter((c) => c.kind !== "app")

  return (
    <Page
      title="Repair"
      about="Find out what's wrong with Windows and fix it. You're asked before anything changes."
      actions={
        <Button variant="secondary" onClick={() => navigate("/utilities")}>
          More tools
        </Button>
      }
    >
      <Section title="Windows health">
        <Rows>
          {jobs.map((job) => (
            <Row key={job.id} title={job.title} detail={`${job.about} ${job.time}.`}>
              {results[job.id] && (
                <span role="status" className="text-sm text-sparkle-primary max-w-xs text-right">
                  {results[job.id]}
                </span>
              )}
              <Button
                variant={job.changes ? "outline" : "secondary"}
                disabled={!!running}
                onClick={() => (job.changes ? setConfirm(job) : run(job))}
              >
                {running === job.id ? "Running..." : "Start"}
              </Button>
            </Row>
          ))}
        </Rows>
      </Section>
      <Section
        title="Crashes in the last 30 days"
        about={
          crashes.error ??
          (crashes.data
            ? crashes.data.length
              ? "The code after an app's name is the part that crashed. The same one each time is a good clue."
              : "None. Nice."
            : "Reading Windows' logs...")
        }
      >
        {crashes.data && crashes.data.length > 0 && (
          <Rows>
            {serious.map((c, i) => (
              <Row
                key={i}
                title={kinds[c.kind].title}
                detail={[new Date(c.at).toLocaleString(), c.detail].filter(Boolean).join(", ")}
              >
                <Tag tone={kinds[c.kind].tone}>{c.kind === "bluescreen" ? "Serious" : "Check"}</Tag>
              </Row>
            ))}
            {[...apps].map(([name, list]) => (
              <Row
                key={name}
                title={name}
                detail={`Last ${new Date(list[0].at).toLocaleString()}, ${list[0].detail}`}
              >
                <Tag tone={list.length > 2 ? "warn" : ""}>
                  {list.length} {list.length === 1 ? "crash" : "crashes"}
                </Tag>
              </Row>
            ))}
          </Rows>
        )}
      </Section>
      <Modal open={!!confirm} onClose={() => setConfirm(null)}>
        {confirm && (
          <div
            role="dialog"
            aria-label={confirm.title}
            className="bg-sparkle-card p-6 rounded-2xl border border-sparkle-border w-[90vw] max-w-md text-sparkle-text"
          >
            <h2 className="text-lg font-semibold">{confirm.title}?</h2>
            <p className="text-sm text-sparkle-text-secondary my-3">
              {confirm.changes} It takes {confirm.time.toLowerCase()}, and shouldn&apos;t be
              interrupted.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button onClick={() => run(confirm)}>Start</Button>
            </div>
          </div>
        )}
      </Modal>
    </Page>
  )
}

export default Repair
