import { useState, useEffect, useMemo, useRef } from "react"
import {
  Wrench,
  Search,
  AlertTriangle,
  Monitor,
  Shield,
  Gamepad,
  Network,
  Zap,
  Paintbrush,
  ExternalLink,
  Undo2,
  Sparkles,
} from "lucide-react"
import { useLocation } from "react-router-dom"
import { toast } from "react-toastify"
import RootDiv from "@/components/rootdiv"
import Tooltip from "@/components/ui/tooltip"
import Modal from "@/components/ui/modal"
import AskTweak from "@/components/asktweak"
import { invoke } from "@/lib/electron"
import useRestartStore from "@/store/restartState"
import useSystemStore from "@/store/systemInfo"
import Button from "@/components/ui/button"
import Toggle from "@/components/ui/Toggle"
import log from "electron-log/renderer"
import posthog from "posthog-js"
import Card from "@/components/ui/Card"
import { Gpu, Plus, RefreshCw } from "lucide-react"
import { LargeInput } from "@/components/ui/input"
import { isNewInCurrentVersion, isUpdatedInCurrentVersion, CURRENT_VERSION } from "@/lib/version"
import { Star } from "lucide-react"
import { Tweak } from "@/types/index"

function Tweaks() {
  const [tweaks, setTweaks] = useState<Tweak[]>([])
  const [toggleStates, setToggleStates] = useState({})
  // latest states, so tweaks running at the same time do not overwrite each other
  const statesRef = useRef<Record<string, boolean>>({})
  const [isLoading, setIsLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [activeCategory, setActiveCategory] = useState("All")
  const [modalContent, setModalContent] = useState<string | boolean | null>(null)
  const [isModalOpen, setIsModalOpen] = useState(false)
  const [bulkAction, setBulkAction] = useState<"quick" | "undo" | null>(
    useLocation().state?.quick ? "quick" : null,
  )
  const [isBusy, setIsBusy] = useState(false)
  const [askedTweak, setAskedTweak] = useState<Tweak | null>(null)
  const [selectedTweak, setSelectedTweak] = useState<Tweak | null>(null)

  const { setNeedsRestart } = useRestartStore()
  const systemInfo = useSystemStore((state) => state.systemInfo)

  const isTweakCompatible = (tweak) => {
    if (!systemInfo || Object.keys(systemInfo).length === 0) {
      return { compatible: true }
    }

    if (tweak.category && tweak.category.includes("GPU")) {
      if (!systemInfo.hasGPU) {
        return { compatible: false, reason: "Requires a dedicated GPU" }
      }
    }

    if (tweak.name === "optimize-nvidia-settings") {
      if (!systemInfo.isNvidia) {
        return { compatible: false, reason: "Requires an NVIDIA GPU" }
      }
    }

    return { compatible: true }
  }

  useEffect(() => {
    loadTweaks()
    loadToggleStates()
  }, [])

  const loadTweaks = async () => {
    try {
      const fetchedTweaks = await invoke({
        channel: "tweaks:fetch",
      })
      setTweaks(fetchedTweaks)
    } catch (error) {
      console.error("Error fetching tweaks:", error)
      log.error("Error fetching tweaks:", error)
    }
  }

  const loadToggleStates = async () => {
    try {
      const savedStates = await invoke({
        channel: "tweak-states:load",
      })

      if (savedStates) {
        statesRef.current = JSON.parse(savedStates)
        setToggleStates(statesRef.current)
      }
    } catch (error) {
      console.error("Error loading toggle states:", error)
      log.error("Error loading toggle states:", error)
    } finally {
      setIsLoading(false)
    }
  }

  const saveToggleStates = async (newStates) => {
    try {
      await invoke({
        channel: "tweak-states:save",
        payload: JSON.stringify(newStates),
      })
    } catch (error) {
      console.error("Error saving toggle states:", error)
      log.error("Error saving toggle states:", error)
    }
  }

  const setTweakState = (name: string, enabled: boolean) => {
    statesRef.current = { ...statesRef.current, [name]: enabled }
    setToggleStates(statesRef.current)
    return saveToggleStates(statesRef.current)
  }

  const runTweak = async (tweak, enable: boolean) => {
    const previous = !!statesRef.current[tweak.name]
    await setTweakState(tweak.name, enable)
    try {
      await invoke({ channel: enable ? "tweak:apply" : "tweak:unapply", payload: tweak.name })
    } catch (error) {
      console.error(`Error toggling tweak ${tweak.title}:`, error)
      log.error(`Error toggling tweak ${tweak.title}:`, error)
      await setTweakState(tweak.name, previous)
      throw error
    }
    if (tweak.restart) {
      setNeedsRestart(true)
    }
    posthog.capture(enable ? "tweak_applied" : "tweak_unapplied", { tweak_name: tweak.name })
  }

  const applyTweak = async (tweak, enable: boolean) => {
    const loadingToastId = toast.loading(
      `${enable ? "Applying" : "Unapplying"} tweak: ${tweak.title}`,
    )

    try {
      await runTweak(tweak, enable)
      toast.update(loadingToastId, {
        render: `${enable ? "Applied" : "Unapplied"} tweak: ${tweak.title}`,
        type: enable ? "success" : "info",
        isLoading: false,
        autoClose: 3000,
      })
    } catch (error) {
      const cancelled = String(error).endsWith("Cancelled")
      toast.update(loadingToastId, {
        render: cancelled
          ? `Cancelled: ${tweak.title}`
          : `Failed to ${enable ? "apply" : "unapply"} tweak: ${tweak.title}. See logs in Settings.`,
        type: cancelled ? "info" : "error",
        isLoading: false,
        autoClose: 5000,
      })
    }
  }

  const activeTweaks = tweaks.filter((t) => toggleStates[t.name])
  const undoable = activeTweaks.filter((t) => t.reversible !== false)
  const permanent = activeTweaks.filter((t) => t.reversible === false)

  const quickTweaks = tweaks.filter((t) => t.quick && !toggleStates[t.name])

  const runMany = async (list: Tweak[], enable: boolean) => {
    setBulkAction(null)
    setIsBusy(true)
    const verb = enable ? "Applying" : "Undoing"
    const toastId = toast.loading(`${verb} tweaks...`)
    const failed: (string | undefined)[] = []

    for (const [i, tweak] of list.entries()) {
      toast.update(toastId, { render: `${verb} ${i + 1} of ${list.length}: ${tweak.title}` })
      try {
        await runTweak(tweak, enable)
      } catch {
        failed.push(tweak.title) // runTweak logged it; keep going with the rest
      }
    }

    toast.update(toastId, {
      render: failed.length
        ? `Couldn't ${enable ? "apply" : "undo"}: ${failed.join(", ")}. See logs in Settings.`
        : `All ${list.length} tweaks ${enable ? "applied" : "undone"}`,
      type: failed.length ? "error" : "success",
      isLoading: false,
      autoClose: failed.length ? 10000 : 3000,
    })
    setIsBusy(false)
  }

  const handleToggle = async (index) => {
    const tweak: any = tweaks[index]

    if (tweak.modal && !toggleStates[tweak.name]) {
      setSelectedTweak(tweak)
      setModalContent(tweak.modal)
      setIsModalOpen(true)
      return
    }

    await applyTweak(tweak, !toggleStates[tweak.name])
  }

  const handleButtonClick = async (index) => {
    const tweak: Tweak = tweaks[index]

    if (tweak.modal) {
      setSelectedTweak(tweak)
      setModalContent(tweak.modal)
      setIsModalOpen(true)
      return
    }

    await applyTweak(tweak, true)
  }

  const categories = useMemo(
    () => ["All", ...new Set(tweaks.flatMap((t: any) => t.category || []).filter(Boolean))],
    [tweaks],
  )

  const filteredTweaks: any = useMemo(() => {
    return tweaks.filter((tweak) => {
      if (tweak.retired && !toggleStates[tweak.name]) return false
      const matchesSearch =
        tweak.title?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tweak.description.toLowerCase().includes(searchTerm.toLowerCase())

      const matchesCategory =
        activeCategory === "All" ||
        (Array.isArray(tweak.category) && tweak.category.includes(activeCategory)) ||
        tweak.category === activeCategory

      return matchesSearch && matchesCategory
    })
  }, [tweaks, toggleStates, searchTerm, activeCategory])

  // sort this so recommended tweaks are at the top
  const sortedTweaks = useMemo(() => {
    return [...filteredTweaks].sort((a, b) => {
      const aRec: any = !!a.top
      const bRec: any = !!b.top
      return bRec - aRec
    })
  }, [filteredTweaks])

  const categoryIcons = {
    Performance: <Zap className="w-4 h-4  text-yellow-500" />,
    GPU: <Gpu className="w-4 h-4 text-red-500" />,
    Privacy: <Shield className="w-4 h-4 text-green-500" />,
    Network: <Network className="w-4 h-4 text-orange-500" />,
    Appearance: <Paintbrush className="w-4 h-4 text-sparkle-primary" />,
    Gaming: <Gamepad className="w-4 h-4 text-teal-500" />,
    General: <Wrench className="w-4 h-4 text-blue-500" />,
  }

  if (isLoading) {
    return (
      <RootDiv>
        <div className="flex items-center justify-center h-64">
          <div className="text-slate-400">Loading tweaks...</div>
        </div>
      </RootDiv>
    )
  }

  return (
    <>
      <Modal
        open={isModalOpen}
        onClose={() => {
          setIsModalOpen(false)
        }}
      >
        <div className="bg-sparkle-card border border-sparkle-border rounded-2xl p-6 shadow-xl max-w-lg w-full mx-4">
          <h3 className="text-xl font-semibold text-sparkle-text mb-3">{selectedTweak?.title}</h3>
          <div className="text-sparkle-text-secondary text-sm leading-6 whitespace-pre-wrap max-h-64 overflow-y-auto custom-scrollbar mb-6">
            {modalContent}
          </div>
          <div className="flex justify-end gap-3">
            <Button
              variant="secondary"
              onClick={() => {
                setIsModalOpen(false)
              }}
            >
              Cancel
            </Button>
            {selectedTweak && (
              <Button
                onClick={() => {
                  setIsModalOpen(false)
                  applyTweak(selectedTweak, true)
                }}
              >
                Apply
              </Button>
            )}
          </div>
        </div>
      </Modal>
      {askedTweak && <AskTweak tweak={askedTweak} onClose={() => setAskedTweak(null)} />}
      <Modal open={bulkAction !== null} onClose={() => setBulkAction(null)}>
        <div className="bg-sparkle-card border border-sparkle-border rounded-2xl p-6 shadow-xl max-w-lg w-full mx-4">
          <h3 className="text-xl font-semibold text-sparkle-text mb-3">
            {bulkAction === "quick" ? "Quick optimize?" : "Undo all tweaks?"}
          </h3>
          <div className="text-sparkle-text-secondary text-sm leading-6 max-h-64 overflow-y-auto custom-scrollbar mb-6 space-y-3">
            {bulkAction === "quick" && quickTweaks.length === 0 && !isLoading ? (
              <p>All the quick tweaks are already on.</p>
            ) : bulkAction === "quick" ? (
              <>
                <p>This turns on: {quickTweaks.map((t) => t.title).join(", ")}.</p>
                <p>
                  They only change settings, remove nothing, and can all be undone. Xbox Game Bar
                  recording stops working while Disable Game Recording is on.
                </p>
              </>
            ) : (
              <>
                <p>This turns off: {undoable.map((t) => t.title).join(", ")}.</p>
                <p>
                  Apps those tweaks removed, such as OneDrive, get installed again. The taskbar may
                  disappear for a moment.
                </p>
                {permanent.length > 0 && (
                  <p>Can&apos;t be undone here: {permanent.map((t) => t.title).join(", ")}.</p>
                )}
              </>
            )}
          </div>
          <div className="flex justify-end gap-3">
            <Button variant="secondary" onClick={() => setBulkAction(null)}>
              Cancel
            </Button>
            <Button
              disabled={bulkAction === "quick" && quickTweaks.length === 0}
              onClick={() =>
                bulkAction === "quick" ? runMany(quickTweaks, true) : runMany(undoable, false)
              }
            >
              {bulkAction === "quick" ? "Turn on" : "Undo all"}
            </Button>
          </div>
        </div>
      </Modal>
      <RootDiv>
        <div className="max-w-[1800px] mx-auto ">
          <div className="mb-4">
            <div className="space-y-4">
              <LargeInput
                icon={Search}
                placeholder="Search tweaks by name or description..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />

              <div className="flex flex-wrap items-center gap-2">
                {categories.map((category) => (
                  <button
                    key={category}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all duration-200 active:scale-95  ${
                      activeCategory === category
                        ? "bg-sparkle-primary text-white shadow-lg border border-sparkle-border"
                        : "bg-sparkle-card/50 text-sparkle-text-secondary  hover:bg-sparkle-border border border-sparkle-border-secondary"
                    }`}
                    onClick={() => setActiveCategory(category)}
                  >
                    {category}
                  </button>
                ))}
                <div className="ml-auto flex gap-2">
                  {undoable.length > 0 && (
                    <Button
                      variant="secondary"
                      className="gap-2"
                      disabled={isBusy}
                      onClick={() => setBulkAction("undo")}
                    >
                      <Undo2 size={16} /> Undo all tweaks
                    </Button>
                  )}
                  {quickTweaks.length > 0 && (
                    <Button
                      className="gap-2"
                      disabled={isBusy}
                      onClick={() => setBulkAction("quick")}
                    >
                      <Zap size={16} /> Quick optimize
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
            {sortedTweaks.length > 0 ? (
              sortedTweaks.map((tweak, _) => {
                const originalIndex = tweaks.indexOf(tweak)
                return (
                  <Card key={originalIndex} className=" p-0 h-52">
                    <div className="p-5 flex flex-col h-full">
                      <div className="flex items-center justify-between mb-3">
                        {tweak.category && (
                          <div className="flex items-center gap-2 flex-wrap">
                            <>
                              {tweak.warning && (
                                <Tooltip content={tweak.warning} delay={0.3} side="right">
                                  <div className="p-1.5 bg-red-900/50 rounded-lg hover:bg-red-900/80 transition-colors">
                                    <AlertTriangle className="w-4 h-4 text-red-400" />
                                  </div>
                                </Tooltip>
                              )}
                              {tweak.recommended && (
                                <Tooltip content={"Recommended Tweak"} delay={0.3} side="right">
                                  <div className="p-1.5 bg-green-500/50 rounded-lg hover:bg-green-500/80 transition-colors">
                                    <Star className="w-4 h-4 text-white fill-white" />
                                  </div>
                                </Tooltip>
                              )}
                              {tweak.addedversion &&
                                isNewInCurrentVersion(tweak.addedversion, CURRENT_VERSION) && (
                                  <Tooltip
                                    content={`New in NEXUS X ${tweak.addedversion}`}
                                    delay={0.3}
                                    side="right"
                                  >
                                    <div className="p-1.5 bg-pink-500/50 rounded-lg hover:bg-pink-500/80 transition-colors">
                                      <Plus className="w-4 h-4 text-white" />
                                    </div>
                                  </Tooltip>
                                )}
                              {tweak.updatedversion &&
                                isUpdatedInCurrentVersion(
                                  tweak.updatedversion,
                                  CURRENT_VERSION,
                                ) && (
                                  <Tooltip
                                    content={`Updated in NEXUS X ${tweak.updatedversion}`}
                                    delay={0.3}
                                    side="right"
                                  >
                                    <div className="p-1.5 bg-blue-500/50 rounded-lg hover:bg-blue-500/80 transition-colors">
                                      <RefreshCw className="w-4 h-4 text-white" />
                                    </div>
                                  </Tooltip>
                                )}
                              {(Array.isArray(tweak.category)
                                ? tweak.category
                                : [tweak.category]
                              ).map((cat) => (
                                <Tooltip
                                  key={cat}
                                  content={`${cat} Optimization`}
                                  delay={0.3}
                                  side="right"
                                >
                                  <div className="p-1.5 bg-sparkle-accent rounded-lg hover:bg-sparkle-bg transition-colors text-sparkle-text">
                                    {categoryIcons[cat] || categoryIcons["General"]}
                                  </div>
                                </Tooltip>
                              ))}
                            </>
                          </div>
                        )}
                        <div className="flex items-center m-0 gap-2">
                          <Button
                            variant="secondary"
                            className="px-2! py-1! text-xs flex items-center gap-1"
                            aria-label={`Ask AI about ${tweak.title}`}
                            onClick={() => setAskedTweak(tweak)}
                          >
                            <Sparkles className="w-3 h-3" /> Ask
                          </Button>
                          <Button
                            variant="secondary"
                            className="px-2! py-1! text-xs flex items-center gap-1"
                            title="Open Docs"
                            onClick={(e) => {
                              e.preventDefault()
                              e.stopPropagation()

                              const url = `https://docs.getsparkle.net/tweaks/${tweak.name}`
                              window.open(url, "_blank")
                            }}
                          >
                            <ExternalLink className="w-3 h-3" /> Docs
                          </Button>
                          {(() => {
                            const compatibility = isTweakCompatible(tweak)
                            return (
                              <>
                                {!compatibility.compatible && (
                                  <Tooltip content={compatibility.reason} delay={0.3} side="right">
                                    <div className="p-1.5 bg-orange-500/50 rounded-lg hover:bg-orange-500/80 transition-colors">
                                      <Monitor className="w-4 h-4 text-orange-300" />
                                    </div>
                                  </Tooltip>
                                )}
                                {tweak.reversible == null || tweak.reversible == true ? (
                                  <Tooltip
                                    content={
                                      !compatibility.compatible ? compatibility.reason : null
                                    }
                                  >
                                    <Toggle
                                      checked={toggleStates[tweak.name] || false}
                                      onChange={() => handleToggle(originalIndex)}
                                      disabled={!compatibility.compatible || isBusy}
                                    />
                                  </Tooltip>
                                ) : (
                                  <Tooltip
                                    content={
                                      !compatibility.compatible ? compatibility.reason : null
                                    }
                                  >
                                    <Button
                                      onClick={() => handleButtonClick(originalIndex)}
                                      disabled={!compatibility.compatible || isBusy}
                                    >
                                      Apply
                                    </Button>
                                  </Tooltip>
                                )}
                              </>
                            )
                          })()}
                        </div>
                      </div>
                      <div className="flex items-start mb-3">
                        <h2 className="font-semibold text-sparkle-text text-base">{tweak.title}</h2>
                      </div>
                      <div className="flex flex-col flex-1 overflow-hidden">
                        <p className="text-sparkle-text-secondary text-sm flex-1 overflow-y-auto custom-scrollbar pr-1">
                          {tweak.description}
                        </p>
                      </div>
                    </div>
                  </Card>
                )
              })
            ) : (
              <div className="col-span-full flex flex-col items-center justify-center py-16 text-center">
                <div className="bg-sparkle-card p-6 rounded-2xl mb-4">
                  <Search className="w-10 h-10 text-sparkle-text-secondary" />
                </div>
                <h3 className="text-xl font-medium mb-2 text-sparkle-text"> Loading Tweaks...</h3>
                <h3 className="text-sm font-medium mb-2 text-sparkle-text-muted">
                  No tweaks Found
                </h3>
                <p className="text-sparkle-text-secondary">Try adjusting your search or filters</p>
              </div>
            )}
          </div>
        </div>
      </RootDiv>
    </>
  )
}

export default Tweaks
