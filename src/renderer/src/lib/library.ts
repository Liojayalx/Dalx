import { useState } from "react"
import { toast } from "react-toastify"
import { reason, report, useLoad } from "@/components/page"
import { invoke } from "@/lib/electron"
import useRestartStore from "@/store/restartState"

export interface Op {
  type: string
  path?: string
  name: string
  value: string | number | boolean
}
export interface Source {
  repo: string
  file: string
}
export interface LibraryTweak {
  id: string
  title: string
  category: string
  does: string
  downside: string
  verdict: "proven" | "situational" | "preference"
  after: "none" | "explorer" | "signout" | "restart"
  risk: "low" | "medium"
  ops: Op[]
  sources: Source[]
  projects: number
  on: boolean
}
export interface Rejected {
  title: string
  why: string
  category: string
  verdict: string
  sources: Source[]
  projects: number
}
export interface Profile {
  id: string
  name: string
  about: string
  tweaks: string[]
}
interface Library {
  tweaks: LibraryTweak[]
  rejected: Rejected[]
  profiles: Profile[]
}

const restartExplorer = (): Promise<unknown> =>
  invoke({
    channel: "run-powershell",
    payload: { script: "Stop-Process -Name explorer -Force", name: "restart-explorer" },
  })

/** The tweaks of the Tweak Center, and a way to turn them on or off. */
export function useLibrary() {
  const { data, error, loading, reload } = useLoad<Library>("library:list")
  const [busy, setBusy] = useState(false)
  const setNeedsRestart = useRestartStore((state) => state.setNeedsRestart)
  const tweaks = data?.tweaks ?? []

  const change = async (ids: string[], on: boolean, label: string): Promise<void> => {
    setBusy(true)
    try {
      const result = on
        ? await invoke({ channel: "library:apply", payload: { ids, label } })
        : await invoke({ channel: "library:undo", payload: ids })
      report(result, on ? "on" : "put back")
      const after = new Set(
        tweaks
          .filter((t) => ids.includes(t.id) && result.done.includes(t.title))
          .map((t) => t.after),
      )
      if (after.has("restart")) setNeedsRestart(true)
      else if (after.has("signout")) toast.info("Sign out to see the change")
      else if (after.has("explorer")) {
        toast.info(
          "Click here to restart File Explorer and see the change. Open folders will close.",
          { onClick: restartExplorer },
        )
      }
      await reload()
    } catch (err) {
      toast.error(reason(err))
    } finally {
      setBusy(false)
    }
  }

  return { data, tweaks, error, loading, busy, change }
}
