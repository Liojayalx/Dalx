import { useState } from "react"
import { RefreshCw } from "lucide-react"
import { useLocation, useNavigate } from "react-router-dom"
import { invoke } from "@/lib/electron"
import { findPage, sections } from "@/lib/sections"
import useRestartStore from "../store/restartState"
import DiscordIcon from "./discordicon"
import GithubIcon from "./githubicon"
import Wordmark from "./wordmark"
import Button from "./ui/button"
import Modal from "./ui/modal"

function Nav({ collapsed }: { collapsed: boolean }): React.ReactElement {
  const navigate = useNavigate()
  const active = findPage(useLocation().pathname).section
  const { needsRestart } = useRestartStore()
  const [confirming, setConfirming] = useState(false)

  return (
    <nav
      className={`nav-panel fixed left-3 top-[54px] bottom-3 z-40 flex flex-col p-2 rounded-xl border border-sparkle-border overflow-hidden transition-[width] duration-300 ${collapsed ? "w-14" : "w-52"}`}
    >
      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar flex flex-col gap-1">
        {sections.map((section) => {
          const { label, icon: Icon, pages } = section
          const on = section === active
          return (
            <button
              key={label}
              title={collapsed ? label : undefined}
              aria-label={label}
              aria-current={on ? "page" : undefined}
              onClick={() => navigate(pages[0].path)}
              className={`shrink-0 h-11 flex items-center gap-3 rounded-lg border cursor-pointer transition-colors focus-visible:border-sparkle-primary! ${collapsed ? "justify-center" : "px-3"} ${
                on
                  ? "nav-active border-sparkle-primary/60 text-sparkle-text"
                  : "border-transparent text-sparkle-text-secondary hover:text-sparkle-text hover:bg-sparkle-accent/60"
              }`}
            >
              <Icon size={19} strokeWidth={1.8} className={on ? "text-sparkle-primary" : ""} />
              {!collapsed && <span className="text-[13px] font-medium">{label}</span>}
            </button>
          )
        })}
      </div>
      {needsRestart && (
        <Button
          variant="secondary"
          className="gap-2 justify-center mt-2"
          title="Restart Windows"
          onClick={() => setConfirming(true)}
        >
          <RefreshCw size={15} /> {!collapsed && "Restart now"}
        </Button>
      )}
      <div
        className={`flex items-center gap-3 pt-3 pb-1 ${collapsed ? "flex-col" : "justify-between px-2"}`}
      >
        {!collapsed && <Wordmark className="text-base" />}
        <div className={`flex gap-3 ${collapsed ? "flex-col" : ""}`}>
          <a href="https://github.com/Liojayalx/Dalx" target="_blank" aria-label="GitHub">
            <GithubIcon className="w-4 fill-sparkle-text-secondary hover:fill-sparkle-text" />
          </a>
          <a href="https://discord.com/invite/En5YJYWj3Z" target="_blank" aria-label="Discord">
            <DiscordIcon className="w-4 fill-sparkle-text-secondary hover:fill-sparkle-text" />
          </a>
        </div>
      </div>
      <Modal open={confirming} onOpenChange={setConfirming}>
        <div className="bg-sparkle-card p-6 rounded-2xl border border-sparkle-border text-sparkle-text w-[90vw] max-w-md">
          <h2 className="text-lg font-semibold">Restart Windows?</h2>
          <p className="text-sm text-sparkle-text-secondary my-3">Save your work first.</p>
          <div className="flex gap-2 justify-end">
            <Button onClick={() => setConfirming(false)} variant="secondary">
              Cancel
            </Button>
            <Button
              onClick={() => {
                setConfirming(false)
                invoke({ channel: "restart" })
              }}
              variant="danger"
            >
              Restart
            </Button>
          </div>
        </div>
      </Modal>
    </nav>
  )
}

export default Nav
