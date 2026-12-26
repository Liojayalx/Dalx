import { useState, useEffect } from "react"
import RootDiv from "@/components/rootdiv"
import DigitalTwin, { Part } from "@/components/digitaltwin"
import { Download, X, Zap } from "lucide-react"
import { invoke } from "@/lib/electron"
import Button from "@/components/ui/button"
import { useNavigate } from "react-router-dom"
import useSystemStore from "@/store/systemInfo"
import log from "electron-log/renderer"
import Greeting from "@/components/greeting"
import Card from "@/components/ui/Card"
import { toast } from "react-toastify"

const REFRESH_MS = 2000
const GB = 1024 ** 3

const profiles = [
  { name: "Silent", hint: "Power saver", plan: "a1841308-3541-4fab-bc81-f71556f20b4a" },
  { name: "Balanced", hint: "Windows default", plan: "381b4222-f694-41f0-9685-ff5bb260df2e" },
  { name: "Gaming", hint: "High performance", plan: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" },
]

const accents = { blue: "#58caff", red: "#ff5a6e", amber: "#ff9d4f" }

const parts: Record<Part, string> = {
  case: "Case",
  motherboard: "Motherboard",
  storage: "Storage",
  cpu: "CPU",
  ram: "Memory",
  cooler: "CPU cooler",
  gpu: "Graphics card",
  roof: "Case",
  front: "Case",
  glass: "Case",
}

const gigabytes = (bytes?: number | null) => (bytes ? `${(bytes / GB).toFixed(1)} GB` : "Unknown")

const speed = (bytes?: number | null) => {
  if (bytes == null) return "Unknown"
  const mbps = (bytes * 8) / 1e6
  return mbps < 1 ? `${Math.round(mbps * 1000)} Kbps` : `${mbps.toFixed(1)} Mbps`
}

const uptime = (seconds = 0) => {
  const hours = Math.floor(seconds / 3600)
  if (hours >= 24) return `${Math.floor(hours / 24)} d ${hours % 24} h`
  return `${hours} h ${Math.floor((seconds % 3600) / 60)} min`
}

const loadColor = (percent?: number | null) => {
  if (percent == null) return undefined
  if (percent >= 85) return "#ff4059"
  return percent >= 60 ? "#ff913e" : "#3ddc97"
}

function Panel({ title, children }) {
  return (
    <Card className="p-4 flex-1">
      <h2 className="text-xs tracking-widest text-sparkle-text-secondary uppercase">{title}</h2>
      {children}
    </Card>
  )
}

function Line({ label, value }) {
  return (
    <div className="flex justify-between gap-3 border-b border-sparkle-border last:border-0 py-2 text-sm">
      <span className="text-sparkle-text-secondary shrink-0">{label}</span>
      <span className="text-right truncate" title={String(value)}>
        {value}
      </span>
    </div>
  )
}

function Gauge({ percent, label }: { percent?: number | null; label: string }) {
  const value = Math.round(percent ?? 0)
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuenow={percent == null ? undefined : value}
      aria-valuetext={percent == null ? "Unknown" : `${value}%`}
      className="size-36 mx-auto my-4 rounded-full p-2 border-[6px] border-[#64717a] shadow-[0_8px_14px_#0008]"
      style={{
        background: `conic-gradient(var(--color-sparkle-primary) ${value}%, var(--color-sparkle-accent) 0)`,
      }}
    >
      <div className="size-full rounded-full grid place-content-center text-center bg-sparkle-card">
        <span className="text-3xl font-bold text-sparkle-primary tabular-nums">
          {percent == null ? "--" : `${value}%`}
        </span>
        <span className="text-[10px] tracking-widest text-sparkle-text-secondary">{label}</span>
      </div>
    </div>
  )
}

function Bar({ percent }: { percent: number }) {
  return (
    <div className="h-2 my-3 bg-sparkle-bg rounded-xs overflow-hidden">
      <div className="h-full bg-sparkle-primary" style={{ width: `${percent}%` }} />
    </div>
  )
}

function Knob({
  name,
  hint,
  active,
  disabled,
  icon,
  onClick,
}: {
  name: string
  hint: string
  active?: boolean
  disabled?: boolean
  icon?: React.ReactNode
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className="group/knob cursor-pointer disabled:opacity-60 text-center"
    >
      <span
        className={`size-16 mx-auto mb-3 rounded-full grid place-content-center text-[#111] border-[7px] border-[#182128] transition-transform duration-300 group-hover/knob:brightness-110 group-focus-visible/knob:outline-2 outline-offset-4 outline-sparkle-primary ${active ? "rotate-45" : ""}`}
        style={{
          background: "conic-gradient(#bbc5cb, #414b52, #c1c9ce, #424b52, #bbc5cb)",
          boxShadow: `0 0 0 2px ${active ? "var(--color-sparkle-primary)" : "#4d5c66"}, 0 7px 8px #000a`,
        }}
      >
        {icon ?? <span className="block w-1 h-6 -mt-3 rounded-full bg-[#111]" />}
      </span>
      <span className={`block text-sm font-medium ${active ? "text-sparkle-primary" : ""}`}>
        {name}
      </span>
      <span className="block text-xs text-sparkle-text-secondary">{hint}</span>
    </button>
  )
}

