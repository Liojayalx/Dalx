import { invoke } from "@/lib/electron"
import { broom } from "@lucide/lab"
import { clsx } from "clsx"
import {
  Activity,
  BookOpen,
  Box,
  Cog,
  Cpu,
  EthernetPort,
  Folder,
  Gamepad2,
  HardDrive,
  HeartPulse,
  History,
  Home,
  Icon,
  LayoutGrid,
  RefreshCw,
  Settings,
  Stethoscope,
  Wifi,
  Wrench,
} from "lucide-react"
import { Fragment, useEffect, useRef, useState } from "react"
import { useLocation, useNavigate } from "react-router-dom"
import info from "../../../../package.json"
import useRestartStore from "../store/restartState"
import DiscordIcon from "./discordicon"
import GithubIcon from "./githubicon"
import Button from "./ui/button"
import Modal from "./ui/modal"

const tabIcons = {
  home: <Home size={20} />,
  checkup: <Stethoscope size={20} />,
  tweaks: <Wrench size={20} />,
  processes: <Activity size={20} />,
  clean: <Icon iconNode={broom} size={20} />,
  backup: <Folder size={20} />,
  utilities: <Box size={20} />,
  dns: <EthernetPort size={20} />,
  apps: <LayoutGrid size={20} />,
  settings: <Settings size={20} />,
  library: <BookOpen size={20} />,
  games: <Gamepad2 size={20} />,
  network: <Wifi size={20} />,
  hardware: <Cpu size={20} />,
  services: <Cog size={20} />,
  drivers: <HardDrive size={20} />,
  repair: <HeartPulse size={20} />,
  history: <History size={20} />,
}

const tabs: Record<string, { label: string; path: string; group?: string }> = {
  home: { label: "Dashboard", path: "/" },
  checkup: { label: "PC Checkup", path: "/checkup" },
  hardware: { label: "Hardware", path: "/hardware" },
  tweaks: { label: "Tweaks", path: "/tweaks", group: "Optimize" },
  library: { label: "Tweak Library", path: "/library" },
  games: { label: "Games", path: "/games" },
  network: { label: "Network", path: "/network" },
  dns: { label: "DNS Manager", path: "/dns" },
  clean: { label: "Cleaner", path: "/clean" },
  processes: { label: "Task Manager", path: "/processes", group: "Manage" },
  services: { label: "Services", path: "/services" },
  drivers: { label: "Drivers", path: "/drivers" },
  apps: { label: "Apps", path: "/apps" },
  utilities: { label: "Utilities", path: "/utilities" },
  repair: { label: "Repair", path: "/repair", group: "Protect" },
  history: { label: "History", path: "/history" },
  backup: { label: "Restore Points", path: "/backup" },
  settings: { label: "Settings", path: "/settings" },
}

function Nav({ collapsed }) {
  const location = useLocation()
  const navigate = useNavigate()
  const { needsRestart } = useRestartStore()

  const tabRefs = useRef<Record<string, HTMLElement | null>>({})
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [indicatorStyle, setIndicatorStyle] = useState({ top: 0, height: 0 })
  const [showRestartModal, setShowRestartModal] = useState(false)

  const getActiveTab = () => {
    const path = location.pathname
    if (path === "/") return "home"
    const match = Object.entries(tabs).find(([, { path: p }]) => p === path)
    return match ? match[0] : ""
  }

  const activeTab = getActiveTab()

  useEffect(() => {
    const updateIndicator = () => {
      const ref = tabRefs.current[activeTab]
      const container = containerRef.current
      if (ref && ref instanceof HTMLElement && container) {
        const tabRect = ref.getBoundingClientRect()
        const containerRect = container.getBoundingClientRect()
        setIndicatorStyle({
          top: tabRect.top - containerRect.top + container.scrollTop,
          height: tabRect.height,
        })
      }
    }
    updateIndicator()
    window.addEventListener("resize", updateIndicator)
    return () => window.removeEventListener("resize", updateIndicator)
  }, [activeTab])

  return (
    <nav
      className={`h-screen text-sparkle-text fixed left-0 top-0 flex flex-col py-6 z-40  transition-all duration-300 ease-in-out ${collapsed ? "w-16" : "w-52"}`}
    >
      <div
        className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-0.5 px-3 mt-10 relative"
        ref={containerRef}
      >
        <div
          className="absolute left-0 w-1 bg-sparkle-primary rounded-sm transition-all duration-300"
          style={{
            top: indicatorStyle.top,
            height: indicatorStyle.height,
            transition: "top 0.2s ease, height 0.2s ease",
          }}
        />
        {Object.entries(tabs).map(([id, { label, path, group }]) => (
          <Fragment key={id}>
            {group &&
              (collapsed ? (
                <hr className="my-2 border-sparkle-border" />
              ) : (
                <p className="px-3 pt-3 pb-1 text-[11px] tracking-widest uppercase text-sparkle-text-secondary">
                  {group}
                </p>
              ))}
            <Button
              variant=""
              title={collapsed ? label : undefined}
              ref={(el) => (tabRefs.current[id] = el)}
              onClick={() => navigate(path)}
              className={clsx(
                `flex items-center gap-3 py-1.5 shrink-0 rounded-lg transition-all duration-200 border relative ${collapsed ? "px-2 justify-center" : "px-3"}`,
                activeTab === id
                  ? "border-transparent text-sparkle-primary"
                  : "text-sparkle-text-secondary hover:bg-sparkle-border-secondary hover:text-sparkle-text border-transparent",
              )}
            >
              <div>{tabIcons[id]}</div>
              {!collapsed && <span className="text-sm">{label}</span>}
            </Button>
          </Fragment>
        ))}
      </div>
      {needsRestart && (
        <button
          className={clsx(
            "flex items-center gap-3 px-3 py-2 rounded-lg transition-all duration-200 border m-3",
            "bg-sparkle-card text-sparkle-text border-sparkle-border-secondary hover:bg-sparkle-border-secondary hover:text-sparkle-text",
          )}
          onClick={() => setShowRestartModal(true)}
        >
          <span
            className={`flex text-center items-center gap-2 text-red-500 ${collapsed ? "justify-center" : ""}`}
            title="Restart Windows"
          >
            <RefreshCw size={16} /> {!collapsed && "Restart Now"}
          </span>
        </button>
      )}
      <Modal open={showRestartModal} onOpenChange={setShowRestartModal}>
        <div className="bg-sparkle-card p-6 rounded-2xl border border-sparkle-border text-sparkle-text w-[90vw] max-w-md">
          <h2 className="text-lg font-semibold">Confirm Restart</h2>
          <p>Are you sure you want to restart your computer now?</p>
          <div className="flex gap-2 justify-end">
            <Button onClick={() => setShowRestartModal(false)} variant="secondary">
              Cancel
            </Button>
            <Button
              onClick={() => {
                setShowRestartModal(false)
                invoke({ channel: "restart" })
              }}
              variant="danger"
            >
              Restart
            </Button>
          </div>
        </div>
      </Modal>
      <div
        className={`flex items-center justify-center gap-2 mt-4 mb-2 ${collapsed ? "flex-col" : ""}`}
      >
        <a href="https://github.com/Liojayalx/Dalx" target="_blank">
          <GithubIcon className="w-5 fill-sparkle-primary" />
        </a>
        <a href="https://discord.com/invite/En5YJYWj3Z" target="_blank">
          <DiscordIcon className="w-5 fill-sparkle-primary" />
        </a>
      </div>
      <p className="text-sparkle-primary text-center text-sm">v{info.version}</p>
    </nav>
  )
}

export default Nav
