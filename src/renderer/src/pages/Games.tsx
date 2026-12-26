import { useEffect, useState } from "react"
import { toast } from "react-toastify"
import { Trash2 } from "lucide-react"
import { Page, reason, Row, Rows, Section, Tag, useLoad } from "@/components/page"
import Button from "@/components/ui/button"
import Toggle from "@/components/ui/Toggle"
import { invoke } from "@/lib/electron"

const fps = (n: number | null) => (n == null ? "--" : n.toFixed(n < 100 ? 1 : 0))
const percent = (n: number | null) => (n == null ? "--" : `${Math.round(n)}%`)

function FrameChart({ values, typical }: { values: number[]; typical: number }) {
  const top = Math.max(typical * 3, ...values)
  const points = values
    .map((v, i) => `${(i / Math.max(1, values.length - 1)) * 100},${40 - (v / top) * 38}`)
    .join(" ")
  return (
    <svg
      viewBox="0 0 100 40"
      preserveAspectRatio="none"
      role="img"
      aria-label={`Frame times, worst ${Math.max(...values).toFixed(0)} ms`}
      className="w-full h-16 bg-sparkle-bg rounded-sm"
    >
      <polyline
        points={points}
        fill="none"
        stroke="var(--color-sparkle-primary)"
        strokeWidth="1"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

function Difference({ label, result }: { label: string; result: any }) {
  if (!result) return null
  const change = `${result.change >= 0 ? "+" : ""}${result.change.toFixed(1)}%`
  if (result.margin == null) {
    return (
      <p>
        {label}: {change} so far. Record at least two runs of each to know if it&apos;s real.
      </p>
    )
  }
  return (
    <p>
      {label}:{" "}
      <span className={result.clear ? (result.change > 0 ? "text-green-500" : "text-red-500") : ""}>
        {result.clear ? change : "no clear difference"}
      </span>{" "}
      ({change} ± {result.margin.toFixed(1)}%)
    </p>
  )
}

function Games() {
  const games = useLoad<any[]>("games:list")
  const results = useLoad<any[]>("benchmark:list")
  const [mode, setMode] = useState<any>(null)
  const [group, setGroup] = useState<"before" | "after">("before")
  const [seconds, setSeconds] = useState(30)
  const [wait, setWait] = useState<number | null>(null)

  useEffect(() => {
    const read = () => !document.hidden && invoke({ channel: "games:mode" }).then(setMode, () => {})
    read()
    const timer = setInterval(read, 3000)
    return () => clearInterval(timer)
  }, [])

  // time to switch back to the game before recording starts
  useEffect(() => {
    if (wait == null || wait < 0) return
    if (wait > 0) {
      const timer = setTimeout(() => setWait(wait - 1), 1000)
      return () => clearTimeout(timer)
    }
    setWait(-1)
    invoke({ channel: "benchmark:record", payload: { group, seconds, app: mode?.exe } })
      .then((run) => {
        toast.success(`${run.app}: ${fps(run.averageFps)} FPS on average`)
        return results.reload()
      })
      .catch((err) => toast.error(reason(err)))
      .finally(() => setWait(null))
    return undefined
  }, [wait])

  let recordLabel = "Record"
  if (wait != null) recordLabel = wait > 0 ? `Go to your game... ${wait}` : "Recording..."

  return (
    <Page
      title="Games"
      about={
        mode?.playing
          ? `Playing ${mode.playing}.`
          : "Measure real FPS and keep the PC free while you play."
      }
    >
      <Section
        title="Game mode"
        about="While a game is open: the High performance power plan (not on battery), and browsers and cloud sync step back. When the game closes, everything goes back. The game itself is never touched, so anti-cheat has nothing to complain about."
        action={
          <Toggle
            aria-label="Game mode"
            checked={!!mode?.on}
            disabled={!mode}
            onChange={async (on) => {
              setMode({ ...mode, on })
              await invoke({ channel: "games:set-mode", payload: on }).catch((err) =>
                toast.error(reason(err)),
              )
            }}
          />
        }
      >
        {mode?.on && (
          <p className="text-sm text-sparkle-text-secondary">
            {mode.playing
              ? `Active for ${mode.playing}. ${mode.lowered} background ${mode.lowered === 1 ? "process" : "processes"} slowed down.`
              : mode.running
                ? "Waiting for a game."
                : "Starting..."}
          </p>
        )}
      </Section>

      <Section
        title="FPS test"
        about="Uses Intel's PresentMon, which reads frame times from Windows and doesn't touch the game. Record two or three runs of the same scene, change something, then record the same number again."
      >
        <div className="flex flex-wrap items-center gap-3 text-sm text-sparkle-text">
          <select
            aria-label="Before or after"
            value={group}
            onChange={(e) => setGroup(e.target.value as "before" | "after")}
            className="bg-sparkle-bg border border-sparkle-border rounded-lg px-3 py-1.5"
          >
            <option value="before">Before my changes</option>
            <option value="after">After my changes</option>
          </select>
          <select
            aria-label="Length"
            value={seconds}
            onChange={(e) => setSeconds(Number(e.target.value))}
            className="bg-sparkle-bg border border-sparkle-border rounded-lg px-3 py-1.5"
          >
            <option value={30}>30 seconds</option>
            <option value={60}>1 minute</option>
            <option value={120}>2 minutes</option>
          </select>
          <Button disabled={wait != null} onClick={() => setWait(5)}>
            {recordLabel}
          </Button>
        </div>
        {results.error && <p className="text-sm text-red-500 mt-3">{results.error}</p>}
        {results.data?.map((r) => (
          <div key={r.app} className="mt-5">
            <div className="flex items-center justify-between">
              <h3 className="font-medium text-sparkle-text">{r.app}</h3>
              <Button
                variant=""
                aria-label={`Delete results for ${r.app}`}
                className="text-sparkle-text-secondary hover:text-red-500"
                onClick={async () => {
                  await invoke({ channel: "benchmark:delete", payload: r.app })
                  results.reload()
                }}
              >
                <Trash2 size={16} />
              </Button>
            </div>
            <div className="text-sm text-sparkle-text-secondary mb-2">
              <Difference label="Average FPS" result={r.average} />
              <Difference label="1% low" result={r.low1} />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left tabular-nums">
                <thead className="text-xs text-sparkle-text-secondary">
                  <tr>
                    {[
                      "Run",
                      "Average",
                      "1% low",
                      "0.1% low",
                      "Stutters",
                      "Limit",
                      "To screen",
                      "CPU",
                      "GPU",
                      "Memory",
                      "GPU temp",
                      "Frame times",
                    ].map((h) => (
                      <th key={h} className="font-normal py-1 pr-3 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-sparkle-text">
                  {r.runs.map((run) => (
                    <tr key={run.id} className="border-t border-sparkle-border">
                      <td className="py-2 pr-3">
                        <Tag tone={run.group === "after" ? "good" : ""}>{run.group}</Tag>
                      </td>
                      <td className="pr-3 font-semibold">{fps(run.averageFps)}</td>
                      <td className="pr-3">{fps(run.low1)}</td>
                      <td className="pr-3">{fps(run.low01)}</td>
                      <td className="pr-3">{run.stutters}</td>
                      <td className="pr-3">{run.limit ?? "--"}</td>
                      <td className="pr-3 whitespace-nowrap">
                        {run.displayLatency == null ? "--" : `${run.displayLatency.toFixed(1)} ms`}
                      </td>
                      <td className="pr-3">{percent(run.cpu)}</td>
                      <td className="pr-3">{percent(run.gpu)}</td>
                      <td className="pr-3">{percent(run.memory)}</td>
                      <td className="pr-3">
                        {run.temperature == null ? "--" : `${Math.round(run.temperature)}°C`}
                      </td>
                      <td className="w-1/4 min-w-40 py-1">
                        <FrameChart values={run.chart} typical={run.frameTime} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
        {results.data && results.data.length > 0 && (
          <p className="text-xs text-sparkle-text-secondary mt-3">
            &quot;To screen&quot; is the time from a finished frame until you see it. It isn&apos;t
            your mouse delay or your ping. &quot;Limit&quot; is the part holding FPS back.
          </p>
        )}
      </Section>

      <Section
        title="Installed games"
        about={
          games.error ??
          (games.data
            ? games.data.length
              ? `Found ${games.data.length}. Game mode watches these.`
              : "No games found from Steam, Epic, Xbox, Roblox, GOG, Battle.net, EA, Riot or Ubisoft."
            : "Looking for games...")
        }
      >
        {games.data && games.data.length > 0 && (
          <Rows>
            {games.data.map((g) => (
              <Row key={g.folder} title={g.name} detail={g.folder}>
                <Tag>{g.store}</Tag>
              </Row>
            ))}
          </Rows>
        )}
      </Section>
    </Page>
  )
}

export default Games
