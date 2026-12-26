import { Menu, Minus, Square, X } from "lucide-react"
import { close, minimize, toggleMaximize } from "../lib/electron"
import info from "../../../../package.json"
import Wordmark from "./wordmark"

const windowButton =
  "h-[50px] w-12 inline-flex items-center justify-center text-sparkle-text-secondary transition-colors"

function TitleBar({ onToggleSidebar }: { onToggleSidebar: () => void }): React.ReactElement {
  return (
    <div
      style={{ WebkitAppRegion: "drag" } as any}
      className="h-[50px] fixed top-0 left-0 right-0 flex justify-between items-center pl-4 z-50"
    >
      <div className="flex items-center gap-3 h-full">
        <button
          onClick={onToggleSidebar}
          aria-label="Show or hide the menu"
          className="h-8 w-8 inline-flex items-center justify-center text-sparkle-text-secondary hover:text-sparkle-text hover:bg-sparkle-accent transition-colors rounded-md cursor-pointer"
          style={{ WebkitAppRegion: "no-drag" } as any}
        >
          <Menu size={17} />
        </button>
        <Wordmark className="text-[22px]" />
        <span className="font-display text-sm tracking-[0.28em] text-sparkle-text-secondary">
          TITANIUM
        </span>
        <span className="text-[11px] px-2 py-0.5 rounded-md border border-sparkle-border text-sparkle-text-secondary">
          v{info.version}
        </span>
      </div>
      <div className="flex" style={{ WebkitAppRegion: "no-drag" } as any}>
        <button
          onClick={minimize}
          aria-label="Minimize"
          className={`${windowButton} hover:bg-sparkle-accent`}
        >
          <Minus size={16} />
        </button>
        <button
          onClick={toggleMaximize}
          aria-label="Maximize"
          className={`${windowButton} hover:bg-sparkle-accent`}
        >
          <Square size={13} />
        </button>
        <button
          onClick={close}
          aria-label="Close"
          className={`${windowButton} hover:bg-red-600 hover:text-white`}
        >
          <X size={16} />
        </button>
      </div>
    </div>
  )
}

export default TitleBar
