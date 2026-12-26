import {
  Activity,
  Cog,
  EthernetPort,
  HardDrive,
  HeartPulse,
  LayoutGrid,
  Wifi,
  Wrench,
} from "lucide-react"
import { useNavigate } from "react-router-dom"
import RootDiv from "@/components/rootdiv"
import { findPage } from "@/lib/sections"

const icons = {
  "/processes": Activity,
  "/services": Cog,
  "/drivers": HardDrive,
  "/apps": LayoutGrid,
  "/network": Wifi,
  "/dns": EthernetPort,
  "/repair": HeartPulse,
  "/utilities": Wrench,
}

function Tools() {
  const navigate = useNavigate()
  return (
    <RootDiv>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {findPage("/tools")
          .section.pages.slice(1)
          .map(({ path, title, about }) => {
            const Icon = icons[path]
            return (
              <button
                key={path}
                onClick={() => navigate(path)}
                className="metal-panel group text-left p-5 min-h-44 flex flex-col bg-sparkle-card border border-sparkle-border rounded-xl cursor-pointer transition-colors hover:border-sparkle-primary! focus-visible:border-sparkle-primary!"
              >
                <Icon
                  size={30}
                  strokeWidth={1.5}
                  className="text-sparkle-primary mb-auto transition-transform group-hover:scale-110"
                />
                <span className="font-display font-semibold text-lg mt-6">{title}</span>
                <span className="text-[13px] text-sparkle-text-secondary">{about}</span>
              </button>
            )
          })}
      </div>
    </RootDiv>
  )
}

export default Tools
