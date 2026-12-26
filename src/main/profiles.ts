import os from "os"
import type { LibraryTweak } from "./engine.ts"
import type { HardwareInfo } from "./hardware.ts"

/** Can this tweak help on this PC? Without hardware info, only the Windows version is known. */
export function fits(tweak: LibraryTweak, info: HardwareInfo | null): boolean {
  const build = info?.build || Number(os.release().split(".")[2])
  if (tweak.win === 11 && build < 22000) return false
  if (tweak.win === 10 && build >= 22000) return false
  if (tweak.minBuild && build < tweak.minBuild) return false
  if (!info) return !tweak.needs
  if (tweak.needs === "laptop") return info.laptop
  if (tweak.needs === "desktop") return !info.laptop
  if (tweak.needs === "hdd") return info.systemDiskType === "HDD"
  if (tweak.needs === "lowend") return isLowEnd(info)
  return true
}

export const isLowEnd = (info: HardwareInfo): boolean =>
  info.cpu.threads <= 4 || info.memory.reduce((sum, m) => sum + m.size, 0) < 7.5 * 1024 ** 3

const quiet = ["settings-suggestions", "welcome-screen", "finish-setup", "explorer-ads"]
const interruptions = ["sticky-keys", "filter-keys", "toggle-keys", "gamebar-tips", "no-autoreboot"]
const background = ["background-edge", "background-chrome", "compat-telemetry"]

const PROFILES = [
  {
    id: "recommended",
    name: "Recommended",
    about: "Safe for everyone. Less noise from Windows, and nothing you'd miss.",
    tweaks: [
      ...quiet,
      ...["ad-id", "tailored-experiences", "feedback-requests", "notification-suggestions"],
      ...["start-recommendations", "account-notifications", "compat-telemetry", "show-extensions"],
    ],
  },
  {
    id: "gaming",
    name: "Gaming",
    about: "Stops pop-ups and restarts during games and frees memory from closed browsers.",
    tweaks: [...interruptions, "gamebar-controller", ...background, "power-high"],
  },
  {
    id: "streaming",
    name: "Streaming and recording",
    about: "No pop-ups or restarts while you're live. Game Bar stays on, so it can record.",
    tweaks: [...interruptions, ...quiet, "notification-suggestions", "power-high"],
  },
  {
    id: "lowend",
    name: "Slow or older PC",
    about: "Less work in the background, for PCs with little memory or a slow drive.",
    tweaks: [...background, "storage-sense", "search-highlights", "recall", "sysmain-off"],
  },
  {
    id: "work",
    name: "Work and coding",
    about: "A clearer File Explorer and fewer distractions.",
    tweaks: [
      ...quiet,
      ...["show-extensions", "long-paths", "copy-details", "full-path", "search-highlights"],
      ...["edge-promotions", "no-autoreboot"],
    ],
  },
  {
    id: "battery",
    name: "Longer battery life",
    about: "For laptops away from a charger. The PC is slower while this is on.",
    needs: "laptop",
    tweaks: ["power-saver", ...background, "maps-updates"],
  },
  {
    id: "privacy",
    name: "Privacy",
    about: "Sends as little as possible to Microsoft.",
    tweaks: [],
  },
]

/** The profiles that make sense here, with only the tweaks this PC can use. */
export function profiles(
  usable: LibraryTweak[],
  info: HardwareInfo | null,
): { id: string; name: string; about: string; tweaks: string[] }[] {
  return PROFILES.filter((p) => p.needs !== "laptop" || info?.laptop).map((p) => ({
    ...p,
    tweaks:
      p.id === "privacy"
        ? usable
            .filter((t) => t.category === "Privacy" && t.risk === "low" && t.verdict === "proven")
            .map((t) => t.id)
        : p.tweaks.filter((id) => usable.some((t) => t.id === id)),
  }))
}
