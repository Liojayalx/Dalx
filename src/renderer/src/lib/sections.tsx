import {
  Activity,
  Box,
  Gamepad2,
  Home,
  LineChart,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from "lucide-react"

interface PageInfo {
  path: string
  title: string
  about: string
}

export interface Section {
  label: string
  icon: typeof Activity
  /** The first page opens from the menu; with `tabs`, the others show next to it. */
  pages: PageInfo[]
  tabs?: boolean
}

export const sections: Section[] = [
  {
    label: "Dashboard",
    icon: Home,
    pages: [{ path: "/", title: "Dashboard", about: "How your PC is doing right now." }],
  },
  {
    label: "AI Assistant",
    icon: Sparkles,
    pages: [
      {
        path: "/ai",
        title: "AI Assistant",
        about: "Ask about Windows, games and tweaks. Several AIs can answer together.",
      },
    ],
  },
  {
    label: "Tweak Center",
    icon: SlidersHorizontal,
    tabs: true,
    pages: [
      {
        path: "/library",
        title: "Tweak Center",
        about: "Every tweak is checked after it's applied, and can be undone.",
      },
      { path: "/tweaks", title: "More tweaks", about: "Bigger changes that run a script." },
    ],
  },
  {
    label: "Optimizer",
    icon: Zap,
    tabs: true,
    pages: [
      {
        path: "/optimizer",
        title: "Optimizer",
        about: "Pick a profile, see what it changes, then run it.",
      },
      {
        path: "/checkup",
        title: "PC checkup",
        about: "Looks for common problems. It changes nothing.",
      },
      { path: "/clean", title: "Cleaner", about: "Free up space on your drive." },
    ],
  },
  {
    label: "Games",
    icon: Gamepad2,
    pages: [
      {
        path: "/games",
        title: "Games",
        about: "Measure real FPS, and keep the PC free while you play.",
      },
    ],
  },
  {
    label: "Tools",
    icon: Box,
    pages: [
      { path: "/tools", title: "Tools", about: "Manage, test and repair Windows." },
      {
        path: "/processes",
        title: "Task Manager",
        about: "Running apps, and what starts with Windows.",
      },
      { path: "/services", title: "Services", about: "Services and scheduled tasks." },
      { path: "/drivers", title: "Drivers", about: "See, back up and update drivers." },
      { path: "/apps", title: "Apps", about: "Install or remove apps." },
      { path: "/network", title: "Network", about: "Find out where lag comes from." },
      { path: "/dns", title: "DNS Manager", about: "Choose who looks up website names." },
      { path: "/repair", title: "Repair", about: "Check Windows' files, and see recent crashes." },
      { path: "/utilities", title: "Utilities", about: "Disk checks, power plans and resets." },
    ],
  },
  {
    label: "Telemetry",
    icon: LineChart,
    tabs: true,
    pages: [
      { path: "/telemetry", title: "Telemetry", about: "Live readings from this PC." },
      { path: "/hardware", title: "Hardware", about: "What's inside, and what would help." },
    ],
  },
  {
    label: "Restore",
    icon: RotateCcw,
    tabs: true,
    pages: [
      {
        path: "/history",
        title: "Change history",
        about: "Undo anything the Tweak Center changed.",
      },
      {
        path: "/backup",
        title: "Restore points",
        about: "Take all of Windows back to an earlier day.",
      },
    ],
  },
  {
    label: "Settings",
    icon: Settings,
    pages: [{ path: "/settings", title: "Settings", about: "Make NEXUS X yours." }],
  },
]

export const findPage = (path: string): { section: Section; page: PageInfo } => {
  const section = sections.find((s) => s.pages.some((p) => p.path === path)) ?? sections[0]
  return { section, page: section.pages.find((p) => p.path === path) ?? section.pages[0] }
}
