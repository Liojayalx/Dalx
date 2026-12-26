import { useEffect, useRef } from "react"
import { ChevronLeft } from "lucide-react"
import { useLocation, useNavigate } from "react-router-dom"
import { findPage } from "@/lib/sections"
import { Tabs } from "@/components/page"

function PageHeader(): React.ReactElement {
  const navigate = useNavigate()
  const { section, page } = findPage(useLocation().pathname)
  const Icon = section.icon
  const heading = useRef<HTMLHeadingElement>(null)
  // screen readers hear where they are after switching pages
  useEffect(() => heading.current?.focus({ preventScroll: true }), [page])

  return (
    <header className="shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 pb-4">
      {!section.tabs && page !== section.pages[0] ? (
        <button
          aria-label={`Back to ${section.label}`}
          onClick={() => navigate(section.pages[0].path)}
          className="page-icon cursor-pointer hover:border-sparkle-primary"
        >
          <ChevronLeft size={22} />
        </button>
      ) : (
        <span className="page-icon">
          <Icon size={21} strokeWidth={1.8} />
        </span>
      )}
      <div className="mr-auto">
        <h1
          ref={heading}
          tabIndex={-1}
          className="font-display text-[22px] leading-7 font-bold uppercase tracking-wide outline-hidden"
        >
          {page.title}
        </h1>
        <p className="text-[13px] text-sparkle-text-secondary">{page.about}</p>
      </div>
      {section.tabs && (
        <Tabs
          tabs={section.pages.map((p) => p.title)}
          active={page.title}
          onChange={(title) => navigate(section.pages.find((p) => p.title === title)!.path)}
        />
      )}
    </header>
  )
}

export default PageHeader
