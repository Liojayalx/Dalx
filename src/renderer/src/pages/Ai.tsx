import { useEffect, useState } from "react"
import ChatView from "@/components/ai/chat"
import {
  Activity,
  AiSettingsPanel,
  MemoryPanel,
  Models,
  Modes,
  VoicePanel,
} from "@/components/ai/panels"
import { Conversations, Overview } from "@/components/ai/sidebar"
import { Tabs } from "@/components/page"
import RootDiv from "@/components/rootdiv"
import Button from "@/components/ui/button"
import useAi from "@/store/ai"

const tabs = ["Chat", "Modes", "Tools", "Memory", "Models", "Voice", "Settings"]

function Ai() {
  const [tab, setTab] = useState("Chat")
  const { settings, services, refresh, set, error } = useAi()
  useEffect(() => {
    refresh()
  }, [refresh])
  const hasKey = services.some((s) => s.connected)

  return (
    <RootDiv>
      {/* keeps the keys and the chats out of analytics and session replays */}
      <div className="ph-no-capture sentry-block h-full flex flex-col gap-3 max-w-[1800px] mx-auto">
        {settings?.on && <Tabs tabs={tabs} active={tab} onChange={setTab} />}
        {settings && !settings.on && (
          <div className="m-auto text-center space-y-3">
            <h2 className="font-display text-xl font-bold">NEXUS AI is turned off</h2>
            <p className="text-sm text-sparkle-text-secondary">Nothing is sent to any AI.</p>
            <Button className="mx-auto" onClick={() => set({ on: true })}>
              Turn on
            </Button>
          </div>
        )}
        {settings?.on && tab === "Chat" && hasKey && (
          <div className="flex-1 min-h-0 flex gap-5">
            <Conversations />
            <ChatView />
            <Overview onMode={() => setTab("Modes")} />
          </div>
        )}
        {settings?.on && (tab !== "Chat" || !hasKey) && (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <div className="max-w-4xl mx-auto space-y-3 pb-1">
              {error && (
                <p role="alert" className="text-sm text-red-500">
                  {error}
                </p>
              )}
              {tab === "Chat" && (
                <div className="text-center py-4">
                  <h2 className="font-display text-2xl font-bold">Connect an AI to start</h2>
                  <p className="text-sm text-sparkle-text-secondary">
                    NEXUS AI is optional. Everything else in NEXUS X works without it.
                  </p>
                </div>
              )}
              {(tab === "Models" || tab === "Chat") && <Models />}
              {tab === "Modes" && <Modes onPick={() => setTab("Chat")} />}
              {tab === "Tools" && <Activity />}
              {tab === "Memory" && <MemoryPanel />}
              {tab === "Voice" && <VoicePanel />}
              {tab === "Settings" && <AiSettingsPanel />}
            </div>
          </div>
        )}
      </div>
    </RootDiv>
  )
}

export default Ai
