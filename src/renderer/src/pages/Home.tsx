import { useState, useEffect } from "react"
import RootDiv from "@/components/rootdiv"
import DigitalTwin, { Part } from "@/components/digitaltwin"
import {
  Check,
  CircuitBoard,
  Cpu,
  Download,
  HardDrive,
  MemoryStick,
  Thermometer,
  TriangleAlert,
  Wifi,
  X,
  Zap,
} from "lucide-react"
import chip from "@/assets/chip.webp"
import Ring from "@/components/ring"
import { gigabytes, share, speed, useTelemetry } from "@/lib/telemetry"
import { invoke } from "@/lib/electron"
import Button from "@/components/ui/button"
import { useNavigate } from "react-router-dom"
import useSystemStore from "@/store/systemInfo"
import log from "electron-log/renderer"
import Greeting from "@/components/greeting"
import Card from "@/components/ui/Card"
import { toast } from "react-toastify"

const profiles = [
  { name: "Silent", hint: "Power saver", plan: "a1841308-3541-4fab-bc81-f71556f20b4a" },
  { name: "Balanced", hint: "Windows default", plan: "381b4222-f694-41f0-9685-ff5bb260df2e" },
  { name: "Gaming", hint: "High performance", plan: "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c" },
]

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

function Metric({
  icon: Icon,
  title,
  value,
  detail,
  percent,
}: {
  icon: typeof Cpu
  title: string
  value: string
  detail?: string
  percent?: number | null
}) {
  return (
    <Card className="p-4 min-w-0">
      <div className="flex items-center gap-2 text-sparkle-text-secondary">
        <Icon size={17} strokeWidth={1.7} className="text-sparkle-primary shrink-0" />
        <h3 className="text-[13px]">{title}</h3>
      </div>
      <p className="font-display text-2xl font-bold tabular-nums mt-2 truncate">{value}</p>
      <p className="text-xs text-sparkle-text-secondary truncate min-h-4" title={detail}>
        {detail}
      </p>
      <div className="h-1 mt-3 rounded-full bg-sparkle-accent overflow-hidden">
        <div
          className="h-full rounded-full bg-sparkle-primary transition-[width] duration-700"
          style={{ width: `${percent ?? 0}%` }}
        />
      </div>
    </Card>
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
  const { now: t } = useTelemetry()
  const [checks, setChecks] = useState<{ id: string; title: string; status: string }[]>([])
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
    invoke({ channel: "checkup:run" })
      .then(setChecks)
      .catch((err) => log.error("PC checkup failed:", err))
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

  // what was just chosen, or what Windows reports
  const activePlan = plan ?? t?.powerPlan?.toLowerCase() ?? ""
  const memory = share(t?.memoryUsed, t?.memoryTotal)
  const disk = share(t?.diskUsed, t?.diskTotal)
  const percent = (value?: number | null) => (value == null ? "--" : `${Math.round(value)}%`)
  // "unknown" checks don't count for or against the PC
  const rated = checks.filter((c) => /good|ok|bad|warn/.test(c.status))
  const problems = rated.filter((c) => /bad|warn/.test(c.status))
  const passed = rated.filter((c) => !problems.includes(c))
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
        <Card className="overflow-hidden grid grid-cols-1 md:grid-cols-[minmax(240px,1fr)_auto_minmax(240px,1.2fr)] items-center gap-6 pr-6">
          <img
            src={chip}
            alt=""
            draggable={false}
            className="accent-art w-full max-h-60 object-contain"
          />
          <Ring
            value={rated.length ? passed.length : null}
            of={rated.length}
            label="checks passed"
          />
          <div className="py-5 text-sm">
            <Greeting />
            <ul className="my-3 space-y-1.5">
              {!rated.length && (
                <li className="text-sparkle-text-secondary">Checking your PC...</li>
              )}
              {[...problems, ...passed].slice(0, 4).map((c) => (
                <li key={c.id} className="flex items-center gap-2">
                  {problems.includes(c) ? (
                    <TriangleAlert size={16} className="text-amber-500 shrink-0" />
                  ) : (
                    <Check size={16} className="text-green-500 shrink-0" />
                  )}
                  {c.title}
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Button className="gap-2" onClick={() => navigate("/optimizer")}>
                <Zap size={16} /> Optimize
              </Button>
              <Button variant="secondary" onClick={() => navigate("/checkup")}>
                Details
              </Button>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 mt-3">
          <Metric
            icon={Cpu}
            title="CPU"
            value={percent(t?.cpuLoad)}
            detail={t?.cpuMhz ? `${(t.cpuMhz / 1000).toFixed(2)} GHz` : ""}
            percent={t?.cpuLoad}
          />
          <Metric
            icon={CircuitBoard}
            title="Graphics"
            value={percent(t?.gpuLoad)}
            detail={t?.gpuMemoryUsed ? `${gigabytes(t.gpuMemoryUsed)} used` : ""}
            percent={t?.gpuLoad}
          />
          <Metric
            icon={MemoryStick}
            title="Memory"
            value={percent(memory)}
            detail={`${gigabytes(t?.memoryUsed)} of ${gigabytes(t?.memoryTotal)}`}
            percent={memory}
          />
          <Metric
            icon={Thermometer}
            title="Graphics heat"
            value={t?.gpuTemperature == null ? "--" : `${t.gpuTemperature}°C`}
            detail={t?.gpuFanRpm == null ? "No fan reading" : `Fan ${t.gpuFanRpm} RPM`}
            percent={t?.gpuTemperature}
          />
          <Metric
            icon={HardDrive}
            title="Storage"
            value={percent(disk)}
            detail={`${gigabytes(t?.diskUsed)} of ${gigabytes(t?.diskTotal)}`}
            percent={disk}
          />
          <Metric
            icon={Wifi}
            title="Download"
            value={speed(t?.download)}
            detail={`Upload ${speed(t?.upload)}`}
          />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-3 mt-3">
          <Card className="p-5 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-semibold tracking-wide">Inside your PC</h2>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setExploded(!exploded)}>
                  {exploded ? "Assemble" : "Take apart"}
                </Button>
                <Button
                  variant="secondary"
                  aria-pressed={showLoad}
                  className={showLoad ? "border-sparkle-primary!" : ""}
                  onClick={() => setShowLoad(!showLoad)}
                >
                  Show load
                </Button>
              </div>
            </div>
            <div className="max-w-xl mx-auto py-4 overflow-hidden">
              <DigitalTwin
                exploded={exploded}
                selected={selected}
                labels={parts}
                glow={glow}
                onSelect={setSelected}
              />
            </div>
            <p role="status" className="text-sm text-center text-sparkle-text-secondary">
              {selected
                ? `${parts[selected]}: ${inspect(selected)}`
                : "Click a part to see what's in your PC."}
            </p>
          </Card>
          <div className="flex flex-col gap-3">
            <Card className="p-5">
              <h2 className="font-display font-semibold tracking-wide mb-3">Power</h2>
              <div className="space-y-2">
                {profiles.map((profile) => {
                  const on = activePlan.includes(profile.plan)
                  return (
                    <button
                      key={profile.name}
                      aria-label={profile.name}
                      aria-pressed={on}
                      disabled={switching}
                      onClick={() => setProfile(profile)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg border text-left cursor-pointer transition-colors disabled:opacity-60 focus-visible:border-sparkle-primary! ${on ? "nav-active border-sparkle-primary/60" : "border-sparkle-border hover:border-sparkle-border-secondary"}`}
                    >
                      <span>
                        <span className="block text-sm font-medium">{profile.name}</span>
                        <span className="block text-xs text-sparkle-text-secondary">
                          {profile.hint}
                        </span>
                      </span>
                      {on && <Check size={17} className="text-sparkle-primary" />}
                    </button>
                  )
                })}
              </div>
            </Card>
            <Card className="p-5 text-sm flex-1">
              <h2 className="font-display font-semibold tracking-wide mb-2">System</h2>
              {[
                ["Windows", `${systemInfo?.os || "Unknown"} ${systemInfo?.os_version || ""}`],
                ["CPU", systemInfo?.cpu_model || "Unknown"],
                ["Graphics", systemInfo?.gpu_model || "Unknown"],
                ["On for", uptime(t?.uptimeSeconds)],
                ["Script tweaks on", activeTweaks.length],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-3 py-1.5">
                  <span className="text-sparkle-text-secondary shrink-0">{label}</span>
                  <span className="truncate" title={String(value)}>
                    {value}
                  </span>
                </div>
              ))}
            </Card>
          </div>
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