function Home() {
  const systemInfo = useSystemStore((state) => state.systemInfo)
  const setSystemInfo = useSystemStore((state) => state.setSystemInfo)
  const navigate = useNavigate()
  const [activeTweaks, setActiveTweaks] = useState(() => {
    try {
      const cached = localStorage.getItem("sparkle:activeTweaks")
      return cached ? JSON.parse(cached) : []
    } catch {
      return []
    }
  })
  const [telemetry, setTelemetry] = useState<any>(null)
  const [problems, setProblems] = useState<{ id: string; title: string }[] | null>(null)
  const [plan, setPlan] = useState<string | null>(null)
  const [switching, setSwitching] = useState(false)
  const [exploded, setExploded] = useState(true)
  const [showLoad, setShowLoad] = useState(false)
  const [selected, setSelected] = useState<Part | null>(null)
  const [wingetInstalled, setWingetInstalled] = useState(true)
  const [wingetChecking, setWingetChecking] = useState(false)
  const [wingetInstalling, setWingetInstalling] = useState(false)
  const [wingetWarningDismissed, setWingetWarningDismissed] = useState(() => {
    try {
      return localStorage.getItem("sparkle:winget-warning-dismissed") === "true"
    } catch {
      return false
    }
  })

  const fetchActiveTweaks = async () => {
    try {
      const active = await invoke({ channel: "tweak:active" })
      setActiveTweaks(active)
      localStorage.setItem("sparkle:activeTweaks", JSON.stringify(active))
    } catch (err) {
      console.error("Failed to fetch active tweaks:", err)
    }
  }

  useEffect(() => {
    const idleHandle = requestIdleCallback(() => {
      const cached = localStorage.getItem("sparkle:systemInfo")
      if (cached) {
        try {
          const parsed = JSON.parse(cached)
          setSystemInfo(parsed)
        } catch (err) {
          console.warn("Failed to parse systemInfo cache", err)
        }
      }

      invoke({ channel: "get-system-info" })
        .then((info) => {
          setSystemInfo(info)
          localStorage.setItem("sparkle:systemInfo", JSON.stringify(info))
          log.info("Fetched system info")
        })
        .catch((err) => {
          log.error("Error fetching system info:", err)
          console.error("Error fetching system info:", err)
        })
    })

    return () => cancelIdleCallback(idleHandle)
  }, [])

  useEffect(() => {
    const idleHandle = requestIdleCallback(() => {
      fetchActiveTweaks()
    })

    return () => cancelIdleCallback(idleHandle)
  }, [])

  const checkWinget = async () => {
    setWingetChecking(true)
    try {
      const result = await invoke({ channel: "check-winget" })
      if (result.success) {
        setWingetInstalled(result.installed)
      } else {
        console.warn("Failed to check Winget status:", result.error)
        setWingetInstalled(false)
      }
    } catch (error) {
      console.error("Error checking Winget:", error)
      setWingetInstalled(false)
    } finally {
      setWingetChecking(false)
    }
  }

  const installWinget = async () => {
    setWingetInstalling(true)
    try {
      await invoke({ channel: "install-winget" })
      toast.success("Winget installation completed!")
      await checkWinget()
    } catch (error) {
      console.error("Error installing Winget:", error)
      toast.error("Failed to install Winget. Please try again.")
    } finally {
      setWingetInstalling(false)
    }
  }

  const dismissWingetWarning = () => {
    setWingetWarningDismissed(true)
    try {
      localStorage.setItem("sparkle:winget-warning-dismissed", "true")
    } catch (error) {
      console.error("Failed to save winget warning dismissal:", error)
    }
  }

  useEffect(() => {
    const idleHandle = requestIdleCallback(() => {
      checkWinget()
    })

    return () => cancelIdleCallback(idleHandle)
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    let active = true

    const refresh = async () => {
      if (!document.hidden) {
        try {
          const reading = await invoke({ channel: "telemetry:read" })
          if (active) setTelemetry(reading)
        } catch (err) {
          log.error("Failed to read telemetry:", err)
        }
      }
      if (active) timer = setTimeout(refresh, REFRESH_MS)
    }

    refresh()
    invoke({ channel: "checkup:run" })
      .then((checks) => active && setProblems(checks.filter((c) => /bad|warn/.test(c.status))))
      .catch((err) => log.error("PC checkup failed:", err))
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [])

  const setProfile = async (profile: (typeof profiles)[number]) => {
    setSwitching(true)
    const result = await invoke({
      channel: "run-powershell",
      payload: {
        script: `powercfg /setactive ${profile.plan}; exit $LASTEXITCODE`,
        name: `profile-${profile.name}`,
      },
    })
    if (result.success) {
      setPlan(profile.plan)
      toast.success(`${profile.name} profile on (${profile.hint} power plan)`)
    } else {
      toast.error(`This PC doesn't offer the ${profile.hint} power plan`)
    }
    setSwitching(false)
  }

  const chooseAccent = (name: string) => {
    localStorage.setItem("accent", name)
    document.body.dataset.accent = name
  }

  const t = telemetry
  // what was just chosen, or what Windows reports
  const activePlan = plan ?? t?.powerPlan?.toLowerCase() ?? ""
  const memory = t ? (t.memoryUsed / t.memoryTotal) * 100 : null
  const disk = t?.diskTotal ? (t.diskUsed / t.diskTotal) * 100 : null
  const glow = showLoad
    ? {
        cpu: loadColor(t?.cpuLoad),
        cooler: loadColor(t?.cpuLoad),
        gpu: loadColor(t?.gpuLoad),
        ram: loadColor(memory),
        storage: loadColor(disk),
      }
    : {}

  const inspect = (part: Part): string => {
    switch (part) {
      case "cpu":
        return `${systemInfo?.cpu_model || "Unknown model"} / ${systemInfo?.cpu_cores || "?"} cores, ${systemInfo?.cpu_threads || "?"} threads`
      case "gpu":
        return `${systemInfo?.gpu_model || "Unknown model"} / ${systemInfo?.vram || "unknown"} video memory`
      case "ram":
        return `${gigabytes(t?.memoryTotal)} ${systemInfo?.memory_type || ""} / ${gigabytes(t?.memoryUsed)} in use`
      case "storage":
        return `${systemInfo?.disk_model || "Unknown drive"} / ${gigabytes(t?.diskUsed)} of ${gigabytes(t?.diskTotal)} used`
      case "cooler":
        return "Windows doesn't report CPU temperature or fan speed reliably, so they aren't shown"
      case "motherboard":
        return `${systemInfo?.os || "Windows"} ${systemInfo?.os_version || ""} / on for ${uptime(t?.uptimeSeconds)}`
      default:
        return "This is a drawing, not a picture of your real case"
    }
  }

  return (
    <RootDiv>
      <div className="max-w-[1800px] mx-auto ">
        <Card className="flex items-center justify-between gap-4 px-5 py-4 mb-3">
          <div>
            <h1 className="text-2xl font-bold tracking-[5px]">
              NEXUS <span className="text-sparkle-primary">X</span>
            </h1>
            <p className="text-xs tracking-widest text-sparkle-text-secondary">
              TITANIUM SERIES / HARDWARE CONTROL
            </p>
          </div>
          <Greeting />
          <div className="flex items-center gap-3" role="group" aria-label="Accent color">
            {Object.entries(accents).map(([name, color]) => (
              <button
                key={name}
                aria-label={`Use ${name}`}
                title={name}
                onClick={() => chooseAccent(name)}
                className="size-6 rounded-full border-2 border-[#65717a] cursor-pointer hover:scale-110 transition-transform"
                style={{ background: color }}
              />
            ))}
          </div>
        </Card>

        <div className="grid grid-cols-2 lg:grid-cols-[210px_1fr_210px] gap-3">
          <div className="flex flex-col gap-3">
            <Panel title="01 / CPU">
              <Gauge percent={t?.cpuLoad} label="CPU LOAD" />
              <Line
                label="Speed"
                value={t?.cpuMhz ? `${(t.cpuMhz / 1000).toFixed(2)} GHz` : "Unknown"}
              />
              <Line label="Cores" value={systemInfo?.cpu_cores || "Unknown"} />
            </Panel>
            <Panel title="03 / Memory">
              <p className="text-3xl font-bold text-sparkle-primary tabular-nums mt-2">
                {gigabytes(t?.memoryUsed)}
              </p>
              <Bar percent={memory ?? 0} />
              <Line label="Total" value={gigabytes(t?.memoryTotal)} />
              <Line label="Type" value={systemInfo?.memory_type || "Unknown"} />
            </Panel>
          </div>

          <Card className="col-span-2 lg:col-span-1 order-first lg:order-none p-4 flex flex-col min-w-0">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-xs tracking-widest text-sparkle-text-secondary">DIGITAL TWIN</h2>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setExploded(!exploded)}>
                  {exploded ? "Assemble" : "Take apart"}
                </Button>
                <Button
                  variant="secondary"
                  aria-pressed={showLoad}
                  className={showLoad ? "text-sparkle-primary!" : ""}
                  onClick={() => setShowLoad(!showLoad)}
                >
                  Show load
                </Button>
              </div>
            </div>
            <div className="flex-1 grid items-center py-4 overflow-hidden">
              <DigitalTwin
                exploded={exploded}
                selected={selected}
                labels={parts}
                glow={glow}
                onSelect={setSelected}
              />
            </div>
            <p
              role="status"
              className="bg-sparkle-bg border border-sparkle-border rounded-sm px-4 py-3 text-sm text-sparkle-primary"
            >
              {selected
                ? `${parts[selected]}: ${inspect(selected)}`
                : "Click a part to see what's in your PC."}
            </p>
          </Card>

          <div className="flex flex-col gap-3">
            <Panel title="02 / Graphics">
              <Gauge percent={t?.gpuLoad} label="GPU LOAD" />
              <Line label="Memory used" value={gigabytes(t?.gpuMemoryUsed)} />
              {t?.gpuTemperature != null && (
                <Line label="Temperature" value={`${t.gpuTemperature}°C`} />
              )}
              {t?.gpuFanRpm != null && <Line label="Fan" value={`${t.gpuFanRpm} RPM`} />}
            </Panel>
            <Panel title="04 / Storage">
              <p className="text-3xl font-bold text-sparkle-primary tabular-nums mt-2">
                {disk == null ? "--" : `${Math.round(disk)}%`}
              </p>
              <Bar percent={disk ?? 0} />
              <Line label="Used" value={gigabytes(t?.diskUsed)} />
              <Line label="Total" value={gigabytes(t?.diskTotal)} />
            </Panel>
          </div>
        </div>

        <Card className="mt-3 p-5 text-center">
          <h2 className="text-xs tracking-widest text-sparkle-text-secondary">
            PERFORMANCE CONTROL DECK
          </h2>
          <div className="flex justify-around flex-wrap gap-4 mt-5">
            {profiles.map((profile) => (
              <Knob
                key={profile.name}
                name={profile.name}
                hint={profile.hint}
                active={activePlan.includes(profile.plan)}
                disabled={switching}
                onClick={() => setProfile(profile)}
              />
            ))}
            <Knob
              name="Optimize"
              hint="Quick tweaks"
              icon={<Zap size={22} />}
              onClick={() => navigate("/tweaks", { state: { quick: true } })}
            />
          </div>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mt-3">
          <Panel title="05 / Network">
            <div className="mt-2">
              <Line label="Download" value={speed(t?.download)} />
              <Line label="Upload" value={speed(t?.upload)} />
            </div>
          </Panel>
          <Panel title="06 / System">
            <div className="mt-2">
              <Line label="Tweaks on" value={activeTweaks.length} />
              <Line label="On for" value={uptime(t?.uptimeSeconds)} />
            </div>
          </Panel>
          <Panel title="07 / Checkup">
            <p className="text-sm my-3">
              {!problems
                ? "Checking your PC..."
                : problems.length
                  ? problems.map((p) => p.title).join(". ")
                  : "No problems found."}
            </p>
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => navigate("/checkup")}>
                Details
              </Button>
              <Button variant="secondary" onClick={() => navigate("/backup")}>
                Restore points
              </Button>
            </div>
          </Panel>
        </div>
        {!wingetInstalled && !wingetWarningDismissed && (
          <Card className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-4 w-full mt-4 flex gap-4 items-center relative">
            <div className="p-3 bg-amber-500/10 rounded-lg">
              <Download className="text-amber-500" size={24} />
            </div>
            <div className="flex-1">
              <h1 className="font-medium text-sparkle-text">Winget Not Installed</h1>
              <p className="text-sparkle-text-secondary">
                Winget is required to install apps from the Apps page. Click the button to install
                it.
              </p>
            </div>
            <div className="ml-auto flex gap-2 items-center">
              <Button
                variant="outline"
                className="flex items-center gap-2 border-amber-500/20 hover:bg-amber-500/10"
                onClick={installWinget}
                disabled={wingetInstalling || wingetChecking}
              >
                {wingetInstalling ? (
                  <>
                    <div className="animate-spin inline-block w-4 h-4 border-[2px] border-current border-t-transparent rounded-full" />
                    Installing...
                  </>
                ) : wingetChecking ? (
                  <>Checking...</>
                ) : (
                  <>
                    <Download size={18} /> Install Winget
                  </>
                )}
              </Button>
              <button
                onClick={dismissWingetWarning}
                className="p-1 text-sparkle-text-secondary hover:text-sparkle-text transition-colors"
                aria-label="Dismiss warning"
              >
                <X size={16} />
              </button>
            </div>
          </Card>
        )}
      </div>
    </RootDiv>
  )
}

export default Home
