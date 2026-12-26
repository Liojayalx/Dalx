import { useState } from "react"
import { Page, Section } from "@/components/page"
import Card from "@/components/ui/Card"
import { gigabytes, KEEP_MS, share, speed, useTelemetry } from "@/lib/telemetry"

type Reading = Record<string, any>

// far enough apart to tell them apart when colour blind; each one also has its name in the legend
const lines = [
  { name: "CPU", color: "#22b8ff", of: (r: Reading) => r.cpuLoad },
  { name: "Graphics", color: "#f0a03c", of: (r: Reading) => r.gpuLoad },
  { name: "Memory", color: "#a47bff", of: (r: Reading) => share(r.memoryUsed, r.memoryTotal) },
]

const WIDTH = 1000
const HEIGHT = 260
const at = (value: number, max: number) => HEIGHT - (value / max) * HEIGHT

/** Splits a line where there are no readings, instead of drawing across the gap. */
function paths(points: { x: number; y: number | null }[]): string {
  let last: number | null = null
  return points
    .map(({ x, y }) => {
      if (y == null) {
        last = null
        return ""
      }
      const start = last == null || x - last > WIDTH / 30
      last = x
      return `${start ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`
    })
    .join("")
}

function Telemetry() {
  const { now, samples } = useTelemetry()
  const [pointed, setPointed] = useState<number | null>(null)
  const [hidden, setHidden] = useState<string[]>([])
  const end = samples.at(-1)?.at ?? 0
  const x = (time: number) => WIDTH - ((end - time) / KEEP_MS) * WIDTH

  const nearest =
    pointed == null
      ? null
      : samples.reduce(
          (best, s) =>
            !best || Math.abs(x(s.at) - pointed) < Math.abs(x(best.at) - pointed) ? s : best,
          null as (typeof samples)[0] | null,
        )

  const cards = [
    {
      title: "CPU",
      value: now?.cpuLoad,
      detail: now?.cpuMhz && `${(now.cpuMhz / 1000).toFixed(2)} GHz`,
      line: 0,
    },
    {
      title: "Graphics",
      value: now?.gpuLoad,
      detail: [
        now?.gpuTemperature != null && `${now.gpuTemperature}°C`,
        now?.gpuFanRpm != null && `${now.gpuFanRpm} RPM`,
      ]
        .filter(Boolean)
        .join(", "),
      line: 1,
    },
    {
      title: "Memory",
      value: share(now?.memoryUsed, now?.memoryTotal),
      detail: `${gigabytes(now?.memoryUsed)} of ${gigabytes(now?.memoryTotal)}`,
      line: 2,
    },
  ]

  return (
    <Page>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <Card key={c.title} className="p-4">
            <p className="text-[13px] text-sparkle-text-secondary">{c.title}</p>
            <p className="font-display text-3xl font-bold tabular-nums">
              {c.value == null ? "--" : `${Math.round(c.value)}%`}
            </p>
            <p className="text-xs text-sparkle-text-secondary min-h-4">{c.detail}</p>
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              preserveAspectRatio="none"
              className="w-full h-9 mt-2"
              aria-hidden
            >
              <path
                d={paths(
                  samples.map((s) => {
                    const value = lines[c.line].of(s.reading)
                    return { x: x(s.at), y: value == null ? null : at(value, 100) }
                  }),
                )}
                fill="none"
                stroke={lines[c.line].color}
                strokeWidth="1.5"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </Card>
        ))}
        <Card className="p-4 flex flex-col justify-between">
          <div>
            <p className="text-[13px] text-sparkle-text-secondary">Download</p>
            <p className="font-display text-2xl font-bold tabular-nums">{speed(now?.download)}</p>
          </div>
          <div>
            <p className="text-[13px] text-sparkle-text-secondary">Upload</p>
            <p className="font-display text-2xl font-bold tabular-nums">{speed(now?.upload)}</p>
          </div>
        </Card>
      </div>

      <Section
        title="Last 5 minutes"
        about={
          nearest
            ? `${new Date(nearest.at).toLocaleTimeString()}: ${lines
                .map((l) => {
                  const value = l.of(nearest.reading)
                  return `${l.name} ${value == null ? "--" : `${Math.round(value)}%`}`
                })
                .join(", ")}`
            : "Point at the chart to read a moment. It only records while this page or the dashboard is open."
        }
        action={
          <div className="flex gap-2">
            {lines.map((l) => (
              <button
                key={l.name}
                aria-pressed={!hidden.includes(l.name)}
                onClick={() =>
                  setHidden(
                    hidden.includes(l.name)
                      ? hidden.filter((n) => n !== l.name)
                      : [...hidden, l.name],
                  )
                }
                className={`flex items-center gap-2 text-xs px-2 py-1 rounded-md border border-sparkle-border cursor-pointer ${hidden.includes(l.name) ? "opacity-40" : ""}`}
              >
                <span className="w-3 h-0.5 rounded-full" style={{ background: l.color }} />
                {l.name}
              </button>
            ))}
          </div>
        }
      >
        <div className="flex gap-3">
          <div className="flex flex-col justify-between text-[11px] text-sparkle-text-secondary text-right tabular-nums">
            {[100, 75, 50, 25, 0].map((n) => (
              <span key={n}>{n}%</span>
            ))}
          </div>
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            preserveAspectRatio="none"
            role="img"
            aria-label="CPU, graphics and memory use over the last 5 minutes"
            className="w-full h-72"
            onMouseMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect()
              setPointed(((e.clientX - box.left) / box.width) * WIDTH)
            }}
            onMouseLeave={() => setPointed(null)}
          >
            {[0, 25, 50, 75, 100].map((n) => (
              <line
                key={n}
                x1="0"
                x2={WIDTH}
                y1={at(n, 100)}
                y2={at(n, 100)}
                stroke="var(--color-sparkle-border)"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {nearest && (
              <line
                x1={x(nearest.at)}
                x2={x(nearest.at)}
                y1="0"
                y2={HEIGHT}
                stroke="var(--color-sparkle-text-secondary)"
                strokeDasharray="3 3"
                vectorEffect="non-scaling-stroke"
              />
            )}
            {lines
              .filter((l) => !hidden.includes(l.name))
              .map((l) => (
                <path
                  key={l.name}
                  d={paths(
                    samples.map((s) => {
                      const value = l.of(s.reading)
                      return { x: x(s.at), y: value == null ? null : at(value, 100) }
                    }),
                  )}
                  fill="none"
                  stroke={l.color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
          </svg>
        </div>
        <div className="flex justify-between pl-10 pt-1 text-[11px] text-sparkle-text-secondary">
          <span>5 minutes ago</span>
          <span>now</span>
        </div>
      </Section>
    </Page>
  )
}

export default Telemetry
