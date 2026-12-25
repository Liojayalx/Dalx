import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { AlertTriangle, CheckCircle2, HelpCircle, RefreshCw, XCircle } from "lucide-react"
import log from "electron-log/renderer"
import RootDiv from "@/components/rootdiv"
import Button from "@/components/ui/button"
import Card from "@/components/ui/Card"
import { invoke } from "@/lib/electron"

interface Check {
  id: string
  status: "bad" | "warn" | "good" | "unknown"
  title: string
  detail: string
}

const icons = {
  bad: <XCircle className="text-red-500" aria-label="Problem" />,
  warn: <AlertTriangle className="text-amber-500" aria-label="Could be better" />,
  good: <CheckCircle2 className="text-green-500" aria-label="Good" />,
  unknown: <HelpCircle className="text-sparkle-text-secondary" aria-label="Unknown" />,
}

// where in the app each problem can be fixed; the rest need new hardware or a restart
const fixes = {
  space: { label: "Open Cleaner", path: "/clean" },
  memory: { label: "See running apps", path: "/processes" },
  startup: { label: "Manage startup apps", path: "/processes", state: { view: "startup" } },
  power: { label: "Change power plan", path: "/utilities" },
}

function Checkup() {
  const [checks, setChecks] = useState<Check[] | null>(null)
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState(false)
  const navigate = useNavigate()

  const run = async () => {
    setChecking(true)
    setError(false)
    try {
      setChecks(await invoke({ channel: "checkup:run" }))
    } catch (err) {
      setError(true)
      log.error("PC checkup failed:", err)
    } finally {
      setChecking(false)
    }
  }

  useEffect(() => {
    run()
  }, [])

  const problems = checks?.filter((c) => c.status === "bad" || c.status === "warn").length ?? 0

  let summary = "Checking your PC..."
  if (error) summary = "The checkup didn't work. See logs in Settings."
  else if (checks && problems === 0) summary = "Nothing here is slowing your PC down."
  else if (checks) summary = `${problems} ${problems === 1 ? "thing" : "things"} worth fixing.`

  return (
    <RootDiv>
      <div className="max-w-[1800px] mx-auto space-y-4">
        <Card className="flex items-center justify-between gap-4 p-5">
          <div>
            <h1 className="text-2xl font-bold text-sparkle-text">PC Checkup</h1>
            <p role="status" className="text-sm text-sparkle-text-secondary">
              {summary}
            </p>
          </div>
          <Button variant="outline" className="gap-2" onClick={run} disabled={checking}>
            <RefreshCw size={16} className={checking ? "animate-spin" : ""} /> Check again
          </Button>
        </Card>
        {checks && (
          <Card className="overflow-hidden divide-y divide-sparkle-border">
            {checks.map((c) => (
              <div key={c.id} className="flex items-center gap-4 px-5 py-4">
                <div className="shrink-0">{icons[c.status]}</div>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-sparkle-text">{c.title}</p>
                  <p className="text-sm text-sparkle-text-secondary">{c.detail}</p>
                </div>
                {(c.status === "bad" || c.status === "warn") && fixes[c.id] && (
                  <Button
                    variant="secondary"
                    className="shrink-0"
                    onClick={() => navigate(fixes[c.id].path, { state: fixes[c.id].state })}
                  >
                    {fixes[c.id].label}
                  </Button>
                )}
              </div>
            ))}
          </Card>
        )}
      </div>
    </RootDiv>
  )
}

export default Checkup
